import React, { useState } from 'react';
import {
  CheckSquare,
  GitBranch,
  Lock,
  Play,
  Plus,
  Sparkles,
} from 'lucide-react';
import {
  KANBAN_STATUSES,
  ProjectTaskRecord,
  TASK_STATUS_META,
  TaskStatus,
} from '../../types/tasks';
import { AssigneeChip, TaskPriorityBars, TaskStatusGlyph } from './TaskPrimitives';

interface TaskKanbanBoardProps {
  tasks: ProjectTaskRecord[];
  selectedTaskId: string | null;
  onSelectTask: (taskId: string) => void;
  onMoveTask: (taskId: string, status: TaskStatus) => void;
  onQuickCreate: (status: TaskStatus, title: string) => Promise<void>;
  onRunTask: (task: ProjectTaskRecord) => void;
}

export const TaskKanbanBoard: React.FC<TaskKanbanBoardProps> = ({
  tasks,
  selectedTaskId,
  onSelectTask,
  onMoveTask,
  onQuickCreate,
  onRunTask,
}) => {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<TaskStatus | null>(null);
  const [composingCol, setComposingCol] = useState<TaskStatus | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const byStatus = (status: TaskStatus) =>
    tasks
      .filter((t) => t.status === status)
      .sort((a, b) => a.position - b.position || a.seq_num - b.seq_num);

  const handleQuickSubmit = async (status: TaskStatus) => {
    const trimmed = draftTitle.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await onQuickCreate(status, trimmed);
      setDraftTitle('');
      setComposingCol(null);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex-1 overflow-x-auto overflow-y-hidden px-5 py-4">
      <div className="grid grid-flow-col auto-cols-[minmax(272px,1fr)] gap-3.5 h-full min-w-[1160px]">
        {KANBAN_STATUSES.map((status) => {
          const meta = TASK_STATUS_META[status];
          const colTasks = byStatus(status);
          const isOver = dragOverCol === status;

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
                const id = e.dataTransfer.getData('text/plain') || draggingId;
                setDragOverCol(null);
                setDraggingId(null);
                if (id) {
                  const found = tasks.find((t) => t.id === id);
                  if (found && found.status !== status) {
                    onMoveTask(id, status);
                  }
                }
              }}
              className={`flex flex-col h-full rounded-[12px] border transition-colors ${
                isOver
                  ? 'bg-[var(--bg-elevated)] border-[var(--accent-secondary)]'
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
                  <span className="text-[11px] font-mono tabular-nums px-1.5 py-0.2 rounded-full bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                    {colTasks.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setComposingCol(composingCol === status ? null : status);
                    setDraftTitle('');
                  }}
                  className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                  title={`Add task to ${meta.label}`}
                  aria-label={`Add task to ${meta.label}`}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Quick Inline Composer */}
              {composingCol === status && (
                <div className="p-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80">
                  <input
                    autoFocus
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleQuickSubmit(status);
                      if (e.key === 'Escape') {
                        setComposingCol(null);
                        setDraftTitle('');
                      }
                    }}
                    placeholder={`New ${meta.label.toLowerCase()} ticket…`}
                    className="w-full px-2.5 py-1.5 text-[12.5px] rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
                  />
                  <div className="flex items-center justify-end gap-1.5 mt-2">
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
                      className="px-2.5 py-1 text-[11px] font-medium rounded-[6px] bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40"
                    >
                      Add
                    </button>
                  </div>
                </div>
              )}

              {/* Cards List */}
              <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
                {colTasks.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 px-3 text-center rounded-[9px] border border-dashed border-[var(--border-subtle)]/80">
                    <span className="text-[11.5px] text-[var(--text-muted)]">
                      Drop a ticket here
                    </span>
                  </div>
                ) : (
                  colTasks.map((task) => {
                    const isSelected = task.id === selectedTaskId;
                    const isRunning = Boolean(task.active_run_id);
                    const isFrontier = task.status === 'ready' && !task.is_blocked;
                    const acDone = task.acceptance_criteria.filter((a) => a.done).length;
                    const acTotal = task.acceptance_criteria.length;

                    return (
                      <div
                        key={task.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggingId(task.id);
                          e.dataTransfer.setData('text/plain', task.id);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => {
                          setDraggingId(null);
                          setDragOverCol(null);
                        }}
                        onClick={() => onSelectTask(task.id)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectTask(task.id);
                          }
                        }}
                        className={`group relative rounded-[10px] p-3 border text-left cursor-pointer transition-all select-none ${
                          draggingId === task.id ? 'opacity-45 scale-[0.98]' : ''
                        } ${
                          isSelected
                            ? 'bg-[var(--bg-elevated)] border-[var(--accent-secondary)] ring-1 ring-[var(--accent-secondary)]/30'
                            : isRunning
                              ? 'bg-[var(--bg-elevated)] border-[var(--accent-secondary)]/60'
                              : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        {/* Row 1: Key, Priority, Live / Frontier / GitHub */}
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[11px] font-mono font-medium text-[var(--text-muted)] tracking-tight">
                              {task.key}
                            </span>
                            <TaskPriorityBars priority={task.priority} />
                            {isFrontier && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-full text-[9.5px] font-medium"
                                style={{
                                  background: 'rgba(34, 197, 94, 0.12)',
                                  color: 'var(--status-ok)',
                                }}
                                title="Unblocked and ready for agent execution"
                              >
                                <Sparkles className="w-2.5 h-2.5" />
                                Frontier
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {isRunning && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-medium"
                                style={{
                                  background: 'var(--accent-secondary-soft)',
                                  color: 'var(--accent-secondary)',
                                }}
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-secondary)] animate-pulse" />
                                Live
                              </span>
                            )}
                            {task.github_issue_number && (
                              <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded-[5px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-muted)]">
                                #{task.github_issue_number}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Row 2: Title (2-line clamp) */}
                        <p className="text-[13px] font-medium leading-[1.35] text-[var(--text-primary)] line-clamp-2 mb-2.5 tracking-[-0.01em]">
                          {task.title}
                        </p>

                        {/* Row 3: Assignee + Blocker / AC / Target Repo + Hover Run */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                            <AssigneeChip task={task} />
                            {task.is_blocked && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[5px] text-[10px] font-mono tabular-nums"
                                style={{
                                  background: 'rgba(245, 158, 11, 0.12)',
                                  color: 'var(--status-warn)',
                                }}
                                title={`Blocked by ${task.blocked_by.length} upstream task(s)`}
                              >
                                <Lock className="w-2.5 h-2.5" />
                                {task.blocked_by.length}
                              </span>
                            )}
                            {acTotal > 0 && (
                              <span className="inline-flex items-center gap-1 text-[10.5px] font-mono tabular-nums text-[var(--text-muted)]">
                                <CheckSquare className="w-2.5 h-2.5" />
                                {acDone}/{acTotal}
                              </span>
                            )}
                            {task.target_repo && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-mono text-[var(--text-muted)] max-w-[80px] truncate">
                                <GitBranch className="w-2.5 h-2.5 shrink-0" />
                                {task.target_repo}
                              </span>
                            )}
                          </div>

                          {!isRunning &&
                            !task.is_blocked &&
                            (task.status === 'ready' || task.status === 'backlog') && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onRunTask(task);
                                }}
                                className="opacity-0 group-hover:opacity-100 focus:opacity-100 inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[10.5px] font-medium bg-[var(--accent)] text-[var(--accent-fg)] transition-opacity shrink-0"
                                title={`Run agent on ${task.key}`}
                              >
                                <Play className="w-2.5 h-2.5 fill-current" />
                                Run
                              </button>
                            )}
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
    </div>
  );
};
