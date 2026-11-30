import { ProjectTaskRecord } from '../../types/tasks';

export type TaskReadinessKind =
  | 'ready_to_work'
  | 'blocked'
  | 'in_progress'
  | 'in_review'
  | 'done'
  | 'cancelled';

export interface DagNodeLayout {
  task: ProjectTaskRecord;
  layer: number;
  row: number;
  x: number;
  y: number;
  width: number;
  height: number;
  readiness: TaskReadinessKind;
}

export interface DagEdgeLayout {
  id: string;
  fromId: string;
  toId: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  resolved: boolean;
}

export interface DagLayoutResult {
  nodes: DagNodeLayout[];
  edges: DagEdgeLayout[];
  layers: number[];
  width: number;
  height: number;
}

export interface DagReadinessSummary {
  readyToWork: number;
  blocked: number;
  inProgress: number;
  inReview: number;
  done: number;
  cancelled: number;
  totalEdges: number;
  unresolvedEdges: number;
}

export interface CriticalPathResult {
  nodeIds: Set<string>;
  edgeIds: Set<string>;
  length: number;
}

export const DAG_NODE_WIDTH = 248;
export const DAG_NODE_HEIGHT = 104;
export const DAG_COL_GAP = 96;
export const DAG_ROW_GAP = 26;
export const DAG_PAD = 48;

/**
 * Classifies a task into clear dependency-execution readiness buckets:
 * blocked vs ready-to-work vs in-progress / in-review / done / cancelled.
 */
export function classifyTaskReadiness(task: ProjectTaskRecord): TaskReadinessKind {
  if (task.status === 'done') return 'done';
  if (task.status === 'cancelled') return 'cancelled';
  if (task.active_run_id || task.status === 'in_progress') return 'in_progress';
  if (task.status === 'in_review') return 'in_review';
  if (task.is_blocked) return 'blocked';
  return 'ready_to_work';
}

/**
 * Deterministic left-to-right topological layering for project tasks.
 * Gracefully breaks any unexpected cycle using visited-depth guards so rendering never hangs.
 */
export function computeDagLayout(tasks: ProjectTaskRecord[]): DagLayoutResult {
  if (tasks.length === 0) {
    return { nodes: [], edges: [], layers: [], width: 640, height: 320 };
  }

  const byId = new Map<string, ProjectTaskRecord>(tasks.map((t) => [t.id, t]));
  const layerCache = new Map<string, number>();

  const computeLayer = (id: string, stack: Set<string>): number => {
    if (layerCache.has(id)) return layerCache.get(id)!;
    if (stack.has(id)) return 0; // cycle safety guard
    stack.add(id);
    const task = byId.get(id);
    let maxParent = -1;
    if (task) {
      for (const blockerId of task.blocked_by) {
        if (byId.has(blockerId)) {
          maxParent = Math.max(maxParent, computeLayer(blockerId, stack));
        }
      }
    }
    stack.delete(id);
    const layer = maxParent + 1;
    layerCache.set(id, layer);
    return layer;
  };

  for (const t of tasks) {
    computeLayer(t.id, new Set());
  }

  const columns = new Map<number, ProjectTaskRecord[]>();
  for (const t of tasks) {
    const l = layerCache.get(t.id) ?? 0;
    const arr = columns.get(l) || [];
    arr.push(t);
    columns.set(l, arr);
  }

  const sortedLayers = Array.from(columns.keys()).sort((a, b) => a - b);
  const nodes: DagNodeLayout[] = [];
  const posById = new Map<string, DagNodeLayout>();
  let maxRows = 1;

  for (const layer of sortedLayers) {
    const list = (columns.get(layer) || []).sort((a, b) => a.seq_num - b.seq_num);
    maxRows = Math.max(maxRows, list.length);
  }

  const totalContentHeight =
    maxRows * DAG_NODE_HEIGHT + Math.max(0, maxRows - 1) * DAG_ROW_GAP;

  for (const layer of sortedLayers) {
    const list = (columns.get(layer) || []).sort((a, b) => a.seq_num - b.seq_num);
    const colHeight =
      list.length * DAG_NODE_HEIGHT + Math.max(0, list.length - 1) * DAG_ROW_GAP;
    const verticalOffset = Math.max(0, Math.round((totalContentHeight - colHeight) / 2));

    list.forEach((task, row) => {
      const node: DagNodeLayout = {
        task,
        layer,
        row,
        x: DAG_PAD + layer * (DAG_NODE_WIDTH + DAG_COL_GAP),
        y: DAG_PAD + 24 + verticalOffset + row * (DAG_NODE_HEIGHT + DAG_ROW_GAP),
        width: DAG_NODE_WIDTH,
        height: DAG_NODE_HEIGHT,
        readiness: classifyTaskReadiness(task),
      };
      nodes.push(node);
      posById.set(task.id, node);
    });
  }

  const edges: DagEdgeLayout[] = [];
  for (const t of tasks) {
    const target = posById.get(t.id);
    if (!target) continue;
    for (const blockerId of t.blocked_by) {
      const source = posById.get(blockerId);
      if (!source) continue;
      edges.push({
        id: `${source.task.id}->${target.task.id}`,
        fromId: source.task.id,
        toId: target.task.id,
        fromX: source.x + source.width,
        fromY: source.y + source.height / 2,
        toX: target.x,
        toY: target.y + target.height / 2,
        resolved: source.task.status === 'done',
      });
    }
  }

  const maxLayer = sortedLayers.length > 0 ? sortedLayers[sortedLayers.length - 1] : 0;
  const width = Math.max(
    720,
    DAG_PAD * 2 + (maxLayer + 1) * DAG_NODE_WIDTH + maxLayer * DAG_COL_GAP
  );
  const height = Math.max(420, DAG_PAD * 2 + 24 + totalContentHeight);

  return { nodes, edges, layers: sortedLayers, width, height };
}

