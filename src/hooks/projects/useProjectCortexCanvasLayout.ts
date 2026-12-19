import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  CortexGraphData,
  CortexGraphNode,
  CortexLayoutMode,
} from '../../lib/projects/cortexModel';
import {
  computeDeterministicTarget,
  nodeRadius,
  SimLink,
  SimNode,
} from '../../lib/projects/projectCortexCanvasLayout';

/** Layout simulation, morphing, zoom/pan, auto-fit and node drag for ProjectCortexCanvas. */
export function useProjectCortexCanvasLayout(graph: CortexGraphData, layoutMode: CortexLayoutMode) {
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

  return {
    containerRef,
    svgRef,
    viewportRef,
    hoveredId,
    setHoveredId,
    zoomScale,
    positions,
    fitToView,
    zoomBy,
    handleNodePointerDown,
  };
}
