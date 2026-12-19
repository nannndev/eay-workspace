import React, { useEffect, useMemo } from 'react';
import * as d3 from 'd3';
import { CortexCodeGraphEdge } from '../../lib/gateway';
import { useCortexFilesGraph } from './useProjectCortex';
import {
  FilesGraphLayoutMode,
  MAX_FILE_GRAPH_NODES,
  SimGraphLink,
  SimGraphNode,
  createFilesSimulation,
} from '../../lib/projects/cortexFilesLayout';

interface UseCortexFilesGraphLayoutArgs {
  graphQuery: ReturnType<typeof useCortexFilesGraph>;
  level: 'folder' | 'file';
  focus: string | undefined;
  layoutMode: FilesGraphLayoutMode;
  hideOrphans: boolean;
  activeLang: string | null;
  selectedFile: string | null;
  simRef: React.MutableRefObject<d3.Simulation<SimGraphNode, SimGraphLink> | null>;
  prevPosRef: React.MutableRefObject<
    Map<string, { x: number; y: number; fx?: number | null; fy?: number | null }>
  >;
  morphRafRef: React.MutableRefObject<number | null>;
  simNodes: SimGraphNode[];
  setSimNodes: React.Dispatch<React.SetStateAction<SimGraphNode[]>>;
}

/** Filters the raw graph, runs the D3 layout (with morphing between modes) and derives node lookups. */
export function useCortexFilesGraphLayout({
  graphQuery,
  level,
  focus,
  layoutMode,
  hideOrphans,
  activeLang,
  selectedFile,
  simRef,
  prevPosRef,
  morphRafRef,
  simNodes,
  setSimNodes,
}: UseCortexFilesGraphLayoutArgs) {
  // Filter raw nodes by Hide Orphans + Active Language before simulation
  const filteredGraph = useMemo(() => {
    const rawNodes = graphQuery.data?.nodes || [];
    const rawEdges = graphQuery.data?.edges || [];
    const capped = level === 'file' ? rawNodes.slice(0, MAX_FILE_GRAPH_NODES) : rawNodes;

    const connectedPaths = new Set<string>();
    for (const e of rawEdges) {
      connectedPaths.add(e.from);
      connectedPaths.add(e.to);
    }

    const nodes = capped.filter((n) => {
      const isOrphan = n.in_degree === 0 && !connectedPaths.has(n.path);
      if (hideOrphans && isOrphan && n.path !== focus && n.path !== selectedFile) {
        return false;
      }
      if (activeLang && (n.lang || '').toLowerCase() !== activeLang.toLowerCase()) {
        if (n.path !== focus && n.path !== selectedFile) return false;
      }
      return true;
    });

    const visibleSet = new Set(nodes.map((n) => n.path));
    const edges = rawEdges.filter((e) => visibleSet.has(e.from) && visibleSet.has(e.to));
    return { nodes, edges };
  }, [graphQuery.data?.nodes, graphQuery.data?.edges, level, hideOrphans, activeLang, focus, selectedFile]);

  // Build & run D3 force/layered/radial simulation with smooth morphing between modes
  useEffect(() => {
    if (morphRafRef.current != null) {
      window.cancelAnimationFrame(morphRafRef.current);
      morphRafRef.current = null;
    }

    if (filteredGraph.nodes.length === 0) {
      setSimNodes([]);
      return;
    }

    const startSnapshot = new Map(prevPosRef.current);

    // Compute fresh target positions for the selected layout mode
    const { simulation, nodes } = createFilesSimulation({
      rawNodes: filteredGraph.nodes,
      rawEdges: filteredGraph.edges,
      level,
      layoutMode,
      focus,
    });

    const targetCoords = new Map<string, { x: number; y: number }>();
    for (const n of nodes) {
      const pinned = startSnapshot.get(n.id);
      if (pinned?.fx != null && pinned?.fy != null) {
        n.fx = pinned.fx;
        n.fy = pinned.fy;
        n.x = pinned.fx;
        n.y = pinned.fy;
      }
      targetCoords.set(n.id, { x: n.x, y: n.y });
    }

    const syncLive = () => {
      const next = nodes.map((n) => ({ ...n }));
      for (const n of nodes) {
        prevPosRef.current.set(n.id, { x: n.x, y: n.y, fx: n.fx, fy: n.fy });
      }
      setSimNodes(next);
    };

    const canMorph =
      startSnapshot.size > 0 &&
      nodes.some((n) => {
        const s = startSnapshot.get(n.id);
        return s != null && Math.hypot(n.x - s.x, n.y - s.y) > 3;
      });

    if (!canMorph) {
      syncLive();
    } else {
      const duration = 380;
      const t0 = performance.now();
      const easeOutQuart = (t: number) => 1 - Math.pow(1 - t, 4);

      const step = (now: number) => {
        const progress = Math.min(1, (now - t0) / duration);
        const eased = easeOutQuart(progress);
        for (const n of nodes) {
          const endPt = targetCoords.get(n.id)!;
          const s = startSnapshot.get(n.id) || endPt;
          n.x = s.x + (endPt.x - s.x) * eased;
          n.y = s.y + (endPt.y - s.y) * eased;
        }
        syncLive();
        if (progress < 1) {
          morphRafRef.current = window.requestAnimationFrame(step);
        } else {
          morphRafRef.current = null;
        }
      };

      morphRafRef.current = window.requestAnimationFrame(step);
    }

    simulation.on('tick', syncLive);
    simRef.current = simulation;

    return () => {
      if (morphRafRef.current != null) {
        window.cancelAnimationFrame(morphRafRef.current);
        morphRafRef.current = null;
      }
      simulation.stop();
      simRef.current = null;
    };
  }, [filteredGraph.nodes, filteredGraph.edges, level, layoutMode, focus]);

  const nodeMap = useMemo(() => {
    const map = new Map<string, SimGraphNode>();
    for (const n of simNodes) map.set(n.id, n);
    return map;
  }, [simNodes]);

  const visibleEdges = useMemo<CortexCodeGraphEdge[]>(() => {
    return filteredGraph.edges.filter((e) => nodeMap.has(e.from) && nodeMap.has(e.to));
  }, [filteredGraph.edges, nodeMap]);

  // Languages across all unfiltered nodes so legend pills stay stable when filtering
  const languagesPresent = useMemo(() => {
    const counts = new Map<string, number>();
    const baseNodes =
      level === 'file'
        ? (graphQuery.data?.nodes || []).slice(0, MAX_FILE_GRAPH_NODES)
        : graphQuery.data?.nodes || [];
    for (const n of baseNodes) {
      if (n.lang) counts.set(n.lang, (counts.get(n.lang) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 9);
  }, [graphQuery.data?.nodes, level]);

  const hotspots = useMemo(() => {
    return [...simNodes]
      .sort((a, b) => b.data.in_degree - a.data.in_degree || b.data.symbol_count - a.data.symbol_count)
      .slice(0, 8);
  }, [simNodes]);

  return { nodeMap, visibleEdges, languagesPresent, hotspots };
}
