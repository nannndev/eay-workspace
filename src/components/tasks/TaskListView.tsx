import React, { useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Play, Plus, Trash2, X } from 'lucide-react';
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
import { canRunTask } from '../../lib/tasks/taskRun';
import { sortProjectTasks } from '../../hooks/tasks/useProjectTasks';
import { TaskPriorityBars, TaskStatusGlyph } from './TaskPrimitives';
import { CustomSelect, SelectOption } from '../ui/CustomSelect';
import { useContextMenu } from '../ui/ContextMenuProvider';
import { TaskListViewRow } from './TaskListViewRow';
import { InlinePickerState, TaskListViewPicker } from './TaskListViewPicker';

interface TaskListViewProps {
  tasks: ProjectTaskRecord[];
  selectedTaskId: string | null;
  sortBy?: TaskSortBy;
  onSelectTask: (taskId: string) => void;
  onBulkStatus: (taskIds: string[], status: TaskStatus) => Promise<void>;
  onBulkPriority?: (taskIds: string[], priority: TaskPriority) => Promise<void>;
  onBulkAssign: (taskIds: string[], assignee: string) => Promise<void>;
  /** 'unassigned', 'agent:<name>' or 'team:<id>'. */
  assigneeOptions: SelectOption[];
  onBulkRun: (tasks: ProjectTaskRecord[]) => Promise<void>;
  onBulkDelete: (taskIds: string[]) => Promise<void>;
  onRunTask: (task: ProjectTaskRecord) => void;
  onUpdateTask?: (taskId: string, patch: UpdateTaskPatch) => Promise<void>;
  onQuickCreate?: (status: TaskStatus, title: string) => Promise<void>;
  onDuplicateTask?: (task: ProjectTaskRecord) => Promise<void>;
  onDeleteTask?: (task: ProjectTaskRecord) => Promise<void>;
  onCopyKey?: (task: ProjectTaskRecord) => void;
}

export const TaskListView: React.FC<TaskListViewProps> = ({
  tasks,
  selectedTaskId,
  sortBy = 'manual',
  onSelectTask,
  onBulkStatus,
  onBulkPriority,
  onBulkAssign,
  assigneeOptions,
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
    () => selectedTasks.filter(canRunTask),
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
                  {items.map((task) => (
                    <TaskListViewRow
                      key={task.id}
                      task={task}
                      checkedIds={checkedIds}
                      selectedTaskId={selectedTaskId}
                      openContextMenu={openContextMenu}
                      toggleOne={toggleOne}
                      openPicker={openPicker}
                      onSelectTask={onSelectTask}
                      onRunTask={onRunTask}
                      onUpdateTask={onUpdateTask}
                      onDuplicateTask={onDuplicateTask}
                      onDeleteTask={onDeleteTask}
                      onCopyKey={onCopyKey}
                    />
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Inline Status / Priority / Action Popover */}
      <TaskListViewPicker
        inlinePicker={inlinePicker}
        setInlinePicker={setInlinePicker}
        pickerAnchorRef={pickerAnchorRef}
        confirmMenuDeleteId={confirmMenuDeleteId}
        setConfirmMenuDeleteId={setConfirmMenuDeleteId}
        onUpdateTask={onUpdateTask}
        onDuplicateTask={onDuplicateTask}
        onDeleteTask={onDeleteTask}
        onCopyKey={onCopyKey}
      />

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

          <div className="min-w-[136px]">
            <CustomSelect
              disabled={busy}
              value=""
              direction="up"
              size="sm"
              ariaLabel="Bulk set assignee"
              options={[{ value: '', label: 'Assign to…' }, ...assigneeOptions]}
              onChange={(v) => {
                if (v) runAction(() => onBulkAssign(Array.from(checkedIds), v));
              }}
            />
          </div>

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