/**
 * Summarizes ready-to-work vs blocked and active dependency edge counts.
 */
export function computeReadinessSummary(tasks: ProjectTaskRecord[]): DagReadinessSummary {
  const byId = new Set(tasks.map((t) => t.id));
  let readyToWork = 0;
  let blocked = 0;
  let inProgress = 0;
  let inReview = 0;
  let done = 0;
  let cancelled = 0;
  let totalEdges = 0;
  let unresolvedEdges = 0;

  const statusById = new Map(tasks.map((t) => [t.id, t.status]));

  for (const t of tasks) {
    const r = classifyTaskReadiness(t);
    if (r === 'ready_to_work') readyToWork += 1;
    else if (r === 'blocked') blocked += 1;
    else if (r === 'in_progress') inProgress += 1;
    else if (r === 'in_review') inReview += 1;
    else if (r === 'done') done += 1;
    else if (r === 'cancelled') cancelled += 1;

    for (const b of t.blocked_by) {
      if (byId.has(b)) {
        totalEdges += 1;
        if (statusById.get(b) !== 'done') unresolvedEdges += 1;
      }
    }
  }

  return {
    readyToWork,
    blocked,
    inProgress,
    inReview,
    done,
    cancelled,
    totalEdges,
    unresolvedEdges,
  };
}

/**
 * Computes the longest unresolved dependency chain (critical path) among active tasks.
 * Cycle-safe via recursion stack tracking.
 */
export function computeCriticalPath(tasks: ProjectTaskRecord[]): CriticalPathResult {
  const active = tasks.filter((t) => t.status !== 'done' && t.status !== 'cancelled');
  if (active.length === 0) {
    return { nodeIds: new Set(), edgeIds: new Set(), length: 0 };
  }

  const byId = new Map(active.map((t) => [t.id, t]));
  const memo = new Map<string, string[]>();

  const longestChainEndingAt = (id: string, stack: Set<string>): string[] => {
    if (memo.has(id)) return memo.get(id)!;
    if (stack.has(id)) return [id];
    stack.add(id);

    const task = byId.get(id);
    let bestPrefix: string[] = [];
    if (task) {
      for (const blockerId of task.blocked_by) {
        if (!byId.has(blockerId) || stack.has(blockerId)) continue;
        const candidate = longestChainEndingAt(blockerId, stack);
        if (candidate.length > bestPrefix.length) {
          bestPrefix = candidate;
        }
      }
    }

    stack.delete(id);
    const chain = [...bestPrefix, id];
    memo.set(id, chain);
    return chain;
  };

  let bestChain: string[] = [];
  for (const t of active) {
    const chain = longestChainEndingAt(t.id, new Set());
    if (chain.length > bestChain.length) {
      bestChain = chain;
    }
  }

  if (bestChain.length < 2) {
    return { nodeIds: new Set(), edgeIds: new Set(), length: 0 };
  }

  const nodeIds = new Set(bestChain);
  const edgeIds = new Set<string>();
  for (let i = 0; i < bestChain.length - 1; i += 1) {
    edgeIds.add(`${bestChain[i]}->${bestChain[i + 1]}`);
  }

  return { nodeIds, edgeIds, length: bestChain.length };
}

/**
 * Collects full upstream (blockers) and downstream (unblocked) lineage for a focus node.
 */
