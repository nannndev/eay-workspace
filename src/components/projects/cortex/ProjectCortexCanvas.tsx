import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { Link2, Maximize2, X, ZoomIn, ZoomOut } from 'lucide-react';
import {
  CORTEX_KIND_META,
  CortexGraphData,
  CortexGraphEdge,
  CortexGraphNode,
  CortexLayoutMode,
  CortexNodeKind,
} from '../../../lib/projects/cortexModel';

interface ProjectCortexCanvasProps {
  graph: CortexGraphData;
  layoutMode: CortexLayoutMode;
  selectedNodeId: string | null;
  searchQuery: string;
  activeKinds: Set<CortexNodeKind> | null;
  minStrength: number;
  linkSourceId: string | null;
  onSelectNode: (nodeId: string | null) => void;
  onCompleteLink: (sourceId: string, targetId: string) => void;
  onCancelLink: () => void;
}

interface SimNode extends d3.SimulationNodeDatum {
  id: string;
  node: CortexGraphNode;
  x: number;
  y: number;
  radius: number;
  targetX: number;
  targetY: number;
  targetR: number;
}

interface SimLink extends d3.SimulationLinkDatum<SimNode> {
  edge: CortexGraphEdge;
  source: string | SimNode;
  target: string | SimNode;
}

const ORBIT_RADII = {
  core: 0,
  pinned: 156,
  working: 278,
  episodic: 392,
} as const;

const CLUSTER_CENTERS: Record<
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

function clusterBucketForKind(kind: CortexNodeKind): keyof typeof CLUSTER_CENTERS {
  if (kind === 'decision' || kind === 'constraint') return 'decisions';
  if (kind === 'convention' || kind === 'rule') return 'conventions';
  if (kind === 'task' || kind === 'file') return 'work';
  return 'episodic';
}

function nodeRadius(node: CortexGraphNode): number {
  if (node.kind === 'nucleus') return 36;
  const tokenBoost = Math.min(8, Math.sqrt(Math.max(10, node.tokens)) * 0.45);
  const pinBoost = node.pinned ? 4 : 0;
  return Math.round(13 + tokenBoost + pinBoost);
}

