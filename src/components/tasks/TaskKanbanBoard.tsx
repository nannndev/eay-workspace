import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Copy,
  Files,
  GitBranch,
  Lock,
  MoreHorizontal,
  Play,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  ALL_TASK_STATUSES,
  KANBAN_STATUSES,
  ProjectTaskRecord,
  TASK_PRIORITY_META,
  TASK_STATUS_META,
  TaskPriority,
  TaskSortBy,
  TaskStatus,
  UpdateTaskPatch,
} from '../../types/tasks';
import { sortProjectTasks } from '../../hooks/tasks/useProjectTasks';
import { AnchoredPopover } from '../ui/AnchoredPopover';
import { useContextMenu } from '../ui/ContextMenuProvider';
import {
  AssigneeChip,
  TaskChecklistBar,
  TaskPriorityBars,
  TaskStatusGlyph,
} from './TaskPrimitives';

interface TaskKanbanBoardProps {
  tasks: ProjectTaskRecord[];
  selectedTaskId: string | null;
  sortBy?: TaskSortBy;
  onSelectTask: (taskId: string) => void;
  onMoveTask: (taskId: string, status: TaskStatus, position?: number) => void;
  onQuickCreate: (status: TaskStatus, title: string, priority?: TaskPriority) => Promise<void>;
  onRunTask: (task: ProjectTaskRecord) => void;
  onUpdateTask?: (taskId: string, patch: UpdateTaskPatch) => Promise<void>;
  onDuplicateTask?: (task: ProjectTaskRecord) => Promise<void>;
  onDeleteTask?: (task: ProjectTaskRecord) => Promise<void>;
  onCopyKey?: (task: ProjectTaskRecord) => void;
}

const PRIORITY_CYCLE: TaskPriority[] = ['medium', 'high', 'urgent', 'low'];

const NEXT_STATUS: Partial<Record<TaskStatus, TaskStatus>> = {
  backlog: 'ready',
  ready: 'in_progress',
  in_progress: 'in_review',
  in_review: 'done',
};

