import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  CircleDot,
  Flame,
  GitBranch,
  GitFork,
  Link2,
  Lock,
  Maximize2,
  Network,
  Orbit,
  Play,
  RotateCcw,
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
} from './dagLayout';
import { AssigneeChip, TaskChecklistBar, TaskPriorityBars, TaskStatusGlyph } from './TaskPrimitives';

export type GraphLayoutMode = GraphLayoutPreset;

interface LayoutPresetOption {
  id: GraphLayoutPreset;
  label: string;
  shortLabel: string;
  group: 'deterministic' | 'force';
  description: string;
  scaleHint: string;
  icon: React.FC<{ className?: string }>;
}

const LAYOUT_PRESETS: readonly LayoutPresetOption[] = [
  {
    id: 'dag',
    label: 'Wave DAG',
    shortLabel: 'Wave DAG',
    group: 'deterministic',
    description: 'Fixed topological columns',
    scaleHint: 'Small–medium pipelines',
    icon: Workflow,
  },
  {
    id: 'force-tree',
    label: 'Tree',
    shortLabel: 'Tree',
    group: 'force',
    description: 'Depth-guided force hierarchy',
    scaleHint: 'Multi-wave projects',
    icon: GitBranch,
  },
  {
    id: 'force-radial',
    label: 'Radial',
    shortLabel: 'Radial',
    group: 'force',
    description: 'Concentric dependency rings',
    scaleHint: 'Branching medium–large',
    icon: Orbit,
  },
  {
    id: 'force-circle',
    label: 'Circle',
    shortLabel: 'Circle',
    group: 'force',
    description: 'Ordered perimeter ring',
    scaleHint: 'Large dense graphs',
    icon: CircleDot,
  },
  {
    id: 'force-organic',
    label: 'Organic',
    shortLabel: 'Organic',
    group: 'force',
    description: 'Free force-directed clusters',
    scaleHint: 'Cluster exploration',
    icon: Network,
  },
] as const;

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
  ringRadius?: number;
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

  // Run D3 Force Simulation tailored to the selected force-directed layout preset
  useEffect(() => {
    if (!isForceLayoutPreset(layoutMode) || !presetTargets) {
      simulationRef.current?.stop();
      simulationRef.current = null;
      return;
    }

    const simNodes: ForceSimNode[] = dagLayout.nodes.map((n) => {
      const target = presetTargets.targets.get(n.task.id);
      const tx = target ? target.x : n.x + n.width / 2;
      const ty = target ? target.y : n.y + n.height / 2;
      return {
        id: n.task.id,
        layer: n.layer,
        targetX: tx,
        targetY: ty,
        ringRadius: target?.ringRadius,
        x: tx,
        y: ty,
      };
    });

    const simLinks: ForceSimLink[] = dagLayout.edges.map((e) => ({
      id: e.id,
      source: e.fromId,
      target: e.toId,
      resolved: e.resolved,
    }));

    const collideRadius = Math.hypot(DAG_NODE_WIDTH, DAG_NODE_HEIGHT) * 0.53;
    const simulation = d3.forceSimulation<ForceSimNode>(simNodes).alphaDecay(0.05);

    if (layoutMode === 'force-tree') {
      simulation
        .force(
          'link',
          d3
            .forceLink<ForceSimNode, ForceSimLink>(simLinks)
            .id((d) => d.id)
            .distance(DAG_NODE_WIDTH + 96)
            .strength(0.5)
        )
        .force('charge', d3.forceManyBody<ForceSimNode>().strength(-620))
        .force('collide', d3.forceCollide<ForceSimNode>().radius(collideRadius))
        .force('x', d3.forceX<ForceSimNode>((d) => d.targetX).strength(0.76))
        .force('y', d3.forceY<ForceSimNode>((d) => d.targetY).strength(0.34));
    } else if (layoutMode === 'force-radial') {
      simulation
        .force(
          'link',
          d3
            .forceLink<ForceSimNode, ForceSimLink>(simLinks)
            .id((d) => d.id)
            .distance(220)
            .strength(0.32)
        )
        .force('charge', d3.forceManyBody<ForceSimNode>().strength(-480))
        .force('collide', d3.forceCollide<ForceSimNode>().radius(collideRadius * 0.96))
        .force(
          'radial',
          d3
            .forceRadial<ForceSimNode>(
              (d) => d.ringRadius ?? 0,
              presetTargets.centerX,
              presetTargets.centerY
            )
            .strength(0.86)
        )
        .force('x', d3.forceX<ForceSimNode>((d) => d.targetX).strength(0.24))
        .force('y', d3.forceY<ForceSimNode>((d) => d.targetY).strength(0.24));
    } else if (layoutMode === 'force-circle') {
      const radius = presetTargets.circleRadius ?? 260;
      simulation
        .force(
          'link',
          d3
            .forceLink<ForceSimNode, ForceSimLink>(simLinks)
            .id((d) => d.id)
            .distance(Math.max(220, radius * 0.85))
            .strength(0.16)
        )
        .force('charge', d3.forceManyBody<ForceSimNode>().strength(-260))
        .force('collide', d3.forceCollide<ForceSimNode>().radius(collideRadius * 0.94))
        .force(
          'radial',
          d3
            .forceRadial<ForceSimNode>(radius, presetTargets.centerX, presetTargets.centerY)
            .strength(0.92)
        )
        .force('x', d3.forceX<ForceSimNode>((d) => d.targetX).strength(0.55))
        .force('y', d3.forceY<ForceSimNode>((d) => d.targetY).strength(0.55));
    } else {
      // 'force-organic': natural physics clusters with gentle gravity toward center
      simulation
        .force(
          'link',
          d3
            .forceLink<ForceSimNode, ForceSimLink>(simLinks)
            .id((d) => d.id)
            .distance(DAG_NODE_WIDTH + 92)
            .strength(0.62)
        )
        .force('charge', d3.forceManyBody<ForceSimNode>().strength(-1050))
        .force('collide', d3.forceCollide<ForceSimNode>().radius(collideRadius))
        .force('center', d3.forceCenter(presetTargets.centerX, presetTargets.centerY))
        .force('x', d3.forceX<ForceSimNode>(presetTargets.centerX).strength(0.06))
        .force('y', d3.forceY<ForceSimNode>(presetTargets.centerY).strength(0.06));
    }

    // Pre-tick so initial render lands cleanly settled in the preset shape
    for (let i = 0; i < 65; i += 1) {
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
  }, [layoutMode, dagLayout, presetTargets, simResetSeed]);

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
      <div className="absolute top-3 left-4 right-4 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        {/* Left: Layout Switcher + Readiness Filter Buckets */}
        <div className="pointer-events-auto inline-flex flex-wrap items-center gap-2 px-2.5 py-1.5 rounded-[10px] bg-[var(--bg-elevated)]/95 border border-[var(--border-subtle)] backdrop-blur-md shadow-sm text-[11.5px]">
          {/* D3 Layout Preset Dropdown Menu */}
          <div className="relative inline-flex items-center gap-1" ref={layoutMenuRef}>
            <button
              type="button"
              onClick={() => setLayoutMenuOpen((open) => !open)}
              aria-haspopup="menu"
              aria-expanded={layoutMenuOpen}
              aria-label={`Graph layout: ${activePresetMeta.label}`}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] text-[11.5px] font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                layoutMenuOpen
                  ? 'border-[var(--accent-secondary)] bg-[var(--bg-canvas)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
              }`}
              title="Choose deterministic or force-directed layout preset"
            >
              <activePresetMeta.icon className="w-3.5 h-3.5 text-[var(--accent-secondary)] shrink-0" />
              <span>{activePresetMeta.shortLabel}</span>
              <ChevronDown
                className={`w-3 h-3 text-[var(--text-muted)] transition-transform duration-150 ${
                  layoutMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isForceMode && (
              <button
                type="button"
                onClick={() => setSimResetSeed((s) => s + 1)}
                className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                aria-label="Reset force layout"
                title="Re-settle force layout"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            )}

            {layoutMenuOpen && (
              <div
                role="menu"
                aria-label="Graph layout presets"
                className="absolute left-0 top-full mt-1.5 z-40 w-[264px] rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl py-1.5"
              >
                <div className="px-3 py-1 text-[10.5px] font-medium text-[var(--text-muted)]">
                  Deterministic
                </div>
                {LAYOUT_PRESETS.filter((p) => p.group === 'deterministic').map((preset) => {
                  const Icon = preset.icon;
                  const selected = layoutMode === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={selected}
                      onClick={() => {
                        setLayoutMode(preset.id);
                        setLayoutMenuOpen(false);
                      }}
                      className={`w-full flex items-start gap-2.5 px-3 py-2 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Icon
                        className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                          selected ? 'text-[var(--accent-secondary)]' : 'text-[var(--text-muted)]'
                        }`}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12px] font-medium text-[var(--text-primary)]">
                            {preset.label}
                          </span>
                          {selected && (
                            <Check className="w-3.5 h-3.5 text-[var(--accent-secondary)] shrink-0" />
                          )}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] leading-snug mt-0.5">
                          {preset.description} · {preset.scaleHint}
                        </div>
                      </div>
                    </button>
                  );
                })}

                <div className="my-1 border-t border-[var(--border-subtle)]" />

                <div className="px-3 py-1 text-[10.5px] font-medium text-[var(--text-muted)]">
                  Force-Directed Presets
                </div>
                {LAYOUT_PRESETS.filter((p) => p.group === 'force').map((preset) => {
                  const Icon = preset.icon;
                  const selected = layoutMode === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={selected}
                      onClick={() => {
                        setLayoutMode(preset.id);
                        setLayoutMenuOpen(false);
                      }}
                      className={`w-full flex items-start gap-2.5 px-3 py-2 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Icon
                        className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                          selected ? 'text-[var(--accent-secondary)]' : 'text-[var(--text-muted)]'
                        }`}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12px] font-medium text-[var(--text-primary)]">
                            {preset.label}
                          </span>
                          {selected && (
                            <Check className="w-3.5 h-3.5 text-[var(--accent-secondary)] shrink-0" />
                          )}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] leading-snug mt-0.5">
                          {preset.description} · {preset.scaleHint}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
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

          {/* Subtle Concentric Orbital Guides in Radial Preset */}
          {layoutMode === 'force-radial' && presetTargets && (
            <g className="pointer-events-none" data-layout-guides="radial">
              {presetTargets.rings.map((ring) => (
                <g key={ring.layer}>
                  <circle
                    cx={presetTargets.centerX}
                    cy={presetTargets.centerY}
                    r={ring.radius}
                    fill="none"
                    stroke="var(--border-subtle)"
                    strokeWidth={1}
                    strokeDasharray="4 6"
                    opacity={0.75}
                  />
                  <text
                    x={presetTargets.centerX}
                    y={presetTargets.centerY - ring.radius - 8}
                    textAnchor="middle"
                    fill="var(--text-muted)"
                    fontSize={10}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    opacity={0.72}
                  >
                    {ring.layer === 0 ? 'Wave 1' : `Wave ${ring.layer + 1}`}
                  </text>
                </g>
              ))}
            </g>
          )}

          {/* Subtle Perimeter Ring Guide in Circle Preset */}
          {layoutMode === 'force-circle' && presetTargets?.circleRadius && (
            <g className="pointer-events-none" data-layout-guides="circle">
              <circle
                cx={presetTargets.centerX}
                cy={presetTargets.centerY}
                r={presetTargets.circleRadius}
                fill="none"
                stroke="var(--border-subtle)"
                strokeWidth={1}
                strokeDasharray="4 6"
                opacity={0.75}
              />
            </g>
          )}

          {/* Directed Edges (horizontal Bezier in DAG/Tree, smart perimeter arcs in Radial/Circle/Organic) */}
          <g className="dag-edges">
            {edges.map((edge) => {
              const pathD = edge.pathD;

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
                  {/* Input port dot (left) in horizontal layouts when task has blockers */}
                  {usesHorizontalFlow && task.blocked_by.length > 0 && (
                    <circle
                      cx={0}
                      cy={node.height / 2}
                      r={3.5}
                      fill={isBlocked ? 'var(--status-warn)' : 'var(--status-ok)'}
                      stroke="var(--bg-canvas)"
                      strokeWidth={1.5}
                    />
                  )}

                  {/* Output port dot (right) in horizontal layouts when task unblocks downstream tasks */}
                  {usesHorizontalFlow && task.blocks.length > 0 && (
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
          {isForceMode
            ? `${activePresetMeta.label} force · Drag nodes to arrange · Scroll to zoom · Drag canvas to pan`
            : 'Scroll to zoom · Drag canvas to pan · Hover node to trace lineage'}
        </div>
      )}
    </div>
  );
};
