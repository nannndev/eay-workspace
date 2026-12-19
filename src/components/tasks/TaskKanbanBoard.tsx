import React, { useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import {
  KANBAN_STATUSES,
  ProjectTaskRecord,
  TASK_STATUS_META,
  TaskPriority,
  TaskSortBy,
  TaskStatus,
  UpdateTaskPatch,
} from '../../types/tasks';
import { sortProjectTasks } from '../../hooks/tasks/useProjectTasks';
import { useContextMenu } from '../ui/ContextMenuProvider';
import { TaskPriorityBars, TaskStatusGlyph } from './TaskPrimitives';
import { TaskKanbanBoardCard } from './TaskKanbanBoardCard';
import { TaskKanbanBoardCardMenu } from './TaskKanbanBoardCardMenu';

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
                  colTasks.map((task) => (
                    <TaskKanbanBoardCard
                      key={task.id}
                      task={task}
                      status={status}
                      selectedTaskId={selectedTaskId}
                      draggingId={draggingId}
                      setDraggingId={setDraggingId}
                      dragOverCol={dragOverCol}
                      setDragOverCol={setDragOverCol}
                      dragOverCardId={dragOverCardId}
                      setDragOverCardId={setDragOverCardId}
                      handleDropOnColumn={handleDropOnColumn}
                      openContextMenu={openContextMenu}
                      menuAnchorRef={menuAnchorRef}
                      setConfirmDeleteId={setConfirmDeleteId}
                      setMenuTask={setMenuTask}
                      onSelectTask={onSelectTask}
                      onMoveTask={onMoveTask}
                      onRunTask={onRunTask}
                      onDuplicateTask={onDuplicateTask}
                      onDeleteTask={onDeleteTask}
                      onCopyKey={onCopyKey}
                    />
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Portaled Quick Action Menu */}
      <TaskKanbanBoardCardMenu
        menuTask={menuTask}
        menuAnchorRef={menuAnchorRef}
        closeMenu={closeMenu}
        confirmDeleteId={confirmDeleteId}
        setConfirmDeleteId={setConfirmDeleteId}
        onMoveTask={onMoveTask}
        onRunTask={onRunTask}
        onUpdateTask={onUpdateTask}
        onDuplicateTask={onDuplicateTask}
        onDeleteTask={onDeleteTask}
        onCopyKey={onCopyKey}
      />
    </div>
  );
};
