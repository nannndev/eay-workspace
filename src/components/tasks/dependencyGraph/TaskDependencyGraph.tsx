import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { GitFork } from 'lucide-react';
import { ProjectTaskRecord } from '../../../types/tasks';
import {
  ForcePresetTargetLayout,
  GraphLayoutPreset,
  TaskReadinessKind,
  collectTaskLineage,
  computeCriticalPath,
  computeDagLayout,
  computeForcePresetTargets,
  computeReadinessSummary,
  computeRectBoundaryAnchor,
  isForceLayoutPreset,
} from '../../../lib/tasks/dagLayout';
import {
  ForceSimLink,
  ForceSimNode,
  GraphNodePos,
  LAYOUT_PRESETS,
  d3HorizontalLink,
} from '../../../lib/tasks/taskDependencyGraphConstants';
import { useTaskDependencyGraphForceSim } from '../../../hooks/tasks/useTaskDependencyGraphForceSim';
import { useTaskDependencyGraphZoom } from '../../../hooks/tasks/useTaskDependencyGraphZoom';
import { TaskDependencyGraphHud } from './TaskDependencyGraphHud';
import { TaskDependencyGraphGuides } from './TaskDependencyGraphGuides';
import { TaskDependencyGraphEdges } from './TaskDependencyGraphEdges';
import { TaskDependencyGraphNodes } from './TaskDependencyGraphNodes';
import { TaskDependencyGraphFooter } from './TaskDependencyGraphFooter';

export type GraphLayoutMode = GraphLayoutPreset;

interface TaskDependencyGraphProps {
  tasks: ProjectTaskRecord[];
  selectedTaskId: string | null;
  onSelectTask: (taskId: string) => void;
  onRunTask?: (task: ProjectTaskRecord) => void;
  onAddDependency?: (taskId: string, blockerId: string) => Promise<void>;
  onRemoveDependency?: (taskId: string, blockerId: string) => Promise<void>;
}

