import React from 'react';
import { Copy, Files, GitBranch, Lock, MoreHorizontal, Play, Trash2 } from 'lucide-react';
import {
  ALL_TASK_STATUSES,
  ProjectTaskRecord,
  TASK_PRIORITY_META,
  TASK_STATUS_META,
  UpdateTaskPatch,
} from '../../types/tasks';
import { formatRelativeTaskTime } from '../../hooks/tasks/useProjectTasks';
import {
  AssigneeChip,
  TaskChecklistBar,
  TaskPriorityBars,
  TaskStatusGlyph,
} from './TaskPrimitives';
import type { useContextMenu } from '../ui/ContextMenuProvider';

interface TaskListViewRowProps {
  task: ProjectTaskRecord;
  checkedIds: Set<string>;
  selectedTaskId: string | null;
  openContextMenu: ReturnType<typeof useContextMenu>['openContextMenu'];
  toggleOne: (id: string) => void;
  openPicker: (
    e: React.MouseEvent<HTMLElement>,
    task: ProjectTaskRecord,
    kind: 'status' | 'priority' | 'menu'
  ) => void;
  onSelectTask: (taskId: string) => void;
  onRunTask: (task: ProjectTaskRecord) => void;
  onUpdateTask?: (taskId: string, patch: UpdateTaskPatch) => Promise<void>;
  onDuplicateTask?: (task: ProjectTaskRecord) => Promise<void>;
  onDeleteTask?: (task: ProjectTaskRecord) => Promise<void>;
  onCopyKey?: (task: ProjectTaskRecord) => void;
}

export const TaskListViewRow: React.FC<TaskListViewRowProps> = ({
  task,
  checkedIds,
  selectedTaskId,
  openContextMenu,
  toggleOne,
  openPicker,
  onSelectTask,
  onRunTask,
  onUpdateTask,
  onDuplicateTask,
  onDeleteTask,
  onCopyKey,
}) => {
  const isChecked = checkedIds.has(task.id);
  const isSelected = task.id === selectedTaskId;
  const isRunning = Boolean(task.active_run_id);
  const acDone = task.acceptance_criteria.filter((a) => a.done).length;
  const acTotal = task.acceptance_criteria.length;
  const relTime = formatRelativeTaskTime(task.updated_at);

  return (
    <div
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
};
