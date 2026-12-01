import * as d3 from 'd3';
import { CortexCodeGraphEdge, CortexCodeGraphNode } from '../gateway';

export type FilesGraphLayoutMode = 'force' | 'layered' | 'radial';

export const MAX_FILE_GRAPH_NODES = 300;

export const LANG_COLORS: Record<string, string> = {
  typescript: '#38bdf8',
  javascript: '#facc15',
  rust: '#fb923c',
  python: '#60a5fa',
  go: '#22d3ee',
  java: '#f59e0b',
  kotlin: '#c084fc',
  csharp: '#4ade80',
  cpp: '#f472b6',
  c: '#fb7185',
  php: '#818cf8',
  ruby: '#f87171',
  swift: '#fb923c',
  dart: '#2dd4bf',
  scala: '#ef4444',
  lua: '#93c5fd',
  elixir: '#d8b4fe',
  bash: '#a3e635',
  zig: '#fbbf24',
  haskell: '#a78bfa',
  vue: '#34d399',
  svelte: '#ff7043',
  html: '#fb7185',
  css: '#818cf8',
  json: '#94a3b8',
  yaml: '#94a3b8',
  toml: '#cbd5e1',
  markdown: '#94a3b8',
  sql: '#38bdf8',
  solidity: '#9ca3af',
  proto: '#2dd4bf',
};

export function colorForLanguage(lang?: string): string {
  if (!lang) return '#a78bfa';
  return LANG_COLORS[lang.toLowerCase()] || '#a78bfa';
}

export function radiusForInDegree(inDegree: number, isFolder: boolean): number {
  const base = isFolder ? 16 : 11;
  const max = isFolder ? 34 : 26;
  return Math.min(max, Math.round(base + Math.sqrt(Math.max(0, inDegree)) * 4.2));
}

/**
 * Disambiguates duplicate basenames like `crates/eay-codemap/src` vs `crates/eay-gateway/src`
 * into `eay-codemap/src` and `eay-gateway/src` while keeping unique names short.
 */
export function computeSmartLabels(paths: string[]): Map<string, string> {
  const result = new Map<string, string>();
  const segmentsMap = new Map<string, string[]>();

  for (const p of paths) {
    if (p === '.') {
      result.set(p, '(root)');
    } else {
      segmentsMap.set(p, p.split('/').filter(Boolean));
    }
  }

  let depth = 1;
  let unresolved = Array.from(segmentsMap.keys());

  while (unresolved.length > 0 && depth <= 5) {
    const bucket = new Map<string, string[]>();
    for (const p of unresolved) {
      const segs = segmentsMap.get(p)!;
      const take = Math.min(depth, segs.length);
      const candidate = segs.slice(segs.length - take).join('/');
      const list = bucket.get(candidate) || [];
      list.push(p);
      bucket.set(candidate, list);
    }

    const nextUnresolved: string[] = [];
    for (const [candidate, list] of bucket.entries()) {
      if (list.length === 1) {
        result.set(list[0], candidate);
      } else {
        for (const p of list) {
          const segs = segmentsMap.get(p)!;
          if (depth >= segs.length) {
            result.set(p, p);
          } else {
            nextUnresolved.push(p);
          }
        }
      }
    }
    unresolved = nextUnresolved;
    depth += 1;
  }

  for (const p of unresolved) {
    result.set(p, p);
  }
  return result;
}

export interface SimGraphNode extends d3.SimulationNodeDatum {
  id: string;
  data: CortexCodeGraphNode;
  label: string;
  color: string;
  r: number;
  outDegree: number;
  layer: 0 | 1 | 2 | 3;
  ringRadius: number;
  x: number;
  y: number;
  fx?: number | null;
  fy?: number | null;
}

export interface SimGraphLink extends d3.SimulationLinkDatum<SimGraphNode> {
  source: string | SimGraphNode;
  target: string | SimGraphNode;
  weight: number;
}

export const LAYER_BANDS: ReadonlyArray<{ layer: 0 | 1 | 2 | 3; y: number; label: string }> = [
  { layer: 0, y: -250, label: 'ENTRYPOINTS & CONSUMERS' },
  { layer: 1, y: -80, label: 'ORCHESTRATION & FEATURES' },
  { layer: 2, y: 95, label: 'CORE & SHARED MODULES' },
  { layer: 3, y: 265, label: 'FOUNDATION & STANDALONE' },
];

export const RADIAL_RINGS: ReadonlyArray<{ r: number; label: string }> = [
  { r: 125, label: 'CORE HUBS' },
  { r: 265, label: 'CONNECTED MODULES' },
  { r: 405, label: 'LEAF & CONFIG' },
];

