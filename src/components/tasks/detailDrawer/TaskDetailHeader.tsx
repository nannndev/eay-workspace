import React from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Files,
  Loader2,
  Play,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { CustomSelect, SelectOption } from '../../ui/CustomSelect';
import {
  ProjectTaskDetail,
  ProjectTaskRecord,
  TaskPriority,
  TaskStatus,
  UpdateTaskPatch,
} from '../../../types/tasks';
import { canRunTask } from '../../../lib/tasks/taskRun';
import { buildTaskMarkdown } from '../../../hooks/tasks/useProjectTasks';
import { TaskStatusGlyph } from '../TaskPrimitives';

interface TaskDetailHeaderProps {
  task: ProjectTaskDetail | ProjectTaskRecord;
  isRunning: boolean;
  prevTaskId?: string | null;
  nextTaskId?: string | null;
  positionLabel?: string;
  onSelectTask?: (taskId: string) => void;
  copiedMode: 'key' | 'md' | null;
  copyToClipboard: (text: string, mode: 'key' | 'md') => Promise<void>;
  statusOptions: SelectOption[];
  priorityOptions: SelectOption[];
  busyAction: string | null;
  setBusyAction: React.Dispatch<React.SetStateAction<string | null>>;
  confirmDelete: boolean;
  setConfirmDelete: React.Dispatch<React.SetStateAction<boolean>>;
  handleCancelClick: () => Promise<void>;
  handleRunClick: () => Promise<void>;
  onClose: () => void;
  onUpdate: (patch: UpdateTaskPatch) => Promise<void>;
  onDelete: () => Promise<void>;
  onDuplicate?: () => Promise<void>;
  onCancel?: () => Promise<void>;
  onOpenSession?: (sessionId: string) => void;
}

export const TaskDetailHeader: React.FC<TaskDetailHeaderProps> = ({
  task,
  isRunning,
  prevTaskId,
  nextTaskId,
  positionLabel,
  onSelectTask,
  copiedMode,
  copyToClipboard,
  statusOptions,
  priorityOptions,
  busyAction,
  setBusyAction,
  confirmDelete,
  setConfirmDelete,
  handleCancelClick,
  handleRunClick,
  onClose,
  onUpdate,
  onDelete,
  onDuplicate,
  onCancel,
  onOpenSession,
}) => {
  return (
    <div className="flex items-center justify-between gap-2 px-5 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70">
      <div className="flex items-center gap-2 min-w-0 flex-wrap">
        {onSelectTask && (prevTaskId || nextTaskId) && (
          <div className="inline-flex items-center gap-0.5 pr-1.5 border-r border-[var(--border-subtle)]">
            <button
              type="button"
              disabled={!prevTaskId}
              onClick={() => prevTaskId && onSelectTask(prevTaskId)}
              className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-30"
              title="Previous ticket"
              aria-label="Previous ticket"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!nextTaskId}
              onClick={() => nextTaskId && onSelectTask(nextTaskId)}
              className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-30"
              title="Next ticket"
              aria-label="Next ticket"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {positionLabel && (
              <span className="text-[10.5px] font-mono tabular-nums text-[var(--text-muted)] px-1">
                {positionLabel}
              </span>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => copyToClipboard(task.key, 'key')}
          className="inline-flex items-center gap-1.5 px-1.5 py-0.5 -ml-1 rounded-[6px] hover:bg-[var(--bg-hover)] transition-colors"
          title="Click to copy ticket key"
        >
          <TaskStatusGlyph status={task.status} running={isRunning} size={14} />
          <span className="text-[12px] font-mono tabular-nums font-semibold text-[var(--text-secondary)]">
            {copiedMode === 'key' ? 'Copied' : task.key}
          </span>
        </button>

        <div className="min-w-[128px]">
          <CustomSelect
            value={task.status}
            onChange={(v) => onUpdate({ status: v as TaskStatus })}
            options={statusOptions}
            size="sm"
            ariaLabel="Task status"
          />
        </div>

        <div className="min-w-[110px]">
          <CustomSelect
            value={task.priority}
            onChange={(v) => onUpdate({ priority: v as TaskPriority })}
            options={priorityOptions}
            size="sm"
            ariaLabel="Task priority"
          />
        </div>

        {task.github_repo && task.github_issue_number && (
          <a
            href={`https://github.com/${task.github_repo}/issues/${task.github_issue_number}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            title={`Open GitHub issue #${task.github_issue_number}`}
          >
            #{task.github_issue_number}
            <ExternalLink className="w-2.5 h-2.5" />
          </a>
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {isRunning && onCancel && (
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleCancelClick}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] text-[12px] font-semibold bg-[rgba(239,68,68,0.14)] text-[var(--status-err)] border border-[var(--status-err)]/40 hover:bg-[rgba(239,68,68,0.22)] disabled:opacity-40 mr-0.5"
            title="Stop the active agent run"
          >
            {busyAction === 'cancel' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Square className="w-3 h-3 fill-current" />
            )}
            Stop
          </button>
        )}
        {!isRunning && task.status === 'in_progress' && task.session_id && onOpenSession && (
          <button
            type="button"
            onClick={() => onOpenSession(task.session_id!)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] text-[12px] font-semibold border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] mr-0.5"
            title="Open active chat session working on this ticket"
          >
            <ExternalLink className="w-3 h-3" />
            Open Chat
          </button>
        )}
        {canRunTask(task) && (
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleRunClick}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] text-[12px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 mr-0.5"
          >
            {busyAction === 'run' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3 h-3 fill-current" />
            )}
            {task.status === 'in_progress' ? 'Run again' : 'Run'}
          </button>
        )}

        <button
          type="button"
          onClick={() => copyToClipboard(buildTaskMarkdown(task), 'md')}
          className="p-1.5 rounded-[7px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          title="Copy ticket as Markdown"
          aria-label="Copy ticket as Markdown"
        >
          {copiedMode === 'md' ? (
            <Check className="w-3.5 h-3.5 text-[var(--status-ok)]" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
        </button>

        {onDuplicate && (
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={async () => {
              setBusyAction('duplicate');
              try {
                await onDuplicate();
              } finally {
                setBusyAction(null);
              }
            }}
            className="p-1.5 rounded-[7px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40"
            title="Duplicate ticket"
            aria-label="Duplicate ticket"
          >
            <Files className="w-3.5 h-3.5" />
          </button>
        )}

        {confirmDelete ? (
          <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[7px] bg-[rgba(239,68,68,0.12)] border border-[var(--status-err)]/40">
            <button
              type="button"
              onClick={onDelete}
              className="px-1.5 py-0.5 text-[11px] font-semibold text-[var(--status-err)] hover:underline"
            >
              Confirm
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="px-1 py-0.5 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="p-1.5 rounded-[7px] text-[var(--text-muted)] hover:text-[var(--status-err)] hover:bg-[rgba(239,68,68,0.1)]"
            title="Delete task"
            aria-label="Delete task"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-[7px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          title="Close (Esc)"
          aria-label="Close drawer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
