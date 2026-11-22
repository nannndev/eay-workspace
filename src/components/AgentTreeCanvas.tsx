import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDownUp,
  ArrowLeftRight,
  Bot,
  Brain,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Crosshair,
  FoldVertical,
  GanttChart,
  GitBranch,
  Maximize2,
  Minus,
  Pause,
  PauseCircle,
  Play,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  UnfoldVertical,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import {
  GatewayAgent,
  GatewayAnalytics,
  GatewayApproval,
  GatewayConfig,
  GatewayEvent,
  GatewayHealth,
  GatewayLatencySample,
  GatewaySettings,
  GatewayStats,
  GatewaySubagentRun,
  GatewayTeam,
  GatewayUsageRow,
  GatewayVirtualKey,
} from '../types/gateway';
import {
  answerApproval,
  cancelSubagent,
  deleteSubagent,
  getSubagentDetail,
  spawnSubagent,
} from '../lib/gatewayClient';
import { computeAgentMetrics } from './GatewayAgentStats';
import { LatencyHeartbeat } from './LatencyHeartbeat';
import {
  buildCubicBezierGeometry,
  buildDemoTree,
  classifyPhase,
  computeTidyLayout,
  LayoutOrientation,
  NodeState,
  TreeViewMode,
  UnifiedTreeNode,
} from '../lib/agentTree/layout';
import { nodeEventRows, nodeLatencySignal } from '../lib/agentTree/signals';
import { NodeInspector } from './NodeInspector';
import { ProviderIcon } from './ProviderIcon';
import { CustomSelect } from './CustomSelect';

interface AgentTreeCanvasProps {
  config: GatewayConfig;
  isConnected: boolean;
  gatewayHealth?: GatewayHealth;
  latencyHistory?: GatewayLatencySample[];
  lastHeartbeatTs?: number;
  onPingGateway?: () => Promise<void> | void;
  agents: GatewayAgent[];
  teams: GatewayTeam[];
  subagentTree: GatewaySubagentRun[];
  events: GatewayEvent[];
  approvals: GatewayApproval[];
  usageLogs?: GatewayUsageRow[];
  analytics?: GatewayAnalytics | null;
  stats?: GatewayStats | null;
  routingSettings?: GatewaySettings | null;
  virtualKeys?: GatewayVirtualKey[];
  onRefresh: () => Promise<void>;
  onLaunchChat: (model: string, teamId?: string | null) => void;
}


function NodeGlyph({ state, phase }: { state: NodeState; phase: string }) {
  if (state === 'root') return <Cpu className="w-4 h-4 text-[var(--accent)] shrink-0" />;
  if (state === 'approval') return <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />;
  if (state === 'completed') return <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />;
  if (state === 'failed' || state === 'cancelled')
    return <XCircle className="w-4 h-4 text-red-400 shrink-0" />;
  if (state === 'working') {
    if (phase === 'thinking') return <Brain className="w-4 h-4 text-[var(--accent)] shrink-0" />;
    if (phase === 'calling_tool')
      return <Wrench className="w-4 h-4 text-[var(--accent)] shrink-0" />;
    return <Bot className="w-4 h-4 text-[var(--accent)] shrink-0" />;
  }
  return <PauseCircle className="w-4 h-4 text-[var(--text-muted)] shrink-0" />;
}

