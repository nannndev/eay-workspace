import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  ArrowDownUp,
  ArrowLeftRight,
  Bot,
  Brain,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cpu,
  Crosshair,
  FoldVertical,
  GanttChart,
  GitBranch,
  Maximize2,
  MessageSquarePlus,
  Minus,
  Pause,
  PauseCircle,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Square,
  Terminal,
  Trash2,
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
  GatewaySubagentRun,
  GatewayTeam,
  GatewayUsageRow,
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
  onRefresh: () => Promise<void>;
  onLaunchChat: (model: string, teamId?: string | null) => void;
}

type NodeState = 'root' | 'working' | 'approval' | 'completed' | 'failed' | 'cancelled' | 'idle';
type LayoutOrientation = 'vertical' | 'horizontal';
type TreeViewMode = 'graph' | 'timeline';

interface UnifiedTreeNode {
  id: string;
  name: string;
  subtitle: string;
  model: string;
  state: NodeState;
  phase: string;
  detail?: string;
  prompt?: string;
  output?: string;
  error?: string;
  durationMs?: number;
  startOffsetMs?: number;
  approval?: GatewayApproval;
  agentConfig?: GatewayAgent;
  teamId?: string | null;
  runId?: string;
  isSimulated?: boolean;
  children: UnifiedTreeNode[];
}

interface PositionedNode {
  node: UnifiedTreeNode;
  x: number;
  y: number;
  width: number;
  height: number;
  parentId: string | null;
  depth: number;
}

interface PositionedEdge {
  id: string;
  from: PositionedNode;
  to: PositionedNode;
  state: NodeState;
  phase: string;
}

const NODE_W = 256;
const NODE_H = 114;
const ROOT_W = 272;
const ROOT_H = 88;
const GAP_X = 44;
const GAP_Y = 84;
const H_GAP_X = 104;
const H_GAP_Y = 28;

const WORKING_PHASES = new Set([
  'queued',
  'preparing',
  'routing',
  'waiting_upstream',
  'thinking',
  'calling_tool',
  'generating',
  'failover',
  'running',
]);

function classifyPhase(phase?: string): NodeState {
  if (!phase) return 'idle';
  if (phase === 'awaiting_approval') return 'approval';
  if (phase === 'completed' || phase === 'done' || phase === 'success') return 'completed';
  if (phase === 'failed' || phase === 'error') return 'failed';
  if (phase === 'cancelled' || phase === 'denied') return 'cancelled';
  if (WORKING_PHASES.has(phase)) return 'working';
  return 'idle';
}

