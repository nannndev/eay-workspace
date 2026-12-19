import React from 'react';
import { NavigateFunction } from 'react-router';
import { ArrowUpRight } from 'lucide-react';
import { WorkspaceSession } from '../../../types/gateway';
import { ProjectTaskRecord, TASK_STATUS_META } from '../../../types/tasks';
import { TaskStatusGlyph } from '../../tasks/TaskPrimitives';

interface ChatSessionPaneLinkedTasksProps {
  linkedTasks: ProjectTaskRecord[];
  session: WorkspaceSession;
  navigate: NavigateFunction;
}

/** Strip of project tasks linked to the session; each chip opens the task. */
export const ChatSessionPaneLinkedTasks: React.FC<ChatSessionPaneLinkedTasksProps> = ({
  linkedTasks,
  session,
  navigate,
}) => (
  <>
    {linkedTasks.length > 0 && session.projectId && (
      <div className="shrink-0 px-3 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/55 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] shrink-0 mr-0.5">
          Tasks
        </span>
        {linkedTasks.map((t) => {
          const isDirect = t.session_id === session.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() =>
                navigate(
                  `/tasks/${encodeURIComponent(session.projectId!)}?task=${encodeURIComponent(t.id)}`,
                  { flushSync: true }
                )
              }
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] text-[11px] border transition-colors shrink-0 max-w-[280px] cursor-pointer ${
                isDirect
                  ? 'bg-[var(--accent-secondary-soft)] border-[var(--accent-secondary)]/40 text-[var(--text-primary)] hover:border-[var(--accent-secondary)]'
                  : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
              }`}
              title={`Open ${t.key} — ${t.title} (${TASK_STATUS_META[t.status]?.label || t.status})`}
            >
              <TaskStatusGlyph
                status={t.status}
                running={Boolean(t.active_run_id)}
                size={11}
              />
              <span className="font-mono font-semibold shrink-0">{t.key}</span>
              <span className="truncate">{t.title}</span>
              <span className="text-[9.5px] font-mono text-[var(--text-muted)] shrink-0">
                {TASK_STATUS_META[t.status]?.label || t.status}
              </span>
              <ArrowUpRight className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
            </button>
          );
        })}
      </div>
    )}
  </>
);
