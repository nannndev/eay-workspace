import { ProjectTaskRecord } from '../../types/tasks';

export interface DagNodeLayout {
  task: ProjectTaskRecord;
  layer: number;
  row: number;
  x: number;
  y: number;
  width: number;
  height: number;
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
  width: number;
  height: number;
}

export const DAG_NODE_WIDTH = 236;
export const DAG_NODE_HEIGHT = 96;
const COL_GAP = 84;
const ROW_GAP = 24;
const PAD = 36;

/**
 * Deterministic left-to-right topological layering for project tasks.
 * Gracefully breaks any unexpected cycle using visited-depth guards so rendering never hangs.
 */
export function computeDagLayout(tasks: ProjectTaskRecord[]): DagLayoutResult {
  if (tasks.length === 0) {
    return { nodes: [], edges: [], width: 640, height: 320 };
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
    list.forEach((task, row) => {
      const node: DagNodeLayout = {
        task,
        layer,
        row,
        x: PAD + layer * (DAG_NODE_WIDTH + COL_GAP),
        y: PAD + row * (DAG_NODE_HEIGHT + ROW_GAP),
        width: DAG_NODE_WIDTH,
        height: DAG_NODE_HEIGHT,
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
  const width = Math.max(640, PAD * 2 + (maxLayer + 1) * DAG_NODE_WIDTH + maxLayer * COL_GAP);
  const height = Math.max(360, PAD * 2 + maxRows * DAG_NODE_HEIGHT + Math.max(0, maxRows - 1) * ROW_GAP);

  return { nodes, edges, width, height };
}