export const TaskKanbanBoard: React.FC<TaskKanbanBoardProps> = ({
  tasks,
  selectedTaskId,
  sortBy = 'manual',
  onSelectTask,
  onMoveTask,
  onQuickCreate,
  onRunTask,
  onUpdateTask,
  onDuplicateTask,
  onDeleteTask,
  onCopyKey,
}) => {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<TaskStatus | null>(null);
  const [dragOverCardId, setDragOverCardId] = useState<string | null>(null);
  const [composingCol, setComposingCol] = useState<TaskStatus | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftPriority, setDraftPriority] = useState<TaskPriority>('medium');
  const [submitting, setSubmitting] = useState(false);
  const [doneCollapsed, setDoneCollapsed] = useState(false);

  // Card action popover state
  const [menuTask, setMenuTask] = useState<ProjectTaskRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const menuAnchorRef = useRef<HTMLElement | null>(null);
  const { openContextMenu } = useContextMenu();

  const groupedByStatus = useMemo(() => {
    const map = new Map<TaskStatus, ProjectTaskRecord[]>();
    for (const st of KANBAN_STATUSES) {
      map.set(
        st,
        sortProjectTasks(
          tasks.filter((t) => t.status === st),
          sortBy
        )
      );
    }
    return map;
  }, [tasks, sortBy]);

  const handleQuickSubmit = async (status: TaskStatus, keepOpen = false) => {
    const trimmed = draftTitle.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await onQuickCreate(status, trimmed, draftPriority);
      setDraftTitle('');
      if (!keepOpen) {
        setComposingCol(null);
        setDraftPriority('medium');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDropOnColumn = (status: TaskStatus, targetCardId?: string) => {
    const id = draggingId;
    setDragOverCol(null);
    setDragOverCardId(null);
    setDraggingId(null);
    if (!id) return;
    const found = tasks.find((t) => t.id === id);
    if (!found) return;

    const colTasks = groupedByStatus.get(status) || [];
    if (targetCardId && targetCardId !== id) {
      const targetIdx = colTasks.findIndex((t) => t.id === targetCardId);
      if (targetIdx >= 0) {
        const targetPos = colTasks[targetIdx].position;
        const prevPos = targetIdx > 0 ? colTasks[targetIdx - 1].position : targetPos - 1000;
        const nextPos = Math.round((prevPos + targetPos) / 2);
        onMoveTask(id, status, nextPos);
        return;
      }
    }

    if (found.status !== status) {
      const lastPos = colTasks.length > 0 ? colTasks[colTasks.length - 1].position + 1000 : 1000;
      onMoveTask(id, status, lastPos);
    }
  };

  const closeMenu = () => {
    setMenuTask(null);
    setConfirmDeleteId(null);
  };

  const cycleDraftPriority = () => {
    const idx = PRIORITY_CYCLE.indexOf(draftPriority);
    setDraftPriority(PRIORITY_CYCLE[(idx + 1) % PRIORITY_CYCLE.length]);
  };

  return (
    <div className="flex-1 overflow-x-auto overflow-y-hidden px-5 py-4">
      <div className="flex gap-3.5 h-full min-w-max">
        {KANBAN_STATUSES.map((status) => {
          const meta = TASK_STATUS_META[status];
          const colTasks = groupedByStatus.get(status) || [];
          const isOver = dragOverCol === status;
          const isDone = status === 'done';

          if (isDone && doneCollapsed) {
            return (
              <div
                key={status}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverCol !== status) setDragOverCol(status);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    setDragOverCol((curr) => (curr === status ? null : curr));
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const transferred = e.dataTransfer.getData('text/plain');
                  if (transferred && !draggingId) {
                    const found = tasks.find((t) => t.id === transferred);
                    if (found && found.status !== status) onMoveTask(transferred, status);
                    setDragOverCol(null);
                    return;
                  }
                  handleDropOnColumn(status);
                }}
                className={`w-[46px] shrink-0 h-full rounded-[10px] border flex flex-col items-center py-3 gap-3 transition-colors cursor-pointer ${
                  isOver
                    ? 'bg-[var(--bg-elevated)] border-[var(--accent-secondary)]'
                    : 'bg-[var(--bg-surface)]/80 border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                }`}
                onClick={() => setDoneCollapsed(false)}
                title="Expand Done column (or drop a ticket here to complete it)"
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDoneCollapsed(false);
                  }}
                  className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  aria-label="Expand Done column"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <TaskStatusGlyph status={status} size={14} />
                <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                  {colTasks.length}
                </span>
                <span
                  className="text-[11.5px] font-medium text-[var(--text-secondary)] tracking-wide"
                  style={{ writingMode: 'vertical-rl' }}
                >
                  {meta.label}
                </span>
              </div>
            );
          }

          return (
            <div
              key={status}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragOverCol !== status) setDragOverCol(status);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setDragOverCol((curr) => (curr === status ? null : curr));
                  setDragOverCardId(null);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                const transferred = e.dataTransfer.getData('text/plain');
                if (transferred && !draggingId) {
                  const found = tasks.find((t) => t.id === transferred);
                  if (found && found.status !== status) onMoveTask(transferred, status);
                  setDragOverCol(null);
                  setDragOverCardId(null);
                  return;
                }
                handleDropOnColumn(status);
              }}
              className={`w-[288px] xl:w-[304px] shrink-0 flex flex-col h-full rounded-[10px] border transition-colors ${
                isOver
                  ? 'bg-[var(--bg-elevated)]/90 border-[var(--accent-secondary)]'
                  : 'bg-[var(--bg-surface)]/80 border-[var(--border-subtle)]'
              }`}
            >
              {/* Column Header */}
              <div className="flex items-center justify-between px-3 py-2.5 border-b border-[var(--border-subtle)]/70">
                <div className="flex items-center gap-2 min-w-0">
                  <TaskStatusGlyph status={status} />
                  <span className="text-[12.5px] font-semibold text-[var(--text-primary)] truncate">
                    {meta.label}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                    {colTasks.length}
                  </span>
                </div>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setComposingCol(composingCol === status ? null : status);
                      setDraftTitle('');
                      setDraftPriority('medium');
                    }}
                    className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                    title={`Quick-add ticket to ${meta.label}`}
                    aria-label={`Add task to ${meta.label}`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  {isDone && (
                    <button
                      type="button"
                      onClick={() => setDoneCollapsed(true)}
                      className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                      title="Collapse Done column"
                      aria-label="Collapse Done column"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Quick Inline Composer */}
              {composingCol === status && (
                <div className="p-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80">
                  <input
                    autoFocus
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleQuickSubmit(status, e.shiftKey);
                      }
                      if (e.key === 'Escape') {
                        setComposingCol(null);
                        setDraftTitle('');
                      }
                    }}
                    placeholder={`New ${meta.label.toLowerCase()} ticket…`}
                    className="w-full px-2.5 py-1.5 text-[12.5px] rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
                  />
                  <div className="flex items-center justify-between gap-2 mt-2">
                    <button
                      type="button"
                      onClick={cycleDraftPriority}
                      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[6px] text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] transition-colors"
                      title="Click to cycle priority"
                    >
                      <TaskPriorityBars priority={draftPriority} showLabel />
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setComposingCol(null);
                          setDraftTitle('');
                        }}
                        className="px-2 py-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={!draftTitle.trim() || submitting}
                        onClick={() => handleQuickSubmit(status)}
                        className="px-2.5 py-1 text-[11px] font-semibold rounded-[6px] bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Cards List */}
              <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
                {colTasks.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setComposingCol(status);
                      setDraftTitle('');
                    }}
                    className="w-full flex flex-col items-center justify-center py-9 px-3 text-center rounded-[9px] border border-dashed border-[var(--border-subtle)]/80 hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]/40 transition-colors group"
                  >
                    <span className="text-[11.5px] text-[var(--text-muted)] group-hover:text-[var(--text-secondary)]">
                      Drop a ticket or click to add
                    </span>
                  </button>
                ) : (
                  colTasks.map((task) => {
                    const isSelected = task.id === selectedTaskId;
                    const isRunning = Boolean(task.active_run_id);
                    const isFrontier = task.status === 'ready' && !task.is_blocked;
                    const acDone = task.acceptance_criteria.filter((a) => a.done).length;
                    const acTotal = task.acceptance_criteria.length;
                    const isDropTarget = dragOverCardId === task.id && draggingId !== task.id;
                    const nextStatus = NEXT_STATUS[task.status];

                    return (
                      <div
                        key={task.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggingId(task.id);
                          e.dataTransfer.setData('text/plain', task.id);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (dragOverCol !== status) setDragOverCol(status);
                          if (draggingId && draggingId !== task.id && dragOverCardId !== task.id) {
                            setDragOverCardId(task.id);
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleDropOnColumn(status, task.id);
                        }}
                        onDragEnd={() => {
                          setDraggingId(null);
                          setDragOverCol(null);
                          setDragOverCardId(null);
                        }}
                        onClick={() => onSelectTask(task.id)}
                        onContextMenu={(ev) => {
                          openContextMenu(ev, {
                            title: `${task.key} — ${task.title}`,
                            subtitle: TASK_STATUS_META[task.status].label,
                            items: [
                              {
                                id: 'task-open',
                                label: 'Open Ticket Details',
                                onSelect: () => onSelectTask(task.id),
                              },
                              ...(!isRunning && !task.is_blocked && task.status !== 'in_progress' && task.status !== 'done'
                                ? [
                                    {
                                      id: 'task-run',
                                      label: 'Run Agent on Ticket',
                                      icon: <Play className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />,
                                      onSelect: () => onRunTask(task),
                                    },
                                  ]
                                : []),
                              { type: 'separator', id: 'sep-task-move' },
                              ...KANBAN_STATUSES.filter((st) => st !== task.status).map((st) => ({
                                id: `task-move-${st}`,
                                label: `Move to ${TASK_STATUS_META[st].label}`,
                                icon: <TaskStatusGlyph status={st} size={13} />,
                                onSelect: () => onMoveTask(task.id, st),
                              })),
                              { type: 'separator', id: 'sep-task-ops' },
                              ...(onCopyKey
                                ? [
                                    {
                                      id: 'task-copy-key',
                                      label: `Copy Key (${task.key})`,
                                      icon: <Copy className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
                                      onSelect: () => onCopyKey(task),
                                    },
                                  ]
                                : []),
                              ...(onDuplicateTask
                                ? [
                                    {
                                      id: 'task-dup',
                                      label: 'Duplicate Ticket',
                                      icon: <Files className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
                                      onSelect: () => void onDuplicateTask(task),
                                    },
                                  ]
                                : []),
                              ...(onDeleteTask
                                ? [
                                    {
                                      id: 'task-del',
                                      label: 'Delete Ticket',
                                      danger: true,
                                      icon: <Trash2 className="w-3.5 h-3.5" />,
                                      onSelect: () => void onDeleteTask(task),
                                    },
                                  ]
                                : []),
                            ],
                          });
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectTask(task.id);
                          }
                        }}
                        className={`group relative rounded-[9px] p-3 border text-left cursor-pointer transition-all select-none ${
                          draggingId === task.id ? 'opacity-40 scale-[0.98]' : ''
                        } ${
                          isDropTarget
                            ? 'ring-2 ring-[var(--accent-secondary)] ring-offset-1 ring-offset-[var(--bg-surface)]'
                            : ''
                        } ${
                          isSelected
                            ? 'bg-[var(--bg-elevated)] border-[var(--accent-secondary)] ring-1 ring-[var(--accent-secondary)]/30'
                            : isRunning
                              ? 'bg-[var(--bg-elevated)] border-[var(--accent-secondary)]/60'
                              : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        {/* Row 1: Key, Priority, Inline Status Cues, Card Menu */}
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[11px] font-mono tabular-nums font-medium text-[var(--text-muted)] tracking-tight">
                              {task.key}
                            </span>
                            <TaskPriorityBars priority={task.priority} />
                            {isFrontier && (
                              <span
                                className="inline-flex items-center gap-0.5 text-[10.5px] font-medium"
                                style={{ color: 'var(--status-ok)' }}
                                title="Unblocked and ready for agent execution"
                              >
                                <Sparkles className="w-2.5 h-2.5" />
                                Frontier
                              </span>
                            )}
                            {isRunning && (
                              <span
                                className="inline-flex items-center gap-1 text-[10.5px] font-mono font-medium"
                                style={{ color: 'var(--accent-secondary)' }}
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-secondary)] animate-pulse" />
                                Live
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {task.github_issue_number && (
                              <span className="text-[10.5px] font-mono tabular-nums text-[var(--text-muted)]">
                                #{task.github_issue_number}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                menuAnchorRef.current = e.currentTarget;
                                setConfirmDeleteId(null);
                                setMenuTask((curr) => (curr?.id === task.id ? null : task));
                              }}
                              className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 rounded-[5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-opacity"
                              aria-label={`Actions for ${task.key}`}
                              title="Ticket actions"
                            >
                              <MoreHorizontal className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Row 2: Title (2-line clamp) */}
                        <p className="text-[13px] font-medium leading-[1.35] text-[var(--text-primary)] line-clamp-2 tracking-[-0.01em]">
                          {task.title}
                        </p>

                        {/* Optional Unboxed Labels */}
                        {task.labels.length > 0 && (
                          <div className="flex items-center gap-1.5 flex-wrap mt-1.5 text-[10.5px] font-mono text-[var(--text-muted)]">
                            {task.labels.slice(0, 3).map((lbl) => (
                              <span key={lbl} className="truncate max-w-[96px]">
                                #{lbl}
                              </span>
                            ))}
                            {task.labels.length > 3 && (
                              <span>+{task.labels.length - 3}</span>
                            )}
                          </div>
                        )}

                        {/* Optional Checklist Progress */}
                        {acTotal > 0 && (
                          <div className="mt-2">
                            <TaskChecklistBar done={acDone} total={acTotal} compact />
                          </div>
                        )}

                        {/* Row 3: Assignee + Blocker / Repo + Hover Actions */}
                        <div className="flex items-center justify-between gap-2 mt-2.5 pt-2 border-t border-[var(--border-subtle)]/50">
                          <div className="flex items-center gap-2 min-w-0 flex-wrap">
                            <AssigneeChip task={task} compact />
                            {task.is_blocked && (
                              <span
                                className="inline-flex items-center gap-0.5 text-[10.5px] font-mono tabular-nums"
                                style={{ color: 'var(--status-warn)' }}
                                title={`Blocked by ${task.blocked_by.length} upstream task(s)`}
                              >
                                <Lock className="w-2.5 h-2.5" />
                                {task.blocked_by.length}
                              </span>
                            )}
                            {task.target_repo && (
                              <span className="inline-flex items-center gap-0.5 text-[10.5px] font-mono text-[var(--text-muted)] max-w-[82px] truncate">
                                <GitBranch className="w-2.5 h-2.5 shrink-0" />
                                {task.target_repo}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {!isRunning &&
                              !task.is_blocked &&
                              (task.status === 'ready' || task.status === 'backlog') && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onRunTask(task);
                                  }}
                                  className="opacity-0 group-hover:opacity-100 focus:opacity-100 inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[10.5px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] transition-opacity"
                                  title={`Run agent on ${task.key}`}
                                >
                                  <Play className="w-2.5 h-2.5 fill-current" />
                                  Run
                                </button>
                              )}
                            {nextStatus && !isRunning && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onMoveTask(task.id, nextStatus);
                                }}
                                className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded-[5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-opacity"
                                title={`Move to ${TASK_STATUS_META[nextStatus].label}`}
                                aria-label={`Move ${task.key} to ${TASK_STATUS_META[nextStatus].label}`}
                              >
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Portaled Quick Action Menu */}
      <AnchoredPopover
        open={Boolean(menuTask)}
        anchorRef={menuAnchorRef}
        onClose={closeMenu}
        width={220}
        ariaLabel={menuTask ? `Actions for ${menuTask.key}` : 'Ticket actions'}
      >
        {menuTask && (
          <div className="p-1.5 text-[12px] space-y-1">
            <div className="px-2 py-1 text-[10.5px] font-mono text-[var(--text-muted)] border-b border-[var(--border-subtle)]/70 flex items-center justify-between">
              <span>{menuTask.key}</span>
              <span>{TASK_STATUS_META[menuTask.status].shortLabel}</span>
            </div>

            {onUpdateTask && (
              <div className="px-1.5 py-1">
                <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1 px-0.5">
                  Priority
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {(['urgent', 'high', 'medium', 'low'] as TaskPriority[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => {
                        onUpdateTask(menuTask.id, { priority: p });
                        closeMenu();
                      }}
                      className={`flex items-center justify-center py-1 rounded-[6px] border transition-colors ${
                        menuTask.priority === p
                          ? 'border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)]'
                          : 'border-transparent hover:bg-[var(--bg-hover)]'
                      }`}
                      title={`Set priority: ${TASK_PRIORITY_META[p].label}`}
                    >
                      <TaskPriorityBars priority={p} />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="px-1.5 py-1 border-t border-[var(--border-subtle)]/60">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1 px-0.5">
                Move to
              </div>
              <div className="space-y-0.5">
                {ALL_TASK_STATUSES.filter((st) => st !== menuTask.status).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      onMoveTask(menuTask.id, st);
                      closeMenu();
                    }}
                    className="w-full flex items-center gap-2 px-2 py-1 rounded-[6px] text-left text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  >
                    <TaskStatusGlyph status={st} size={12} />
                    <span>{TASK_STATUS_META[st].label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-1 border-t border-[var(--border-subtle)]/60 space-y-0.5">
              {!menuTask.active_run_id && !menuTask.is_blocked && menuTask.status !== 'in_progress' && menuTask.status !== 'done' && (
                <button
                  type="button"
                  onClick={() => {
                    onRunTask(menuTask);
                    closeMenu();
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-[6px] text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <Play className="w-3 h-3 text-[var(--accent-secondary)] fill-current" />
                  Run agent
                </button>
              )}
              {onDuplicateTask && (
                <button
                  type="button"
                  onClick={() => {
                    onDuplicateTask(menuTask);
                    closeMenu();
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-[6px] text-left text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <Files className="w-3 h-3" />
                  Duplicate ticket
                </button>
              )}
              {onCopyKey && (
                <button
                  type="button"
                  onClick={() => {
                    onCopyKey(menuTask);
                    closeMenu();
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-[6px] text-left text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <Copy className="w-3 h-3" />
                  Copy {menuTask.key}
                </button>
              )}
              {onDeleteTask && (
                <button
                  type="button"
                  onClick={() => {
                    if (confirmDeleteId === menuTask.id) {
                      onDeleteTask(menuTask);
                      closeMenu();
                    } else {
                      setConfirmDeleteId(menuTask.id);
                    }
                  }}
                  className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-[6px] text-left transition-colors ${
                    confirmDeleteId === menuTask.id
                      ? 'bg-[rgba(239,68,68,0.14)] text-[var(--status-err)] font-medium'
                      : 'text-[var(--status-err)] hover:bg-[rgba(239,68,68,0.1)]'
                  }`}
                >
                  <Trash2 className="w-3 h-3" />
                  {confirmDeleteId === menuTask.id ? 'Click again to delete' : 'Delete ticket'}
                </button>
              )}
            </div>
          </div>
        )}
      </AnchoredPopover>
    </div>
  );
};