export function collectTaskLineage(
  tasks: ProjectTaskRecord[],
  focusId: string | null
): { focusId: string; upstream: Set<string>; downstream: Set<string> } | null {
  if (!focusId) return null;
  const byId = new Map(tasks.map((t) => [t.id, t]));
  if (!byId.has(focusId)) return null;

  const upstream = new Set<string>();
  const downstream = new Set<string>();

  const walkUp = (id: string) => {
    const t = byId.get(id);
    if (!t) return;
    for (const b of t.blocked_by) {
      if (byId.has(b) && !upstream.has(b)) {
        upstream.add(b);
        walkUp(b);
      }
    }
  };

  const walkDown = (id: string) => {
    const t = byId.get(id);
    if (!t) return;
    for (const d of t.blocks) {
      if (byId.has(d) && !downstream.has(d)) {
        downstream.add(d);
        walkDown(d);
      }
    }
  };

  // Also infer downstream from blocked_by in case a backend payload didn't populate blocks symmetrically
  const reverseBlocks = new Map<string, string[]>();
  for (const t of tasks) {
    for (const b of t.blocked_by) {
      const list = reverseBlocks.get(b) || [];
      list.push(t.id);
      reverseBlocks.set(b, list);
    }
  }

  const walkDownComplete = (id: string) => {
    const t = byId.get(id);
    const nextIds = new Set<string>([
      ...(t?.blocks || []),
      ...(reverseBlocks.get(id) || []),
    ]);
    for (const d of nextIds) {
      if (byId.has(d) && !downstream.has(d)) {
        downstream.add(d);
        walkDownComplete(d);
      }
    }
  };

  walkUp(focusId);
  walkDown(focusId);
  walkDownComplete(focusId);

  return { focusId, upstream, downstream };
}

export type GraphLayoutPreset =
  | 'dag'
  | 'force-tree'
  | 'force-radial'
  | 'force-circle'
  | 'force-organic';

export type ForceLayoutPreset = Exclude<GraphLayoutPreset, 'dag'>;

export function isForceLayoutPreset(preset: GraphLayoutPreset): preset is ForceLayoutPreset {
  return preset !== 'dag';
}

export interface PresetNodeTarget {
  x: number;
  y: number;
  ringRadius?: number;
}

export interface ForcePresetTargetLayout {
  targets: Map<string, PresetNodeTarget>;
  centerX: number;
  centerY: number;
  rings: Array<{ layer: number; radius: number }>;
  circleRadius?: number;
}

/**
 * Computes deterministic target coordinates for each D3 force-directed layout preset
 * (`force-tree`, `force-radial`, `force-circle`, `force-organic`) scaled dynamically
 * to the project's task count and dependency depth.
 */