function computeDeterministicTarget(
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

function buildCurvedEdgePath(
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

export const ProjectCortexCanvas: React.FC<ProjectCortexCanvasProps> = ({
  graph,
  layoutMode,
  selectedNodeId,
  searchQuery,
  activeKinds,
  minStrength,
  linkSourceId,
  onSelectNode,
  onCompleteLink,
  onCancelLink,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const viewportRef = useRef<SVGGElement | null>(null);
  const zoomRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const simRef = useRef<d3.Simulation<SimNode, SimLink> | null>(null);
  const prevPositionsRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  const morphRafRef = useRef<number | null>(null);

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [zoomScale, setZoomScale] = useState(1);
  const [positions, setPositions] = useState<Map<string, { x: number; y: number }>>(
    () => new Map()
  );

  // Compute target positions & smoothly morph nodes when switching between Constellation, Orbits, and Clusters
  useEffect(() => {
    simRef.current?.stop();
    simRef.current = null;
    if (morphRafRef.current != null) {
      window.cancelAnimationFrame(morphRafRef.current);
      morphRafRef.current = null;
    }

    const targets = computeDeterministicTarget(graph.nodes, layoutMode);
    const endMap = new Map<string, { x: number; y: number }>();

    if (layoutMode === 'orbit') {
      for (const n of graph.nodes) {
        const pt = targets.get(n.id) || { x: 0, y: 0 };
        endMap.set(n.id, { x: pt.x, y: pt.y });
      }
    } else {
      const simNodes: SimNode[] = graph.nodes.map((node) => {
        const t = targets.get(node.id) || { x: 0, y: 0, r: 180 };
        const isCore = node.kind === 'nucleus';
        return {
          id: node.id,
          node,
          x: isCore ? 0 : t.x,
          y: isCore ? 0 : t.y,
          fx: isCore ? 0 : undefined,
          fy: isCore ? 0 : undefined,
          radius: nodeRadius(node),
          targetX: t.x,
          targetY: t.y,
          targetR: t.r,
        };
      });

      const nodeSet = new Set(simNodes.map((n) => n.id));
      const simLinks: SimLink[] = graph.edges
        .filter((e) => nodeSet.has(e.source) && nodeSet.has(e.target))
        .map((edge) => ({
          edge,
          source: edge.source,
          target: edge.target,
        }));

      const simulation = d3
        .forceSimulation<SimNode>(simNodes)
        .force(
          'link',
          d3
            .forceLink<SimNode, SimLink>(simLinks)
            .id((d) => d.id)
            .distance((l) => (l.edge.kind === 'core' ? 160 : 125))
            .strength((l) => (l.edge.kind === 'core' ? 0.14 : 0.35))
        )
        .force('charge', d3.forceManyBody<SimNode>().strength(-340))
        .force(
          'collide',
          d3.forceCollide<SimNode>((d) => d.radius + 32)
        )
        .alphaDecay(0.055);

      if (layoutMode === 'constellation') {
        simulation.force(
          'radial',
          d3
            .forceRadial<SimNode>((d) => d.targetR, 0, 0)
            .strength((d) => (d.node.kind === 'nucleus' ? 1 : 0.68))
        );
      } else {
        simulation
          .force(
            'x',
            d3.forceX<SimNode>((d) => d.targetX).strength(0.55)
          )
          .force(
            'y',
            d3.forceY<SimNode>((d) => d.targetY).strength(0.55)
          );
      }

      simulation.stop();
      for (let i = 0; i < 75; i += 1) {
        simulation.tick();
      }
      for (const n of simNodes) {
        endMap.set(n.id, { x: n.x, y: n.y });
      }
      simulation.on('tick', () => {
        const live = new Map<string, { x: number; y: number }>();
        for (const n of simNodes) {
          live.set(n.id, { x: n.x, y: n.y });
        }
        prevPositionsRef.current = live;
        setPositions(live);
      });
      simRef.current = simulation;
    }

    const startMap = new Map(prevPositionsRef.current);
    const hasPrevious =
      startMap.size > 0 &&
      Array.from(endMap.entries()).some(([id, endPt]) => {
        const s = startMap.get(id);
        return s && Math.hypot(endPt.x - s.x, endPt.y - s.y) > 2;
      });

    // First paint settles immediately; subsequent lens switches glide smoothly over 420ms
    if (!hasPrevious) {
      prevPositionsRef.current = endMap;
      setPositions(endMap);
    } else {
      const duration = 420;
      const t0 = performance.now();
      const easeOutQuart = (t: number) => 1 - Math.pow(1 - t, 4);

      const step = (now: number) => {
        const progress = Math.min(1, (now - t0) / duration);
        const eased = easeOutQuart(progress);
        const frame = new Map<string, { x: number; y: number }>();
        for (const [id, endPt] of endMap.entries()) {
          const s = startMap.get(id) || endPt;
          frame.set(id, {
            x: s.x + (endPt.x - s.x) * eased,
            y: s.y + (endPt.y - s.y) * eased,
          });
        }
        prevPositionsRef.current = frame;
        setPositions(frame);

        if (progress < 1) {
          morphRafRef.current = window.requestAnimationFrame(step);
        } else {
          morphRafRef.current = null;
        }
      };

      morphRafRef.current = window.requestAnimationFrame(step);
    }

    return () => {
      if (morphRafRef.current != null) {
        window.cancelAnimationFrame(morphRafRef.current);
        morphRafRef.current = null;
      }
      simRef.current?.stop();
      simRef.current = null;
    };
  }, [graph.nodes, graph.edges, layoutMode]);

  // Fit graph nicely inside viewport
  const fitToView = useCallback(
    (animate = true) => {
      const svgEl = svgRef.current;
      const containerEl = containerRef.current;
      const zoom = zoomRef.current;
      if (!svgEl || !containerEl || !zoom) return;

      const cw = containerEl.clientWidth || 920;
      const ch = containerEl.clientHeight || 560;

      let minX = -260;
      let maxX = 260;
      let minY = -220;
      let maxY = 220;
      if (positions.size > 0) {
        minX = Infinity;
        maxX = -Infinity;
        minY = Infinity;
        maxY = -Infinity;
        for (const pt of positions.values()) {
          minX = Math.min(minX, pt.x - 90);
          maxX = Math.max(maxX, pt.x + 90);
          minY = Math.min(minY, pt.y - 68);
          maxY = Math.max(maxY, pt.y + 68);
        }
      }

      const contentW = Math.max(240, maxX - minX);
      const contentH = Math.max(240, maxY - minY);
      const scale = Math.max(
        0.42,
        Math.min(1.08, Math.min((cw - 80) / contentW, (ch - 120) / contentH))
      );
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const tx = cw / 2 - cx * scale;
      const ty = ch / 2 - cy * scale + 12;

      const transform = d3.zoomIdentity.translate(tx, ty).scale(scale);
      const sel = d3.select(svgEl);
      if (animate) {
        sel.transition().duration(260).call(zoom.transform, transform);
      } else {
        sel.call(zoom.transform, transform);
      }
    },
    [positions]
  );

  // Attach D3 zoom & pan with explicit container extent
  useEffect(() => {
    const svgEl = svgRef.current;
    const vpEl = viewportRef.current;
    if (!svgEl || !vpEl) return;

    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .extent(() => [
        [0, 0],
        [
          containerRef.current?.clientWidth || 920,
          containerRef.current?.clientHeight || 560,
        ],
      ])
      .scaleExtent([0.32, 2.2])
      .filter((event: Event) => {
        if (event.type === 'wheel') return true;
        const target = event.target as HTMLElement | null;
        if (target?.closest('[data-cortex-node="true"]')) return false;
        return !(event as MouseEvent).button;
      })
      .on('zoom', (event: d3.D3ZoomEvent<SVGSVGElement, unknown>) => {
        d3.select(vpEl).attr('transform', event.transform.toString());
        setZoomScale(event.transform.k);
      });

    zoomRef.current = zoom;
    const sel = d3.select(svgEl);
    sel.call(zoom);

    return () => {
      sel.on('.zoom', null);
    };
  }, []);

  // Auto-fit when layout mode, node set, or container height (e.g. Full View toggle) changes
  const sig = `${layoutMode}:${graph.nodes.map((n) => n.id).join(',')}`;
  useEffect(() => {
    const timer = window.setTimeout(() => fitToView(true), 60);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let lastH = el.clientHeight;
    let lastW = el.clientWidth;
    const ro = new ResizeObserver(() => {
      const nextH = el.clientHeight;
      const nextW = el.clientWidth;
      if (Math.abs(nextH - lastH) > 24 || Math.abs(nextW - lastW) > 24) {
        lastH = nextH;
        lastW = nextW;
        fitToView(true);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fitToView]);

  const zoomBy = (factor: number) => {
    const svgEl = svgRef.current;
    const zoom = zoomRef.current;
    if (!svgEl || !zoom) return;
    d3.select(svgEl).transition().duration(180).call(zoom.scaleBy, factor);
  };

  // Smooth pointer drag for individual nodes
  const handleNodePointerDown = (e: React.PointerEvent, node: CortexGraphNode) => {
    if (node.kind === 'nucleus') return;
    const svgEl = svgRef.current;
    if (!svgEl) return;

    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const transform = d3.zoomTransform(svgEl);
    const sim = simRef.current;
    const simNode = sim?.nodes().find((n) => n.id === node.id);
    const initPos = positions.get(node.id) || { x: 0, y: 0 };
    const originX = simNode ? simNode.x : initPos.x;
    const originY = simNode ? simNode.y : initPos.y;
    let dragged = false;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / transform.k;
      const dy = (ev.clientY - startY) / transform.k;
      if (Math.hypot(dx, dy) > 4) {
        dragged = true;
        if (sim && simNode) {
          sim.alphaTarget(0.2).restart();
          simNode.fx = originX + dx;
          simNode.fy = originY + dy;
        } else {
          setPositions((prev) => {
            const next = new Map(prev);
            next.set(node.id, { x: originX + dx, y: originY + dy });
            return next;
          });
        }
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (dragged && sim && simNode) {
        sim.alphaTarget(0);
        simNode.fx = null;
        simNode.fy = null;
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Neighbor map for synaptic hover/selection tracing
  const focusId = hoveredId || selectedNodeId;
  const connectedIds = useMemo(() => {
    if (!focusId) return null;
    const set = new Set<string>([focusId]);
    for (const e of graph.edges) {
      if (e.source === focusId) set.add(e.target);
      if (e.target === focusId) set.add(e.source);
    }
    return set;
  }, [focusId, graph.edges]);

  const query = searchQuery.trim().toLowerCase();

  const matchesFilter = useCallback(
    (node: CortexGraphNode) => {
      if (node.kind === 'nucleus') return true;
      if (node.strength < minStrength) return false;
      if (activeKinds && activeKinds.size > 0 && !activeKinds.has(node.kind)) return false;
      if (query) {
        const hay = `${node.title} ${node.subtitle || ''} ${node.content} ${node.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    },
    [activeKinds, minStrength, query]
  );

  const linkSourceNode = linkSourceId
    ? graph.nodes.find((n) => n.id === linkSourceId) || null
    : null;

  return (
    <div
      ref={containerRef}
      className="relative flex-1 min-h-0 overflow-hidden bg-[var(--bg-canvas)] select-none"
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 48%, color-mix(in srgb, var(--accent-secondary) 8%, transparent) 0%, transparent 62%), radial-gradient(circle, var(--border-subtle) 1px, transparent 1px)',
        backgroundSize: '100% 100%, 24px 24px',
      }}
    >
      {/* Ambient orbital, nucleus pulse, and synaptic flow keyframes */}
      <style>{`
        @keyframes cortex-ring-drift {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes cortex-ring-drift-rev {
          from { transform: rotate(360deg); }
          to { transform: rotate(0deg); }
        }
        @keyframes cortex-nucleus-breathe {
          0%, 100% { transform: scale(1); opacity: 0.22; }
          50% { transform: scale(1.16); opacity: 0.36; }
        }
        @keyframes cortex-synapse-dash {
          to { stroke-dashoffset: -20; }
        }
        .cortex-orbit-cw { animation: cortex-ring-drift 110s linear infinite; }
        .cortex-orbit-ccw { animation: cortex-ring-drift-rev 150s linear infinite; }
        .cortex-nucleus-halo { animation: cortex-nucleus-breathe 3.8s ease-in-out infinite; }
        .cortex-synapse-active {
          stroke-dasharray: 6 4;
          animation: cortex-synapse-dash 0.8s linear infinite;
        }
      `}</style>

      {/* Interactive D3 SVG Canvas */}
      <svg
        ref={svgRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        role="img"
        aria-label="Project Cortex memory constellation"
        onClick={() => {
          if (linkSourceId) {
            onCancelLink();
          } else {
            onSelectNode(null);
          }
        }}
      >
        <defs>
          <filter id="cortex-glow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <radialGradient id="cortex-core-grad" cx="35%" cy="35%" r="70%">
            <stop offset="0%" stopColor="var(--accent-secondary)" stopOpacity="0.95" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.88" />
          </radialGradient>
        </defs>

        <g ref={viewportRef}>
          {/* Subtle Orbital Backdrop Rings (Constellation & Orbit modes) */}
          {layoutMode !== 'clusters' ? (
            <g className="pointer-events-none">
              {(
                [
                  { r: ORBIT_RADII.pinned, label: 'PINNED · ALWAYS IN CONTEXT', opacity: 0.42 },
                  { r: ORBIT_RADII.working, label: 'WORKING MEMORY', opacity: 0.28 },
                  { r: ORBIT_RADII.episodic, label: 'EPISODIC ARCHIVE', opacity: 0.18 },
                ] as const
              ).map((ring) => (
                <g key={ring.r}>
                  <circle
                    cx={0}
                    cy={0}
                    r={ring.r}
                    fill="none"
                    stroke="var(--border-strong)"
                    strokeWidth={layoutMode === 'orbit' ? 1.25 : 1}
                    strokeDasharray={ring.r === ORBIT_RADII.pinned ? '4 5' : '2 7'}
                    strokeOpacity={layoutMode === 'orbit' ? ring.opacity + 0.14 : ring.opacity}
                    className={ring.r === ORBIT_RADII.working ? 'cortex-orbit-ccw' : 'cortex-orbit-cw'}
                  />
                  <text
                    x={0}
                    y={-ring.r - 8}
                    textAnchor="middle"
                    fill="var(--text-muted)"
                    fontSize={9.5}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    letterSpacing="0.08em"
                    opacity={0.72}
                  >
                    {ring.label}
                  </text>
                </g>
              ))}
            </g>
          ) : (
            <g className="pointer-events-none">
              {Object.entries(CLUSTER_CENTERS).map(([key, c]) => (
                <g key={key} transform={`translate(${c.x}, ${c.y})`}>
                  <circle
                    cx={0}
                    cy={0}
                    r={146}
                    fill={c.color}
                    fillOpacity={0.035}
                    stroke={c.color}
                    strokeOpacity={0.22}
                    strokeWidth={1}
                    strokeDasharray="3 5"
                  />
                  <text
                    x={0}
                    y={-156}
                    textAnchor="middle"
                    fill="var(--text-muted)"
                    fontSize={10}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    letterSpacing="0.08em"
                  >
                    {c.label}
                  </text>
                </g>
              ))}
            </g>
          )}

          {/* Synaptic Curved Edges */}
          <g className="cortex-edges">
            {graph.edges.map((edge) => {
              const sPos = positions.get(edge.source);
              const tPos = positions.get(edge.target);
              if (!sPos || !tPos) return null;

              const isFocusEdge =
                Boolean(focusId) && (edge.source === focusId || edge.target === focusId);

              const srcNode = graph.nodes.find((n) => n.id === edge.source);
              const dstNode = graph.nodes.find((n) => n.id === edge.target);
              const bothVisible =
                (!srcNode || matchesFilter(srcNode)) && (!dstNode || matchesFilter(dstNode));

              const curve =
                edge.kind === 'core' ? 0.06 : edge.kind === 'manual' ? -0.18 : 0.16;
              const d = buildCurvedEdgePath(sPos.x, sPos.y, tPos.x, tPos.y, curve);

              const stroke =
                edge.kind === 'manual'
                  ? '#38bdf8'
                  : edge.kind === 'dependency'
                    ? 'var(--status-warn)'
                    : edge.kind === 'semantic'
                      ? 'var(--accent-secondary)'
                      : 'var(--border-strong)';

              const baseOpacity =
                edge.kind === 'core' ? 0.24 : edge.kind === 'semantic' ? 0.45 : 0.65;
              const opacity = !bothVisible
                ? 0.05
                : focusId
                  ? isFocusEdge
                    ? 0.92
                    : 0.08
                  : baseOpacity;

              const midX = (sPos.x + tPos.x) / 2;
              const midY = (sPos.y + tPos.y) / 2;

              return (
                <g key={edge.id} className="pointer-events-none">
                  <path
                    d={d}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={isFocusEdge ? 2.2 : edge.kind === 'core' ? 1.1 : 1.45}
                    strokeDasharray={
                      isFocusEdge ? undefined : edge.kind === 'dependency' ? '4 3' : undefined
                    }
                    strokeOpacity={opacity}
                    className={`transition-opacity duration-200 ${isFocusEdge ? 'cortex-synapse-active' : ''}`}
                  />
                  {isFocusEdge && edge.label && (
                    <text
                      x={midX}
                      y={midY - 6}
                      textAnchor="middle"
                      fill="var(--text-secondary)"
                      fontSize={9.5}
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    >
                      {edge.label}
                    </text>
                  )}
                </g>
              );
            })}
          </g>

          {/* Neural Nodes */}
          <g className="cortex-nodes">
            {graph.nodes.map((node) => {
              const pt = positions.get(node.id);
              if (!pt) return null;

              const meta = CORTEX_KIND_META[node.kind];
              const r = nodeRadius(node);
              const isCore = node.kind === 'nucleus';
              const isSelected = selectedNodeId === node.id;
              const isHovered = hoveredId === node.id;
              const isLinkSource = linkSourceId === node.id;
              const isMatch = matchesFilter(node);
              const isNeighbor = !connectedIds || connectedIds.has(node.id);

              const opacity =
                isLinkSource || isSelected
                  ? 1
                  : !isMatch
                    ? 0.14
                    : !isNeighbor
                      ? 0.22
                      : Math.max(0.55, node.strength);

              const displayTitle =
                node.title.length > 26 ? `${node.title.slice(0, 25)}…` : node.title;

              return (
                <g
                  key={node.id}
                  data-cortex-node="true"
                  data-node-id={node.id}
                  data-node-kind={node.kind}
                  data-pinned={node.pinned ? 'true' : 'false'}
                  transform={`translate(${pt.x}, ${pt.y})`}
                  style={{ opacity }}
                  className="cursor-pointer transition-opacity duration-150"
                  onPointerDown={(ev) => handleNodePointerDown(ev, node)}
                  onMouseEnter={() => setHoveredId(node.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    if (linkSourceId) {
                      if (linkSourceId !== node.id) {
                        onCompleteLink(linkSourceId, node.id);
                      } else {
                        onCancelLink();
                      }
                      return;
                    }
                    onSelectNode(node.id);
                  }}
                >
                  {/* Luminous Outer Halo for Core / Selected / Pinned */}
                  {(isCore || isSelected || isLinkSource || isHovered) && (
                    <circle
                      cx={0}
                      cy={0}
                      r={r + (isCore ? 14 : 9)}
                      fill={isLinkSource ? '#38bdf8' : meta.color}
                      fillOpacity={isSelected || isLinkSource ? 0.24 : 0.14}
                      filter={isCore || isSelected ? 'url(#cortex-glow)' : undefined}
                      className={isCore ? 'cortex-nucleus-halo' : undefined}
                    />
                  )}

                  {/* Pinned Orbit Ring */}
                  {!isCore && node.pinned && (
                    <circle
                      cx={0}
                      cy={0}
                      r={r + 4.5}
                      fill="none"
                      stroke={meta.color}
                      strokeWidth={1.3}
                      strokeOpacity={0.7}
                      strokeDasharray="3 2"
                    />
                  )}

                  {/* Main Node Body */}
                  <circle
                    cx={0}
                    cy={0}
                    r={r}
                    fill={isCore ? 'url(#cortex-core-grad)' : 'var(--bg-elevated)'}
                    stroke={
                      isLinkSource
                        ? '#38bdf8'
                        : isSelected
                          ? 'var(--text-primary)'
                          : meta.color
                    }
                    strokeWidth={isCore ? 2.2 : isSelected ? 2.2 : 1.7}
                  />

                  {/* Inner Core Dot / Token Ring */}
                  {isCore ? (
                    <>
                      <circle
                        cx={0}
                        cy={0}
                        r={r - 7}
                        fill="none"
                        stroke="var(--accent-fg)"
                        strokeOpacity={0.35}
                        strokeWidth={1}
                      />
                      <text
                        x={0}
                        y={4}
                        textAnchor="middle"
                        fill="var(--accent-fg)"
                        fontSize={13}
                        fontWeight={700}
                        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                      >
                        {node.title.slice(0, 2).toUpperCase()}
                      </text>
                    </>
                  ) : (
                    <circle
                      cx={0}
                      cy={0}
                      r={Math.max(4, r * 0.36)}
                      fill={meta.color}
                      fillOpacity={node.pinned ? 0.95 : 0.78}
                    />
                  )}

                  {/* Crisp Label Underneath Node */}
                  <text
                    x={0}
                    y={r + 16}
                    textAnchor="middle"
                    fill="var(--text-primary)"
                    fontSize={isCore ? 12.5 : 11}
                    fontWeight={isCore || isSelected || node.pinned ? 600 : 500}
                  >
                    {displayTitle}
                  </text>

                  {/* Unboxed Sub-Metadata Line */}
                  <text
                    x={0}
                    y={r + 29}
                    textAnchor="middle"
                    fill="var(--text-muted)"
                    fontSize={9.5}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    {isCore
                      ? `${graph.nodes.length - 1} nodes · ${graph.activeTokens.toLocaleString()} tok`
                      : `${meta.shortLabel} · ${node.tokens}t`}
                  </text>
                </g>
              );
            })}
          </g>
        </g>
      </svg>

      {/* Link Mode Prompt */}
      {linkSourceNode && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 px-3.5 py-2 rounded-[10px] bg-[var(--bg-elevated)] border border-[#38bdf8]/60 shadow-xl text-[12px]">
          <Link2 className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
          <span className="text-[var(--text-primary)]">
            Click another node to link with{' '}
            <span className="font-semibold">{linkSourceNode.title}</span>
          </span>
          <button
            type="button"
            onClick={onCancelLink}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <X className="w-3 h-3" />
            Cancel
          </button>
        </div>
      )}

      {/* Bottom-Right Zoom & Fit Controls */}
      <div className="absolute bottom-3.5 right-4 z-20 inline-flex items-center gap-1 px-2 py-1 rounded-[9px] bg-[var(--bg-elevated)]/92 border border-[var(--border-subtle)] backdrop-blur-md shadow-sm text-[11px]">
        <button
          type="button"
          onClick={() => zoomBy(0.8)}
          className="p-1 rounded-[5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          aria-label="Zoom out"
          title="Zoom out"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <span className="w-10 text-center font-mono tabular-nums text-[var(--text-muted)]">
          {Math.round(zoomScale * 100)}%
        </span>
        <button
          type="button"
          onClick={() => zoomBy(1.25)}
          className="p-1 rounded-[5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          aria-label="Zoom in"
          title="Zoom in"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <div className="h-3.5 w-px bg-[var(--border-subtle)] mx-0.5" />
        <button
          type="button"
          onClick={() => fitToView(true)}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          aria-label="Fit constellation to view"
          title="Fit all nodes"
        >
          <Maximize2 className="w-3 h-3" />
          <span>Fit</span>
        </button>
      </div>

      {/* Bottom-Left Subtle Legend / Interaction Hint */}
      <div className="pointer-events-none absolute bottom-4 left-4 z-10 text-[10.5px] font-mono text-[var(--text-muted)] opacity-80">
        Drag nodes · Scroll to zoom · Click any node to inspect or pin to context
      </div>
    </div>
  );
};
