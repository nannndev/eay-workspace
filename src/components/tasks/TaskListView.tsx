import React, { useMemo, useState } from 'react';
import { CheckSquare, GitBranch, Lock, Play, Trash2, X } from 'lucide-react';
import {
  ALL_TASK_STATUSES,
  ProjectTaskRecord,
  TASK_STATUS_META,
  TaskStatus,
} from '../../types/tasks';
import { AssigneeChip, TaskPriorityBars, TaskStatusGlyph } from './TaskPrimitives';
import { CustomSelect, SelectOption } from '../ui/CustomSelect';

interface TaskListViewProps {
  tasks: ProjectTaskRecord[];
  selectedTaskId: string | null;
  onSelectTask: (taskId: string) => void;
  onBulkStatus: (taskIds: string[], status: TaskStatus) => Promise<void>;
  onBulkRun: (tasks: ProjectTaskRecord[]) => Promise<void>;
  onBulkDelete: (taskIds: string[]) => Promise<void>;
  onRunTask: (task: ProjectTaskRecord) => void;
}

export const TaskListView: React.FC<TaskListViewProps> = ({
  tasks,
  selectedTaskId,
  onSelectTask,
  onBulkStatus,
  onBulkRun,
  onBulkDelete,
  onRunTask,
}) => {
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const grouped = useMemo(() => {
    return ALL_TASK_STATUSES.map((status) => ({
      status,
      items: tasks
        .filter((t) => t.status === status)
        .sort((a, b) => a.position - b.position || a.seq_num - b.seq_num),
    })).filter((g) => g.items.length > 0);
  }, [tasks]);

  const toggleOne = (id: string) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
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
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex-1 overflow-y-auto px-5 py-4">
      <div className="max-w-6xl mx-auto space-y-5 pb-20">
        {grouped.length === 0 ? (
          <div className="py-16 text-center rounded-[12px] border border-dashed border-[var(--border-subtle)] text-[13px] text-[var(--text-muted)]">
            No tasks match your current filters.
          </div>
        ) : (
          grouped.map(({ status, items }) => {
            const meta = TASK_STATUS_META[status];
            return (
              <section
                key={status}
                className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
              >
                <div className="flex items-center justify-between px-3.5 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60">
                  <div className="flex items-center gap-2">
                    <TaskStatusGlyph status={status} />
                    <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                      {meta.label}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                      {items.length}
                    </span>
                  </div>
                </div>

                <div className="divide-y divide-[var(--border-subtle)]/70">
                  {items.map((task) => {
                    const isChecked = checkedIds.has(task.id);
                    const isSelected = task.id === selectedTaskId;
                    const acDone = task.acceptance_criteria.filter((a) => a.done).length;
                    const acTotal = task.acceptance_criteria.length;

                    return (
                      <div
                        key={task.id}
                        onClick={() => onSelectTask(task.id)}
                        className={`group flex items-center gap-3 px-3.5 py-2.5 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[var(--accent-secondary-soft)]'
                            : 'hover:bg-[var(--bg-hover)]/70'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleOne(task.id)}
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`Select ${task.key}`}
                          className="rounded border-[var(--border-strong)] accent-[var(--accent-secondary)] cursor-pointer"
                        />

                        <TaskPriorityBars priority={task.priority} />

                        <span className="w-[72px] shrink-0 text-[11.5px] font-mono text-[var(--text-muted)]">
                          {task.key}
                        </span>

                        <span className="flex-1 min-w-0 text-[13px] font-medium text-[var(--text-primary)] truncate">
                          {task.title}
                        </span>

                        <div className="hidden md:flex items-center gap-2 shrink-0">
                          {task.is_blocked && (
                            <span
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[5px] text-[10.5px] font-mono tabular-nums"
                              style={{
                                background: 'rgba(245, 158, 11, 0.12)',
                                color: 'var(--status-warn)',
                              }}
                            >
                              <Lock className="w-2.5 h-2.5" />
                              Blocked ({task.blocked_by.length})
                            </span>
                          )}

                          {acTotal > 0 && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                              <CheckSquare className="w-3 h-3" />
                              {acDone}/{acTotal}
                            </span>
                          )}

                          {task.target_repo && (
                            <span className="inline-flex items-center gap-1 text-[10.5px] font-mono text-[var(--text-muted)] max-w-[110px] truncate">
                              <GitBranch className="w-3 h-3 shrink-0" />
                              {task.target_repo}
                            </span>
                          )}

                          {task.github_issue_number && (
                            <span className="text-[10.5px] font-mono tabular-nums text-[var(--text-muted)]">
                              #{task.github_issue_number}
                            </span>
                          )}

                          <AssigneeChip task={task} />

                          {!task.is_blocked && !task.active_run_id && task.status !== 'done' && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onRunTask(task);
                              }}
                              className="opacity-0 group-hover:opacity-100 inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[11px] font-medium bg-[var(--accent)] text-[var(--accent-fg)] transition-opacity"
                            >
                              <Play className="w-2.5 h-2.5 fill-current" />
                              Run
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })
        )}
      </div>

      {/* Floating Bulk Action Bar */}
      {checkedIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3.5 py-2 rounded-[12px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] shadow-2xl">
          <span className="text-[12px] font-mono tabular-nums font-medium text-[var(--text-primary)] pr-2 border-r border-[var(--border-subtle)]">
            {checkedIds.size} selected
          </span>

          <div className="min-w-[144px]">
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

          {runnableSelected.length > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => runAction(() => onBulkRun(runnableSelected))}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[7px] text-[11.5px] font-medium bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40"
            >
              <Play className="w-3 h-3 fill-current" />
              Run {runnableSelected.length}
            </button>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => runAction(() => onBulkDelete(Array.from(checkedIds)))}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[7px] text-[11.5px] font-medium text-[var(--status-err)] hover:bg-[rgba(239,68,68,0.12)] disabled:opacity-40"
          >
            <Trash2 className="w-3 h-3" />
            Delete
          </button>

          <button
            type="button"
            onClick={() => setCheckedIds(new Set())}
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