export function computeForcePresetTargets(
  dagLayout: DagLayoutResult,
  preset: ForceLayoutPreset
): ForcePresetTargetLayout {
  const targets = new Map<string, PresetNodeTarget>();
  const nodes = dagLayout.nodes;

  if (nodes.length === 0) {
    return { targets, centerX: 460, centerY: 260, rings: [] };
  }

  // Group nodes by topological layer for structured presets
  const byLayer = new Map<number, DagNodeLayout[]>();
  for (const n of nodes) {
    const arr = byLayer.get(n.layer) || [];
    arr.push(n);
    byLayer.set(n.layer, arr);
  }
  const sortedLayers = Array.from(byLayer.keys()).sort((a, b) => a - b);

  if (preset === 'force-tree') {
    // Sort nodes within each layer by the average Y of their upstream blockers (barycenter)
    // to minimize edge crossings in tree layouts.
    const placedY = new Map<string, number>();
    const colGap = DAG_NODE_WIDTH + 108;
    const rowGap = DAG_NODE_HEIGHT + 34;

    let maxColHeight = 0;
    const orderedPerLayer = new Map<number, DagNodeLayout[]>();

    for (const layer of sortedLayers) {
      const list = [...(byLayer.get(layer) || [])];
      if (layer > 0) {
        list.sort((a, b) => {
          const avg = (n: DagNodeLayout) => {
            const ys = n.task.blocked_by
              .map((id) => placedY.get(id))
              .filter((v): v is number => v !== undefined);
            if (ys.length === 0) return n.row * rowGap;
            return ys.reduce((acc, v) => acc + v, 0) / ys.length;
          };
          return avg(a) - avg(b) || a.task.seq_num - b.task.seq_num;
        });
      } else {
        list.sort((a, b) => a.task.seq_num - b.task.seq_num);
      }
      orderedPerLayer.set(layer, list);
      maxColHeight = Math.max(maxColHeight, list.length * rowGap);
      list.forEach((n, idx) => placedY.set(n.task.id, idx * rowGap));
    }

    const baseX = DAG_PAD + DAG_NODE_WIDTH / 2;
    const centerY = DAG_PAD + Math.max(220, maxColHeight / 2);

    for (const layer of sortedLayers) {
      const list = orderedPerLayer.get(layer) || [];
      const colHeight = (list.length - 1) * rowGap;
      const startY = centerY - colHeight / 2;
      list.forEach((n, idx) => {
        targets.set(n.task.id, {
          x: baseX + layer * colGap,
          y: startY + idx * rowGap,
        });
      });
    }

    const maxLayer = sortedLayers[sortedLayers.length - 1] ?? 0;
    const centerX = baseX + (maxLayer * colGap) / 2;
    return { targets, centerX, centerY, rings: [] };
  }

  if (preset === 'force-radial') {
    const centerX = 640;
    const centerY = 420;
    const rings: Array<{ layer: number; radius: number }> = [];

    // Dynamically expand concentric radii so nodes on busy layers have breathing room
    const minCardArc = DAG_NODE_WIDTH * 0.92;
    const minRingStep = 235;
    let prevRadius = 0;

    for (const layer of sortedLayers) {
      const list = [...(byLayer.get(layer) || [])].sort(
        (a, b) => a.task.seq_num - b.task.seq_num
      );

      let radius = 0;
      if (layer === 0 && list.length === 1) {
        radius = 0;
      } else {
        const minForCircumference = (list.length * minCardArc) / (2 * Math.PI);
        const baseForLayer = layer === 0 ? 190 : prevRadius + minRingStep;
        radius = Math.round(Math.max(baseForLayer, minForCircumference));
      }
      prevRadius = radius;
      if (radius > 0) {
        rings.push({ layer, radius });
      }

      if (radius === 0) {
        targets.set(list[0].task.id, { x: centerX, y: centerY, ringRadius: 0 });
      } else {
        // Stagger odd layers slightly so nodes don't sit directly behind parent spokes
        const angleOffset = -Math.PI / 2 + (layer % 2 === 1 ? Math.PI / Math.max(4, list.length) : 0);
        list.forEach((n, idx) => {
          const angle = angleOffset + (2 * Math.PI * idx) / list.length;
          targets.set(n.task.id, {
            x: centerX + Math.cos(angle) * radius,
            y: centerY + Math.sin(angle) * radius,
            ringRadius: radius,
          });
        });
      }
    }

    return { targets, centerX, centerY, rings };
  }

  if (preset === 'force-circle') {
    const centerX = 640;
    const centerY = 420;
    // Order topologically by wave then seq_num so dependency arcs sweep smoothly around the ring
    const ordered = [...nodes].sort(
      (a, b) => a.layer - b.layer || a.task.seq_num - b.task.seq_num
    );
    const arcPerCard = DAG_NODE_WIDTH * 0.88;
    const circleRadius = Math.round(
      Math.max(230, (ordered.length * arcPerCard) / (2 * Math.PI))
    );

    ordered.forEach((n, idx) => {
      const angle = -Math.PI / 2 + (2 * Math.PI * idx) / ordered.length;
      targets.set(n.task.id, {
        x: centerX + Math.cos(angle) * circleRadius,
        y: centerY + Math.sin(angle) * circleRadius,
        ringRadius: circleRadius,
      });
    });

    return { targets, centerX, centerY, rings: [], circleRadius };
  }

  // 'force-organic': golden-angle spiral seed so forceManyBody + forceLink settle cleanly without tangling
  const centerX = 640;
  const centerY = 420;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const ordered = [...nodes].sort(
    (a, b) => a.layer - b.layer || a.task.seq_num - b.task.seq_num
  );

  ordered.forEach((n, idx) => {
    const r = 135 * Math.sqrt(idx + 1);
    const theta = idx * goldenAngle;
    targets.set(n.task.id, {
      x: centerX + Math.cos(theta) * r,
      y: centerY + Math.sin(theta) * r,
    });
  });

  return { targets, centerX, centerY, rings: [] };
}

/**
 * Intersects a ray starting at the center of a node card toward (targetX, targetY)
 * with the card's outer rectangle boundary (plus optional padding for arrowheads).
 */
export function computeRectBoundaryAnchor(
  rect: { x: number; y: number; width: number; height: number },
  targetX: number,
  targetY: number,
  padding = 3
): { x: number; y: number } {
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const dx = targetX - cx;
  const dy = targetY - cy;

  if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
    return { x: cx + rect.width / 2 + padding, y: cy };
  }

  const hw = rect.width / 2 + padding;
  const hh = rect.height / 2 + padding;
  const scaleX = Math.abs(dx) > 0.001 ? hw / Math.abs(dx) : Infinity;
  const scaleY = Math.abs(dy) > 0.001 ? hh / Math.abs(dy) : Infinity;
  const t = Math.min(scaleX, scaleY);

  return {
    x: cx + dx * t,
    y: cy + dy * t,
  };
}