function buildDemoTree(step: number, approved: boolean | null): {
  working: UnifiedTreeNode[];
  idle: UnifiedTreeNode[];
} {
  const leadPhase =
    step < 1
      ? 'routing'
      : step < 4
      ? 'thinking'
      : step === 4 && approved === null
      ? 'waiting_upstream'
      : step < 6
      ? 'generating'
      : 'completed';

  const researcherPhase =
    step < 1 ? 'queued' : step < 3 ? 'thinking' : step < 4 ? 'generating' : 'completed';

  const coderPhase =
    step < 2
      ? 'queued'
      : step === 2
      ? 'thinking'
      : step === 3
      ? 'calling_tool'
      : step === 4 && approved === null
      ? 'awaiting_approval'
      : approved === false
      ? 'cancelled'
      : step < 6
      ? 'generating'
      : 'completed';

  const testerPhase = step < 3 ? 'queued' : step < 5 ? 'calling_tool' : 'completed';
  const reviewerPhase = step < 2 ? 'queued' : step < 5 ? 'thinking' : 'completed';

  const mockApproval: GatewayApproval | undefined =
    coderPhase === 'awaiting_approval'
      ? {
          id: 'sim_apr_01',
          run_id: 'sim_coder',
          agent: 'frontend-coder',
          tool: 'mcp__filesystem__write_file',
          arguments: {
            path: 'src/components/AgentTreeCanvas.tsx',
            operation: 'write_spatial_graph',
          },
        }
      : undefined;

  const working: UnifiedTreeNode[] = [
    {
      id: 'sim_lead',
      name: 'lead-architect',
      subtitle: 'Team Lead · tm_product',
      model: 'cc/claude-sonnet-5-5',
      state: classifyPhase(leadPhase),
      phase: leadPhase,
      detail:
        leadPhase === 'completed'
          ? 'Merged 3 specialist outputs'
          : 'Delegating parallel tasks via eay_delegate',
      prompt:
        'Design the spatial agent graph, implement interactive pan/zoom Bezier edges, and audit safety boundaries.',
      output:
        leadPhase === 'completed'
          ? 'All specialist branches succeeded. Graph layout, animated SVG flow packets, minimap, and timeline waterfall are ready.'
          : 'Coordinating active workers over shared eay_say team thread...',
      startOffsetMs: 0,
      durationMs: 1400 + step * 920,
      isSimulated: true,
      children: [
        {
          id: 'sim_researcher',
          name: 'researcher',
          subtitle: 'Deep Research',
          model: 'cx/gpt-5.5',
          state: classifyPhase(researcherPhase),
          phase: researcherPhase,
          detail:
            researcherPhase === 'thinking'
              ? 'Evaluating Bezier layout geometry'
              : researcherPhase === 'completed'
              ? 'Delivered layout brief'
              : 'Synthesizing trade-offs',
          prompt:
            'Compare vertical tidy-tree vs left-to-right pipeline spacing for 3-level subagent graphs.',
          output:
            researcherPhase === 'completed'
              ? 'Deterministic subtree span calculation guarantees balanced nodes without physics jitter.'
              : undefined,
          startOffsetMs: 360,
          durationMs: 900 + Math.min(step, 4) * 680,
          isSimulated: true,
          children: [],
        },
        {
          id: 'sim_coder',
          name: 'frontend-coder',
          subtitle: 'Vibe Coding',
          model: 'auto/coding',
          state: classifyPhase(coderPhase),
          phase: coderPhase,
          detail:
            coderPhase === 'calling_tool'
              ? 'read_file · AgentTreeCanvas.tsx'
              : coderPhase === 'awaiting_approval'
              ? 'Approval required: write_file'
              : coderPhase === 'completed'
              ? 'Updated spatial graph (+420)'
              : coderPhase === 'cancelled'
              ? 'Write denied by operator'
              : 'Generating SVG splines',
          prompt: 'Build interactive pan/zoom spatial tree with SVG animateMotion flow packets.',
          output:
            coderPhase === 'completed'
              ? 'Rendered interactive Bezier graph with minimap, lineage highlighting, and live node inspector.'
              : undefined,
          startOffsetMs: 620,
          durationMs: 1100 + Math.min(step, 6) * 740,
          approval: mockApproval,
          isSimulated: true,
          children: [
            {
              id: 'sim_tester',
              name: 'typecheck-worker',
              subtitle: 'Depth-2 Subagent',
              model: 'ds/deepseek-chat',
              state: classifyPhase(testerPhase),
              phase: testerPhase,
              detail:
                testerPhase === 'calling_tool'
                  ? 'Running tsc --noEmit'
                  : testerPhase === 'completed'
                  ? '0 type errors · passed'
                  : 'Queued behind coder',
              prompt: 'Verify strict TypeScript types across graph layout math.',
              output:
                testerPhase === 'completed'
                  ? 'TypeScript build verified with zero errors.'
                  : undefined,
              startOffsetMs: 1850,
              durationMs: 620 + Math.min(step, 5) * 410,
              isSimulated: true,
              children: [],
            },
          ],
        },
        {
          id: 'sim_reviewer',
          name: 'reviewer',
          subtitle: 'Read-Only Auditor',
          model: 'cc/auto',
          state: classifyPhase(reviewerPhase),
          phase: reviewerPhase,
          detail:
            reviewerPhase === 'thinking'
              ? 'Auditing tool_policy boundaries'
              : reviewerPhase === 'completed'
              ? 'Approved · 0 issues'
              : 'Waiting for diff',
          prompt: 'Verify read_only policy enforcement and approval gate semantics.',
          output:
            reviewerPhase === 'completed'
              ? 'Confirmed approval timeouts and parent-to-child cancellation propagation.'
              : undefined,
          startOffsetMs: 900,
          durationMs: 780 + Math.min(step, 5) * 530,
          isSimulated: true,
          children: [],
        },
      ],
    },
  ];

  const idle: UnifiedTreeNode[] = [
    {
      id: 'sim_idle_docs',
      name: 'docs-writer',
      subtitle: 'Standby · Writing',
      model: 'auto',
      state: 'idle',
      phase: 'idle',
      detail: 'Ready · skills: editorial',
      agentConfig: {
        name: 'docs-writer',
        description: 'Drafts crisp engineering RFCs, changelogs, and user documentation.',
        model: 'auto',
        skills: ['editorial', 'markdown'],
        tool_policy: { mode: 'read_only', approval: 'auto', max_subagents: 0 },
      },
      isSimulated: true,
      children: [],
    },
    {
      id: 'sim_idle_analyst',
      name: 'data-analyst',
      subtitle: 'Standby · Research',
      model: 'gm/gemini-2.5-pro',
      state: 'idle',
      phase: 'idle',
      detail: 'Ready · mcp: sqlite',
      agentConfig: {
        name: 'data-analyst',
        description: 'Audits gateway token usage, provider latencies, and cost trends.',
        model: 'gm/gemini-2.5-pro',
        mcp: ['sqlite'],
        tool_policy: { mode: 'read_only', approval: 'auto', max_subagents: 2 },
      },
      isSimulated: true,
      children: [],
    },
  ];

  return { working, idle };
}

