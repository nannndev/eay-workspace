import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  CheckCircle2,
  Flame,
  GitFork,
  Link2,
  Lock,
  Maximize2,
  Play,
  Sparkles,
  Unlink,
  Workflow,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ProjectTaskRecord, TASK_STATUS_META } from '../../types/tasks';
import {
  DAG_COL_GAP,
  DAG_NODE_HEIGHT,
  DAG_NODE_WIDTH,
  DAG_PAD,
  TaskReadinessKind,
  collectTaskLineage,
  computeCriticalPath,
  computeDagLayout,
  computeReadinessSummary,
} from './dagLayout';
import { AssigneeChip, TaskChecklistBar, TaskPriorityBars, TaskStatusGlyph } from './TaskPrimitives';

export type GraphLayoutMode = 'dag' | 'force';

interface TaskDependencyGraphProps {
  tasks: ProjectTaskRecord[];
  selectedTaskId: string | null;
  onSelectTask: (taskId: string) => void;
  onRunTask?: (task: ProjectTaskRecord) => void;
  onAddDependency?: (taskId: string, blockerId: string) => Promise<void>;
  onRemoveDependency?: (taskId: string, blockerId: string) => Promise<void>;
}

interface GraphNodePos {
  id: string;
  task: ProjectTaskRecord;
  layer: number;
  x: number;
  y: number;
  width: number;
  height: number;
  readiness: TaskReadinessKind;
}

interface ForceSimNode extends d3.SimulationNodeDatum {
  id: string;
  layer: number;
  targetX: number;
  targetY: number;
  x: number;
  y: number;
}

interface ForceSimLink extends d3.SimulationLinkDatum<ForceSimNode> {
  id: string;
  source: string | ForceSimNode;
  target: string | ForceSimNode;
  resolved: boolean;
}

const READINESS_META: Record<
  TaskReadinessKind,
  {
    label: string;
    shortLabel: string;
    color: string;
    borderStyle: 'solid' | 'dashed';
  }
> = {
  ready_to_work: {
    label: 'Ready to work',
    shortLabel: 'Ready',
    color: 'var(--status-ok)',
    borderStyle: 'solid',
  },
  blocked: {
    label: 'Blocked',
    shortLabel: 'Blocked',
    color: 'var(--status-warn)',
    borderStyle: 'dashed',
  },
  in_progress: {
    label: 'In progress',
    shortLabel: 'Running',
    color: 'var(--accent-secondary)',
    borderStyle: 'solid',
  },
  in_review: {
    label: 'In review',
    shortLabel: 'Review',
    color: 'var(--status-warn)',
    borderStyle: 'solid',
  },
  done: {
    label: 'Done',
    shortLabel: 'Done',
    color: 'var(--status-ok)',
    borderStyle: 'solid',
  },
  cancelled: {
    label: 'Cancelled',
    shortLabel: 'Cancelled',
    color: 'var(--text-muted)',
    borderStyle: 'dashed',
  },
};

/**
 * Generates a smooth D3 horizontal cubic Bezier path between two points.
 */
