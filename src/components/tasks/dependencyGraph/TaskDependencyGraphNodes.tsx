import React from 'react';
import { CheckCircle2, Link2, Lock, Play, Sparkles } from 'lucide-react';
import { ProjectTaskRecord, TASK_STATUS_META } from '../../../types/tasks';
import { CriticalPathResult, TaskReadinessKind } from '../../../lib/tasks/dagLayout';
import { AssigneeChip, TaskChecklistBar, TaskPriorityBars, TaskStatusGlyph } from '../TaskPrimitives';
import { GraphNodePos, READINESS_META } from '../../../lib/tasks/taskDependencyGraphConstants';

interface TaskDependencyGraphNodesProps {
  nodes: GraphNodePos[];
  selectedTaskId: string | null;
  linkSourceId: string | null;
  lineage: { focusId: string; upstream: Set<string>; downstream: Set<string> } | null;
  showCriticalPath: boolean;
  criticalPath: CriticalPathResult;
  readinessFocus: TaskReadinessKind | 'all';
  usesHorizontalFlow: boolean;
  startForceNodeDrag: (e: React.PointerEvent, nodeId: string) => void;
  handleNodeClick: (task: ProjectTaskRecord) => Promise<void>;
  setHoveredId: React.Dispatch<React.SetStateAction<string | null>>;
  onRunTask?: (task: ProjectTaskRecord) => void;
  onAddDependency?: (taskId: string, blockerId: string) => Promise<void>;
  setSelectedEdgeId: React.Dispatch<React.SetStateAction<string | null>>;
  setLinkSourceId: React.Dispatch<React.SetStateAction<string | null>>;
}

export const TaskDependencyGraphNodes: React.FC<TaskDependencyGraphNodesProps> = ({
  nodes,
  selectedTaskId,
  linkSourceId,
  lineage,
  showCriticalPath,
  criticalPath,
  readinessFocus,
  usesHorizontalFlow,
  startForceNodeDrag,
  handleNodeClick,
  setHoveredId,
  onRunTask,
  onAddDependency,
  setSelectedEdgeId,
  setLinkSourceId,
}) => {
  return (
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
  );
};
