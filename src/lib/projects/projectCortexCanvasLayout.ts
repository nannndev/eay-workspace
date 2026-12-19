import * as d3 from 'd3';
import {
  CortexGraphEdge,
  CortexGraphNode,
  CortexLayoutMode,
  CortexNodeKind,
} from './cortexModel';

export interface SimNode extends d3.SimulationNodeDatum {
  id: string;
  node: CortexGraphNode;
  x: number;
  y: number;
  radius: number;
  targetX: number;
  targetY: number;
  targetR: number;
}

export interface SimLink extends d3.SimulationLinkDatum<SimNode> {
  edge: CortexGraphEdge;
  source: string | SimNode;
  target: string | SimNode;
}

export const ORBIT_RADII = {
  core: 0,
  pinned: 156,
  working: 278,
  episodic: 392,
} as const;

export const CLUSTER_CENTERS: Record<
  string,
  { x: number; y: number; label: string; color: string }
> = {
  decisions: {
    x: -290,
    y: -155,
    label: 'DECISIONS & CONSTRAINTS',
    color: '#a78bfa',
  },
  conventions: {
    x: 290,
    y: -155,
    label: 'CONVENTIONS & RULES',
    color: '#38bdf8',
  },
  work: {
    x: -290,
    y: 175,
    label: 'ACTIVE TASKS & FILES',
    color: '#34d399',
  },
  episodic: {
    x: 290,
    y: 175,
    label: 'FACTS & SESSIONS',
    color: '#94a3b8',
  },
};

export function clusterBucketForKind(kind: CortexNodeKind): keyof typeof CLUSTER_CENTERS {
  if (kind === 'decision' || kind === 'constraint') return 'decisions';
  if (kind === 'convention' || kind === 'rule') return 'conventions';
  if (kind === 'task' || kind === 'file') return 'work';
  return 'episodic';
}

export function nodeRadius(node: CortexGraphNode): number {
  if (node.kind === 'nucleus') return 36;
  const tokenBoost = Math.min(8, Math.sqrt(Math.max(10, node.tokens)) * 0.45);
  const pinBoost = node.pinned ? 4 : 0;
  return Math.round(13 + tokenBoost + pinBoost);
}

export function computeDeterministicTarget(
  nodes: CortexGraphNode[],
  layoutMode: CortexLayoutMode
): Map<string, { x: number; y: number; r: number }> {
  const result = new Map<string, { x: number; y: number; r: number }>();

  if (layoutMode === 'clusters') {
    const groups = new Map<string, CortexGraphNode[]>();
    for (const n of nodes) {
      if (n.kind === 'nucleus') {
        result.set(n.id, { x: 0, y: 0, r: 0 });
        continue;
      }
      const bucket = clusterBucketForKind(n.kind);
      const arr = groups.get(bucket) || [];
      arr.push(n);
      groups.set(bucket, arr);
    }

    for (const [bucket, list] of groups.entries()) {
      const center = CLUSTER_CENTERS[bucket];
      const count = list.length;
      const ringR = count <= 1 ? 0 : Math.min(132, 58 + count * 12);
      list.forEach((n, idx) => {
        const angle = (idx / Math.max(1, count)) * Math.PI * 2 - Math.PI / 2;
        result.set(n.id, {
          x: center.x + Math.cos(angle) * ringR,
          y: center.y + Math.sin(angle) * ringR,
          r: Math.hypot(center.x, center.y),
        });
      });
    }
    return result;
  }

  // Orbit & Constellation initial positions by orbit tier
  const byOrbit = new Map<CortexGraphNode['orbit'], CortexGraphNode[]>();
  for (const n of nodes) {
    const arr = byOrbit.get(n.orbit) || [];
    arr.push(n);
    byOrbit.set(n.orbit, arr);
  }

  const tierAngleOffset: Record<CortexGraphNode['orbit'], number> = {
    core: 0,
    pinned: -Math.PI / 2,
    working: -Math.PI / 2 + 0.35,
    episodic: -Math.PI / 2 + 0.72,
  };

  for (const [orbit, list] of byOrbit.entries()) {
    if (orbit === 'core') {
      list.forEach((n) => result.set(n.id, { x: 0, y: 0, r: 0 }));
      continue;
    }
    const baseR = ORBIT_RADII[orbit];
    const step = (Math.PI * 2) / Math.max(1, list.length);
    const offset = tierAngleOffset[orbit];
    list.forEach((n, idx) => {
      const angle = offset + idx * step;
      result.set(n.id, {
        x: Math.cos(angle) * baseR,
        y: Math.sin(angle) * baseR,
        r: baseR,
      });
    });
  }

  return result;
}

export function buildCurvedEdgePath(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  curveFactor = 0.14
): string {
  const dx = tx - sx;
  const dy = ty - sy;
  const mx = (sx + tx) / 2;
  const my = (sy + ty) / 2;
  const cx = mx - dy * curveFactor;
  const cy = my + dx * curveFactor;
  return `M ${sx} ${sy} Q ${cx} ${cy} ${tx} ${ty}`;
}
