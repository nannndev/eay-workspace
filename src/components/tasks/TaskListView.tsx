import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  Files,
  GitBranch,
  Lock,
  MoreHorizontal,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  ALL_TASK_STATUSES,
  ProjectTaskRecord,
  TASK_PRIORITY_META,
  TASK_STATUS_META,
  TaskPriority,
  TaskSortBy,
  TaskStatus,
  UpdateTaskPatch,
} from '../../types/tasks';
import { formatRelativeTaskTime, sortProjectTasks } from '../../hooks/tasks/useProjectTasks';
import {
  AssigneeChip,
  TaskChecklistBar,
  TaskPriorityBars,
  TaskStatusGlyph,
} from './TaskPrimitives';
import { CustomSelect, SelectOption } from '../ui/CustomSelect';
import { AnchoredPopover } from '../ui/AnchoredPopover';
import { useContextMenu } from '../ui/ContextMenuProvider';

interface TaskListViewProps {
  tasks: ProjectTaskRecord[];
  selectedTaskId: string | null;
  sortBy?: TaskSortBy;
  onSelectTask: (taskId: string) => void;
  onBulkStatus: (taskIds: string[], status: TaskStatus) => Promise<void>;
  onBulkPriority?: (taskIds: string[], priority: TaskPriority) => Promise<void>;
  onBulkRun: (tasks: ProjectTaskRecord[]) => Promise<void>;
  onBulkDelete: (taskIds: string[]) => Promise<void>;
  onRunTask: (task: ProjectTaskRecord) => void;
  onUpdateTask?: (taskId: string, patch: UpdateTaskPatch) => Promise<void>;
  onQuickCreate?: (status: TaskStatus, title: string) => Promise<void>;
  onDuplicateTask?: (task: ProjectTaskRecord) => Promise<void>;
  onDeleteTask?: (task: ProjectTaskRecord) => Promise<void>;
  onCopyKey?: (task: ProjectTaskRecord) => void;
}

type InlinePickerState = {
  task: ProjectTaskRecord;
  kind: 'status' | 'priority' | 'menu';
} | null;

