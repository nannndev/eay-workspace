import { GatewayAgent, GatewayApproval } from '../../types/gateway';

// Pure tree model and layout math for AgentTreeCanvas (no React), so it can be unit-tested.

export type NodeState = 'root' | 'working' | 'approval' | 'completed' | 'failed' | 'cancelled' | 'idle';
export type LayoutOrientation = 'vertical' | 'horizontal';
export type TreeViewMode = 'graph' | 'timeline';

export interface UnifiedTreeNode {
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

export interface PositionedNode {
  node: UnifiedTreeNode;
  x: number;
  y: number;
  width: number;
  height: number;
  parentId: string | null;
  depth: number;
}

export interface PositionedEdge {
  id: string;
  from: PositionedNode;
  to: PositionedNode;
  state: NodeState;
  phase: string;
}

export const NODE_W = 268;
export const NODE_H = 124;
export const ROOT_W = 292;
export const ROOT_H = 116;
export const GAP_X = 44;
export const GAP_Y = 84;
export const H_GAP_X = 104;
export const H_GAP_Y = 28;

export const WORKING_PHASES = new Set([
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

export function classifyPhase(phase?: string): NodeState {
  if (!phase) return 'idle';
  if (phase === 'awaiting_approval') return 'approval';
  if (phase === 'completed' || phase === 'done' || phase === 'success') return 'completed';
  if (phase === 'failed' || phase === 'error') return 'failed';
  if (phase === 'cancelled' || phase === 'denied') return 'cancelled';
  if (WORKING_PHASES.has(phase)) return 'working';
  return 'idle';
}

export function buildDemoTree(step: number, approved: boolean | null): {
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
export function computeTidyLayout(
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

export function buildCubicBezierGeometry(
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
