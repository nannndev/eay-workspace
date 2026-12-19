import React, { useCallback, useEffect, useRef } from 'react';
import * as d3 from 'd3';
import { FilesGraphLayoutMode, SimGraphLink, SimGraphNode } from '../../lib/projects/cortexFilesLayout';

interface UseCortexFilesGraphCameraArgs {
  containerRef: React.MutableRefObject<HTMLDivElement | null>;
  svgRef: React.MutableRefObject<SVGSVGElement | null>;
  viewportRef: React.MutableRefObject<SVGGElement | null>;
  zoomBehaviorRef: React.MutableRefObject<d3.ZoomBehavior<SVGSVGElement, unknown> | null>;
  simRef: React.MutableRefObject<d3.Simulation<SimGraphNode, SimGraphLink> | null>;
  prevPosRef: React.MutableRefObject<
    Map<string, { x: number; y: number; fx?: number | null; fy?: number | null }>
  >;
  simNodes: SimGraphNode[];
  setSimNodes: React.Dispatch<React.SetStateAction<SimGraphNode[]>>;
  nodeMap: Map<string, SimGraphNode>;
  zoomScale: number;
  setZoomScale: React.Dispatch<React.SetStateAction<number>>;
  level: 'folder' | 'file';
  focus: string | undefined;
  layoutMode: FilesGraphLayoutMode;
}