/**
 * Deterministic tidy-tree layout engine supporting both Vertical (top-down)
 * and Horizontal (left-to-right) spatial topologies with zero overlap.
 */
function computeTidyLayout(
  root: UnifiedTreeNode,
  collapsedIds: Set<string>,
  orientation: LayoutOrientation
): {
  nodes: PositionedNode[];
  edges: PositionedEdge[];
  bounds: { width: number; height: number };
} {
  const getSize = (n: UnifiedTreeNode) =>
    n.state === 'root' ? { w: ROOT_W, h: ROOT_H } : { w: NODE_W, h: NODE_H };

  const visibleChildren = (n: UnifiedTreeNode) =>
    collapsedIds.has(n.id) ? [] : n.children;

  const spanMap = new Map<string, number>();

  const measure = (n: UnifiedTreeNode): number => {
    const kids = visibleChildren(n);
    const { w, h } = getSize(n);
    const ownSpan = orientation === 'vertical' ? w : h;
    const siblingGap = orientation === 'vertical' ? GAP_X : H_GAP_Y;

    if (kids.length === 0) {
      spanMap.set(n.id, ownSpan);
      return ownSpan;
    }

    const totalKids =
      kids.reduce((acc, k) => acc + measure(k), 0) + siblingGap * (kids.length - 1);
    const span = Math.max(ownSpan, totalKids);
    spanMap.set(n.id, span);
    return span;
  };

  measure(root);

  const nodes: PositionedNode[] = [];
  const nodeById = new Map<string, PositionedNode>();
  const edges: PositionedEdge[] = [];
  const PAD = 64;

  const place = (
    n: UnifiedTreeNode,
    parentId: string | null,
    depth: number,
    depthOffset: number,
    spanStart: number
  ) => {
    const { w, h } = getSize(n);
    const mySpan = spanMap.get(n.id) || (orientation === 'vertical' ? w : h);

    const x =
      orientation === 'vertical'
        ? PAD + spanStart + (mySpan - w) / 2
        : PAD + depthOffset;
    const y =
      orientation === 'vertical'
        ? PAD + depthOffset
        : PAD + spanStart + (mySpan - h) / 2;

    const positioned: PositionedNode = {
      node: n,
      x,
      y,
      width: w,
      height: h,
      parentId,
      depth,
    };
    nodes.push(positioned);
    nodeById.set(n.id, positioned);

    if (parentId) {
      const parentPos = nodeById.get(parentId);
      if (parentPos) {
        edges.push({
          id: `${parentId}->${n.id}`,
          from: parentPos,
          to: positioned,
          state: n.state,
          phase: n.phase,
        });
      }
    }

    const kids = visibleChildren(n);
    if (kids.length === 0) return;

    const siblingGap = orientation === 'vertical' ? GAP_X : H_GAP_Y;
    const depthStep = orientation === 'vertical' ? h + GAP_Y : w + H_GAP_X;
    const totalKidsSpan =
      kids.reduce((acc, k) => acc + (spanMap.get(k.id) || 0), 0) +
      siblingGap * (kids.length - 1);

    let cursor = spanStart + (mySpan - totalKidsSpan) / 2;
    for (const k of kids) {
      const kSpan = spanMap.get(k.id) || 0;
      place(k, n.id, depth + 1, depthOffset + depthStep, cursor);
      cursor += kSpan + siblingGap;
    }
  };

  place(root, null, 0, 0, 0);

  let maxX = 0;
  let maxY = 0;
  for (const p of nodes) {
    maxX = Math.max(maxX, p.x + p.width);
    maxY = Math.max(maxY, p.y + p.height);
  }

  return {
    nodes,
    edges,
    bounds: { width: maxX + PAD, height: maxY + PAD },
  };
}

