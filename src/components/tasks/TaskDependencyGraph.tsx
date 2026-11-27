import React, { useMemo, useState } from 'react';
import { Lock, Maximize2, Sparkles, ZoomIn, ZoomOut } from 'lucide-react';
import { ProjectTaskRecord, TASK_STATUS_META } from '../../types/tasks';
import { computeDagLayout } from './dagLayout';
import { AssigneeChip, TaskPriorityBars, TaskStatusGlyph } from './TaskPrimitives';

interface TaskDependencyGraphProps {
  tasks: ProjectTaskRecord[];
  selectedTaskId: string | null;
  onSelectTask: (taskId: string) => void;
}

export const TaskDependencyGraph: React.FC<TaskDependencyGraphProps> = ({
  tasks,
  selectedTaskId,
  onSelectTask,
}) => {
  const [zoom, setZoom] = useState(1);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const layout = useMemo(() => computeDagLayout(tasks), [tasks]);

  const highlighted = useMemo(() => {
    const focusId = hoveredId || selectedTaskId;
    if (!focusId) return null;
    const upstream = new Set<string>();
    const downstream = new Set<string>();
    const byId = new Map(tasks.map((t) => [t.id, t]));

    const walkUp = (id: string) => {
      const t = byId.get(id);
      if (!t) return;
      for (const b of t.blocked_by) {
        if (!upstream.has(b)) {
          upstream.add(b);
          walkUp(b);
        }
      }
    };
    const walkDown = (id: string) => {
      const t = byId.get(id);
      if (!t) return;
      for (const d of t.blocks) {
        if (!downstream.has(d)) {
          downstream.add(d);
          walkDown(d);
        }
      }
    };

    walkUp(focusId);
    walkDown(focusId);
    return { focusId, upstream, downstream };
  }, [hoveredId, selectedTaskId, tasks]);

  if (tasks.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 text-[13px] text-[var(--text-muted)]">
        Create tasks with blockers to visualize the execution dependency graph.
      </div>
    );
  }

  return (
    <div className="relative flex-1 overflow-auto bg-[var(--bg-canvas)]">
      {/* Subtle blueprint dot grid */}
      <div
        className="relative min-w-full min-h-full"
        style={{
          backgroundImage: 'radial-gradient(circle, var(--border-subtle) 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      >
        {/* Floating Legend & Zoom Controls */}
        <div className="sticky top-3 left-4 z-20 inline-flex items-center gap-3 m-3 px-3 py-1.5 rounded-[10px] bg-[var(--bg-elevated)]/95 border border-[var(--border-subtle)] backdrop-blur-md text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-[var(--status-ok)]">
            <span className="w-2 h-2 rounded-full bg-[var(--status-ok)]" />
            Done / Frontier
          </span>
          <span className="inline-flex items-center gap-1.5 text-[var(--accent-secondary)]">
            <span className="w-2 h-2 rounded-full bg-[var(--accent-secondary)]" />
            Running
          </span>
          <span className="inline-flex items-center gap-1.5 text-[var(--status-warn)]">
            <span className="w-2 h-2 rounded-full bg-[var(--status-warn)]" />
            Review / Blocked
          </span>
          <div className="h-3.5 w-px bg-[var(--border-subtle)]" />
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.1).toFixed(2)))}
              className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
              aria-label="Zoom out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="w-10 text-center font-mono tabular-nums text-[var(--text-muted)]">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.4, +(z + 0.1).toFixed(2)))}
              className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
              aria-label="Zoom in"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
              aria-label="Reset zoom"
              title="Reset zoom"
            >
              <Maximize2 className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Scaled DAG Stage */}
        <div
          className="relative origin-top-left transition-transform duration-150"
          style={{
            width: layout.width * zoom,
            height: layout.height * zoom,
          }}
        >
          <div
            className="relative origin-top-left"
            style={{
              width: layout.width,
              height: layout.height,
              transform: `scale(${zoom})`,
            }}
          >
            {/* SVG Cubic Bézier Edges */}
            <svg
              width={layout.width}
              height={layout.height}
              className="absolute inset-0 pointer-events-none"
            >
              <defs>
                <marker
                  id="dag-arrow-default"
                  markerWidth="7"
                  markerHeight="7"
                  refX="6"
                  refY="3.5"
                  orient="auto"
                >
                  <path d="M0,0.5 L6.5,3.5 L0,6.5 Z" fill="var(--border-strong)" />
                </marker>
                <marker
                  id="dag-arrow-resolved"
                  markerWidth="7"
                  markerHeight="7"
                  refX="6"
                  refY="3.5"
                  orient="auto"
                >
                  <path d="M0,0.5 L6.5,3.5 L0,6.5 Z" fill="var(--status-ok)" />
                </marker>
                <marker
                  id="dag-arrow-warn"
                  markerWidth="7"
                  markerHeight="7"
                  refX="6"
                  refY="3.5"
                  orient="auto"
                >
                  <path d="M0,0.5 L6.5,3.5 L0,6.5 Z" fill="var(--status-warn)" />
                </marker>
              </defs>

              {layout.edges.map((edge) => {
                const dx = Math.max(36, (edge.toX - edge.fromX) * 0.5);
                const d = `M ${edge.fromX} ${edge.fromY} C ${edge.fromX + dx} ${edge.fromY}, ${
                  edge.toX - dx
                } ${edge.toY}, ${edge.toX} ${edge.toY}`;

                const isUpstreamEdge =
                  highlighted &&
                  (edge.toId === highlighted.focusId || highlighted.upstream.has(edge.toId)) &&
                  (highlighted.upstream.has(edge.fromId) || edge.fromId === highlighted.focusId);
                const isDownstreamEdge =
                  highlighted &&
                  (edge.fromId === highlighted.focusId || highlighted.downstream.has(edge.fromId)) &&
                  (highlighted.downstream.has(edge.toId) || edge.toId === highlighted.focusId);

                const dimmed = highlighted && !isUpstreamEdge && !isDownstreamEdge;
                const stroke = isUpstreamEdge
                  ? 'var(--status-warn)'
                  : edge.resolved
                    ? 'var(--status-ok)'
                    : isDownstreamEdge
                      ? '#38bdf8'
                      : 'var(--border-strong)';
                const marker = isUpstreamEdge
                  ? 'url(#dag-arrow-warn)'
                  : edge.resolved
                    ? 'url(#dag-arrow-resolved)'
                    : 'url(#dag-arrow-default)';

                return (
                  <path
                    key={edge.id}
                    d={d}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={isUpstreamEdge || isDownstreamEdge ? 2.2 : 1.5}
                    strokeDasharray={edge.resolved ? undefined : '4 3'}
                    strokeOpacity={dimmed ? 0.16 : 0.85}
                    markerEnd={marker}
                  />
                );
              })}
            </svg>

            {/* Interactive Node Cards */}
            {layout.nodes.map((node) => {
              const { task } = node;
              const meta = TASK_STATUS_META[task.status];
              const isSelected = task.id === selectedTaskId;
              const isFrontier = task.status === 'ready' && !task.is_blocked;
              const isRunning = Boolean(task.active_run_id);

              const isRelated =
                !highlighted ||
                highlighted.focusId === task.id ||
                highlighted.upstream.has(task.id) ||
                highlighted.downstream.has(task.id);

              const borderColor = isSelected
                ? 'var(--accent-secondary)'
                : isRunning
                  ? 'var(--accent-secondary)'
                  : task.status === 'done'
                    ? 'var(--status-ok)'
                    : isFrontier
                      ? '#38bdf8'
                      : task.is_blocked
                        ? 'var(--border-subtle)'
                        : 'var(--border-strong)';

              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => onSelectTask(task.id)}
                  onMouseEnter={() => setHoveredId(task.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  style={{
                    left: node.x,
                    top: node.y,
                    width: node.width,
                    height: node.height,
                    borderColor,
                    opacity: isRelated ? 1 : 0.3,
                  }}
                  className="absolute flex flex-col justify-between p-3 rounded-[10px] bg-[var(--bg-elevated)] border text-left transition-all hover:shadow-lg cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <TaskStatusGlyph status={task.status} running={isRunning} size={13} />
                      <span className="text-[11px] font-mono text-[var(--text-muted)]">
                        {task.key}
                      </span>
                      <TaskPriorityBars priority={task.priority} />
                    </div>
                    {isFrontier ? (
                      <span
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full text-[9.5px] font-medium"
                        style={{
                          background: 'rgba(34, 197, 94, 0.14)',
                          color: 'var(--status-ok)',
                        }}
                      >
                        <Sparkles className="w-2.5 h-2.5" />
                        Ready
                      </span>
                    ) : task.is_blocked ? (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-mono text-[var(--status-warn)]">
                        <Lock className="w-2.5 h-2.5" />
                        {task.blocked_by.length}
                      </span>
                    ) : (
                      <span
                        className="text-[9.5px] font-medium px-1.5 py-0.2 rounded-full"
                        style={{ background: meta.bgSoft, color: meta.color }}
                      >
                        {meta.shortLabel}
                      </span>
                    )}
                  </div>

                  <p className="text-[12.5px] font-medium text-[var(--text-primary)] line-clamp-2 leading-[1.3]">
                    {task.title}
                  </p>

                  <div className="flex items-center justify-between gap-2">
                    <AssigneeChip task={task} />
                    {task.blocks.length > 0 && (
                      <span className="text-[10px] font-mono text-[var(--text-muted)]">
                        unblocks {task.blocks.length}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
