import {
  GatewayAgent,
  GatewayApproval,
  GatewayEvent,
  GatewayHealth,
  GatewaySettings,
  GatewayStats,
  GatewaySubagentRun,
  GatewayTeam,
} from '../../types/gateway';
import {
  classifyPhase,
  PositionedNode,
  UnifiedTreeNode,
} from './layout';

export interface LiveTreeBranches {
  working: UnifiedTreeNode[];
  idle: UnifiedTreeNode[];
}

export interface TreeStatusCounts {
  working: number;
  approval: number;
  completed: number;
  idle: number;
}

/**
 * Combines `/gateway/subagents/tree` runs, live `/gateway/events` foreground runs,
 * team rosters, and standby agents into working & idle branches for the canvas.
 */
export function buildLiveTreeBranches(params: {
  subagentTree: GatewaySubagentRun[];
  agents: GatewayAgent[];
  teams: GatewayTeam[];
  events: GatewayEvent[];
  approvals: GatewayApproval[];
}): LiveTreeBranches {
  const { subagentTree, agents, teams, events, approvals } = params;
  const activeAgentNames = new Set<string>();
  const approvalByRun = new Map<string, GatewayApproval>();
  for (const apr of approvals) {
    if (apr.run_id) approvalByRun.set(apr.run_id, apr);
  }

  const latestEventByRun = new Map<string, GatewayEvent>();
  const eventsByRun = new Map<string, GatewayEvent[]>();
  const latestEventByAgent = new Map<string, GatewayEvent>();

  for (const ev of events) {
    const rid = ev.run_id || ev.id;
    if (rid) {
      if (!latestEventByRun.has(rid)) {
        latestEventByRun.set(rid, ev);
      }
      const arr = eventsByRun.get(rid) || [];
      arr.push(ev);
      eventsByRun.set(rid, arr);
    }
    if (ev.agent && !latestEventByAgent.has(ev.agent)) {
      latestEventByAgent.set(ev.agent, ev);
    }
  }

  const earliestTs = subagentTree.reduce((min, r) => {
    if (r.created_at && r.created_at < min) return r.created_at;
    return min;
  }, Infinity);

  const seenRunIds = new Set<string>();

  const mapRun = (run: GatewaySubagentRun): UnifiedTreeNode => {
    seenRunIds.add(run.id);
    const label = run.agent || run.role || 'worker';
    if (run.agent) activeAgentNames.add(run.agent);
    const ev = latestEventByRun.get(run.id);
    const apr = approvalByRun.get(run.id);
    const rawPhase = apr ? 'awaiting_approval' : ev?.phase || run.phase || run.status || 'running';
    const startOffsetMs =
      run.created_at && Number.isFinite(earliestTs)
        ? Math.max(0, (run.created_at - earliestTs) * 1000)
        : 0;

    return {
      id: run.id,
      runId: run.id,
      name: label,
      subtitle: run.parent_id ? 'Delegated Worker' : 'Lead Run',
      model: ev?.model || ev?.target || run.model || 'auto',
      state: classifyPhase(rawPhase),
      phase: rawPhase,
      detail: ev?.meta?.tool
        ? `${ev.phase} · ${ev.meta.tool}`
        : ev?.meta?.file
        ? `${ev.phase} · ${ev.meta.file}`
        : ev?.message || run.prompt,
      prompt: run.prompt,
      output: run.output,
      error: run.error,
      durationMs: run.duration_ms || ev?.meta?.duration_ms,
      startOffsetMs,
      approval: apr,
      children: (run.children || []).map(mapRun),
    };
  };

  const working = subagentTree.map(mapRun);

  // Synthesize live & recent foreground runs (Chat, Agent, or CLI sessions) from /gateway/events
  const seenEntityKeys = new Set<string>();
  const eventRunEntries = Array.from(eventsByRun.entries())
    .filter(([rid, runEvs]) => {
      if (seenRunIds.has(rid) || runEvs.length === 0) return false;
      const latestEv = runEvs[0];
      const entityKey = latestEv.agent
        ? `agent:${latestEv.agent.toLowerCase()}`
        : `session:${latestEv.parent_id || rid}`;
      if (seenEntityKeys.has(entityKey)) return false;
      seenEntityKeys.add(entityKey);
      return true;
    })
    .slice(0, 4);

  for (const [rid, runEvs] of eventRunEntries) {
    const latestEv = runEvs[0];
    const apr = approvalByRun.get(rid);
    const rawPhase = apr ? 'awaiting_approval' : latestEv.phase || 'running';
    const agentName = latestEv.agent || undefined;
    if (agentName) activeAgentNames.add(agentName);

    const targetModel =
      runEvs.find((e) => e.model || e.target)?.model ||
      runEvs.find((e) => e.model || e.target)?.target ||
      (agentName ? `agent/${agentName}` : 'auto');
    const totalDurationMs = runEvs.reduce((sum, e) => sum + (e.meta?.duration_ms || 0), 0);
    const toolCount = runEvs.filter((e) => e.phase === 'calling_tool').length;
    const latestActionEv =
      runEvs.find((e) => e.phase === 'calling_tool' && e.message) || latestEv;
    const matchedAgentCfg = agentName ? agents.find((a) => a.name === agentName) : undefined;

    working.push({
      id: rid,
      runId: rid,
      name: agentName ? `agent/${agentName}` : latestEv.parent_id || rid.slice(0, 12),
      subtitle:
        toolCount > 0
          ? `${runEvs.length} steps · ${toolCount} tools`
          : latestEv.parent_id
          ? `Session · ${latestEv.parent_id.slice(0, 12)}`
          : 'Gateway Run',
      model: targetModel,
      state: classifyPhase(rawPhase),
      phase: rawPhase,
      detail:
        latestActionEv.meta?.action && latestActionEv.meta?.file
          ? `${latestActionEv.meta.action} ${latestActionEv.meta.file}`
          : latestActionEv.message
          ? latestActionEv.message.split('\n')[0]
          : latestActionEv.tool || rawPhase,
      durationMs: totalDurationMs > 0 ? totalDurationMs : undefined,
      approval: apr,
      agentConfig: matchedAgentCfg,
      children: [],
    });
  }

  const idle: UnifiedTreeNode[] = [];
  const assigned = new Set<string>();

  for (const tm of teams) {
    const members: UnifiedTreeNode[] = tm.members
      .filter((m) => !activeAgentNames.has(m))
      .map((m) => {
        assigned.add(m);
        const ag = agents.find((a) => a.name === m);
        const lastEv = latestEventByAgent.get(m);
        return {
          id: `idle_${tm.id}_${m}`,
          name: m,
          subtitle: m === tm.lead ? 'Lead · Standby' : 'Member · Standby',
          model: ag?.model || 'auto',
          state: 'idle',
          phase: 'idle',
          detail: lastEv?.message
            ? `Last: ${lastEv.message.split('\n')[0]}`
            : ag?.description || 'Ready for delegation',
          agentConfig: ag,
          teamId: tm.id,
          children: [],
        };
      });
    if (members.length > 0) {
      idle.push({
        id: `team_${tm.id}`,
        name: `team/${tm.name}`,
        subtitle: `${tm.members.length} members`,
        model: `lead: ${tm.lead}`,
        state: 'idle',
        phase: 'standby',
        detail: tm.id,
        teamId: tm.id,
        children: members,
      });
    }
  }

  for (const ag of agents) {
    if (activeAgentNames.has(ag.name) || assigned.has(ag.name)) continue;
    const lastEv = latestEventByAgent.get(ag.name);
    idle.push({
      id: `idle_${ag.name}`,
      name: ag.name,
      subtitle: 'Standby Agent',
      model: ag.model || 'auto',
      state: 'idle',
      phase: 'idle',
      detail: lastEv?.message
        ? `Last: ${lastEv.message.split('\n')[0]}`
        : ag.description || `tools: ${ag.tool_policy?.mode || 'all'}`,
      agentConfig: ag,
      children: [],
    });
  }

  return { working, idle };
}

