import React from 'react';
import {
  ArrowRight,
  Copy,
  Files,
  GitBranch,
  Lock,
  MoreHorizontal,
  Play,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  KANBAN_STATUSES,
  ProjectTaskRecord,
  TASK_STATUS_META,
  TaskStatus,
} from '../../types/tasks';
import { canRunTask } from '../../lib/tasks/taskRun';
import type { useContextMenu } from '../ui/ContextMenuProvider';
import {
  AssigneeChip,
  TaskChecklistBar,
  TaskPriorityBars,
  TaskStatusGlyph,
} from './TaskPrimitives';

const NEXT_STATUS: Partial<Record<TaskStatus, TaskStatus>> = {
  backlog: 'ready',
  ready: 'in_progress',
  in_progress: 'in_review',
  in_review: 'done',
};

interface TaskKanbanBoardCardProps {
  task: ProjectTaskRecord;
  status: TaskStatus;
  selectedTaskId: string | null;
  draggingId: string | null;
  setDraggingId: React.Dispatch<React.SetStateAction<string | null>>;
  dragOverCol: TaskStatus | null;
  setDragOverCol: React.Dispatch<React.SetStateAction<TaskStatus | null>>;
  dragOverCardId: string | null;
  setDragOverCardId: React.Dispatch<React.SetStateAction<string | null>>;
  handleDropOnColumn: (status: TaskStatus, targetCardId?: string) => void;
  openContextMenu: ReturnType<typeof useContextMenu>['openContextMenu'];
  menuAnchorRef: React.MutableRefObject<HTMLElement | null>;
  setConfirmDeleteId: React.Dispatch<React.SetStateAction<string | null>>;
  setMenuTask: React.Dispatch<React.SetStateAction<ProjectTaskRecord | null>>;
  onSelectTask: (taskId: string) => void;
  onMoveTask: (taskId: string, status: TaskStatus, position?: number) => void;
  onRunTask: (task: ProjectTaskRecord) => void;
  onDuplicateTask?: (task: ProjectTaskRecord) => Promise<void>;
  onDeleteTask?: (task: ProjectTaskRecord) => Promise<void>;
  onCopyKey?: (task: ProjectTaskRecord) => void;
}

export const TaskKanbanBoardCard: React.FC<TaskKanbanBoardCardProps> = ({
  task,
  status,
  selectedTaskId,
  draggingId,
  setDraggingId,
  dragOverCol,
  setDragOverCol,
  dragOverCardId,
  setDragOverCardId,
  handleDropOnColumn,
  openContextMenu,
  menuAnchorRef,
  setConfirmDeleteId,
  setMenuTask,
  onSelectTask,
  onMoveTask,
  onRunTask,
  onDuplicateTask,
  onDeleteTask,
  onCopyKey,
}) => {
  const isSelected = task.id === selectedTaskId;
  const isRunning = Boolean(task.active_run_id);
  const isFrontier = task.status === 'ready' && !task.is_blocked;
  const acDone = task.acceptance_criteria.filter((a) => a.done).length;
  const acTotal = task.acceptance_criteria.length;
  const isDropTarget = dragOverCardId === task.id && draggingId !== task.id;
  const nextStatus = NEXT_STATUS[task.status];

  return (
    <div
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
            ...(canRunTask(task)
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
          {canRunTask(task) &&
            (task.status === 'ready' ||
              task.status === 'backlog' ||
              task.status === 'in_progress') && (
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
};