export const TaskDependencyGraph: React.FC<TaskDependencyGraphProps> = ({
  tasks,
  selectedTaskId,
  onSelectTask,
  onRunTask,
  onAddDependency,
  onRemoveDependency,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const viewportRef = useRef<SVGGElement | null>(null);
  const zoomBehaviorRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const simulationRef = useRef<d3.Simulation<ForceSimNode, ForceSimLink> | null>(null);

  const layoutMenuRef = useRef<HTMLDivElement | null>(null);

  const [layoutMode, setLayoutMode] = useState<GraphLayoutMode>('dag');
  const [layoutMenuOpen, setLayoutMenuOpen] = useState(false);
  const [simResetSeed, setSimResetSeed] = useState(0);
  const [zoomScale, setZoomScale] = useState(1);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [readinessFocus, setReadinessFocus] = useState<TaskReadinessKind | 'all'>('all');
  const [showCriticalPath, setShowCriticalPath] = useState(false);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [linkSourceId, setLinkSourceId] = useState<string | null>(null);
  const [linkBusy, setLinkBusy] = useState(false);

  // Force simulation node coordinates (center points converted to top-left for card positioning)
  const [forcePositions, setForcePositions] = useState<Map<string, { x: number; y: number }>>(
    () => new Map()
  );

  const dagLayout = useMemo(() => computeDagLayout(tasks), [tasks]);
  const summary = useMemo(() => computeReadinessSummary(tasks), [tasks]);
  const criticalPath = useMemo(() => computeCriticalPath(tasks), [tasks]);
  const taskById = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);

  const isForceMode = isForceLayoutPreset(layoutMode);
  const activePresetMeta = useMemo(
    () => LAYOUT_PRESETS.find((p) => p.id === layoutMode) || LAYOUT_PRESETS[0],
    [layoutMode]
  );

  const presetTargets: ForcePresetTargetLayout | null = useMemo(() => {
    if (!isForceLayoutPreset(layoutMode)) return null;
    return computeForcePresetTargets(dagLayout, layoutMode);
  }, [dagLayout, layoutMode]);

  // Close layout menu on outside pointer click
  useEffect(() => {
    if (!layoutMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (layoutMenuRef.current && !layoutMenuRef.current.contains(e.target as Node)) {
        setLayoutMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [layoutMenuOpen]);

  // Escape closes layout menu, cancels link-creation mode, or clears edge selection
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (layoutMenuOpen) {
          setLayoutMenuOpen(false);
        } else if (linkSourceId) {
          setLinkSourceId(null);
        } else if (selectedEdgeId) {
          setSelectedEdgeId(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [layoutMenuOpen, linkSourceId, selectedEdgeId]);

  useTaskDependencyGraphForceSim({
    layoutMode,
    dagLayout,
    presetTargets,
    simResetSeed,
    simulationRef,
    setForcePositions,
  });

  // Unified node coordinates depending on active D3 layout preset
  const nodes: GraphNodePos[] = useMemo(() => {
    return dagLayout.nodes.map((n) => {
      const fp = isForceMode ? forcePositions.get(n.task.id) : undefined;
      return {
        id: n.task.id,
        task: n.task,
        layer: n.layer,
        x: fp ? fp.x : n.x,
        y: fp ? fp.y : n.y,
        width: n.width,
        height: n.height,
        readiness: n.readiness,
      };
    });
  }, [dagLayout.nodes, isForceMode, forcePositions]);

  const nodeById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const usesHorizontalFlow = layoutMode === 'dag' || layoutMode === 'force-tree';

  const edges = useMemo(() => {
    return dagLayout.edges
      .map((e) => {
        const src = nodeById.get(e.fromId);
        const dst = nodeById.get(e.toId);
        if (!src || !dst) return null;

        if (usesHorizontalFlow) {
          const fromX = src.x + src.width;
          const fromY = src.y + src.height / 2;
          const toX = dst.x;
          const toY = dst.y + dst.height / 2;
          const pathD =
            d3HorizontalLink({
              source: [fromX, fromY],
              target: [toX, toY],
            }) || '';
          return { ...e, fromX, fromY, toX, toY, pathD };
        }

        // Non-linear layouts (Radial, Circle, Organic): intersect card boundary toward target
        const srcCx = src.x + src.width / 2;
        const srcCy = src.y + src.height / 2;
        const dstCx = dst.x + dst.width / 2;
        const dstCy = dst.y + dst.height / 2;
        const start = computeRectBoundaryAnchor(src, dstCx, dstCy, 2);
        const end = computeRectBoundaryAnchor(dst, srcCx, srcCy, 4);

        const dx = end.x - start.x;
        const dy = end.y - start.y;
        const dist = Math.hypot(dx, dy) || 1;
        const curveOffset = Math.min(48, dist * 0.14);
        const mx = (start.x + end.x) / 2 - (dy / dist) * curveOffset;
        const my = (start.y + end.y) / 2 + (dx / dist) * curveOffset;
        const pathD = `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;

        return { ...e, fromX: start.x, fromY: start.y, toX: end.x, toY: end.y, pathD };
      })
      .filter((e): e is NonNullable<typeof e> => e !== null);
  }, [dagLayout.edges, nodeById, usesHorizontalFlow]);

  const { fitToView, zoomBy } = useTaskDependencyGraphZoom({
    containerRef,
    svgRef,
    viewportRef,
    zoomBehaviorRef,
    nodes,
    tasks,
    layoutMode,
    simResetSeed,
    setZoomScale,
  });

  // Drag node handler for any Force-Directed layout preset
  const startForceNodeDrag = (e: React.PointerEvent, nodeId: string) => {
    if (!isForceMode) return;
    const sim = simulationRef.current;
    const svgEl = svgRef.current;
    if (!sim || !svgEl) return;

    const simNode = sim.nodes().find((n) => n.id === nodeId);
    if (!simNode) return;

    e.stopPropagation();
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startNodeX = simNode.x;
    const startNodeY = simNode.y;
    const transform = d3.zoomTransform(svgEl);
    let moved = false;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startClientX) / transform.k;
      const dy = (ev.clientY - startClientY) / transform.k;
      if (Math.hypot(dx, dy) > 3) {
        if (!moved) {
          moved = true;
          sim.alphaTarget(0.25).restart();
        }
        simNode.fx = startNodeX + dx;
        simNode.fy = startNodeY + dy;
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (moved) {
        sim.alphaTarget(0);
        simNode.fx = null;
        simNode.fy = null;
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const lineage = useMemo(
    () => collectTaskLineage(tasks, hoveredId || selectedTaskId),
    [tasks, hoveredId, selectedTaskId]
  );

  const selectedEdge = useMemo(
    () => edges.find((e) => e.id === selectedEdgeId) || null,
    [edges, selectedEdgeId]
  );

  const handleNodeClick = async (task: ProjectTaskRecord) => {
    if (linkSourceId && onAddDependency) {
      if (linkSourceId === task.id) {
        setLinkSourceId(null);
        return;
      }
      setLinkBusy(true);
      try {
        await onAddDependency(task.id, linkSourceId);
      } finally {
        setLinkBusy(false);
        setLinkSourceId(null);
      }
      return;
    }
    setSelectedEdgeId(null);
    onSelectTask(task.id);
  };

  const handleRemoveSelectedEdge = async () => {
    if (!selectedEdge || !onRemoveDependency) return;
    setLinkBusy(true);
    try {
      await onRemoveDependency(selectedEdge.toId, selectedEdge.fromId);
      setSelectedEdgeId(null);
    } finally {
      setLinkBusy(false);
    }
  };

  if (tasks.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-[13px] text-[var(--text-muted)]">
        <GitFork className="w-7 h-7 mb-2.5 opacity-60" />
        <p className="font-medium text-[var(--text-primary)]">No dependency graph yet</p>
        <p className="text-[12px] mt-1 max-w-sm">
          Create tasks and connect upstream blockers to visualize ready-to-work frontiers vs.
          blocked chains.
        </p>
      </div>
    );
  }

  const linkSourceTask = linkSourceId ? taskById.get(linkSourceId) : null;

  return (
    <div
      ref={containerRef}
      className="relative flex-1 min-h-0 overflow-hidden bg-[var(--bg-canvas)] select-none"
      style={{
        backgroundImage: 'radial-gradient(circle, var(--border-subtle) 1px, transparent 1px)',
        backgroundSize: '20px 20px',
      }}
    >
      {/* Top Floating Graph HUD */}
      <TaskDependencyGraphHud
        layoutMenuRef={layoutMenuRef}
        layoutMenuOpen={layoutMenuOpen}
        setLayoutMenuOpen={setLayoutMenuOpen}
        activePresetMeta={activePresetMeta}
        isForceMode={isForceMode}
        setSimResetSeed={setSimResetSeed}
        layoutMode={layoutMode}
        setLayoutMode={setLayoutMode}
        summary={summary}
        readinessFocus={readinessFocus}
        setReadinessFocus={setReadinessFocus}
        criticalPath={criticalPath}
        showCriticalPath={showCriticalPath}
        setShowCriticalPath={setShowCriticalPath}
        nodes={nodes}
        zoomBy={zoomBy}
        zoomScale={zoomScale}
        fitToView={fitToView}
      />

      {/* Main D3 Interactive SVG Canvas */}
      <svg
        ref={svgRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        role="img"
        aria-label="Task dependency directed graph"
        onClick={() => {
          setSelectedEdgeId(null);
          if (linkSourceId) setLinkSourceId(null);
        }}
      >
        <defs>
          <marker
            id="d3-arrow-blocking"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="var(--status-warn)" />
          </marker>
          <marker
            id="d3-arrow-resolved"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="var(--status-ok)" />
          </marker>
          <marker
            id="d3-arrow-downstream"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="#38bdf8" />
          </marker>
          <marker
            id="d3-arrow-critical"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="7.5"
            markerHeight="7.5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="var(--status-err)" />
          </marker>
        </defs>

        <g ref={viewportRef}>
          <TaskDependencyGraphGuides
            layoutMode={layoutMode}
            dagLayout={dagLayout}
            presetTargets={presetTargets}
          />

          {/* Directed Edges (horizontal Bezier in DAG/Tree, smart perimeter arcs in Radial/Circle/Organic) */}
          <TaskDependencyGraphEdges
            edges={edges}
            showCriticalPath={showCriticalPath}
            criticalPath={criticalPath}
            selectedEdgeId={selectedEdgeId}
            lineage={lineage}
            readinessFocus={readinessFocus}
            nodeById={nodeById}
            setSelectedEdgeId={setSelectedEdgeId}
          />

          {/* Interactive Task Nodes */}
          <TaskDependencyGraphNodes
            nodes={nodes}
            selectedTaskId={selectedTaskId}
            linkSourceId={linkSourceId}
            lineage={lineage}
            showCriticalPath={showCriticalPath}
            criticalPath={criticalPath}
            readinessFocus={readinessFocus}
            usesHorizontalFlow={usesHorizontalFlow}
            startForceNodeDrag={startForceNodeDrag}
            handleNodeClick={handleNodeClick}
            setHoveredId={setHoveredId}
            onRunTask={onRunTask}
            onAddDependency={onAddDependency}
            setSelectedEdgeId={setSelectedEdgeId}
            setLinkSourceId={setLinkSourceId}
          />
        </g>
      </svg>

      <TaskDependencyGraphFooter
        linkSourceTask={linkSourceTask}
        linkBusy={linkBusy}
        setLinkSourceId={setLinkSourceId}
        selectedEdge={selectedEdge}
        taskById={taskById}
        onRemoveDependency={onRemoveDependency}
        handleRemoveSelectedEdge={handleRemoveSelectedEdge}
        setSelectedEdgeId={setSelectedEdgeId}
        isForceMode={isForceMode}
        activePresetMeta={activePresetMeta}
      />
    </div>
  );
};
