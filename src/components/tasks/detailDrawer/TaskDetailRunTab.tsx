import React from 'react';
import { Check, ExternalLink, Loader2, Play, ShieldAlert, Square, X } from 'lucide-react';
import { ProjectTaskDetail, ProjectTaskRecord, TaskRunRecord } from '../../../types/tasks';
import { TaskDetailDrawerQueries } from '../../../hooks/tasks/useTaskDetailDrawerQueries';
import { canRunTask } from '../../../lib/tasks/taskRun';
import { formatApprovalArguments } from '../../../lib/agents/approvalArguments';

interface TaskDetailRunTabProps {
  task: ProjectTaskDetail | ProjectTaskRecord;
  isRunning: boolean;
  runs: TaskRunRecord[];
  runTotals: TaskDetailDrawerQueries['runTotals'];
  taskApprovals: TaskDetailDrawerQueries['taskApprovals'];
  taskLiveEvents: TaskDetailDrawerQueries['taskLiveEvents'];
  busyAction: string | null;
  handleCancelClick: () => Promise<void>;
  handleRunClick: () => Promise<void>;
  handleResolveApproval: (approvalId: string, approved: boolean) => Promise<void>;
  onCancel?: () => Promise<void>;
  onOpenSession?: (sessionId: string) => void;
}

/** "Agent Runs" tab body of TaskDetailDrawer. */
export const TaskDetailRunTab: React.FC<TaskDetailRunTabProps> = ({
  task,
  isRunning,
  runs,
  runTotals,
  taskApprovals,
  taskLiveEvents,
  busyAction,
  handleCancelClick,
  handleRunClick,
  handleResolveApproval,
  onCancel,
  onOpenSession,
}) => {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 p-3.5 rounded-[10px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-[var(--text-primary)]">
            {isRunning ? 'Agent is actively executing this ticket' : 'Dedicated Ticket Run'}
          </p>
          <p className="text-[11.5px] text-[var(--text-muted)] truncate">
            {task.session_id
              ? `Session: ${task.session_id}`
              : 'Starts an isolated project session with eay_tasks & file tools.'}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {task.session_id && onOpenSession && (
            <button
              type="button"
              onClick={() => onOpenSession(task.session_id!)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] text-[11.5px] font-medium border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <ExternalLink className="w-3 h-3" />
              Open Chat
            </button>
          )}
          {isRunning && onCancel && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleCancelClick}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] text-[11.5px] font-semibold bg-[rgba(239,68,68,0.14)] text-[var(--status-err)] border border-[var(--status-err)]/40 hover:bg-[rgba(239,68,68,0.22)] disabled:opacity-40"
            >
              {busyAction === 'cancel' ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Square className="w-3 h-3 fill-current" />
              )}
              Stop Run
            </button>
          )}
          {canRunTask(task) && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleRunClick}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] text-[11.5px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)]"
            >
              <Play className="w-3 h-3 fill-current" />
              {task.status === 'in_progress' ? 'Run again' : 'Run Now'}
            </button>
          )}
        </div>
      </div>

      {/* Inline Tool Approvals while running */}
      {taskApprovals.length > 0 && (
        <div className="space-y-2 p-3.5 rounded-[10px] bg-[rgba(245,158,11,0.08)] border border-[var(--status-warn)]/40">
          <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--status-warn)]">
            <ShieldAlert className="w-3.5 h-3.5" />
            Approval Required ({taskApprovals.length})
          </div>
          {taskApprovals.map((apr) => (
            <div
              key={apr.id}
              className="p-2.5 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-mono font-semibold text-[var(--text-primary)] truncate">
                  {apr.tool}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => handleResolveApproval(apr.id, true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-[11px] font-semibold bg-[var(--status-ok)] text-[#052e16] hover:opacity-90 disabled:opacity-40"
                  >
                    <Check className="w-3 h-3 stroke-[2.5]" />
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => handleResolveApproval(apr.id, false)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-[11px] font-medium border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--status-err)] disabled:opacity-40"
                  >
                    <X className="w-3 h-3" />
                    Deny
                  </button>
                </div>
              </div>
              {formatApprovalArguments(apr.arguments) && (
                <pre className="text-[10.5px] font-mono text-[var(--text-muted)] bg-[var(--bg-canvas)] p-2 rounded-[6px] whitespace-pre-wrap break-words overflow-auto max-h-40">
                  {formatApprovalArguments(apr.arguments)}
                </pre>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Run History */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Run History
          </h4>
          {runs.length > 0 && (
            <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
              {runs.length} run{runs.length === 1 ? '' : 's'} ·{' '}
              {runTotals.tokens.toLocaleString()} tok · ${runTotals.cost.toFixed(4)}
            </span>
          )}
        </div>
        {runs.length === 0 ? (
          <p className="text-[12.5px] text-[var(--text-muted)] py-6 text-center rounded-[10px] border border-dashed border-[var(--border-subtle)]">
            No agent runs yet for {task.key}.
          </p>
        ) : (
          runs.map((r) => (
            <div
              key={r.id}
              className="p-3 rounded-[9px] bg-[var(--bg-elevated)]/70 border border-[var(--border-subtle)] space-y-1.5"
            >
              <div className="flex items-center justify-between text-[11.5px]">
                <span className="font-mono font-semibold text-[var(--text-primary)]">
                  {r.outcome}
                </span>
                <span className="font-mono tabular-nums text-[var(--text-muted)]">
                  {r.tokens.toLocaleString()} tok · ${r.cost_usd.toFixed(4)}
                </span>
              </div>
              {r.summary && (
                <p className="text-[12px] text-[var(--text-secondary)] whitespace-pre-wrap">
                  {r.summary}
                </p>
              )}
            </div>
          ))
        )}
      </div>

      {/* Live SSE Activity Feed */}
      {(isRunning || taskLiveEvents.length > 0) && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              {isRunning && (
                <span className="w-2 h-2 rounded-full bg-[var(--accent-secondary)] animate-pulse" />
              )}
              Live Stream Activity
            </h4>
            <span className="text-[10.5px] font-mono tabular-nums text-[var(--text-muted)]">
              {taskLiveEvents.length} event{taskLiveEvents.length === 1 ? '' : 's'}
            </span>
          </div>
          {taskLiveEvents.length === 0 ? (
            <div className="flex items-center gap-2 px-3 py-4 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[12px] text-[var(--text-muted)]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent-secondary)]" />
              Waiting for agent activity events…
            </div>
          ) : (
            <div className="space-y-1.5 max-h-72 overflow-y-auto font-mono text-[11px]">
              {taskLiveEvents.map((ev, idx) => (
                <div
                  key={`${ev.id || 'ev'}-${ev.ts}-${idx}`}
                  className="px-2.5 py-2 rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-secondary)] space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[10px] text-[var(--accent-secondary)] shrink-0">
                        {ev.phase}
                      </span>
                      {ev.tool && (
                        <span className="text-[10.5px] font-semibold text-[var(--text-primary)] truncate">
                          {ev.tool}
                        </span>
                      )}
                    </div>
                    {typeof ev.meta?.duration_ms === 'number' && (
                      <span className="text-[10px] text-[var(--text-muted)] shrink-0">
                        {ev.meta.duration_ms}ms
                      </span>
                    )}
                  </div>
                  {ev.message && (
                    <p className="text-[11px] text-[var(--text-secondary)] break-words">
                      {ev.message}
                    </p>
                  )}
                  {(ev.meta?.path || ev.meta?.command) && (
                    <p className="text-[10px] text-[var(--text-muted)] truncate">
                      {ev.meta.path || ev.meta.command}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