function assignLayer(inDeg: number, outDeg: number): 0 | 1 | 2 | 3 {
  if (inDeg === 0 && outDeg > 0) return 0; // pure consumer / entrypoint
  if (inDeg > 0 && outDeg > 0) {
    return inDeg >= outDeg * 1.5 ? 2 : 1;
  }
  if (inDeg > 0 && outDeg === 0) return 2; // pure dependency / core foundation
  return 3; // standalone / config
}

function assignRadialRing(inDeg: number, outDeg: number, isFocused: boolean): number {
  if (isFocused) return 0;
  if (inDeg >= 5) return RADIAL_RINGS[0].r;
  if (inDeg >= 1 || outDeg >= 1) return RADIAL_RINGS[1].r;
  return RADIAL_RINGS[2].r;
}

function directoryGroupCenter(path: string): { gx: number; gy: number } {
  const top = path.split('/')[0] || '.';
  let hash = 0;
  for (let i = 0; i < top.length; i += 1) {
    hash = (hash * 31 + top.charCodeAt(i)) | 0;
  }
  const angle = ((Math.abs(hash) % 360) * Math.PI) / 180;
  return {
    gx: Math.cos(angle) * 140,
    gy: Math.sin(angle) * 110,
  };
}

/**
 * Builds D3 simulation nodes & links and pre-warms ticks synchronously so the very first render
 * has spacious, collision-free coordinates without visual jump or jank.
 */
export function createFilesSimulation(opts: {
  rawNodes: CortexCodeGraphNode[];
  rawEdges: CortexCodeGraphEdge[];
  level: 'folder' | 'file';
  layoutMode: FilesGraphLayoutMode;
  focus?: string;
  prevPositions?: Map<string, { x: number; y: number; fx?: number | null; fy?: number | null }>;
}): {
  simulation: d3.Simulation<SimGraphNode, SimGraphLink>;
  nodes: SimGraphNode[];
  links: SimGraphLink[];
} {
  const { rawNodes, rawEdges, level, layoutMode, focus, prevPositions } = opts;
  const capped = level === 'file' ? rawNodes.slice(0, MAX_FILE_GRAPH_NODES) : rawNodes;
  const isFolder = level === 'folder';
  const labels = computeSmartLabels(capped.map((n) => n.path));

  const nodeSet = new Set(capped.map((n) => n.path));
  const validEdges = rawEdges.filter((e) => nodeSet.has(e.from) && nodeSet.has(e.to));

  const outCount = new Map<string, number>();
  const inCount = new Map<string, number>();
  for (const e of validEdges) {
    outCount.set(e.from, (outCount.get(e.from) || 0) + 1);
    inCount.set(e.to, (inCount.get(e.to) || 0) + 1);
  }

  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const sorted = [...capped].sort((a, b) => {
    if (focus) {
      if (a.path === focus) return -1;
      if (b.path === focus) return 1;
    }
    return b.in_degree - a.in_degree || b.symbol_count - a.symbol_count || a.path.localeCompare(b.path);
  });

  const nodes: SimGraphNode[] = sorted.map((n, i) => {
    const outDeg = outCount.get(n.path) || 0;
    const effectiveIn = Math.max(n.in_degree, inCount.get(n.path) || 0);
    const r = radiusForInDegree(effectiveIn, isFolder);
    const layer = assignLayer(effectiveIn, outDeg);
    const ringRadius = assignRadialRing(effectiveIn, outDeg, focus === n.path);

    const prev = prevPositions?.get(n.path);
    const seedAngle = i * goldenAngle;
    const seedDist = i === 0 ? 0 : 58 * Math.sqrt(i + 1);

    const initX =
      prev?.x ??
      (layoutMode === 'radial'
        ? Math.cos(seedAngle) * ringRadius
        : Math.cos(seedAngle) * seedDist * 1.2);
    const initY =
      prev?.y ??
      (layoutMode === 'layered'
        ? LAYER_BANDS[layer].y
        : layoutMode === 'radial'
          ? Math.sin(seedAngle) * ringRadius
          : Math.sin(seedAngle) * seedDist);

    return {
      id: n.path,
      data: n,
      label: labels.get(n.path) || n.path,
      color: colorForLanguage(n.lang),
      r,
      outDegree: outDeg,
      layer,
      ringRadius,
      x: initX,
      y: initY,
      fx: prev?.fx ?? null,
      fy: prev?.fy ?? null,
    };
  });

  const links: SimGraphLink[] = validEdges.map((e) => ({
    source: e.from,
    target: e.to,
    weight: e.weight,
  }));

  const labelPad = nodes.length > 120 ? 18 : nodes.length > 50 ? 28 : 40;
  const chargeStrength = nodes.length > 140 ? -240 : nodes.length > 60 ? -360 : -520;

  const simulation = d3
    .forceSimulation<SimGraphNode, SimGraphLink>(nodes)
    .force(
      'collide',
      d3
        .forceCollide<SimGraphNode>((d) => d.r + labelPad)
        .strength(0.92)
        .iterations(2)
    )
    .alphaDecay(0.05);

  if (layoutMode === 'force') {
    simulation
      .force(
        'link',
        d3
          .forceLink<SimGraphNode, SimGraphLink>(links)
          .id((d) => d.id)
          .distance((l) => Math.max(95, 145 - Math.min(40, l.weight * 4)))
          .strength(0.38)
      )
      .force('charge', d3.forceManyBody<SimGraphNode>().strength(chargeStrength))
      .force(
        'x',
        d3
          .forceX<SimGraphNode>((d) => (focus === d.id ? 0 : directoryGroupCenter(d.id).gx))
          .strength((d) => (focus === d.id ? 0.6 : 0.08))
      )
      .force(
        'y',
        d3
          .forceY<SimGraphNode>((d) => (focus === d.id ? 0 : directoryGroupCenter(d.id).gy))
          .strength((d) => (focus === d.id ? 0.6 : 0.08))
      );
  } else if (layoutMode === 'layered') {
    simulation
      .force(
        'link',
        d3
          .forceLink<SimGraphNode, SimGraphLink>(links)
          .id((d) => d.id)
          .distance(135)
          .strength(0.24)
      )
      .force('charge', d3.forceManyBody<SimGraphNode>().strength(-280))
      .force('x', d3.forceX<SimGraphNode>(0).strength(0.06))
      .force(
        'y',
        d3.forceY<SimGraphNode>((d) => LAYER_BANDS[d.layer].y).strength(0.88)
      );
  } else {
    // radial hub rings
    simulation
      .force(
        'link',
        d3
          .forceLink<SimGraphNode, SimGraphLink>(links)
          .id((d) => d.id)
          .distance(120)
          .strength(0.12)
      )
      .force('charge', d3.forceManyBody<SimGraphNode>().strength(-220))
      .force(
        'radial',
        d3
          .forceRadial<SimGraphNode>((d) => d.ringRadius, 0, 0)
          .strength((d) => (d.ringRadius === 0 ? 1 : 0.82))
      );
  }

  // Pre-warm synchronously so initial frame is already well-spaced (fast even for 300 nodes).
  const warmTicks = nodes.length > 180 ? 55 : 85;
  simulation.stop();
  for (let i = 0; i < warmTicks; i += 1) {
    simulation.tick();
  }

  return { simulation, nodes, links };
}