export const TaskListView: React.FC<TaskListViewProps> = ({
  tasks,
  selectedTaskId,
  sortBy = 'manual',
  onSelectTask,
  onBulkStatus,
  onBulkPriority,
  onBulkRun,
  onBulkDelete,
  onRunTask,
  onUpdateTask,
  onQuickCreate,
  onDuplicateTask,
  onDeleteTask,
  onCopyKey,
}) => {
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [collapsedGroups, setCollapsedGroups] = useState<Set<TaskStatus>>(new Set());
  const [addingGroup, setAddingGroup] = useState<TaskStatus | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [confirmMenuDeleteId, setConfirmMenuDeleteId] = useState<string | null>(null);
  const [inlinePicker, setInlinePicker] = useState<InlinePickerState>(null);
  const pickerAnchorRef = useRef<HTMLElement | null>(null);
  const { openContextMenu } = useContextMenu();

  const grouped = useMemo(() => {
    return ALL_TASK_STATUSES.map((status) => ({
      status,
      items: sortProjectTasks(
        tasks.filter((t) => t.status === status),
        sortBy
      ),
    })).filter((g) => g.items.length > 0);
  }, [tasks, sortBy]);

  const toggleOne = (id: string) => {
    setConfirmBulkDelete(false);
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleGroupSelection = (items: ProjectTaskRecord[]) => {
    setConfirmBulkDelete(false);
    const ids = items.map((t) => t.id);
    const allChecked = ids.every((id) => checkedIds.has(id));
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (allChecked) {
        ids.forEach((id) => next.delete(id));
      } else {
        ids.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const toggleGroupCollapse = (status: TaskStatus) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(status)) next.delete(status);
      else next.add(status);
      return next;
    });
  };

  const selectedTasks = useMemo(
    () => tasks.filter((t) => checkedIds.has(t.id)),
    [tasks, checkedIds]
  );

  const runnableSelected = useMemo(
    () => selectedTasks.filter((t) => !t.is_blocked && !t.active_run_id && t.status !== 'done'),
    [selectedTasks]
  );

  const runAction = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
      setCheckedIds(new Set());
      setConfirmBulkDelete(false);
    } finally {
      setBusy(false);
    }
  };

  const handleGroupQuickAdd = async (status: TaskStatus) => {
    const trimmed = draftTitle.trim();
    if (!trimmed || !onQuickCreate || busy) return;
    setBusy(true);
    try {
      await onQuickCreate(status, trimmed);
      setDraftTitle('');
      setAddingGroup(null);
    } finally {
      setBusy(false);
    }
  };

  const openPicker = (
    e: React.MouseEvent<HTMLElement>,
    task: ProjectTaskRecord,
    kind: 'status' | 'priority' | 'menu'
  ) => {
    e.stopPropagation();
    pickerAnchorRef.current = e.currentTarget;
    setConfirmMenuDeleteId(null);
    setInlinePicker((curr) =>
      curr && curr.task.id === task.id && curr.kind === kind ? null : { task, kind }
    );
  };

  return (
    <div className="relative flex-1 overflow-y-auto px-5 py-4">
      <div className="max-w-6xl mx-auto space-y-4 pb-20">
        {grouped.map(({ status, items }) => {
          const meta = TASK_STATUS_META[status];
          const isCollapsed = collapsedGroups.has(status);
          const checkedInGroup = items.filter((t) => checkedIds.has(t.id)).length;
          const allGroupChecked = items.length > 0 && checkedInGroup === items.length;
          const someGroupChecked = checkedInGroup > 0 && !allGroupChecked;

          return (
            <section
              key={status}
              className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
            >
              {/* Group Header */}
              <div className="flex items-center justify-between px-3.5 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60">
                <div className="flex items-center gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={allGroupChecked}
                    ref={(el) => {
                      if (el) el.indeterminate = someGroupChecked;
                    }}
                    onChange={() => toggleGroupSelection(items)}
                    aria-label={`Select all ${meta.label} tasks`}
                    className="rounded border-[var(--border-strong)] accent-[var(--accent-secondary)] cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => toggleGroupCollapse(status)}
                    className="inline-flex items-center gap-1.5 text-left hover:opacity-85"
                  >
                    {isCollapsed ? (
                      <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                    )}
                    <TaskStatusGlyph status={status} size={13} />
                    <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                      {meta.label}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                      {items.length}
                    </span>
                  </button>
                </div>

                {onQuickCreate && !isCollapsed && (
                  <button
                    type="button"
                    onClick={() => {
                      setAddingGroup(addingGroup === status ? null : status);
                      setDraftTitle('');
                    }}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[5px] text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                    title={`Add ticket to ${meta.label}`}
                  >
                    <Plus className="w-3 h-3" />
                    Add
                  </button>
                )}
              </div>

              {/* Inline Group Composer */}
              {!isCollapsed && addingGroup === status && onQuickCreate && (
                <div className="flex items-center gap-2 px-3.5 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70">
                  <input
                    autoFocus
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleGroupQuickAdd(status);
                      if (e.key === 'Escape') {
                        setAddingGroup(null);
                        setDraftTitle('');
                      }
                    }}
                    placeholder={`New ${meta.label.toLowerCase()} ticket title…`}
                    className="flex-1 px-2.5 py-1 text-[12.5px] rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
                  />
                  <button
                    type="button"
                    disabled={!draftTitle.trim() || busy}
                    onClick={() => handleGroupQuickAdd(status)}
                    className="px-2.5 py-1 text-[11px] font-semibold rounded-[6px] bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40"
                  >
                    Add
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAddingGroup(null);
                      setDraftTitle('');
                    }}
                    className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    aria-label="Cancel quick add"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Rows */}
              {!isCollapsed && (
                <div className="divide-y divide-[var(--border-subtle)]/65">
                  {items.map((task) => {
                    const isChecked = checkedIds.has(task.id);
                    const isSelected = task.id === selectedTaskId;
                    const isRunning = Boolean(task.active_run_id);
                    const acDone = task.acceptance_criteria.filter((a) => a.done).length;
                    const acTotal = task.acceptance_criteria.length;
                    const relTime = formatRelativeTaskTime(task.updated_at);

                    return (
                      <div
                        key={task.id}
                        onClick={() => onSelectTask(task.id)}
                        onContextMenu={(ev) => {
                          openContextMenu(ev, {
                            title: `${task.key} — ${task.title}`,
                            subtitle: TASK_STATUS_META[task.status].label,
                            items: [
                              {
                                id: 'list-task-open',
                                label: 'Open Ticket Details',
                                onSelect: () => onSelectTask(task.id),
                              },
                              ...(!isRunning && !task.is_blocked && task.status !== 'in_progress' && task.status !== 'done'
                                ? [
                                    {
                                      id: 'list-task-run',
                                      label: 'Run Agent on Ticket',
                                      icon: <Play className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />,
                                      onSelect: () => onRunTask(task),
                                    },
                                  ]
                                : []),
                              ...(onUpdateTask
                                ? [
                                    { type: 'separator' as const, id: 'sep-list-task-move' },
                                    ...ALL_TASK_STATUSES.filter((st) => st !== task.status).map(
                                      (st) => ({
                                        id: `list-task-move-${st}`,
                                        label: `Move to ${TASK_STATUS_META[st].label}`,
                                        icon: <TaskStatusGlyph status={st} size={13} />,
                                        onSelect: () => void onUpdateTask(task.id, { status: st }),
                                      })
                                    ),
                                  ]
                                : []),
                              { type: 'separator', id: 'sep-list-task-ops' },
                              ...(onCopyKey
                                ? [
                                    {
                                      id: 'list-task-copy',
                                      label: `Copy Key (${task.key})`,
                                      icon: <Copy className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
                                      onSelect: () => onCopyKey(task),
                                    },
                                  ]
                                : []),
                              ...(onDuplicateTask
                                ? [
                                    {
                                      id: 'list-task-dup',
                                      label: 'Duplicate Ticket',
                                      icon: <Files className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
                                      onSelect: () => void onDuplicateTask(task),
                                    },
                                  ]
                                : []),
                              ...(onDeleteTask
                                ? [
                                    {
                                      id: 'list-task-del',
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
                        className={`group flex items-center gap-3 px-3.5 py-2 min-h-[40px] cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[var(--accent-secondary-soft)]'
                            : isChecked
                              ? 'bg-[var(--bg-elevated)]/80'
                              : 'hover:bg-[var(--bg-hover)]/65'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleOne(task.id)}
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`Select ${task.key}`}
                          className="rounded border-[var(--border-strong)] accent-[var(--accent-secondary)] cursor-pointer shrink-0"
                        />

                        {/* Inline Priority Quick-Switcher */}
                        <button
                          type="button"
                          onClick={(e) =>
                            onUpdateTask ? openPicker(e, task, 'priority') : e.stopPropagation()
                          }
                          className={`p-1 -m-1 rounded-[5px] shrink-0 ${
                            onUpdateTask ? 'hover:bg-[var(--bg-hover)] cursor-pointer' : ''
                          }`}
                          title={`Priority: ${TASK_PRIORITY_META[task.priority].label}${
                            onUpdateTask ? ' (click to change)' : ''
                          }`}
                          aria-label={`Change priority for ${task.key}`}
                        >
                          <TaskPriorityBars priority={task.priority} />
                        </button>

                        {/* Inline Status Quick-Switcher */}
                        <button
                          type="button"
                          onClick={(e) =>
                            onUpdateTask ? openPicker(e, task, 'status') : e.stopPropagation()
                          }
                          className={`p-1 -m-1 rounded-[5px] shrink-0 ${
                            onUpdateTask ? 'hover:bg-[var(--bg-hover)] cursor-pointer' : ''
                          }`}
                          title={`Status: ${TASK_STATUS_META[task.status].label}${
                            onUpdateTask ? ' (click to change)' : ''
                          }`}
                          aria-label={`Change status for ${task.key}`}
                        >
                          <TaskStatusGlyph status={task.status} running={isRunning} size={13} />
                        </button>

                        <span className="w-[68px] shrink-0 text-[11.5px] font-mono tabular-nums text-[var(--text-muted)]">
                          {task.key}
                        </span>

                        <div className="flex-1 min-w-0 flex items-center gap-2">
                          <span className="text-[13px] font-medium text-[var(--text-primary)] truncate">
                            {task.title}
                          </span>
                          {task.labels.length > 0 && (
                            <span className="hidden lg:inline-flex items-center gap-1.5 text-[10.5px] font-mono text-[var(--text-muted)] shrink-0">
                              {task.labels.slice(0, 2).map((lbl) => (
                                <span key={lbl}>#{lbl}</span>
                              ))}
                              {task.labels.length > 2 && <span>+{task.labels.length - 2}</span>}
                            </span>
                          )}
                        </div>

                        <div className="hidden md:flex items-center gap-3 shrink-0">
                          {task.is_blocked && (
                            <span
                              className="inline-flex items-center gap-1 text-[10.5px] font-mono tabular-nums"
                              style={{ color: 'var(--status-warn)' }}
                              title={`Blocked by ${task.blocked_by.length} upstream task(s)`}
                            >
                              <Lock className="w-2.5 h-2.5" />
                              {task.blocked_by.length}
                            </span>
                          )}

                          {acTotal > 0 && (
                            <TaskChecklistBar done={acDone} total={acTotal} compact />
                          )}

                          {task.target_repo && (
                            <span className="inline-flex items-center gap-1 text-[10.5px] font-mono text-[var(--text-muted)] max-w-[104px] truncate">
                              <GitBranch className="w-3 h-3 shrink-0" />
                              {task.target_repo}
                            </span>
                          )}

                          {task.github_issue_number && (
                            <span className="text-[10.5px] font-mono tabular-nums text-[var(--text-muted)]">
                              #{task.github_issue_number}
                            </span>
                          )}

                          <div className="w-[104px] flex justify-end">
                            <AssigneeChip task={task} compact />
                          </div>

                          {relTime && (
                            <span className="w-[48px] text-right text-[10.5px] font-mono tabular-nums text-[var(--text-muted)]">
                              {relTime}
                            </span>
                          )}

                          <div className="flex items-center gap-1 w-[74px] justify-end">
                            {!task.is_blocked && !isRunning && task.status !== 'in_progress' && task.status !== 'done' && (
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
                            <button
                              type="button"
                              onClick={(e) => openPicker(e, task, 'menu')}
                              className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded-[5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-opacity"
                              aria-label={`More actions for ${task.key}`}
                            >
                              <MoreHorizontal className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Inline Status / Priority / Action Popover */}
      <AnchoredPopover
        open={Boolean(inlinePicker)}
        anchorRef={pickerAnchorRef}
        onClose={() => {
          setInlinePicker(null);
          setConfirmMenuDeleteId(null);
        }}
        width={inlinePicker?.kind === 'menu' ? 196 : 168}
        placement="bottom-start"
      >
        {inlinePicker?.kind === 'status' && onUpdateTask && (
          <div className="p-1 space-y-0.5 text-[12px]">
            {ALL_TASK_STATUSES.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  onUpdateTask(inlinePicker.task.id, { status: st });
                  setInlinePicker(null);
                }}
                className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-[6px] text-left transition-colors ${
                  inlinePicker.task.status === st
                    ? 'bg-[var(--accent-secondary-soft)] text-[var(--text-primary)] font-medium'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <TaskStatusGlyph status={st} size={13} />
                <span>{TASK_STATUS_META[st].label}</span>
              </button>
            ))}
          </div>
        )}

        {inlinePicker?.kind === 'priority' && onUpdateTask && (
          <div className="p-1 space-y-0.5 text-[12px]">
            {(['urgent', 'high', 'medium', 'low'] as TaskPriority[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  onUpdateTask(inlinePicker.task.id, { priority: p });
                  setInlinePicker(null);
                }}
                className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-[6px] text-left transition-colors ${
                  inlinePicker.task.priority === p
                    ? 'bg-[var(--accent-secondary-soft)] text-[var(--text-primary)] font-medium'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <TaskPriorityBars priority={p} showLabel />
              </button>
            ))}
          </div>
        )}

        {inlinePicker?.kind === 'menu' && (
          <div className="p-1 space-y-0.5 text-[12px]">
            {onDuplicateTask && (
              <button
                type="button"
                onClick={() => {
                  onDuplicateTask(inlinePicker.task);
                  setInlinePicker(null);
                }}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-[6px] text-left text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <Files className="w-3.5 h-3.5" />
                Duplicate ticket
              </button>
            )}
            {onCopyKey && (
              <button
                type="button"
                onClick={() => {
                  onCopyKey(inlinePicker.task);
                  setInlinePicker(null);
                }}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-[6px] text-left text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy {inlinePicker.task.key}
              </button>
            )}
            {onDeleteTask && (
              <button
                type="button"
                onClick={() => {
                  if (confirmMenuDeleteId === inlinePicker.task.id) {
                    onDeleteTask(inlinePicker.task);
                    setInlinePicker(null);
                    setConfirmMenuDeleteId(null);
                  } else {
                    setConfirmMenuDeleteId(inlinePicker.task.id);
                  }
                }}
                className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-[6px] text-left ${
                  confirmMenuDeleteId === inlinePicker.task.id
                    ? 'bg-[rgba(239,68,68,0.14)] text-[var(--status-err)] font-medium'
                    : 'text-[var(--status-err)] hover:bg-[rgba(239,68,68,0.1)]'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                {confirmMenuDeleteId === inlinePicker.task.id ? 'Confirm delete' : 'Delete ticket'}
              </button>
            )}
          </div>
        )}
      </AnchoredPopover>

      {/* Floating Bulk Action Bar */}
      {checkedIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3.5 py-2 rounded-[11px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] shadow-2xl">
          <span className="text-[12px] font-mono tabular-nums font-semibold text-[var(--text-primary)] pr-2 border-r border-[var(--border-subtle)]">
            {checkedIds.size} selected
          </span>

          <div className="min-w-[136px]">
            <CustomSelect
              disabled={busy}
              value=""
              direction="up"
              size="sm"
              ariaLabel="Bulk set status"
              options={[
                { value: '', label: 'Move to…' },
                ...ALL_TASK_STATUSES.map(
                  (st): SelectOption => ({
                    value: st,
                    label: TASK_STATUS_META[st].label,
                    icon: <TaskStatusGlyph status={st} size={13} />,
                  })
                ),
              ]}
              onChange={(v) => {
                if (v) runAction(() => onBulkStatus(Array.from(checkedIds), v as TaskStatus));
              }}
            />
          </div>

          {onBulkPriority && (
            <div className="min-w-[126px]">
              <CustomSelect
                disabled={busy}
                value=""
                direction="up"
                size="sm"
                ariaLabel="Bulk set priority"
                options={[
                  { value: '', label: 'Priority…' },
                  ...(['urgent', 'high', 'medium', 'low'] as TaskPriority[]).map(
                    (p): SelectOption => ({
                      value: p,
                      label: TASK_PRIORITY_META[p].label,
                      icon: <TaskPriorityBars priority={p} />,
                    })
                  ),
                ]}
                onChange={(v) => {
                  if (v) runAction(() => onBulkPriority(Array.from(checkedIds), v as TaskPriority));
                }}
              />
            </div>
          )}

          {runnableSelected.length > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => runAction(() => onBulkRun(runnableSelected))}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[7px] text-[11.5px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40"
            >
              <Play className="w-3 h-3 fill-current" />
              Run {runnableSelected.length}
            </button>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (confirmBulkDelete) {
                runAction(() => onBulkDelete(Array.from(checkedIds)));
              } else {
                setConfirmBulkDelete(true);
              }
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[7px] text-[11.5px] font-medium transition-colors disabled:opacity-40 ${
              confirmBulkDelete
                ? 'bg-[rgba(239,68,68,0.16)] text-[var(--status-err)]'
                : 'text-[var(--status-err)] hover:bg-[rgba(239,68,68,0.12)]'
            }`}
          >
            <Trash2 className="w-3 h-3" />
            {confirmBulkDelete ? `Confirm (${checkedIds.size})` : 'Delete'}
          </button>

          <button
            type="button"
            onClick={() => {
              setCheckedIds(new Set());
              setConfirmBulkDelete(false);
            }}
            className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            aria-label="Clear selection"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