/** D3 zoom/pan camera (fit, pan-to-node, auto-fit on resize) and pointer drag-to-pin for graph nodes. */
export function useCortexFilesGraphCamera({
  containerRef,
  svgRef,
  viewportRef,
  zoomBehaviorRef,
  simRef,
  prevPosRef,
  simNodes,
  setSimNodes,
  nodeMap,
  zoomScale,
  setZoomScale,
  level,
  focus,
  layoutMode,
}: UseCortexFilesGraphCameraArgs) {
  // Fit bounding box of all simulated nodes nicely inside container
  const fitToView = useCallback(
    (animate = true) => {
      const svgEl = svgRef.current;
      const containerEl = containerRef.current;
      const zoom = zoomBehaviorRef.current;
      if (!svgEl || !containerEl || !zoom || simNodes.length === 0) return;

      const cw = containerEl.clientWidth || 920;
      const ch = containerEl.clientHeight || 560;

      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const n of simNodes) {
        minX = Math.min(minX, n.x - n.r - 56);
        maxX = Math.max(maxX, n.x + n.r + 56);
        minY = Math.min(minY, n.y - n.r - 44);
        maxY = Math.max(maxY, n.y + n.r + 52);
      }

      const contentW = Math.max(220, maxX - minX);
      const contentH = Math.max(220, maxY - minY);
      const scale = Math.max(
        0.38,
        Math.min(1.25, Math.min((cw - 72) / contentW, (ch - 96) / contentH))
      );
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const tx = cw / 2 - cx * scale;
      const ty = ch / 2 - cy * scale;

      const transform = d3.zoomIdentity.translate(tx, ty).scale(scale);
      const sel = d3.select(svgEl);
      if (animate) {
        sel.transition().duration(260).call(zoom.transform, transform);
      } else {
        sel.call(zoom.transform, transform);
      }
    },
    [simNodes]
  );

  // Pan & center smoothly onto a specific node
  const panToNode = useCallback((path: string) => {
    const target = nodeMap.get(path);
    const svgEl = svgRef.current;
    const containerEl = containerRef.current;
    const zoom = zoomBehaviorRef.current;
    if (!target || !svgEl || !containerEl || !zoom) return;

    const cw = containerEl.clientWidth || 920;
    const ch = containerEl.clientHeight || 560;
    const scale = Math.max(zoomScale, 1.05);
    const tx = cw / 2 - target.x * scale;
    const ty = ch / 2 - target.y * scale;
    d3.select(svgEl)
      .transition()
      .duration(280)
      .call(zoom.transform, d3.zoomIdentity.translate(tx, ty).scale(scale));
  }, [nodeMap, zoomScale]);

  // Attach D3 zoom/pan behavior to SVG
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
      .scaleExtent([0.28, 3.2])
      .filter((event: Event) => {
        if (event.type === 'wheel') return true;
        const target = event.target as HTMLElement | null;
        if (target?.closest('g[data-node]')) return false;
        return !(event as MouseEvent).button;
      })
      .on('zoom', (event: d3.D3ZoomEvent<SVGSVGElement, unknown>) => {
        d3.select(vpEl).attr('transform', event.transform.toString());
        setZoomScale(event.transform.k);
      });

    zoomBehaviorRef.current = zoom;
    d3.select(svgEl).call(zoom).on('dblclick.zoom', null);

    return () => {
      d3.select(svgEl).on('.zoom', null);
      zoomBehaviorRef.current = null;
    };
  }, [simNodes.length > 0]);

  // Auto-fit whenever level, focus, layout mode, or container height (Full View) changes
  useEffect(() => {
    if (simNodes.length > 0) {
      fitToView(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, focus, layoutMode, simNodes.length > 0]);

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

  // Pointer drag for individual nodes (pins fx/fy smoothly)
  const dragStateRef = useRef<{
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const handleNodePointerDown = (e: React.PointerEvent<SVGGElement>, node: SimGraphNode) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    (e.currentTarget as SVGGElement).setPointerCapture?.(e.pointerId);
    dragStateRef.current = {
      id: node.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: node.x,
      origY: node.y,
      moved: false,
    };
  };

  const handleNodePointerMove = (e: React.PointerEvent<SVGGElement>) => {
    const st = dragStateRef.current;
    if (!st) return;
    const dx = (e.clientX - st.startClientX) / Math.max(0.25, zoomScale);
    const dy = (e.clientY - st.startClientY) / Math.max(0.25, zoomScale);
    if (!st.moved && Math.hypot(dx, dy) < 4) return;
    st.moved = true;

    const nextX = st.origX + dx;
    const nextY = st.origY + dy;
    prevPosRef.current.set(st.id, { x: nextX, y: nextY, fx: nextX, fy: nextY });

    const sim = simRef.current;
    if (sim) {
      const target = sim.nodes().find((n) => n.id === st.id);
      if (target) {
        target.fx = nextX;
        target.fy = nextY;
        target.x = nextX;
        target.y = nextY;
      }
      sim.alpha(0.22).restart();
    } else {
      setSimNodes((curr) =>
        curr.map((n) => (n.id === st.id ? { ...n, x: nextX, y: nextY, fx: nextX, fy: nextY } : n))
      );
    }
  };

  const wasDraggedRef = useRef(false);

  const handleNodePointerUp = (e: React.PointerEvent<SVGGElement>) => {
    const st = dragStateRef.current;
    dragStateRef.current = null;
    (e.currentTarget as SVGGElement).releasePointerCapture?.(e.pointerId);
    if (st && st.moved) {
      wasDraggedRef.current = true;
      simRef.current?.alphaTarget(0);
    }
  };

  const unpinNode = useCallback((id: string) => {
    const prev = prevPosRef.current.get(id);
    if (prev) prevPosRef.current.set(id, { x: prev.x, y: prev.y, fx: null, fy: null });
    const sim = simRef.current;
    if (sim) {
      const target = sim.nodes().find((n) => n.id === id);
      if (target) {
        target.fx = null;
        target.fy = null;
      }
      sim.alpha(0.25).restart();
    } else {
      setSimNodes((curr) => curr.map((n) => (n.id === id ? { ...n, fx: null, fy: null } : n)));
    }
  }, []);

  return {
    fitToView,
    panToNode,
    handleNodePointerDown,
    handleNodePointerMove,
    handleNodePointerUp,
    wasDraggedRef,
    unpinNode,
  };
}
