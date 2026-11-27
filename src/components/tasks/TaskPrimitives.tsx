import React from 'react';
import { Bot, Cpu, Users } from 'lucide-react';
import {
  ProjectTaskRecord,
  TASK_PRIORITY_META,
  TASK_STATUS_META,
  TaskPriority,
  TaskStatus,
} from '../../types/tasks';

export const TaskStatusGlyph: React.FC<{
  status: TaskStatus;
  running?: boolean;
  size?: number;
}> = ({ status, running, size = 14 }) => {
  const meta = TASK_STATUS_META[status];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      className={`shrink-0 ${running ? 'animate-spin' : ''}`}
      style={{ animationDuration: running ? '3.2s' : undefined }}
      aria-hidden="true"
    >
      {status === 'backlog' && (
        <circle
          cx="8"
          cy="8"
          r="5.5"
          stroke={meta.color}
          strokeWidth="1.5"
          strokeDasharray="2.4 2.2"
        />
      )}
      {status === 'ready' && (
        <>
          <circle cx="8" cy="8" r="5.5" stroke={meta.color} strokeWidth="1.5" />
          <circle cx="8" cy="8" r="1.8" fill={meta.color} />
        </>
      )}
      {status === 'in_progress' && (
        <>
          <circle
            cx="8"
            cy="8"
            r="5.5"
            stroke={meta.color}
            strokeOpacity="0.28"
            strokeWidth="1.6"
          />
          <path
            d="M8 2.5A5.5 5.5 0 0 1 13.5 8"
            stroke={meta.color}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </>
      )}
      {status === 'in_review' && (
        <>
          <circle cx="8" cy="8" r="5.5" stroke={meta.color} strokeWidth="1.5" />
          <path d="M8 2.5A5.5 5.5 0 0 1 8 13.5Z" fill={meta.color} fillOpacity="0.85" />
        </>
      )}
      {status === 'done' && (
        <>
          <circle cx="8" cy="8" r="6" fill={meta.color} />
          <path
            d="M5.2 8.2L7.1 10.1L10.9 6.1"
            stroke="var(--bg-canvas)"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
      {status === 'cancelled' && (
        <>
          <circle cx="8" cy="8" r="5.5" stroke={meta.color} strokeWidth="1.5" strokeOpacity="0.6" />
          <path
            d="M5.5 5.5L10.5 10.5M10.5 5.5L5.5 10.5"
            stroke={meta.color}
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
};

export const TaskPriorityBars: React.FC<{ priority: TaskPriority; showLabel?: boolean }> = ({
  priority,
  showLabel = false,
}) => {
  const meta = TASK_PRIORITY_META[priority];
  const activeBars = priority === 'urgent' ? 3 : priority === 'high' ? 3 : priority === 'medium' ? 2 : 1;

  return (
    <span
      className="inline-flex items-center gap-1.5"
      title={`Priority: ${meta.label}`}
      aria-label={`Priority ${meta.label}`}
    >
      {priority === 'urgent' ? (
        <span
          className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-[4px] text-[9px] font-bold leading-none"
          style={{ background: 'rgba(239, 68, 68, 0.16)', color: 'var(--status-err)' }}
        >
          !
        </span>
      ) : (
        <svg width="13" height="12" viewBox="0 0 13 12" fill="none" className="shrink-0">
          <rect
            x="1"
            y="7"
            width="2.4"
            height="4"
            rx="0.8"
            fill={activeBars >= 1 ? meta.color : 'var(--border-strong)'}
          />
          <rect
            x="5.3"
            y="4.5"
            width="2.4"
            height="6.5"
            rx="0.8"
            fill={activeBars >= 2 ? meta.color : 'var(--border-strong)'}
          />
          <rect
            x="9.6"
            y="2"
            width="2.4"
            height="9"
            rx="0.8"
            fill={activeBars >= 3 ? meta.color : 'var(--border-strong)'}
          />
        </svg>
      )}
      {showLabel && (
        <span className="text-[11px] font-medium" style={{ color: meta.color }}>
          {meta.label}
        </span>
      )}
    </span>
  );
};

export const AssigneeChip: React.FC<{ task: Pick<ProjectTaskRecord, 'assignee_kind' | 'assignee_id'> }> = ({
  task,
}) => {
  if (task.assignee_kind === 'none' || !task.assignee_id) {
    return (
      <span className="inline-flex items-center gap-1 text-[10.5px] text-[var(--text-muted)]">
        Unassigned
      </span>
    );
  }
  const Icon =
    task.assignee_kind === 'team' ? Users : task.assignee_kind === 'model' ? Cpu : Bot;
  return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[5px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[10.5px] font-medium text-[var(--text-secondary)] max-w-[130px] truncate">
      <Icon className="w-2.5 h-2.5 shrink-0 text-[var(--accent-secondary)]" />
      <span className="truncate">{task.assignee_id}</span>
    </span>
  );
};