export function buildRootTreeNode(params: {
  activeBranches: LiveTreeBranches;
  filter: 'all' | 'working' | 'idle';
  simulationActive: boolean;
  isConnected: boolean;
  stats: GatewayStats | null;
  routingSettings: GatewaySettings | null;
  gatewayVersion?: GatewayHealth['version'];
}): UnifiedTreeNode {
  const {
    activeBranches,
    filter,
    simulationActive,
    isConnected,
    stats,
    routingSettings,
    gatewayVersion,
  } = params;

  const children: UnifiedTreeNode[] = [];
  if (filter === 'all' || filter === 'working') {
    children.push(...activeBranches.working);
  }
  if (filter === 'all' || filter === 'idle') {
    children.push(...activeBranches.idle);
  }

  const computeMaxDepth = (nodes: UnifiedTreeNode[], d = 1): number => {
    if (nodes.length === 0) return 0;
    let max = d;
    for (const n of nodes) {
      if (n.children.length > 0) {
        max = Math.max(max, computeMaxDepth(n.children, d + 1));
      }
    }
    return max;
  };

  const liveDepth = computeMaxDepth(activeBranches.working);
  const dynamicModelMeta = simulationActive
    ? `preview · depth ${liveDepth}/3`
    : stats || routingSettings
    ? [
        stats?.connected_providers !== undefined ? `${stats.connected_providers} prov` : null,
        routingSettings?.routing_strategy || null,
        `depth ${liveDepth}/3`,
      ]
        .filter(Boolean)
        .join(' · ')
    : `live · depth ${liveDepth}/3`;

  return {
    id: 'gateway_root',
    name: 'eay-gateway',
    subtitle: simulationActive
      ? 'Orchestrator · Preview'
      : isConnected
      ? `Orchestrator · ${gatewayVersion ? `v${gatewayVersion}` : 'Live'}`
      : 'Orchestrator · Offline',
    model: dynamicModelMeta,
    state: 'root',
    phase: children.some((c) => c.state === 'working' || c.state === 'approval')
      ? 'routing'
      : 'standby',
    detail: `${activeBranches.working.length} active tree · ${activeBranches.idle.length} standby`,
    children,
  };
}

