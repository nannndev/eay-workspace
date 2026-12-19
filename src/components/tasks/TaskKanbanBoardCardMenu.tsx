import React from 'react';
import { Copy, Files, Play, Trash2 } from 'lucide-react';
import {
  ALL_TASK_STATUSES,
  ProjectTaskRecord,
  TASK_PRIORITY_META,
  TASK_STATUS_META,
  TaskPriority,
  TaskStatus,
  UpdateTaskPatch,
} from '../../types/tasks';
import { AnchoredPopover } from '../ui/AnchoredPopover';
import { TaskPriorityBars, TaskStatusGlyph } from './TaskPrimitives';

interface TaskKanbanBoardCardMenuProps {
  menuTask: ProjectTaskRecord | null;
  menuAnchorRef: React.MutableRefObject<HTMLElement | null>;
  closeMenu: () => void;
  confirmDeleteId: string | null;
  setConfirmDeleteId: React.Dispatch<React.SetStateAction<string | null>>;
  onMoveTask: (taskId: string, status: TaskStatus, position?: number) => void;
  onRunTask: (task: ProjectTaskRecord) => void;
  onUpdateTask?: (taskId: string, patch: UpdateTaskPatch) => Promise<void>;
  onDuplicateTask?: (task: ProjectTaskRecord) => Promise<void>;
  onDeleteTask?: (task: ProjectTaskRecord) => Promise<void>;
  onCopyKey?: (task: ProjectTaskRecord) => void;
}

export const TaskKanbanBoardCardMenu: React.FC<TaskKanbanBoardCardMenuProps> = ({
  menuTask,
  menuAnchorRef,
  closeMenu,
  confirmDeleteId,
  setConfirmDeleteId,
  onMoveTask,
  onRunTask,
  onUpdateTask,
  onDuplicateTask,
  onDeleteTask,
  onCopyKey,
}) => {
  return (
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
  );
};