export const AgentTreeCanvas: React.FC<AgentTreeCanvasProps> = ({
  config,
  isConnected,
  gatewayHealth,
  latencyHistory = [],
  lastHeartbeatTs,
  onPingGateway,
  agents,
  teams,
  subagentTree,
  events,
  approvals,
  usageLogs = [],
  analytics = null,
  stats = null,
  routingSettings = null,
  virtualKeys = [],
  onRefresh,
  onLaunchChat,
}) => {
  const [filter, setFilter] = useState<'all' | 'working' | 'idle'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<TreeViewMode>('graph');
  const [orientation, setOrientation] = useState<LayoutOrientation>('vertical');
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<'overview' | 'trace'>('overview');

  // Pan & Zoom camera state
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState({ w: 1000, h: 640 });
  const [camera, setCamera] = useState({ x: 0, y: 0, zoom: 0.92 });
  const [isDragging, setIsDragging] = useState(false);
  const dragOriginRef = useRef<{ x: number; y: number; camX: number; camY: number } | null>(null);

  // Simulation preview toggle + play/pause stepper
  const [simulationActive, setSimulationActive] = useState<boolean>(() => !isConnected);
  const [simPlaying, setSimPlaying] = useState(true);
  const [simStep, setSimStep] = useState(2);
  const [simApproved, setSimApproved] = useState<boolean | null>(null);

  // Quick Spawn Popover & Inspector state
  const [quickSpawnOpen, setQuickSpawnOpen] = useState(false);
  const [quickSpawnModel, setQuickSpawnModel] = useState('auto');
  const [quickSpawnRole, setQuickSpawnRole] = useState('');
  const [quickSpawnParentId, setQuickSpawnParentId] = useState('');
  const [quickSpawnApiKey, setQuickSpawnApiKey] = useState('');
  const [spawnPrompt, setSpawnPrompt] = useState('');
  const [spawning, setSpawning] = useState(false);
  const [spawnNotice, setSpawnNotice] = useState('');
  const [fetchedDetail, setFetchedDetail] = useState<GatewaySubagentRun | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Track viewport size for crisp minimap rectangle & fit-to-view (ignore 0x0 during tab hide/collapse)
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.round(entry.contentRect.width);
        const h = Math.round(entry.contentRect.height);
        if (w > 20 && h > 20) {
          setViewportSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [viewMode]);

  useEffect(() => {
    if (isConnected && (subagentTree.length > 0 || agents.length > 0 || events.length > 0)) {
      setSimulationActive(false);
    }
  }, [isConnected, subagentTree.length, agents.length, events.length]);

  useEffect(() => {
    if (!simulationActive || !simPlaying) return;
    if (simStep === 4 && simApproved === null) return;
    if (simStep >= 6) return;
    const timer = window.setTimeout(() => {
      setSimStep((s) => Math.min(6, s + 1));
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [simulationActive, simPlaying, simStep, simApproved]);

  // Build real backend tree (combining /gateway/subagents/tree AND live /gateway/events runs)
  const liveData = useMemo(() => {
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
    // Deduplicate by agent name or session parent_id so each agent/session shows its latest run (no duplicate sibling clutter)
    const seenEntityKeys = new Set<string>();
    const eventRunEntries = Array.from(eventsByRun.entries()).filter(([rid, runEvs]) => {
      if (seenRunIds.has(rid) || runEvs.length === 0) return false;
      const latestEv = runEvs[0];
      const entityKey = latestEv.agent
        ? `agent:${latestEv.agent.toLowerCase()}`
        : `session:${latestEv.parent_id || rid}`;
      if (seenEntityKeys.has(entityKey)) return false;
      seenEntityKeys.add(entityKey);
      return true;
    }).slice(0, 4);

    for (const [rid, runEvs] of eventRunEntries) {
      // runEvs[0] is the most recent event because events is sorted newest-first
      const latestEv = runEvs[0];
      const apr = approvalByRun.get(rid);
      const rawPhase = apr ? 'awaiting_approval' : latestEv.phase || 'running';
      const agentName = latestEv.agent || undefined;
      if (agentName) activeAgentNames.add(agentName);

      // Find the most informative detail & model from the run's events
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
  }, [subagentTree, agents, teams, events, approvals]);

  const demoData = useMemo(() => buildDemoTree(simStep, simApproved), [simStep, simApproved]);
  const activeBranches = simulationActive ? demoData : liveData;

  const rootTree: UnifiedTreeNode = useMemo(() => {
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
          stats?.connected_providers !== undefined
            ? `${stats.connected_providers} prov`
            : null,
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
        ? `Orchestrator · ${gatewayHealth?.version ? `v${gatewayHealth.version}` : 'Live'}`
        : 'Orchestrator · Offline',
      model: dynamicModelMeta,
      state: 'root',
      phase: children.some((c) => c.state === 'working' || c.state === 'approval')
        ? 'routing'
        : 'standby',
      detail: `${activeBranches.working.length} active tree · ${activeBranches.idle.length} standby`,
      children,
    };
  }, [activeBranches, filter, simulationActive, isConnected, stats, routingSettings, gatewayHealth?.version]);

  const layout = useMemo(
    () => computeTidyLayout(rootTree, collapsedIds, orientation),
    [rootTree, collapsedIds, orientation]
  );

  // Compute ancestor + descendant lineage for selected node highlighting
  const lineageIds = useMemo(() => {
    if (!selectedNodeId) return null;
    const set = new Set<string>([selectedNodeId]);
    const byId = new Map(layout.nodes.map((p) => [p.node.id, p]));

    // Walk ancestors up to root
    let cur = byId.get(selectedNodeId);
    while (cur?.parentId) {
      set.add(cur.parentId);
      cur = byId.get(cur.parentId);
    }

    // Walk descendants down
    const addDescendants = (node: UnifiedTreeNode) => {
      for (const child of node.children) {
        set.add(child.id);
        addDescendants(child);
      }
    };
    const selectedPos = byId.get(selectedNodeId);
    if (selectedPos) addDescendants(selectedPos.node);

    return set;
  }, [selectedNodeId, layout.nodes]);

  // Search matching set
  const searchMatchIds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return null;
    const set = new Set<string>();
    for (const p of layout.nodes) {
      const n = p.node;
      const hay = `${n.name} ${n.subtitle} ${n.model} ${n.phase} ${n.detail || ''}`.toLowerCase();
      if (hay.includes(q)) set.add(n.id);
    }
    return set;
  }, [searchQuery, layout.nodes]);

  // Fit-to-view helper (guarded against 0x0 or NaN bounds when tab is backgrounded/idle)
  const layoutBoundsRef = useRef({ width: layout.bounds.width, height: layout.bounds.height, count: layout.nodes.length });
  layoutBoundsRef.current = { width: layout.bounds.width, height: layout.bounds.height, count: layout.nodes.length };

  const fitToView = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const vw = el.clientWidth;
    const vh = el.clientHeight;
    if (vw <= 20 || vh <= 20) return;

    const { width: bw, height: bh, count } = layoutBoundsRef.current;
    const safeW = Number.isFinite(bw) && bw > 0 ? bw : 400;
    const safeH = Number.isFinite(bh) && bh > 0 ? bh : 240;
    const isSingleRoot = count <= 1;
    const scaleX = (vw - 48) / safeW;
    const scaleY = (vh - 48) / safeH;
    const maxZoom = isSingleRoot ? 1.0 : 1.04;
    const minZoom = count <= 5 ? 0.75 : 0.52;
    const zoom = Math.max(minZoom, Math.min(maxZoom, Math.min(scaleX, scaleY)));
    const x = (vw - safeW * zoom) / 2;
    const y = isSingleRoot
      ? Math.max(48, (vh - safeH * zoom) / 2 - 56)
      : Math.max(24, (vh - safeH * zoom) / 2);
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(zoom)) {
      setCamera({ x, y, zoom });
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (quickSpawnOpen) setQuickSpawnOpen(false);
        else if (inspectorOpen) {
          setInspectorOpen(false);
          setSelectedNodeId(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quickSpawnOpen, inspectorOpen]);

  const focusNode = useCallback(
    (nodeId: string) => {
      const el = viewportRef.current;
      const pos = layout.nodes.find((p) => p.node.id === nodeId);
      if (!el || !pos) return;
      const vw = el.clientWidth;
      const vh = el.clientHeight;
      if (vw <= 20 || vh <= 20) return;
      const targetZoom = Math.max(0.85, Math.min(1.1, camera.zoom));
      const cx = pos.x + pos.width / 2;
      const cy = pos.y + pos.height / 2;
      const rightOffset = inspectorOpen ? 160 : 0;
      const x = (vw - rightOffset) / 2 - cx * targetZoom;
      const y = vh / 2 - cy * targetZoom;
      if (Number.isFinite(x) && Number.isFinite(y)) {
        setCamera({ zoom: targetZoom, x, y });
      }
    },
    [layout.nodes, camera.zoom, inspectorOpen]
  );

  // Refit only on deliberate layout/mode changes (and recover cleanly when returning to an idle tab)
  useEffect(() => {
    if (viewMode !== 'graph') return;
    const id = window.requestAnimationFrame(fitToView);
    return () => window.cancelAnimationFrame(id);
  }, [fitToView, orientation, filter, simulationActive, viewMode, layout.nodes.length]);

  useEffect(() => {
    if (viewMode !== 'graph') return;
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        window.requestAnimationFrame(fitToView);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [fitToView, viewMode]);

  // Flatten stats
  const counts = useMemo(() => {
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
  }, [activeBranches]);

  const selectedNode = useMemo(() => {
    if (!selectedNodeId) return null;
    return layout.nodes.find((p) => p.node.id === selectedNodeId)?.node || null;
  }, [layout.nodes, selectedNodeId]);

  const selectedNodeMetrics = useMemo(() => {
    if (!selectedNode || selectedNode.state === 'root' || selectedNode.isSimulated) return null;
    const metrics = computeAgentMetrics(
      selectedNode.agentConfig?.name || selectedNode.name,
      usageLogs,
      analytics,
      subagentTree
    );
    return metrics.requests > 0 || metrics.totalTokens > 0 ? metrics : null;
  }, [selectedNode, usageLogs, analytics, subagentTree]);

  // Real-time gateway ping samples & latest latency
  const gatewayPingSamples = useMemo(
    () =>
      latencyHistory
        .filter((s) => s.source === 'health' && typeof s.latencyMs === 'number' && s.latencyMs >= 0)
        .map((s) => s.latencyMs as number),
    [latencyHistory]
  );

  const liveGatewayLatencyMs =
    typeof gatewayHealth?.latencyMs === 'number'
      ? gatewayHealth.latencyMs
      : gatewayPingSamples.length > 0
      ? gatewayPingSamples[gatewayPingSamples.length - 1]
      : null;

  const gatewayStatus = gatewayHealth?.status || (isConnected ? 'ok' : 'offline');

  // Resolve real-time latency signal per node (SSE event duration -> node duration -> usage logs)
  const getNodeLatencySignal = useCallback(
    (node: UnifiedTreeNode) =>
      nodeLatencySignal(node, {
        liveGatewayLatencyMs,
        gatewayPingSamples,
        lastHeartbeatTs: lastHeartbeatTs || 0,
        gatewayStatus,
        simStep,
        events,
        usageLogs,
      }),
    [liveGatewayLatencyMs, gatewayPingSamples, lastHeartbeatTs, gatewayStatus, simStep, events, usageLogs]
  );

  const selectedNodeEvents = useMemo(
    () => (selectedNode ? nodeEventRows(selectedNode, events) : []),
    [selectedNode, events]
  );

  // Flat timeline rows for Waterfall view
  const timelineRows = useMemo(() => {
    const rows: Array<{ node: UnifiedTreeNode; depth: number }> = [];
    const walk = (n: UnifiedTreeNode, depth: number) => {
      if (n.state !== 'root') {
        if (!searchMatchIds || searchMatchIds.has(n.id)) {
          rows.push({ node: n, depth });
        }
      }
      if (!collapsedIds.has(n.id)) {
        n.children.forEach((c) => walk(c, depth + 1));
      }
    };
    walk(rootTree, 0);
    const totalHorizon = Math.max(
      1000,
      ...rows.map((r) => (r.node.startOffsetMs || 0) + (r.node.durationMs || 800))
    );
    return { rows, totalHorizon };
  }, [rootTree, collapsedIds, searchMatchIds]);

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCollapseAll = () => {
    const collapsible = new Set<string>();
    const walk = (n: UnifiedTreeNode) => {
      if (n.state !== 'root' && n.children.length > 0) collapsible.add(n.id);
      n.children.forEach(walk);
    };
    walk(rootTree);
    setCollapsedIds(collapsible);
  };

  const handleExpandAll = () => {
    setCollapsedIds(new Set());
  };

  const handleApprove = async (node: UnifiedTreeNode, approve: boolean) => {
    if (node.isSimulated) {
      setSimApproved(approve);
      setSimStep(5);
      return;
    }
    if (!node.approval) return;
    await answerApproval(config, node.approval.id, approve);
    await onRefresh();
  };

  const handleCancel = async (node: UnifiedTreeNode) => {
    if (node.isSimulated || !node.runId) return;
    await cancelSubagent(config, node.runId);
    await onRefresh();
  };

  const handleFetchDetail = async (node: UnifiedTreeNode) => {
    if (node.isSimulated || !node.runId || !isConnected) return;
    setLoadingDetail(true);
    try {
      const detail = await getSubagentDetail(config, node.runId);
      setFetchedDetail(detail);
    } catch (err) {
      setSpawnNotice(err instanceof Error ? err.message : 'Failed to fetch run detail.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleDeleteRun = async (node: UnifiedTreeNode) => {
    if (node.isSimulated || !node.runId || !isConnected) return;
    try {
      await deleteSubagent(config, node.runId);
      setFetchedDetail(null);
      setInspectorOpen(false);
      setSelectedNodeId(null);
      await onRefresh();
    } catch (err) {
      setSpawnNotice(err instanceof Error ? err.message : 'Failed to delete run.');
    }
  };

  const handleSpawnSubagent = async (
    e: React.FormEvent,
    customRole?: string,
    customModel?: string
  ) => {
    e.preventDefault();
    if (!spawnPrompt.trim() || !isConnected) return;
    setSpawning(true);
    setSpawnNotice('');
    try {
      const targetModel =
        customModel ||
        (selectedNode?.agentConfig
          ? `agent/${selectedNode.agentConfig.name}`
          : selectedNode && selectedNode.state !== 'root'
          ? selectedNode.model
          : 'auto');
      const targetRole =
        customRole || selectedNode?.agentConfig?.name || selectedNode?.name || 'Worker';
      const parentRunId =
        quickSpawnParentId ||
        (!selectedNode?.isSimulated && selectedNode?.runId ? selectedNode.runId : undefined);
      const effectiveApiKey = quickSpawnApiKey.trim() || config.virtualKey.trim() || undefined;
      await spawnSubagent(config, {
        role: targetRole,
        model: targetModel,
        prompt: spawnPrompt.trim(),
        mcp: selectedNode?.agentConfig?.mcp,
        skills: selectedNode?.agentConfig?.skills,
        ...(parentRunId ? { parent_id: parentRunId } : {}),
        ...(effectiveApiKey ? { api_key: effectiveApiKey } : {}),
      });
      setSpawnPrompt('');
      setQuickSpawnParentId('');
      setQuickSpawnOpen(false);
      setSpawnNotice(`Dispatched ${targetRole}.`);
      await onRefresh();
    } catch (err) {
      setSpawnNotice(err instanceof Error ? err.message : 'Spawn failed.');
    } finally {
      setSpawning(false);
    }
  };

  // Pointer drag pan handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-node-card="true"]')) return;
    setIsDragging(true);
    dragOriginRef.current = {
      x: e.clientX,
      y: e.clientY,
      camX: camera.x,
      camY: camera.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = dragOriginRef.current;
    if (!isDragging || !origin || typeof origin.camX !== 'number') return;
    const nextX = origin.camX + (e.clientX - origin.x);
    const nextY = origin.camY + (e.clientY - origin.y);
    if (!Number.isFinite(nextX) || !Number.isFinite(nextY)) return;
    setCamera((prev) => ({
      ...prev,
      x: nextX,
      y: nextY,
    }));
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragOriginRef.current = null;
  };

  // Cursor-centered smooth wheel zoom
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = viewportRef.current;
    if (!el) return;
    e.preventDefault();
    const rect = el.getBoundingClientRect();
    const cursorX = e.clientX - rect.left;
    const cursorY = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.09 : 0.91;

    setCamera((prev) => {
      const nextZoom = Math.max(0.35, Math.min(1.75, Number((prev.zoom * factor).toFixed(3))));
      const ratio = nextZoom / prev.zoom;
      return {
        zoom: nextZoom,
        x: cursorX - (cursorX - prev.x) * ratio,
        y: cursorY - (cursorY - prev.y) * ratio,
      };
    });
  };

  // Minimap click-to-pan
  const MINIMAP_W = 168;
  const MINIMAP_H = 104;
  const miniScale = Math.min(
    (MINIMAP_W - 12) / Math.max(1, layout.bounds.width),
    (MINIMAP_H - 12) / Math.max(1, layout.bounds.height)
  );
  const miniOffsetX = (MINIMAP_W - layout.bounds.width * miniScale) / 2;
  const miniOffsetY = (MINIMAP_H - layout.bounds.height * miniScale) / 2;

  const handleMinimapClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - rect.left - miniOffsetX;
    const my = e.clientY - rect.top - miniOffsetY;
    const worldX = mx / Math.max(0.001, miniScale);
    const worldY = my / Math.max(0.001, miniScale);
    setCamera((prev) => ({
      ...prev,
      x: viewportSize.w / 2 - worldX * prev.zoom,
      y: viewportSize.h / 2 - worldY * prev.zoom,
    }));
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Compact Workspace Action & Filter Toolbar */}
      <div className="px-5 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Status Filter */}
          <div className="flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
            {(
              [
                {
                  id: 'all',
                  label: `All (${counts.working + counts.approval + counts.completed + counts.idle})`,
                },
                { id: 'working', label: `Active (${counts.working + counts.approval})` },
                { id: 'idle', label: `Standby (${counts.idle})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-[var(--radius-sm)] transition-colors whitespace-nowrap ${
                  filter === f.id
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Graph vs Waterfall Timeline Toggle */}
          <div className="flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
            {(
              [
                { id: 'graph', label: 'Graph', icon: GitBranch },
                { id: 'timeline', label: 'Timeline', icon: GanttChart },
              ] as const
            ).map((m) => {
              const Icon = m.icon;
              const active = viewMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setViewMode(m.id)}
                  className={`relative inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-[var(--radius-sm)] transition-colors whitespace-nowrap ${
                    active
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="agent-tree-view-mode"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      className="absolute inset-0 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)]"
                    />
                  )}
                  <Icon className="relative z-10 w-3.5 h-3.5" />
                  <span className="relative z-10">{m.label}</span>
                </button>
              );
            })}
          </div>

          {/* Quick Node Search */}
          <div className="relative w-44 sm:w-52">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search agent or model..."
              className="w-full pl-8 pr-6 py-1 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Right Controls: Simulation Stepper + Quick Spawn */}
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {simulationActive && (
            <div className="flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
              <button
                type="button"
                onClick={() => {
                  setSimPlaying(false);
                  setSimStep((s) => Math.max(0, s - 1));
                }}
                disabled={simStep <= 0}
                title="Previous simulation step"
                className="p-1 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSimPlaying((p) => !p)}
                title={simPlaying ? 'Pause simulation' : 'Play simulation'}
                className="p-1 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                {simPlaying ? (
                  <Pause className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSimPlaying(false);
                  setSimStep((s) => Math.min(6, s + 1));
                }}
                disabled={simStep >= 6}
                title="Next simulation step"
                className="p-1 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <span className="px-1.5 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                {simStep}/6
              </span>
              <button
                type="button"
                onClick={() => {
                  setSimStep(1);
                  setSimApproved(null);
                  setSimPlaying(true);
                }}
                title="Replay simulation"
                className="p-1 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setSimulationActive((v) => !v);
              setSimStep(1);
              setSimApproved(null);
              setSimPlaying(true);
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border transition-colors whitespace-nowrap ${
              simulationActive
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Play className="w-3 h-3" />
            <span>{simulationActive ? 'Preview: On' : 'Preview Flow'}</span>
          </button>

          {/* Quick Background Worker Dispatch */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setQuickSpawnOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Spawn Worker</span>
            </button>

            <AnimatePresence>
              {quickSpawnOpen && (
                <motion.form
                  initial={{ opacity: 0, y: -6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.97 }}
                  transition={{ duration: 0.15 }}
                  onSubmit={(e) =>
                    handleSpawnSubagent(e, quickSpawnRole || 'worker', quickSpawnModel || 'auto')
                  }
                  className="absolute right-0 mt-2 w-80 p-3.5 rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl z-40 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">
                      Dispatch Background Subagent
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuickSpawnOpen(false)}
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={quickSpawnRole}
                      onChange={(e) => setQuickSpawnRole(e.target.value)}
                      placeholder="Role (e.g. auditor)"
                      className="px-2.5 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                    />
                    <CustomSelect
                      mono
                      align="right"
                      value={quickSpawnModel}
                      onChange={setQuickSpawnModel}
                      options={[
                        { value: 'auto', label: 'auto', icon: <ProviderIcon value="auto" size={12} /> },
                        { value: 'auto/coding', label: 'auto/coding', icon: <ProviderIcon value="auto/coding" size={12} /> },
                        { value: 'auto/reasoning', label: 'auto/reasoning', icon: <ProviderIcon value="auto/reasoning" size={12} /> },
                        ...agents.map((ag) => ({
                          value: `agent/${ag.name}`,
                          label: `agent/${ag.name}`,
                          icon: <ProviderIcon value={`agent/${ag.name}`} size={12} />,
                        })),
                      ]}
                    />
                  </div>
                  <CustomSelect
                    mono
                    size="sm"
                    value={quickSpawnParentId}
                    onChange={setQuickSpawnParentId}
                    options={[
                      { value: '', label: 'Parent: root (top-level run)' },
                      ...subagentTree.map((r) => ({
                        value: r.id,
                        label: `Parent: ${r.agent || r.role || r.id} (${r.id.slice(0, 12)})`,
                      })),
                    ]}
                  />
                  <input
                    type="text"
                    value={quickSpawnApiKey}
                    onChange={(e) => setQuickSpawnApiKey(e.target.value)}
                    placeholder={
                      config.virtualKey.trim()
                        ? `api_key (default: ${config.virtualKey.trim().slice(0, 12)}…)`
                        : 'Optional api_key (gw-sk-… budget key)'
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
                  />
                  <textarea
                    value={spawnPrompt}
                    onChange={(e) => setSpawnPrompt(e.target.value)}
                    rows={3}
                    placeholder={
                      isConnected
                        ? 'Describe the background task to delegate...'
                        : 'Connect eay-gateway to dispatch live workers.'
                    }
                    className="w-full px-2.5 py-2 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="submit"
                    disabled={!isConnected || !spawnPrompt.trim() || spawning}
                    className="w-full py-1.5 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40"
                  >
                    {spawning ? 'Dispatching...' : 'Launch Background Run'}
                  </button>
                </motion.form>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Interactive Approval Alert Strip */}
      {simulationActive && simStep === 4 && simApproved === null && (
        <div className="px-5 py-2 border-b border-amber-500/40 bg-amber-500/10 text-xs text-amber-300 flex items-center justify-between gap-3 shrink-0">
          <span>
            Approval gate paused on <code className="font-mono">frontend-coder</code> — click{' '}
            <strong>Approve</strong> or <strong>Deny</strong> directly on the amber node to continue.
          </span>
        </div>
      )}

      {/* MAIN FULL-VIEWPORT WORKSPACE BODY */}
      <div className="relative flex-1 min-h-0 flex overflow-hidden">
        {/* MODE 1: SPATIAL GRAPH CANVAS */}
        {viewMode === 'graph' ? (
          <div
            ref={viewportRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={handlePointerUp}
            onWheel={handleWheel}
            onDoubleClick={(e) => {
              if ((e.target as HTMLElement).closest('[data-node-card="true"]')) return;
              fitToView();
            }}
            onClick={() => {
              setSelectedNodeId(null);
              setInspectorOpen(false);
            }}
            className={`relative flex-1 h-full overflow-hidden select-none ${
              isDragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
            style={{
              backgroundColor: 'var(--bg-canvas)',
              backgroundImage:
                'radial-gradient(circle, var(--border-strong) 1px, transparent 1px)',
              backgroundSize: `${Math.round(24 * camera.zoom)}px ${Math.round(24 * camera.zoom)}px`,
              backgroundPosition: `${camera.x}px ${camera.y}px`,
            }}
          >
            {/* Floating Top-Left Live Counters & Gateway Latency Heartbeat */}
            <div
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="absolute top-3 left-4 z-20 flex flex-wrap items-center gap-2.5 px-3 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/92 backdrop-blur-sm text-[11px] font-mono tabular-nums text-[var(--text-secondary)] shadow-sm"
            >
              <LatencyHeartbeat
                variant="inline"
                scale="gateway"
                label="Gateway"
                latencyMs={liveGatewayLatencyMs}
                samples={gatewayPingSamples}
                status={gatewayStatus}
                pulseTimestamp={lastHeartbeatTs}
                onPing={onPingGateway}
              />
              <span className="h-3.5 w-px bg-[var(--border-subtle)]" aria-hidden="true" />
              <button
                type="button"
                onClick={() => setFilter((f) => (f === 'working' ? 'all' : 'working'))}
                title="Filter active workers"
                className={`inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded transition-colors cursor-pointer ${
                  filter === 'working' ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]' : 'hover:text-[var(--text-primary)]'
                }`}
              >
                <span className={`w-2 h-2 rounded-full bg-[var(--accent)] ${counts.working > 0 ? 'animate-pulse' : ''}`} />
                <span>{counts.working} active</span>
              </button>
              {counts.approval > 0 && (
                <button
                  type="button"
                  onClick={() => setFilter('working')}
                  className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 cursor-pointer"
                >
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                  <span>{counts.approval} approval</span>
                </button>
              )}
              <span className="inline-flex items-center gap-1.5 text-emerald-400 px-1">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span>{counts.completed} done</span>
              </span>
              <button
                type="button"
                onClick={() => setFilter((f) => (f === 'idle' ? 'all' : 'idle'))}
                title="Filter standby agents"
                className={`inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded transition-colors cursor-pointer ${
                  filter === 'idle'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-[var(--border-strong)]" />
                <span>{counts.idle} standby</span>
              </button>
            </div>

            {/* Empty-State Guidance Card when only Root Node is present */}
            {isConnected && !simulationActive && layout.nodes.length === 1 && !inspectorOpen && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="absolute left-1/2 -translate-x-1/2 bottom-20 z-20 w-[380px] max-w-[calc(100%-32px)] p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/92 backdrop-blur-md shadow-xl text-center space-y-3"
              >
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    Ready for multi-agent delegation
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)] m-0 leading-relaxed">
                    No active subagent runs or saved agents yet. Dispatch a background worker or preview a live delegation tree.
                  </p>
                </div>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQuickSpawnOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Spawn Worker</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSimulationActive(true);
                      setSimStep(2);
                      setSimApproved(null);
                      setSimPlaying(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    <Play className="w-3 h-3" />
                    <span>Preview Flow</span>
                  </button>
                </div>
              </div>
            )}

            {/* Transformed Graph Stage */}
            <div
              className="absolute top-0 left-0 origin-top-left"
              style={{
                width: layout.bounds.width,
                height: layout.bounds.height,
                transform: `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${camera.zoom})`,
                transition: isDragging ? 'none' : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              {/* SVG Cubic Bezier Edges, Edge Phase Labels & Animated Flow Packets */}
              <svg
                width={layout.bounds.width}
                height={layout.bounds.height}
                className="absolute inset-0 pointer-events-none overflow-visible"
              >
                <defs>
                  <filter id="eay-edge-glow" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="2.5" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                {layout.edges.map((edge) => {
                  const { d, midX, midY } = buildCubicBezierGeometry(
                    edge.from,
                    edge.to,
                    orientation
                  );
                  const isWorking = edge.state === 'working';
                  const isApproval = edge.state === 'approval';
                  const isCompleted = edge.state === 'completed';
                  const isFailed = edge.state === 'failed' || edge.state === 'cancelled';
                  const isIdle = edge.state === 'idle';

                  const inLineage =
                    !lineageIds ||
                    (lineageIds.has(edge.from.node.id) && lineageIds.has(edge.to.node.id));

                  const strokeColor = isApproval
                    ? '#f59e0b'
                    : isWorking
                    ? 'var(--accent)'
                    : isCompleted
                    ? '#22c55e'
                    : isFailed
                    ? '#ef4444'
                    : 'var(--border-strong)';

                  return (
                    <g key={edge.id} style={{ opacity: inLineage ? 1 : 0.22 }}>
                      {(isWorking || isApproval) && (
                        <path
                          d={d}
                          fill="none"
                          stroke={strokeColor}
                          strokeWidth="5"
                          strokeOpacity="0.16"
                          filter="url(#eay-edge-glow)"
                        />
                      )}

                      <path
                        d={d}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth={isWorking || isApproval ? '1.85' : '1.25'}
                        strokeOpacity={isIdle ? '0.65' : isCompleted ? '0.65' : '0.92'}
                        strokeDasharray={isIdle ? '4 5' : isApproval ? '6 5' : undefined}
                        className={isApproval ? 'animate-tree-flow' : undefined}
                      />

                      {isWorking && (
                        <>
                          <circle r="3.2" fill="var(--accent)" filter="url(#eay-edge-glow)">
                            <animateMotion dur="1.65s" repeatCount="indefinite" path={d} />
                          </circle>
                          <circle r="2.2" fill="var(--accent)" opacity="0.65">
                            <animateMotion
                              dur="1.65s"
                              begin="0.82s"
                              repeatCount="indefinite"
                              path={d}
                            />
                          </circle>
                        </>
                      )}

                      {(isWorking || isApproval) && (
                        <g transform={`translate(${midX}, ${midY})`}>
                          <rect
                            x="-40"
                            y="-9"
                            width="80"
                            height="18"
                            rx="4"
                            fill="var(--bg-surface)"
                            stroke={strokeColor}
                            strokeWidth="0.9"
                            strokeOpacity="0.6"
                          />
                          <text
                            textAnchor="middle"
                            dominantBaseline="central"
                            fontSize="9"
                            fontFamily="var(--font-mono)"
                            fill={isApproval ? '#f59e0b' : 'var(--text-secondary)'}
                          >
                            {edge.phase.replace(/_/g, ' ').slice(0, 12)}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}
              </svg>

              {/* Spatial Node Cards */}
              <AnimatePresence>
                {layout.nodes.map((pos) => {
                  const { node } = pos;
                  const isSelected = selectedNodeId === node.id;
                  const isRoot = node.state === 'root';
                  const isWorking = node.state === 'working';
                  const isApproval = node.state === 'approval';
                  const isIdle = node.state === 'idle';
                  const isCollapsed = collapsedIds.has(node.id);
                  const totalKids = node.children.length;

                  const dimmedByLineage = Boolean(lineageIds && !lineageIds.has(node.id));
                  const matchedBySearch = Boolean(searchMatchIds && searchMatchIds.has(node.id));
                  const dimmedBySearch = Boolean(searchMatchIds && !searchMatchIds.has(node.id));
                  const cardOpacity = dimmedBySearch ? 0.28 : dimmedByLineage ? 0.42 : 1;

                  return (
                    <motion.div
                      key={node.id}
                      data-node-card="true"
                      initial={{ opacity: 0, scale: 0.92 }}
                      animate={{
                        opacity: cardOpacity,
                        scale: 1,
                        left: pos.x,
                        top: pos.y,
                      }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                      style={{
                        position: 'absolute',
                        width: pos.width,
                        height: pos.height,
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedNodeId(node.id);
                        setFetchedDetail(null);
                        setInspectorOpen(true);
                      }}
                      className={`group rounded-[var(--radius-base)] border backdrop-blur-sm transition-colors cursor-pointer ${
                        isApproval
                          ? 'border-amber-500/80 bg-[var(--bg-surface)] shadow-[0_0_24px_-6px_rgba(245,158,11,0.35)]'
                          : isSelected || matchedBySearch
                          ? 'border-[var(--accent)] bg-[var(--bg-elevated)] shadow-[0_0_24px_-8px_var(--accent-soft)]'
                          : isWorking
                          ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-[0_8px_24px_-12px_rgba(0,0,0,0.65)] hover:border-[var(--accent)]/70'
                          : isRoot
                          ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)]'
                          : isIdle
                          ? 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 hover:bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      {isWorking && (
                        <div className="absolute top-0 left-0 right-0 h-[2px] rounded-t-[var(--radius-base)] overflow-hidden bg-[var(--border-subtle)]">
                          <div className="h-full w-2/5 bg-[var(--accent)] animate-working-sweep" />
                        </div>
                      )}

                      {!isRoot && (
                        <span
                          aria-hidden="true"
                          className={`absolute w-2.5 h-2.5 rounded-full border-2 border-[var(--bg-canvas)] ${
                            orientation === 'vertical'
                              ? '-top-[5px] left-1/2 -translate-x-1/2'
                              : '-left-[5px] top-1/2 -translate-y-1/2'
                          }`}
                          style={{
                            backgroundColor: isApproval
                              ? '#f59e0b'
                              : isWorking
                              ? 'var(--accent)'
                              : node.state === 'completed'
                              ? '#22c55e'
                              : 'var(--border-strong)',
                          }}
                        />
                      )}

                      <div className="h-full px-3.5 py-3 flex flex-col justify-between gap-2 overflow-hidden">
                        <div className="flex items-start justify-between gap-2.5 min-w-0">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-7 h-7 rounded-[var(--radius-sm)] flex items-center justify-center shrink-0 border ${
                                isApproval
                                  ? 'bg-amber-500/10 border-amber-500/35'
                                  : isRoot || isWorking
                                  ? 'bg-[var(--accent-soft)] border-[var(--accent)]/30'
                                  : node.state === 'completed'
                                  ? 'bg-emerald-500/10 border-emerald-500/30'
                                  : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)]'
                              }`}
                            >
                              <NodeGlyph state={node.state} phase={node.phase} />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold font-mono text-[var(--text-primary)] truncate leading-snug">
                                {node.name}
                              </div>
                              <div className="text-[11px] text-[var(--text-muted)] truncate leading-snug">
                                {node.subtitle}
                              </div>
                            </div>
                          </div>
                          {(() => {
                            const sig = getNodeLatencySignal(node);
                            return (
                              <LatencyHeartbeat
                                variant="compact"
                                scale={sig.scale}
                                latencyMs={sig.latestMs}
                                samples={sig.samples}
                                status={sig.status}
                                pulseTimestamp={sig.latestTs}
                                className="shrink-0 mt-0.5"
                              />
                            );
                          })()}
                        </div>

                        {isApproval ? (
                          <div
                            className="flex items-center gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => handleApprove(node, true)}
                              className="flex-1 inline-flex items-center justify-center gap-1 py-1 text-[11px] font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleApprove(node, false)}
                              className="flex-1 inline-flex items-center justify-center gap-1 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-red-400 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                              <span>Deny</span>
                            </button>
                          </div>
                        ) : (
                          <div className="text-[11px] text-[var(--text-secondary)] truncate leading-snug">
                            {node.detail || node.model}
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-[var(--text-muted)] tabular-nums pt-1.5 border-t border-[var(--border-subtle)]/70">
                          <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                            {!isRoot && <ProviderIcon value={node.model} size={11} />}
                            <span className="truncate">{node.model}</span>
                          </span>
                          <span
                            className={`shrink-0 px-1.5 py-0.5 rounded text-[9px] font-medium ${
                              isApproval
                                ? 'bg-amber-500/15 text-amber-400'
                                : isWorking
                                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                                : node.state === 'completed'
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : node.state === 'failed' || node.state === 'cancelled'
                                ? 'bg-red-500/15 text-red-400'
                                : 'bg-[var(--bg-canvas)] text-[var(--text-muted)]'
                            }`}
                          >
                            {isIdle
                              ? 'standby'
                              : isRoot
                              ? node.phase
                              : node.durationMs
                              ? `${node.phase} · ${(node.durationMs / 1000).toFixed(1)}s`
                              : node.phase}
                          </span>
                        </div>
                      </div>

                      {totalKids > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleCollapse(node.id);
                          }}
                          title={
                            isCollapsed ? `Expand ${totalKids} child node(s)` : 'Collapse branch'
                          }
                          className={`absolute z-10 w-5 h-5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:border-[var(--accent)] text-[10px] font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors ${
                            orientation === 'vertical'
                              ? '-bottom-2.5 left-1/2 -translate-x-1/2'
                              : '-right-2.5 top-1/2 -translate-y-1/2'
                          }`}
                        >
                          {isCollapsed ? `+${totalKids}` : '−'}
                        </button>
                      )}
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>

            {/* Floating Bottom-Left Camera & Layout HUD */}
            <div
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="absolute bottom-4 left-4 z-20 flex items-center gap-2 flex-wrap"
            >
              <div className="flex items-center gap-0.5 p-1 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 backdrop-blur-sm shadow-lg">
                <button
                  type="button"
                  onClick={() =>
                    setCamera((c) => ({
                      ...c,
                      zoom: Math.max(0.35, Number((c.zoom - 0.14).toFixed(2))),
                    }))
                  }
                  title="Zoom out"
                  className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={fitToView}
                  title="Reset zoom to fit view"
                  className="px-2 py-1 text-[11px] font-mono tabular-nums text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] rounded-[var(--radius-sm)] cursor-pointer"
                >
                  {Math.round(camera.zoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCamera((c) => ({
                      ...c,
                      zoom: Math.min(1.75, Number((c.zoom + 0.14).toFixed(2))),
                    }))
                  }
                  title="Zoom in"
                  className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <div className="w-px h-4 bg-[var(--border-subtle)] mx-0.5" />
                <button
                  type="button"
                  onClick={fitToView}
                  title="Fit tree to view (or double-click canvas)"
                  className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
                {selectedNodeId && (
                  <button
                    type="button"
                    onClick={() => focusNode(selectedNodeId)}
                    title="Center camera on selected node"
                    className="p-1.5 rounded-[var(--radius-sm)] text-[var(--accent)] hover:bg-[var(--bg-hover)]"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={collapsedIds.size > 0 ? handleExpandAll : handleCollapseAll}
                  title={collapsedIds.size > 0 ? 'Expand all branches' : 'Collapse sub-branches'}
                  className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  {collapsedIds.size > 0 ? (
                    <UnfoldVertical className="w-3.5 h-3.5" />
                  ) : (
                    <FoldVertical className="w-3.5 h-3.5" />
                  )}
                </button>
                <div className="w-px h-4 bg-[var(--border-subtle)] mx-0.5" />
                <button
                  type="button"
                  onClick={() =>
                    setOrientation((o) => (o === 'vertical' ? 'horizontal' : 'vertical'))
                  }
                  title="Switch Vertical / Horizontal tree layout"
                  className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
                >
                  {orientation === 'vertical' ? (
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                  ) : (
                    <ArrowDownUp className="w-3.5 h-3.5" />
                  )}
                  <span>{orientation === 'vertical' ? 'Horizontal' : 'Vertical'}</span>
                </button>
              </div>
            </div>

            {/* Interactive Spatial Minimap (Bottom-Right) */}
            {!inspectorOpen && layout.nodes.length > 1 && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="hidden md:block absolute bottom-4 right-4 z-20 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 backdrop-blur-sm p-1 shadow-lg"
              >
                <svg
                  width={MINIMAP_W}
                  height={MINIMAP_H}
                  onClick={handleMinimapClick}
                  className="cursor-pointer block"
                  aria-label="Tree minimap — click to pan"
                >
                  {/* Mini edges */}
                  {layout.edges.map((edge) => (
                    <line
                      key={edge.id}
                      x1={miniOffsetX + (edge.from.x + edge.from.width / 2) * miniScale}
                      y1={miniOffsetY + (edge.from.y + edge.from.height / 2) * miniScale}
                      x2={miniOffsetX + (edge.to.x + edge.to.width / 2) * miniScale}
                      y2={miniOffsetY + (edge.to.y + edge.to.height / 2) * miniScale}
                      stroke="var(--border-strong)"
                      strokeWidth="1"
                    />
                  ))}
                  {/* Mini nodes */}
                  {layout.nodes.map((p) => {
                    const fill =
                      p.node.state === 'approval'
                        ? '#f59e0b'
                        : p.node.state === 'working' || p.node.state === 'root'
                        ? 'var(--accent)'
                        : p.node.state === 'completed'
                        ? '#22c55e'
                        : 'var(--text-muted)';
                    return (
                      <rect
                        key={p.node.id}
                        x={miniOffsetX + p.x * miniScale}
                        y={miniOffsetY + p.y * miniScale}
                        width={Math.max(4, p.width * miniScale)}
                        height={Math.max(3, p.height * miniScale)}
                        rx="2"
                        fill={fill}
                        opacity={p.node.state === 'idle' ? 0.45 : 0.9}
                      />
                    );
                  })}
                  {/* Viewport bounding rectangle */}
                  <rect
                    x={miniOffsetX + (-camera.x / camera.zoom) * miniScale}
                    y={miniOffsetY + (-camera.y / camera.zoom) * miniScale}
                    width={(viewportSize.w / camera.zoom) * miniScale}
                    height={(viewportSize.h / camera.zoom) * miniScale}
                    fill="var(--accent)"
                    fillOpacity="0.08"
                    stroke="var(--accent)"
                    strokeWidth="1"
                    rx="2"
                  />
                </svg>
              </div>
            )}
          </div>
        ) : (
          /* MODE 2: HIERARCHICAL EXECUTION WATERFALL TIMELINE */
          <div className="flex-1 overflow-y-auto bg-[var(--bg-canvas)] p-5">
            <div className="max-w-6xl mx-auto rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] grid grid-cols-12 gap-3 text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                <div className="col-span-4">Agent Hierarchy</div>
                <div className="col-span-2">Phase / Model</div>
                <div className="col-span-5">Execution Span</div>
                <div className="col-span-1 text-right">Time</div>
              </div>
              {timelineRows.rows.length === 0 ? (
                <div className="p-8 text-center text-xs text-[var(--text-muted)]">
                  No agents match the current filter.
                </div>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {timelineRows.rows.map(({ node, depth }) => {
                    const isSelected = selectedNodeId === node.id;
                    const isWorking = node.state === 'working';
                    const isApproval = node.state === 'approval';
                    const leftPct = Math.min(
                      92,
                      Math.round(((node.startOffsetMs || 0) / timelineRows.totalHorizon) * 100)
                    );
                    const widthPct =
                      node.state === 'idle'
                        ? 0
                        : Math.max(
                            4,
                            Math.min(
                              100 - leftPct,
                              Math.round(((node.durationMs || 600) / timelineRows.totalHorizon) * 100)
                            )
                          );

                    const barColor = isApproval
                      ? '#f59e0b'
                      : isWorking
                      ? 'var(--accent)'
                      : node.state === 'completed'
                      ? '#22c55e'
                      : node.state === 'failed' || node.state === 'cancelled'
                      ? '#ef4444'
                      : 'var(--border-strong)';

                    return (
                      <div
                        key={node.id}
                        onClick={() => {
                          setSelectedNodeId(node.id);
                          setFetchedDetail(null);
                          setInspectorOpen(true);
                        }}
                        className={`px-4 py-2.5 grid grid-cols-12 items-center gap-3 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[var(--bg-elevated)]'
                            : 'hover:bg-[var(--bg-hover)]/60'
                        }`}
                      >
                        <div
                          className="col-span-4 flex items-center gap-2 min-w-0"
                          style={{ paddingLeft: `${Math.max(0, depth - 1) * 18}px` }}
                        >
                          <NodeGlyph state={node.state} phase={node.phase} />
                          <div className="min-w-0">
                            <div className="text-xs font-mono font-medium text-[var(--text-primary)] truncate">
                              {node.name}
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)] truncate">
                              {node.detail || node.subtitle}
                            </div>
                          </div>
                        </div>

                        <div className="col-span-2 min-w-0">
                          <div className="text-[11px] font-mono text-[var(--text-primary)] truncate">
                            {node.phase}
                          </div>
                          <div className="text-[10px] font-mono text-[var(--text-muted)] truncate">
                            {node.model}
                          </div>
                        </div>

                        <div className="col-span-5 flex items-center gap-2">
                          {isApproval ? (
                            <div
                              className="flex items-center gap-1.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => handleApprove(node, true)}
                                className="px-2.5 py-1 text-[11px] font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)]"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => handleApprove(node, false)}
                                className="px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-red-400"
                              >
                                Deny
                              </button>
                            </div>
                          ) : node.state === 'idle' ? (
                            <span className="text-[11px] font-mono text-[var(--text-muted)]">
                              standby
                            </span>
                          ) : (
                            <div className="relative h-2.5 flex-1 rounded-full bg-[var(--bg-canvas)] overflow-hidden">
                              <div
                                className="absolute top-0 bottom-0 rounded-full transition-all duration-300"
                                style={{
                                  left: `${leftPct}%`,
                                  width: `${widthPct}%`,
                                  backgroundColor: barColor,
                                  opacity: isWorking ? 0.95 : 0.8,
                                }}
                              />
                            </div>
                          )}
                        </div>

                        <div className="col-span-1 text-right text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                          {node.durationMs ? `${(node.durationMs / 1000).toFixed(1)}s` : '—'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        <NodeInspector
          open={inspectorOpen}
          onClose={() => setInspectorOpen(false)}
          selectedNode={selectedNode}
          selectedNodeMetrics={selectedNodeMetrics}
          selectedNodeEvents={selectedNodeEvents}
          getNodeLatencySignal={getNodeLatencySignal}
          inspectorTab={inspectorTab}
          setInspectorTab={setInspectorTab}
          viewMode={viewMode}
          isConnected={isConnected}
          fetchedDetail={fetchedDetail}
          loadingDetail={loadingDetail}
          spawnPrompt={spawnPrompt}
          setSpawnPrompt={setSpawnPrompt}
          spawnParentId={quickSpawnParentId}
          setSpawnParentId={setQuickSpawnParentId}
          spawnApiKey={quickSpawnApiKey}
          setSpawnApiKey={setQuickSpawnApiKey}
          virtualKeys={virtualKeys}
          subagentTree={subagentTree}
          spawning={spawning}
          spawnNotice={spawnNotice}
          focusNode={focusNode}
          onPingGateway={onPingGateway}
          onLaunchChat={onLaunchChat}
          handleApprove={handleApprove}
          handleCancel={handleCancel}
          handleFetchDetail={handleFetchDetail}
          handleDeleteRun={handleDeleteRun}
          handleSpawnSubagent={handleSpawnSubagent}
        />
      </div>
    </div>
  );
};