function buildCubicBezierGeometry(
  from: PositionedNode,
  to: PositionedNode,
  orientation: LayoutOrientation
): { d: string; midX: number; midY: number } {
  if (orientation === 'vertical') {
    const x1 = from.x + from.width / 2;
    const y1 = from.y + from.height;
    const x2 = to.x + to.width / 2;
    const y2 = to.y;
    const dy = (y2 - y1) * 0.55;
    return {
      d: `M ${x1} ${y1} C ${x1} ${y1 + dy}, ${x2} ${y2 - dy}, ${x2} ${y2}`,
      midX: (x1 + x2) / 2,
      midY: (y1 + y2) / 2,
    };
  } else {
    const x1 = from.x + from.width;
    const y1 = from.y + from.height / 2;
    const x2 = to.x;
    const y2 = to.y + to.height / 2;
    const dx = (x2 - x1) * 0.55;
    return {
      d: `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`,
      midX: (x1 + x2) / 2,
      midY: (y1 + y2) / 2,
    };
  }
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
  const [spawnPrompt, setSpawnPrompt] = useState('');
  const [spawning, setSpawning] = useState(false);
  const [spawnNotice, setSpawnNotice] = useState('');
  const [fetchedDetail, setFetchedDetail] = useState<GatewaySubagentRun | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Track viewport size for crisp minimap rectangle & fit-to-view
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setViewportSize({
          w: entry.contentRect.width,
          h: entry.contentRect.height,
        });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [viewMode]);

  useEffect(() => {
    if (isConnected && (subagentTree.length > 0 || agents.length > 0)) {
      setSimulationActive(false);
    }
  }, [isConnected, subagentTree.length, agents.length]);

  useEffect(() => {
    if (!simulationActive || !simPlaying) return;
    if (simStep === 4 && simApproved === null) return;
    if (simStep >= 6) return;
    const timer = window.setTimeout(() => {
      setSimStep((s) => Math.min(6, s + 1));
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [simulationActive, simPlaying, simStep, simApproved]);

  // Build real backend tree
  const liveData = useMemo(() => {
    const activeAgentNames = new Set<string>();
    const approvalByRun = new Map<string, GatewayApproval>();
    for (const apr of approvals) {
      if (apr.run_id) approvalByRun.set(apr.run_id, apr);
    }

    const latestEventByRun = new Map<string, GatewayEvent>();
    for (const ev of events) {
      if (ev.run_id && !latestEventByRun.has(ev.run_id)) {
        latestEventByRun.set(ev.run_id, ev);
      }
    }

    const earliestTs = subagentTree.reduce((min, r) => {
      if (r.created_at && r.created_at < min) return r.created_at;
      return min;
    }, Infinity);

    const mapRun = (run: GatewaySubagentRun): UnifiedTreeNode => {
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
        model: run.model || 'auto',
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
        durationMs: run.duration_ms,
        startOffsetMs,
        approval: apr,
        children: (run.children || []).map(mapRun),
      };
    };

    const working = subagentTree.map(mapRun);
    const idle: UnifiedTreeNode[] = [];
    const assigned = new Set<string>();

    for (const tm of teams) {
      const members: UnifiedTreeNode[] = tm.members
        .filter((m) => !activeAgentNames.has(m))
        .map((m) => {
          assigned.add(m);
          const ag = agents.find((a) => a.name === m);
          return {
            id: `idle_${tm.id}_${m}`,
            name: m,
            subtitle: m === tm.lead ? 'Lead · Standby' : 'Member · Standby',
            model: ag?.model || 'auto',
            state: 'idle',
            phase: 'idle',
            detail: ag?.description || 'Ready for delegation',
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
      idle.push({
        id: `idle_${ag.name}`,
        name: ag.name,
        subtitle: 'Standby Agent',
        model: ag.model || 'auto',
        state: 'idle',
        phase: 'idle',
        detail: ag.description || `tools: ${ag.tool_policy?.mode || 'all'}`,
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
    return {
      id: 'gateway_root',
      name: 'eay-gateway',
      subtitle: simulationActive
        ? 'Orchestrator · Preview'
        : isConnected
        ? 'Orchestrator · Live'
        : 'Orchestrator · Offline',
      model: 'max 8 workers · depth 3',
      state: 'root',
      phase: children.some((c) => c.state === 'working' || c.state === 'approval')
        ? 'routing'
        : 'standby',
      detail: `${activeBranches.working.length} active tree · ${activeBranches.idle.length} standby`,
      children,
    };
  }, [activeBranches, filter, simulationActive, isConnected]);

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

  // Fit-to-view helper
  const fitToView = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const vw = el.clientWidth;
    const vh = el.clientHeight;
    if (vw === 0 || vh === 0) return;

    const scaleX = (vw - 64) / Math.max(1, layout.bounds.width);
    const scaleY = (vh - 64) / Math.max(1, layout.bounds.height);
    const zoom = Math.max(0.42, Math.min(1.06, Math.min(scaleX, scaleY)));
    const x = (vw - layout.bounds.width * zoom) / 2;
    const y = Math.max(20, (vh - layout.bounds.height * zoom) / 2);
    setCamera({ x, y, zoom });
  }, [layout.bounds.width, layout.bounds.height]);

  const focusNode = useCallback(
    (nodeId: string) => {
      const el = viewportRef.current;
      const pos = layout.nodes.find((p) => p.node.id === nodeId);
      if (!el || !pos) return;
      const vw = el.clientWidth;
      const vh = el.clientHeight;
      const targetZoom = Math.max(0.85, Math.min(1.1, camera.zoom));
      const cx = pos.x + pos.width / 2;
      const cy = pos.y + pos.height / 2;
      const rightOffset = inspectorOpen ? 160 : 0;
      setCamera({
        zoom: targetZoom,
        x: (vw - rightOffset) / 2 - cx * targetZoom,
        y: vh / 2 - cy * targetZoom,
      });
    },
    [layout.nodes, camera.zoom, inspectorOpen]
  );

  useEffect(() => {
    if (viewMode !== 'graph') return;
    const id = window.requestAnimationFrame(fitToView);
    return () => window.cancelAnimationFrame(id);
  }, [fitToView, orientation, filter, simulationActive, viewMode]);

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
    (node: UnifiedTreeNode) => {
      if (node.state === 'root') {
        return {
          latestMs: liveGatewayLatencyMs,
          samples: gatewayPingSamples,
          latestTs: lastHeartbeatTs || 0,
          scale: 'gateway' as const,
          status: gatewayStatus,
        };
      }

      if (node.isSimulated) {
        const ms = node.durationMs ?? (node.state === 'working' ? 1150 : null);
        return {
          latestMs: ms,
          samples: ms ? [Math.round(ms * 0.78), Math.round(ms * 0.92), ms] : [],
          latestTs: simStep,
          scale: 'agent' as const,
          status:
            node.state === 'failed'
              ? ('offline' as const)
              : ms !== null
              ? ('ok' as const)
              : ('standby' as const),
        };
      }

      const nameKey = (node.agentConfig?.name || node.name)
        .trim()
        .replace(/^agent[/:]/i, '')
        .toLowerCase();

      const matchedEvDurations = events
        .filter(
          (ev) =>
            typeof ev.meta?.duration_ms === 'number' &&
            ev.meta.duration_ms > 0 &&
            ((node.runId && ev.run_id === node.runId) ||
              (ev.agent && ev.agent.replace(/^agent[/:]/i, '').toLowerCase() === nameKey))
        )
        .slice(0, 10)
        .reverse();

      const evMs = matchedEvDurations.map((ev) => ev.meta!.duration_ms as number);
      const usageMs = usageLogs
        .filter(
          (u) =>
            u.agent &&
            u.agent.replace(/^agent[/:]/i, '').toLowerCase() === nameKey &&
            typeof u.duration_ms === 'number' &&
            u.duration_ms > 0
        )
        .slice(-10)
        .map((u) => u.duration_ms);

      const samples = [...usageMs, ...evMs];
      if (typeof node.durationMs === 'number' && node.durationMs > 0) {
        samples.push(node.durationMs);
      }

      const latestMs =
        evMs.length > 0
          ? evMs[evMs.length - 1]
          : typeof node.durationMs === 'number' && node.durationMs > 0
          ? node.durationMs
          : usageMs.length > 0
          ? usageMs[usageMs.length - 1]
          : null;

      const latestTs =
        matchedEvDurations.length > 0
          ? matchedEvDurations[matchedEvDurations.length - 1].ts || lastHeartbeatTs || 0
          : lastHeartbeatTs || 0;

      return {
        latestMs,
        samples: samples.slice(-12),
        latestTs,
        scale: 'agent' as const,
        status:
          node.state === 'failed'
            ? ('offline' as const)
            : latestMs !== null
            ? ('ok' as const)
            : ('standby' as const),
      };
    },
    [
      liveGatewayLatencyMs,
      gatewayPingSamples,
      lastHeartbeatTs,
      gatewayStatus,
      simStep,
      events,
      usageLogs,
    ]
  );

  const selectedNodeEvents = useMemo(() => {
    if (!selectedNode) return [];
    if (selectedNode.isSimulated) {
      const steps: Array<{ phase: string; detail: string; ms: number }> = [
        { phase: 'queued', detail: `Scheduled under ${selectedNode.model}`, ms: 40 },
        { phase: 'routing', detail: `Resolved upstream route · ${selectedNode.model}`, ms: 120 },
      ];
      if (selectedNode.phase !== 'idle' && selectedNode.phase !== 'queued') {
        steps.push({
          phase: selectedNode.phase,
          detail: selectedNode.detail || 'Executing task',
          ms: selectedNode.durationMs || 840,
        });
      }
      return steps;
    }

    return events
      .filter(
        (ev) =>
          (selectedNode.runId && ev.run_id === selectedNode.runId) ||
          (ev.agent && ev.agent.toLowerCase() === selectedNode.name.toLowerCase())
      )
      .slice(0, 20)
      .map((ev) => ({
        phase: ev.phase,
        detail:
          [ev.provider, ev.model, ev.meta?.tool, ev.meta?.file, ev.message]
            .filter(Boolean)
            .join(' · ') || 'Event recorded',
        ms: ev.meta?.duration_ms || 0,
      }));
  }, [selectedNode, events]);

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
      await spawnSubagent(config, {
        role: targetRole,
        model: targetModel,
        prompt: spawnPrompt.trim(),
        mcp: selectedNode?.agentConfig?.mcp,
        skills: selectedNode?.agentConfig?.skills,
      });
      setSpawnPrompt('');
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
    if (!isDragging || !dragOriginRef.current) return;
    const dx = e.clientX - dragOriginRef.current.x;
    const dy = e.clientY - dragOriginRef.current.y;
    setCamera((prev) => ({
      ...prev,
      x: dragOriginRef.current!.camX + dx,
      y: dragOriginRef.current!.camY + dy,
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
                    <select
                      value={quickSpawnModel}
                      onChange={(e) => setQuickSpawnModel(e.target.value)}
                      className="px-2 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                    >
                      <option value="auto">auto</option>
                      <option value="auto/coding">auto/coding</option>
                      <option value="auto/reasoning">auto/reasoning</option>
                      {agents.map((ag) => (
                        <option key={ag.name} value={`agent/${ag.name}`}>
                          agent/{ag.name}
                        </option>
                      ))}
                    </select>
                  </div>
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
              className="absolute top-3 left-4 z-20 flex flex-wrap items-center gap-3 px-3 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/92 backdrop-blur-sm text-[11px] font-mono tabular-nums text-[var(--text-secondary)]"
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
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />
                <span>{counts.working} active</span>
              </span>
              {counts.approval > 0 && (
                <span className="inline-flex items-center gap-1.5 text-amber-400">
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                  <span>{counts.approval} approval</span>
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 text-emerald-400">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span>{counts.completed} done</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
                <span className="w-2 h-2 rounded-full bg-[var(--border-strong)]" />
                <span>{counts.idle} standby</span>
              </span>
            </div>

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

                      <div className="h-full p-3 flex flex-col justify-between overflow-hidden">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <NodeGlyph state={node.state} phase={node.phase} />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold font-mono text-[var(--text-primary)] truncate">
                                {node.name}
                              </div>
                              <div className="text-[11px] text-[var(--text-muted)] truncate">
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
                            className="flex items-center gap-1.5 pt-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => handleApprove(node, true)}
                              className="flex-1 inline-flex items-center justify-center gap-1 py-1 text-[11px] font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90"
                            >
                              <Check className="w-3 h-3" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleApprove(node, false)}
                              className="flex-1 inline-flex items-center justify-center gap-1 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-red-400"
                            >
                              <X className="w-3 h-3" />
                              <span>Deny</span>
                            </button>
                          </div>
                        ) : (
                          <div className="text-[11px] text-[var(--text-secondary)] truncate">
                            {node.detail || node.model}
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-[var(--text-muted)] tabular-nums pt-1 border-t border-[var(--border-subtle)]/70">
                          <span className="truncate">{node.model}</span>
                          <span className="shrink-0">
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
                <span className="px-2 text-[11px] font-mono tabular-nums text-[var(--text-secondary)]">
                  {Math.round(camera.zoom * 100)}%
                </span>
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

        {/* Slide-Over Floating Node Inspector Drawer */}
        <AnimatePresence>
          {inspectorOpen && selectedNode && (
            <motion.aside
              initial={{ x: 360, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 360, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 360, damping: 32 }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="absolute top-3 right-3 bottom-3 w-[360px] max-w-[calc(100%-24px)] z-30 rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)]/96 backdrop-blur-md flex flex-col overflow-hidden shadow-2xl"
            >
              {/* Inspector Header */}
              <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <NodeGlyph state={selectedNode.state} phase={selectedNode.phase} />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold font-mono text-[var(--text-primary)] truncate">
                      {selectedNode.name}
                    </div>
                    <div className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                      {selectedNode.phase} · {selectedNode.model}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {viewMode === 'graph' && (
                    <button
                      type="button"
                      onClick={() => focusNode(selectedNode.id)}
                      title="Center on node"
                      className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setInspectorOpen(false)}
                    aria-label="Close inspector"
                    className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Inspector Tabs: Overview vs Live Trace */}
              <div className="px-4 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-center gap-1">
                {(
                  [
                    { id: 'overview', label: 'Overview' },
                    { id: 'trace', label: `Trace (${selectedNodeEvents.length})` },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setInspectorTab(t.id)}
                    className={`flex-1 py-1 text-xs font-medium rounded-[var(--radius-sm)] transition-colors ${
                      inspectorTab === t.id
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Inspector Body */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
                {inspectorTab === 'trace' ? (
                  <div className="space-y-2">
                    {selectedNodeEvents.length === 0 ? (
                      <div className="py-6 text-center text-[var(--text-muted)]">
                        No trace events recorded for this node yet.
                      </div>
                    ) : (
                      selectedNodeEvents.map((ev, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-1 font-mono"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)] font-medium">
                              <Activity className="w-3 h-3 text-[var(--accent)]" />
                              <span>{ev.phase}</span>
                            </span>
                            {ev.ms > 0 && (
                              <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
                                {ev.ms}ms
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] break-words">
                            {ev.detail}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                ) : (
                  <>
                    {/* Live Node Latency Heartbeat Oscilloscope */}
                    {(() => {
                      const sig = getNodeLatencySignal(selectedNode);
                      return (
                        <LatencyHeartbeat
                          variant="panel"
                          scale={sig.scale}
                          label={
                            selectedNode.state === 'root'
                              ? 'Gateway Heartbeat'
                              : 'Node Latency Heartbeat'
                          }
                          latencyMs={sig.latestMs}
                          samples={sig.samples}
                          status={sig.status}
                          pulseTimestamp={sig.latestTs}
                          onPing={selectedNode.state === 'root' ? onPingGateway : undefined}
                        />
                      );
                    })()}

                    {/* Elapsed + Historical Agent Metrics */}
                    {selectedNode.durationMs !== undefined && selectedNode.state !== 'idle' && (
                      <div className="flex items-center justify-between text-[var(--text-muted)] font-mono tabular-nums">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" />
                          <span>Run Elapsed</span>
                        </span>
                        <span className="text-[var(--text-primary)]">
                          {(selectedNode.durationMs / 1000).toFixed(2)}s
                        </span>
                      </div>
                    )}

                    {selectedNodeMetrics && (
                      <div className="grid grid-cols-3 gap-2 p-2.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono tabular-nums">
                        <div>
                          <div className="text-[10px] text-[var(--text-muted)]">Success</div>
                          <div className="text-xs font-semibold text-emerald-400">
                            {selectedNodeMetrics.successRate !== null
                              ? `${selectedNodeMetrics.successRate.toFixed(0)}%`
                              : '—'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[var(--text-muted)]">Avg Lat</div>
                          <div className="text-xs font-semibold text-[var(--text-primary)]">
                            {selectedNodeMetrics.avgLatencyMs
                              ? selectedNodeMetrics.avgLatencyMs >= 1000
                                ? `${(selectedNodeMetrics.avgLatencyMs / 1000).toFixed(1)}s`
                                : `${Math.round(selectedNodeMetrics.avgLatencyMs)}ms`
                              : '—'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[var(--text-muted)]">Tokens</div>
                          <div className="text-xs font-semibold text-[var(--text-primary)]">
                            {selectedNodeMetrics.totalTokens >= 1000
                              ? `${(selectedNodeMetrics.totalTokens / 1000).toFixed(1)}K`
                              : selectedNodeMetrics.totalTokens}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Pending Tool Approval Box */}
                    {selectedNode.approval && (
                      <div className="p-3 rounded-[var(--radius-sm)] border border-amber-500/45 bg-[var(--bg-canvas)] space-y-2.5">
                        <div className="font-semibold text-amber-400">
                          Tool Call Awaiting Approval
                        </div>
                        <div className="font-mono text-[var(--text-primary)]">
                          {selectedNode.approval.tool}
                        </div>
                        <pre className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--bg-code)] border border-[var(--border-subtle)] text-[11px] font-mono text-[var(--text-secondary)] overflow-x-auto m-0">
                          {typeof selectedNode.approval.arguments === 'string'
                            ? selectedNode.approval.arguments
                            : JSON.stringify(selectedNode.approval.arguments, null, 2)}
                        </pre>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleApprove(selectedNode, true)}
                            className="flex-1 py-1.5 font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)]"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleApprove(selectedNode, false)}
                            className="flex-1 py-1.5 font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-red-400"
                          >
                            Deny
                          </button>
                        </div>
                      </div>
                    )}

                    {(fetchedDetail?.id === selectedNode.runId
                      ? fetchedDetail?.prompt || selectedNode.prompt
                      : selectedNode.prompt) && (
                      <div className="space-y-1">
                        <div className="text-[11px] font-medium text-[var(--text-muted)]">
                          Prompt
                        </div>
                        <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-secondary)] leading-relaxed">
                          {fetchedDetail?.id === selectedNode.runId
                            ? fetchedDetail?.prompt || selectedNode.prompt
                            : selectedNode.prompt}
                        </div>
                      </div>
                    )}

                    {(fetchedDetail?.id === selectedNode.runId
                      ? fetchedDetail?.output || selectedNode.output
                      : selectedNode.output) && (
                      <div className="space-y-1">
                        <div className="text-[11px] font-medium text-[var(--text-muted)]">
                          Output
                        </div>
                        <pre className="p-3 rounded-[var(--radius-sm)] bg-[var(--bg-code)] border border-[var(--border-subtle)] font-mono text-[11px] text-[var(--text-primary)] whitespace-pre-wrap max-h-44 overflow-y-auto m-0">
                          {fetchedDetail?.id === selectedNode.runId
                            ? fetchedDetail?.output || selectedNode.output
                            : selectedNode.output}
                        </pre>
                      </div>
                    )}

                    {(fetchedDetail?.id === selectedNode.runId
                      ? fetchedDetail?.error || selectedNode.error
                      : selectedNode.error) && (
                      <div className="space-y-1">
                        <div className="text-[11px] font-medium text-red-400">Error</div>
                        <pre className="p-3 rounded-[var(--radius-sm)] bg-red-500/10 border border-red-500/30 font-mono text-[11px] text-red-300 whitespace-pre-wrap m-0">
                          {fetchedDetail?.id === selectedNode.runId
                            ? fetchedDetail?.error || selectedNode.error
                            : selectedNode.error}
                        </pre>
                      </div>
                    )}

                    {selectedNode.agentConfig && (
                      <div className="space-y-2">
                        {selectedNode.agentConfig.description && (
                          <p className="text-[var(--text-secondary)] m-0 leading-relaxed">
                            {selectedNode.agentConfig.description}
                          </p>
                        )}
                        <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] font-mono text-[11px] text-[var(--text-muted)] space-y-1">
                          <div>
                            policy: {selectedNode.agentConfig.tool_policy?.mode || 'all'} ·{' '}
                            {selectedNode.agentConfig.tool_policy?.approval || 'auto'}
                          </div>
                          <div>
                            max_subagents: {selectedNode.agentConfig.tool_policy?.max_subagents ?? 0}
                          </div>
                          {selectedNode.agentConfig.skills?.length ? (
                            <div>skills: {selectedNode.agentConfig.skills.join(', ')}</div>
                          ) : null}
                          {selectedNode.agentConfig.mcp?.length ? (
                            <div>mcp: {selectedNode.agentConfig.mcp.join(', ')}</div>
                          ) : null}
                        </div>
                      </div>
                    )}

                    {/* Live run controls */}
                    {!selectedNode.isSimulated && selectedNode.runId && (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={!isConnected || loadingDetail}
                            onClick={() => handleFetchDetail(selectedNode)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
                          >
                            <RefreshCw
                              className={`w-3.5 h-3.5 ${loadingDetail ? 'animate-spin' : ''}`}
                            />
                            <span>{loadingDetail ? 'Fetching...' : 'Fetch Full Detail'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={!isConnected}
                            onClick={() => handleDeleteRun(selectedNode)}
                            title="Delete run from gateway history"
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-red-400 hover:border-red-500/40 disabled:opacity-40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                        {selectedNode.state === 'working' && (
                          <button
                            type="button"
                            onClick={() => handleCancel(selectedNode)}
                            className="w-full inline-flex items-center justify-center gap-1.5 py-2 font-medium rounded-[var(--radius-sm)] border border-red-500/40 text-red-300 hover:bg-red-500/15"
                          >
                            <Square className="w-3 h-3 fill-current" />
                            <span>Cancel Run &amp; Workers</span>
                          </button>
                        )}
                      </div>
                    )}

                    {/* Dispatch new background task */}
                    <form
                      onSubmit={(e) => handleSpawnSubagent(e)}
                      className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5"
                    >
                      <div className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                        <Terminal className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                        <span>Dispatch Task to {selectedNode.name}</span>
                      </div>
                      <textarea
                        value={spawnPrompt}
                        onChange={(e) => setSpawnPrompt(e.target.value)}
                        rows={2}
                        placeholder={
                          isConnected
                            ? `Assign a background task to ${selectedNode.name}...`
                            : 'Connect eay-gateway to spawn live subagents...'
                        }
                        className="w-full px-3 py-2 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
                      />
                      {spawnNotice && (
                        <div className="text-[11px] font-mono text-[var(--text-secondary)]">
                          {spawnNotice}
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          disabled={!isConnected || !spawnPrompt.trim() || spawning}
                          className="flex-1 py-1.5 font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40"
                        >
                          {spawning ? 'Dispatching...' : 'Spawn Worker'}
                        </button>
                        {selectedNode.state !== 'root' && (
                          <button
                            type="button"
                            onClick={() =>
                              onLaunchChat(
                                selectedNode.agentConfig
                                  ? `agent/${selectedNode.agentConfig.name}`
                                  : selectedNode.model,
                                selectedNode.teamId
                              )
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          >
                            <MessageSquarePlus className="w-3.5 h-3.5" />
                            <span>Chat</span>
                          </button>
                        )}
                      </div>
                    </form>
                  </>
                )}
              </div>
            </motion.aside>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