export function computeTreeStatusCounts(activeBranches: LiveTreeBranches): TreeStatusCounts {
  let working = 0;
  let approval = 0;
  let completed = 0;
  let idle = 0;
  const walk = (n: UnifiedTreeNode) => {
    if (n.state === 'working') working++;
    else if (n.state === 'approval') approval++;
    else if (n.state === 'completed') completed++;
    else if (n.state === 'idle' && !n.id.startsWith('team_')) idle++;
    n.children.forEach(walk);
  };
  activeBranches.working.forEach(walk);
  activeBranches.idle.forEach(walk);
  return { working, approval, completed, idle };
}

export function computeLineageIds(
  selectedNodeId: string | null,
  nodes: PositionedNode[]
): Set<string> | null {
  if (!selectedNodeId) return null;
  const set = new Set<string>([selectedNodeId]);
  const byId = new Map(nodes.map((p) => [p.node.id, p]));

  let cur = byId.get(selectedNodeId);
  while (cur?.parentId) {
    set.add(cur.parentId);
    cur = byId.get(cur.parentId);
  }

  const addDescendants = (node: UnifiedTreeNode) => {
    for (const child of node.children) {
      set.add(child.id);
      addDescendants(child);
    }
  };
  const selectedPos = byId.get(selectedNodeId);
  if (selectedPos) addDescendants(selectedPos.node);

  return set;
}

export function computeSearchMatchIds(
  searchQuery: string,
  nodes: PositionedNode[]
): Set<string> | null {
  const q = searchQuery.trim().toLowerCase();
  if (!q) return null;
  const set = new Set<string>();
  for (const p of nodes) {
    const n = p.node;
    const hay = `${n.name} ${n.subtitle} ${n.model} ${n.phase} ${n.detail || ''}`.toLowerCase();
    if (hay.includes(q)) set.add(n.id);
  }
  return set;
}