/**
 * Computes a gentle quadratic Bezier path from `(x1, y1)` to `(x2, y2)` trimmed cleanly at both
 * node radii so arrowheads sit right on the target node's outer perimeter instead of underneath it.
 */
export function buildTrimmedCurvedEdge(
  x1: number,
  y1: number,
  r1: number,
  x2: number,
  y2: number,
  r2: number,
  curvature = 0.16
): { d: string; midX: number; midY: number } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy) || 1;

  if (dist <= r1 + r2 + 8) {
    return {
      d: `M ${x1} ${y1} L ${x2} ${y2}`,
      midX: (x1 + x2) / 2,
      midY: (y1 + y2) / 2,
    };
  }

  // Normal vector for control point offset
  const nx = -dy / dist;
  const ny = dx / dist;
  const offset = Math.min(56, dist * curvature);
  const cx = (x1 + x2) / 2 + nx * offset;
  const cy = (y1 + y2) / 2 + ny * offset;

  // Start point trimmed outside source halo
  const sxDirX = cx - x1;
  const sxDirY = cy - y1;
  const sLen = Math.hypot(sxDirX, sxDirY) || 1;
  const startPad = r1 + 3;
  const sx = x1 + (sxDirX / sLen) * startPad;
  const sy = y1 + (sxDirY / sLen) * startPad;

  // End point trimmed outside target halo + arrowhead clearance
  const exDirX = x2 - cx;
  const exDirY = y2 - cy;
  const eLen = Math.hypot(exDirX, exDirY) || 1;
  const endPad = r2 + 7;
  const ex = x2 - (exDirX / eLen) * endPad;
  const ey = y2 - (exDirY / eLen) * endPad;

  // Midpoint on quadratic Bezier at t = 0.5
  const midX = 0.25 * sx + 0.5 * cx + 0.25 * ex;
  const midY = 0.25 * sy + 0.5 * cy + 0.25 * ey;

  return {
    d: `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`,
    midX,
    midY,
  };
}
