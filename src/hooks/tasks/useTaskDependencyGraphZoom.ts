import React, { useCallback, useEffect } from 'react';
import * as d3 from 'd3';
import { ProjectTaskRecord } from '../../types/tasks';
import { GraphNodePos } from '../../lib/tasks/taskDependencyGraphConstants';
import type { GraphLayoutMode } from '../../components/tasks/dependencyGraph/TaskDependencyGraph';

interface UseTaskDependencyGraphZoomArgs {
  containerRef: React.RefObject<HTMLDivElement | null>;
  svgRef: React.RefObject<SVGSVGElement | null>;
  viewportRef: React.RefObject<SVGGElement | null>;
  zoomBehaviorRef: React.MutableRefObject<d3.ZoomBehavior<SVGSVGElement, unknown> | null>;
  nodes: GraphNodePos[];
  tasks: ProjectTaskRecord[];
  layoutMode: GraphLayoutMode;
  simResetSeed: number;
  setZoomScale: React.Dispatch<React.SetStateAction<number>>;
}

export function useTaskDependencyGraphZoom({
  containerRef,
  svgRef,
  viewportRef,
  zoomBehaviorRef,
  nodes,
  tasks,
  layoutMode,
  simResetSeed,
  setZoomScale,
}: UseTaskDependencyGraphZoomArgs) {
  // Initialize D3 Zoom & Pan on the SVG canvas
  const fitToView = useCallback(
    (animate = true) => {
      const svgEl = svgRef.current;
      const containerEl = containerRef.current;
      const zoomBehavior = zoomBehaviorRef.current;
      if (!svgEl || !containerEl || !zoomBehavior || nodes.length === 0) return;

      const cw = containerEl.clientWidth || 920;
      const ch = containerEl.clientHeight || 520;
      const hudTopPad = 68;
      const pad = 40;

      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const n of nodes) {
        minX = Math.min(minX, n.x);
        minY = Math.min(minY, n.y);
        maxX = Math.max(maxX, n.x + n.width);
        maxY = Math.max(maxY, n.y + n.height);
      }

      const contentW = Math.max(1, maxX - minX);
      const contentH = Math.max(1, maxY - minY);
      const availW = Math.max(200, cw - pad * 2);
      const availH = Math.max(200, ch - hudTopPad - pad);

      const scale = Math.max(0.45, Math.min(1.05, Math.min(availW / contentW, availH / contentH)));
      const tx = (cw - contentW * scale) / 2 - minX * scale;
      const ty = hudTopPad + (availH - contentH * scale) / 2 - minY * scale;

      const transform = d3.zoomIdentity.translate(tx, ty).scale(scale);
      const selection = d3.select(svgEl);
      if (animate) {
        selection.transition().duration(240).call(zoomBehavior.transform, transform);
      } else {
        selection.call(zoomBehavior.transform, transform);
      }
    },
    [nodes]
  );

  useEffect(() => {
    const svgEl = svgRef.current;
    const viewportEl = viewportRef.current;
    if (!svgEl || !viewportEl) return;

    const zoomBehavior = d3
      .zoom<SVGSVGElement, unknown>()
      .extent(() => [
        [0, 0],
        [
          containerRef.current?.clientWidth || 920,
          containerRef.current?.clientHeight || 520,
        ],
      ])
      .scaleExtent([0.35, 2.0])
      .filter((event: Event) => {
        // Allow wheel zoom everywhere, but don't hijack clicks on buttons/controls inside nodes
        if (event.type === 'wheel') return true;
        const target = event.target as HTMLElement | null;
        if (target?.closest('[data-graph-interactive="true"]')) return false;
        return !(event as MouseEvent).button;
      })
      .on('zoom', (event: d3.D3ZoomEvent<SVGSVGElement, unknown>) => {
        d3.select(viewportEl).attr('transform', event.transform.toString());
        setZoomScale(event.transform.k);
      });

    zoomBehaviorRef.current = zoomBehavior;
    const selection = d3.select(svgEl);
    selection.call(zoomBehavior);

    return () => {
      selection.on('.zoom', null);
    };
  }, [tasks.length]);

  // Fit graph automatically when project tasks count, preset, or reset seed changes
  const graphSignature = `${layoutMode}:${simResetSeed}:${tasks.map((t) => t.id).join(',')}`;
  useEffect(() => {
    if (tasks.length === 0) return;
    const raf = window.requestAnimationFrame(() => fitToView(false));
    return () => window.cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graphSignature]);

  const zoomBy = (factor: number) => {
    const svgEl = svgRef.current;
    const zoomBehavior = zoomBehaviorRef.current;
    if (!svgEl || !zoomBehavior) return;
    d3.select(svgEl).transition().duration(180).call(zoomBehavior.scaleBy, factor);
  };

  return { fitToView, zoomBy };
}
