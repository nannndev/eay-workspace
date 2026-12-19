import React from 'react';
import { Copy, Files, Trash2 } from 'lucide-react';
import {
  ALL_TASK_STATUSES,
  ProjectTaskRecord,
  TASK_STATUS_META,
  TaskPriority,
  UpdateTaskPatch,
} from '../../types/tasks';
import { TaskPriorityBars, TaskStatusGlyph } from './TaskPrimitives';
import { AnchoredPopover } from '../ui/AnchoredPopover';

export type InlinePickerState = {
  task: ProjectTaskRecord;
  kind: 'status' | 'priority' | 'menu';
} | null;

interface TaskListViewPickerProps {
  inlinePicker: InlinePickerState;
  setInlinePicker: React.Dispatch<React.SetStateAction<InlinePickerState>>;
  pickerAnchorRef: React.MutableRefObject<HTMLElement | null>;
  confirmMenuDeleteId: string | null;
  setConfirmMenuDeleteId: React.Dispatch<React.SetStateAction<string | null>>;
  onUpdateTask?: (taskId: string, patch: UpdateTaskPatch) => Promise<void>;
  onDuplicateTask?: (task: ProjectTaskRecord) => Promise<void>;
  onDeleteTask?: (task: ProjectTaskRecord) => Promise<void>;
  onCopyKey?: (task: ProjectTaskRecord) => void;
}

export const TaskListViewPicker: React.FC<TaskListViewPickerProps> = ({
  inlinePicker,
  setInlinePicker,
  pickerAnchorRef,
  confirmMenuDeleteId,
  setConfirmMenuDeleteId,
  onUpdateTask,
  onDuplicateTask,
  onDeleteTask,
  onCopyKey,
}) => {
  return (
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
  );
};
