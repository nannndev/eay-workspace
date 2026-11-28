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

export const AssigneeChip: React.FC<{
  task: Pick<ProjectTaskRecord, 'assignee_kind' | 'assignee_id'>;
  compact?: boolean;
}> = ({ task, compact = false }) => {
  if (task.assignee_kind === 'none' || !task.assignee_id) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
        {compact ? '—' : 'Unassigned'}
      </span>
    );
  }
  const Icon =
    task.assignee_kind === 'team' ? Users : task.assignee_kind === 'model' ? Cpu : Bot;
  const iconColor =
    task.assignee_kind === 'team' ? '#38bdf8' : 'var(--accent-secondary)';
  return (
    <span
      className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] max-w-[136px] truncate"
      title={`${task.assignee_kind}: ${task.assignee_id}`}
    >
      <Icon className="w-3 h-3 shrink-0" style={{ color: iconColor }} />
      <span className="truncate">{task.assignee_id}</span>
    </span>
  );
};

export const TaskChecklistBar: React.FC<{
  done: number;
  total: number;
  compact?: boolean;
}> = ({ done, total, compact = false }) => {
  if (total <= 0) return null;
  const pct = Math.min(100, Math.round((done / total) * 100));
  const allDone = done === total;
  return (
    <span
      className="inline-flex items-center gap-1.5 shrink-0"
      title={`Acceptance criteria: ${done} of ${total} complete`}
    >
      <span
        className={`relative overflow-hidden rounded-full bg-[var(--border-subtle)] ${
          compact ? 'w-10 h-[3px]' : 'w-14 h-[4px]'
        }`}
      >
        <span
          className="block h-full rounded-full transition-[width] duration-200"
          style={{
            width: `${pct}%`,
            background: allDone ? 'var(--status-ok)' : 'var(--accent-secondary)',
          }}
        />
      </span>
      <span
        className={`text-[10.5px] font-mono tabular-nums ${
          allDone ? 'text-[var(--status-ok)]' : 'text-[var(--text-muted)]'
        }`}
      >
        {done}/{total}
      </span>
    </span>
  );
};

export const TaskSkeletonLoader: React.FC<{ viewMode: 'kanban' | 'list' | 'graph' }> = ({
  viewMode,
}) => {
  if (viewMode === 'list') {
    return (
      <div className="flex-1 overflow-hidden px-5 py-4">
        <div className="max-w-6xl mx-auto space-y-4">
          {[0, 1].map((group) => (
            <div
              key={group}
              className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
            >
              <div className="h-9 px-3.5 flex items-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50">
                <div className="w-3.5 h-3.5 rounded-full bg-[var(--bg-hover)] animate-pulse" />
                <div className="w-20 h-3 rounded bg-[var(--bg-hover)] animate-pulse" />
              </div>
              <div className="divide-y divide-[var(--border-subtle)]/60">
                {[0, 1, 2, 3].map((row) => (
                  <div key={row} className="h-10 px-3.5 flex items-center gap-3">
                    <div className="w-3.5 h-3.5 rounded bg-[var(--bg-hover)] animate-pulse" />
                    <div className="w-12 h-3 rounded bg-[var(--bg-hover)] animate-pulse" />
                    <div
                      className="h-3 rounded bg-[var(--bg-hover)] animate-pulse flex-1"
                      style={{ maxWidth: `${52 + ((row * 17) % 30)}%` }}
                    />
                    <div className="w-16 h-3 rounded bg-[var(--bg-hover)] animate-pulse ml-auto" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-x-auto overflow-y-hidden px-5 py-4">
      <div className="grid grid-flow-col auto-cols-[minmax(272px,1fr)] gap-3.5 h-full min-w-[1160px]">
        {[0, 1, 2, 3, 4].map((col) => (
          <div
            key={col}
            className="flex flex-col h-full rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70"
          >
            <div className="flex items-center justify-between px-3 py-2.5 border-b border-[var(--border-subtle)]/70">
              <div className="flex items-center gap-2">
                <div className="w-3.5 h-3.5 rounded-full bg-[var(--bg-hover)] animate-pulse" />
                <div className="w-16 h-3 rounded bg-[var(--bg-hover)] animate-pulse" />
              </div>
              <div className="w-4 h-3 rounded bg-[var(--bg-hover)] animate-pulse" />
            </div>
            <div className="p-2.5 space-y-2.5">
              {Array.from({ length: col === 3 ? 1 : 2 + (col % 2) }).map((_, idx) => (
                <div
                  key={idx}
                  className="rounded-[9px] p-3 border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2.5"
                >
                  <div className="flex items-center gap-2">
                    <div className="w-12 h-2.5 rounded bg-[var(--bg-hover)] animate-pulse" />
                    <div className="w-4 h-2.5 rounded bg-[var(--bg-hover)] animate-pulse" />
                  </div>
                  <div className="w-11/12 h-3.5 rounded bg-[var(--bg-hover)] animate-pulse" />
                  <div className="w-2/3 h-3 rounded bg-[var(--bg-hover)] animate-pulse" />
                  <div className="flex items-center justify-between pt-1">
                    <div className="w-16 h-2.5 rounded bg-[var(--bg-hover)] animate-pulse" />
                    <div className="w-10 h-2.5 rounded bg-[var(--bg-hover)] animate-pulse" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