const d3HorizontalLink = d3
  .linkHorizontal<
    { source: [number, number]; target: [number, number] },
    [number, number]
  >()
  .x((d) => d[0])
  .y((d) => d[1]);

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

  const [layoutMode, setLayoutMode] = useState<GraphLayoutMode>('dag');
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

  // Escape cancels link-creation mode or clears edge selection
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (linkSourceId) {
          setLinkSourceId(null);
        } else if (selectedEdgeId) {
          setSelectedEdgeId(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [linkSourceId, selectedEdgeId]);

  // Run D3 Force Simulation when in 'force' mode
  useEffect(() => {
    if (layoutMode !== 'force') {
      simulationRef.current?.stop();
      simulationRef.current = null;
      return;
    }

    const simNodes: ForceSimNode[] = dagLayout.nodes.map((n) => ({
      id: n.task.id,
      layer: n.layer,
      targetX: n.x + n.width / 2,
      targetY: n.y + n.height / 2,
      x: n.x + n.width / 2,
      y: n.y + n.height / 2,
    }));

    const simLinks: ForceSimLink[] = dagLayout.edges.map((e) => ({
      id: e.id,
      source: e.fromId,
      target: e.toId,
      resolved: e.resolved,
    }));

    const simulation = d3
      .forceSimulation<ForceSimNode>(simNodes)
      .force(
        'link',
        d3
          .forceLink<ForceSimNode, ForceSimLink>(simLinks)
          .id((d) => d.id)
          .distance(DAG_NODE_WIDTH + 90)
          .strength(0.55)
      )
      .force('charge', d3.forceManyBody<ForceSimNode>().strength(-780))
      .force(
        'collide',
        d3.forceCollide<ForceSimNode>().radius(Math.hypot(DAG_NODE_WIDTH, DAG_NODE_HEIGHT) * 0.54)
      )
      .force(
        'x',
        d3.forceX<ForceSimNode>((d) => d.targetX).strength(0.45)
      )
      .force(
        'y',
        d3.forceY<ForceSimNode>((d) => d.targetY).strength(0.18)
      )
      .alphaDecay(0.05);

    // Pre-tick slightly so initial paint is already settled and balanced
    for (let i = 0; i < 45; i += 1) {
      simulation.tick();
    }

    const syncPositions = () => {
      const next = new Map<string, { x: number; y: number }>();
      for (const n of simNodes) {
        next.set(n.id, {
          x: n.x - DAG_NODE_WIDTH / 2,
          y: n.y - DAG_NODE_HEIGHT / 2,
        });
      }
      setForcePositions(next);
    };

    syncPositions();
    simulation.on('tick', syncPositions);
    simulationRef.current = simulation;

    return () => {
      simulation.stop();
      simulationRef.current = null;
    };
  }, [layoutMode, dagLayout]);

  // Unified node coordinates depending on active D3 layout engine
  const nodes: GraphNodePos[] = useMemo(() => {
    return dagLayout.nodes.map((n) => {
      const fp = layoutMode === 'force' ? forcePositions.get(n.task.id) : undefined;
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
  }, [dagLayout.nodes, layoutMode, forcePositions]);

  const nodeById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const edges = useMemo(() => {
    return dagLayout.edges
      .map((e) => {
        const src = nodeById.get(e.fromId);
        const dst = nodeById.get(e.toId);
        if (!src || !dst) return null;
        return {
          ...e,
          fromX: src.x + src.width,
          fromY: src.y + src.height / 2,
          toX: dst.x,
          toY: dst.y + dst.height / 2,
        };
      })
      .filter((e): e is NonNullable<typeof e> => e !== null);
  }, [dagLayout.edges, nodeById]);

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

  // Fit graph automatically when project tasks count or layout mode changes
  const graphSignature = `${layoutMode}:${tasks.map((t) => t.id).join(',')}`;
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

  // Drag node handler for Force Physics layout mode
  const startForceNodeDrag = (e: React.PointerEvent, nodeId: string) => {
    if (layoutMode !== 'force') return;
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
      <div className="absolute top-3 left-4 right-4 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        {/* Left: Layout Switcher + Readiness Filter Buckets */}
        <div className="pointer-events-auto inline-flex flex-wrap items-center gap-2 px-2.5 py-1.5 rounded-[10px] bg-[var(--bg-elevated)]/95 border border-[var(--border-subtle)] backdrop-blur-md shadow-sm text-[11.5px]">
          {/* D3 Layout Mode Toggle */}
          <div
            className="inline-flex items-center p-0.5 rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]"
            role="group"
            aria-label="Graph layout mode"
          >
            <button
              type="button"
              onClick={() => setLayoutMode('dag')}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[5px] text-[11px] font-medium transition-colors ${
                layoutMode === 'dag'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
              }`}
              title="Deterministic topological wave DAG"
            >
              <Workflow className="w-3 h-3" />
              DAG
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('force')}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[5px] text-[11px] font-medium transition-colors ${
                layoutMode === 'force'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
              }`}
              title="Interactive D3 force-directed physics graph (drag nodes)"
            >
              <GitFork className="w-3 h-3" />
              Force
            </button>
          </div>

          <div className="h-3.5 w-px bg-[var(--border-subtle)]" />

          {/* Interactive Blocked vs Ready-to-Work Focus Counters */}
          <div className="inline-flex items-center gap-1 flex-wrap" role="group" aria-label="Highlight readiness state">
            {(
              [
                {
                  id: 'ready_to_work',
                  label: 'Ready to work',
                  count: summary.readyToWork,
                  color: 'var(--status-ok)',
                },
                {
                  id: 'blocked',
                  label: 'Blocked',
                  count: summary.blocked,
                  color: 'var(--status-warn)',
                },
                {
                  id: 'in_progress',
                  label: 'Running',
                  count: summary.inProgress,
                  color: 'var(--accent-secondary)',
                },
                {
                  id: 'done',
                  label: 'Done',
                  count: summary.done,
                  color: 'var(--text-muted)',
                },
              ] as const
            ).map((bucket) => {
              const active = readinessFocus === bucket.id;
              return (
                <button
                  key={bucket.id}
                  type="button"
                  onClick={() =>
                    setReadinessFocus((curr) => (curr === bucket.id ? 'all' : bucket.id))
                  }
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] text-[11px] transition-colors ${
                    active
                      ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] font-semibold ring-1 ring-[var(--border-strong)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                  title={`Spotlight ${bucket.label.toLowerCase()} tasks`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ background: bucket.color }}
                  />
                  <span>{bucket.label}</span>
                  <span className="font-mono tabular-nums text-[10.5px] opacity-85">
                    {bucket.count}
                  </span>
                </button>
              );
            })}
          </div>

          {criticalPath.length >= 2 && (
            <>
              <div className="h-3.5 w-px bg-[var(--border-subtle)]" />
              <button
                type="button"
                onClick={() => setShowCriticalPath((v) => !v)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[11px] font-medium transition-colors ${
                  showCriticalPath
                    ? 'bg-[rgba(239,68,68,0.14)] text-[var(--status-err)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
                title="Highlight the longest unresolved blocking chain"
              >
                <Flame className="w-3 h-3" />
                Critical path
                <span className="font-mono tabular-nums text-[10.5px]">
                  ({criticalPath.length})
                </span>
              </button>
            </>
          )}
        </div>

        {/* Right: Edge Stats & D3 Zoom Controls */}
        <div className="pointer-events-auto inline-flex items-center gap-2 px-2.5 py-1.5 rounded-[10px] bg-[var(--bg-elevated)]/95 border border-[var(--border-subtle)] backdrop-blur-md shadow-sm text-[11px]">
          <span className="font-mono tabular-nums text-[var(--text-muted)] hidden md:inline">
            {nodes.length} tasks · {summary.unresolvedEdges}/{summary.totalEdges} active blocks
          </span>
          <div className="h-3.5 w-px bg-[var(--border-subtle)] hidden md:block" />
          <div className="inline-flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => zoomBy(0.82)}
              className="p-1 rounded-[5px] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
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
              onClick={() => zoomBy(1.22)}
              className="p-1 rounded-[5px] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
              aria-label="Zoom in"
              title="Zoom in"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => fitToView(true)}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[5px] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
              aria-label="Fit graph to view"
              title="Fit all nodes to view"
            >
              <Maximize2 className="w-3 h-3" />
              <span className="text-[10.5px]">Fit</span>
            </button>
          </div>
        </div>
      </div>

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
          {/* Subtle Wave Column Headers in DAG mode */}
          {layoutMode === 'dag' &&
            dagLayout.layers.map((layer) => {
              const x = DAG_PAD + layer * (DAG_NODE_WIDTH + DAG_COL_GAP);
              return (
                <g key={layer} transform={`translate(${x}, ${DAG_PAD - 8})`}>
                  <text
                    x={0}
                    y={0}
                    fill="var(--text-muted)"
                    fontSize={10.5}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    letterSpacing="0.04em"
                  >
                    {layer === 0 ? 'WAVE 1 · ENTRY' : `WAVE ${layer + 1}`}
                  </text>
                  <line
                    x1={0}
                    y1={8}
                    x2={DAG_NODE_WIDTH}
                    y2={8}
                    stroke="var(--border-subtle)"
                    strokeWidth={1}
                    strokeDasharray="2 3"
                  />
                </g>
              );
            })}

          {/* Directed Edges rendered via d3.linkHorizontal() */}
          <g className="dag-edges">
            {edges.map((edge) => {
              const pathD =
                d3HorizontalLink({
                  source: [edge.fromX, edge.fromY],
                  target: [edge.toX, edge.toY],
                }) || '';

              const isCritical = showCriticalPath && criticalPath.edgeIds.has(edge.id);
              const isEdgeSelected = selectedEdgeId === edge.id;

              const isUpstreamEdge =
                lineage &&
                (edge.toId === lineage.focusId || lineage.upstream.has(edge.toId)) &&
                (lineage.upstream.has(edge.fromId) || edge.fromId === lineage.focusId);

              const isDownstreamEdge =
                lineage &&
                (edge.fromId === lineage.focusId || lineage.downstream.has(edge.fromId)) &&
                (lineage.downstream.has(edge.toId) || edge.toId === lineage.focusId);

              const readinessMatches =
                readinessFocus === 'all' ||
                nodeById.get(edge.fromId)?.readiness === readinessFocus ||
                nodeById.get(edge.toId)?.readiness === readinessFocus;

              const dimmed =
                (showCriticalPath && !isCritical) ||
                (lineage && !isUpstreamEdge && !isDownstreamEdge && !isEdgeSelected) ||
                (!readinessMatches && !isEdgeSelected);

              const stroke = isCritical
                ? 'var(--status-err)'
                : isEdgeSelected
                  ? '#38bdf8'
                  : isUpstreamEdge
                    ? 'var(--status-warn)'
                    : edge.resolved
                      ? 'var(--status-ok)'
                      : isDownstreamEdge
                        ? '#38bdf8'
                        : 'var(--status-warn)';

              const marker = isCritical
                ? 'url(#d3-arrow-critical)'
                : isEdgeSelected || (isDownstreamEdge && !edge.resolved)
                  ? 'url(#d3-arrow-downstream)'
                  : edge.resolved
                    ? 'url(#d3-arrow-resolved)'
                    : 'url(#d3-arrow-blocking)';

              return (
                <g key={edge.id}>
                  {/* Wide transparent hit target for easy clicking */}
                  <path
                    d={pathD}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={14}
                    className="cursor-pointer"
                    data-graph-interactive="true"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      setSelectedEdgeId((curr) => (curr === edge.id ? null : edge.id));
                    }}
                  />
                  {/* Visible Directed Edge */}
                  <path
                    d={pathD}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={isCritical || isEdgeSelected || isUpstreamEdge || isDownstreamEdge ? 2.4 : 1.7}
                    strokeDasharray={edge.resolved ? undefined : '5 4'}
                    strokeOpacity={dimmed ? 0.15 : edge.resolved ? 0.72 : 0.9}
                    markerEnd={marker}
                    className="pointer-events-none transition-opacity duration-150"
                  />
                </g>
              );
            })}
          </g>

          {/* Interactive Task Nodes */}
          <g className="dag-nodes">
            {nodes.map((node) => {
              const { task, readiness } = node;
              const readinessMeta = READINESS_META[readiness];
              const statusMeta = TASK_STATUS_META[task.status];
              const isSelected = task.id === selectedTaskId;
              const isRunning = Boolean(task.active_run_id);
              const isReadyToWork = readiness === 'ready_to_work';
              const isBlocked = readiness === 'blocked';
              const isLinkSource = linkSourceId === task.id;
              const isValidLinkTarget =
                linkSourceId !== null &&
                linkSourceId !== task.id &&
                !task.blocked_by.includes(linkSourceId);

              const isLineageRelated =
                !lineage ||
                lineage.focusId === task.id ||
                lineage.upstream.has(task.id) ||
                lineage.downstream.has(task.id);

              const isCriticalNode = !showCriticalPath || criticalPath.nodeIds.has(task.id);
              const isReadinessRelated =
                readinessFocus === 'all' || readiness === readinessFocus;

              const dimmed =
                !isLinkSource &&
                !isValidLinkTarget &&
                (!isLineageRelated || !isCriticalNode || !isReadinessRelated);

              const acDone = task.acceptance_criteria.filter((a) => a.done).length;
              const acTotal = task.acceptance_criteria.length;

              const borderColor = isLinkSource
                ? '#38bdf8'
                : isSelected
                  ? 'var(--accent-secondary)'
                  : showCriticalPath && criticalPath.nodeIds.has(task.id)
                    ? 'var(--status-err)'
                    : readinessMeta.color;

              return (
                <g
                  key={task.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  data-node-id={task.id}
                  data-readiness={readiness}
                  onPointerDown={(ev) => startForceNodeDrag(ev, task.id)}
                  style={{ opacity: dimmed ? 0.24 : 1 }}
                  className="transition-opacity duration-150"
                >
                  {/* Input port dot (left) when task has blockers */}
                  {task.blocked_by.length > 0 && (
                    <circle
                      cx={0}
                      cy={node.height / 2}
                      r={3.5}
                      fill={isBlocked ? 'var(--status-warn)' : 'var(--status-ok)'}
                      stroke="var(--bg-canvas)"
                      strokeWidth={1.5}
                    />
                  )}

                  {/* Output port dot (right) when task unblocks downstream tasks */}
                  {task.blocks.length > 0 && (
                    <circle
                      cx={node.width}
                      cy={node.height / 2}
                      r={3.5}
                      fill={task.status === 'done' ? 'var(--status-ok)' : 'var(--border-strong)'}
                      stroke="var(--bg-canvas)"
                      strokeWidth={1.5}
                    />
                  )}

                  <foreignObject
                    x={0}
                    y={0}
                    width={node.width}
                    height={node.height}
                    style={{ overflow: 'visible' }}
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      data-graph-interactive="true"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        handleNodeClick(task);
                      }}
                      onKeyDown={(ev) => {
                        if (ev.key === 'Enter' || ev.key === ' ') {
                          ev.preventDefault();
                          handleNodeClick(task);
                        }
                      }}
                      onMouseEnter={() => setHoveredId(task.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      style={{
                        borderColor,
                        borderStyle: readinessMeta.borderStyle,
                      }}
                      className={`group w-full h-full flex flex-col justify-between p-3 rounded-[10px] bg-[var(--bg-elevated)] border text-left transition-shadow cursor-pointer ${
                        isSelected
                          ? 'ring-2 ring-[var(--accent-secondary)]/35 shadow-lg'
                          : isValidLinkTarget
                            ? 'ring-2 ring-[#38bdf8]/45 shadow-md'
                            : 'hover:shadow-md'
                      }`}
                    >
                      {/* Row 1: Key, Priority & Clear Blocked vs Ready Status */}
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <TaskStatusGlyph status={task.status} running={isRunning} size={13} />
                          <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                            {task.key}
                          </span>
                          <TaskPriorityBars priority={task.priority} />
                        </div>

                        {isReadyToWork ? (
                          <span
                            className="inline-flex items-center gap-0.5 text-[10px] font-semibold shrink-0"
                            style={{ color: 'var(--status-ok)' }}
                            title="Unblocked and ready to start"
                          >
                            <Sparkles className="w-2.5 h-2.5" />
                            Ready
                          </span>
                        ) : isBlocked ? (
                          <span
                            className="inline-flex items-center gap-0.5 text-[10px] font-mono tabular-nums font-medium shrink-0"
                            style={{ color: 'var(--status-warn)' }}
                            title={`Blocked by ${task.blocked_by.length} upstream task(s)`}
                          >
                            <Lock className="w-2.5 h-2.5" />
                            Blocked ({task.blocked_by.length})
                          </span>
                        ) : task.status === 'done' ? (
                          <span
                            className="inline-flex items-center gap-0.5 text-[10px] font-medium shrink-0"
                            style={{ color: 'var(--status-ok)' }}
                          >
                            <CheckCircle2 className="w-2.5 h-2.5" />
                            Done
                          </span>
                        ) : (
                          <span
                            className="text-[10px] font-medium shrink-0"
                            style={{ color: statusMeta.color }}
                          >
                            {statusMeta.shortLabel}
                          </span>
                        )}
                      </div>

                      {/* Row 2: Title */}
                      <p className="text-[12.5px] font-medium text-[var(--text-primary)] line-clamp-2 leading-[1.3]">
                        {task.title}
                      </p>

                      {/* Row 3: Assignee, Checklist & Quick Actions */}
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <AssigneeChip task={task} compact />
                          {acTotal > 0 && (
                            <TaskChecklistBar done={acDone} total={acTotal} compact />
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {isReadyToWork && !isRunning && onRunTask && (
                            <button
                              type="button"
                              onClick={(ev) => {
                                ev.stopPropagation();
                                onRunTask(task);
                              }}
                              className="opacity-0 group-hover:opacity-100 focus:opacity-100 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[5px] text-[10px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] transition-opacity"
                              title={`Run agent on ${task.key}`}
                            >
                              <Play className="w-2.5 h-2.5 fill-current" />
                              Run
                            </button>
                          )}

                          {onAddDependency && (
                            <button
                              type="button"
                              onClick={(ev) => {
                                ev.stopPropagation();
                                setSelectedEdgeId(null);
                                setLinkSourceId((curr) => (curr === task.id ? null : task.id));
                              }}
                              className={`p-1 rounded-[5px] transition-opacity ${
                                isLinkSource
                                  ? 'opacity-100 bg-[#38bdf8]/20 text-[#38bdf8]'
                                  : 'opacity-0 group-hover:opacity-100 focus:opacity-100 text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                              }`}
                              title={`Make ${task.key} block another task`}
                              aria-label={`Link dependency from ${task.key}`}
                            >
                              <Link2 className="w-3 h-3" />
                            </button>
                          )}

                          {!isReadyToWork && task.blocks.length > 0 && (
                            <span className="text-[10px] font-mono tabular-nums text-[var(--text-muted)] group-hover:hidden">
                              →{task.blocks.length}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </foreignObject>
                </g>
              );
            })}
          </g>
        </g>
      </svg>

      {/* Bottom Contextual Bar: Link Creation Mode or Selected Edge Inspector */}
      {linkSourceTask && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 px-3.5 py-2 rounded-[10px] bg-[var(--bg-elevated)] border border-[#38bdf8]/60 shadow-xl text-[12px]">
          <Link2 className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
          <span className="text-[var(--text-primary)]">
            Click a downstream task that{' '}
            <span className="font-mono font-semibold">{linkSourceTask.key}</span> blocks
          </span>
          <button
            type="button"
            disabled={linkBusy}
            onClick={() => setLinkSourceId(null)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <X className="w-3 h-3" />
            Cancel
          </button>
        </div>
      )}

      {!linkSourceTask && selectedEdge && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 px-3.5 py-2 rounded-[10px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] shadow-xl text-[12px]">
          <span className="font-mono font-semibold text-[var(--text-primary)]">
            {taskById.get(selectedEdge.fromId)?.key || selectedEdge.fromId}
          </span>
          <span
            className="text-[11px] font-medium"
            style={{
              color: selectedEdge.resolved ? 'var(--status-ok)' : 'var(--status-warn)',
            }}
          >
            {selectedEdge.resolved ? 'resolved →' : 'blocks →'}
          </span>
          <span className="font-mono font-semibold text-[var(--text-primary)]">
            {taskById.get(selectedEdge.toId)?.key || selectedEdge.toId}
          </span>

          {onRemoveDependency && (
            <button
              type="button"
              disabled={linkBusy}
              onClick={handleRemoveSelectedEdge}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11px] font-medium text-[var(--status-err)] hover:bg-[rgba(239,68,68,0.12)] disabled:opacity-40"
            >
              <Unlink className="w-3 h-3" />
              Remove link
            </button>
          )}
          <button
            type="button"
            onClick={() => setSelectedEdgeId(null)}
            className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            aria-label="Close edge inspector"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Subtle Bottom-Left Interaction Hint */}
      {!linkSourceTask && !selectedEdge && (
        <div className="pointer-events-none absolute bottom-3 left-4 z-10 text-[10.5px] font-mono text-[var(--text-muted)] opacity-80">
          {layoutMode === 'force'
            ? 'Drag nodes to arrange · Scroll to zoom · Drag canvas to pan'
            : 'Scroll to zoom · Drag canvas to pan · Hover node to trace lineage'}
        </div>
      )}
    </div>
  );
};
