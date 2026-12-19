import React from 'react';
import { CheckCircle2, ExternalLink, GitPullRequest, Loader2, RotateCcw, Send } from 'lucide-react';
import { TaskDetailDrawerQueries } from '../../../hooks/tasks/useTaskDetailDrawerQueries';
import { TaskStatusGlyph } from '../TaskPrimitives';

interface TaskDetailReviewGateProps {
  projectRoot?: string | null;
  worktreeQuery: TaskDetailDrawerQueries['worktreeQuery'];
  busyAction: string | null;
  createdPr: { number: number; html_url: string } | null;
  prError: string | null;
  commitMsg: string;
  setCommitMsg: React.Dispatch<React.SetStateAction<string>>;
  showChangesForm: boolean;
  setShowChangesForm: React.Dispatch<React.SetStateAction<boolean>>;
  feedback: string;
  setFeedback: React.Dispatch<React.SetStateAction<string>>;
  handleCreatePrClick: () => Promise<void>;
  handleApproveClick: () => Promise<void>;
  handleRequestChangesSubmit: () => Promise<void>;
}

/** Pinned Review Gate bar shown while the task is in_review. */
export const TaskDetailReviewGate: React.FC<TaskDetailReviewGateProps> = ({
  projectRoot,
  worktreeQuery,
  busyAction,
  createdPr,
  prError,
  commitMsg,
  setCommitMsg,
  showChangesForm,
  setShowChangesForm,
  feedback,
  setFeedback,
  handleCreatePrClick,
  handleApproveClick,
  handleRequestChangesSubmit,
}) => {
  return (
    <div
      className="px-5 py-3 border-b border-[var(--border-subtle)]"
      style={{ background: 'rgba(245, 158, 11, 0.08)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <TaskStatusGlyph status="in_review" size={14} />
          <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
            Review Gate — ready for approval
          </span>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowChangesForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] text-[11.5px] font-medium border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <RotateCcw className="w-3 h-3" />
            Request Changes
          </button>
          {projectRoot && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleCreatePrClick}
              title="Push isolated task branch to origin and open a GitHub Pull Request"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] text-[11.5px] font-medium border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-secondary)] disabled:opacity-40"
            >
              {busyAction === 'pr' ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <GitPullRequest className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />
              )}
              Open GitHub PR
            </button>
          )}
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleApproveClick}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[7px] text-[11.5px] font-semibold text-[#052e16] disabled:opacity-40"
            style={{ background: 'var(--status-ok)' }}
          >
            {busyAction === 'approve' ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" />
            )}
            {worktreeQuery.data?.exists ? 'Approve & Merge' : 'Approve & Done'}
          </button>
        </div>
      </div>

      {createdPr && (
        <div className="mt-2 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[6px] bg-emerald-500/10 border border-emerald-500/30 text-[11.5px] text-emerald-300">
          <span>Opened Pull Request #{createdPr.number}</span>
          <a
            href={createdPr.html_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-mono underline hover:opacity-90"
          >
            View on GitHub <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      )}

      {prError && (
        <div className="mt-2 px-2.5 py-1.5 rounded-[6px] bg-red-500/10 border border-red-500/30 text-[11px] font-mono text-red-300">
          {prError}
        </div>
      )}

      {projectRoot && (
        <div className="mt-2 flex items-center gap-2">
          <input
            value={commitMsg}
            onChange={(e) => setCommitMsg(e.target.value)}
            placeholder="Optional git commit message on approve…"
            className="flex-1 px-2.5 py-1 text-[11.5px] font-mono rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
          />
        </div>
      )}

      {showChangesForm && (
        <div className="mt-2.5 flex flex-col gap-2">
          <textarea
            rows={2}
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            placeholder="Describe what the agent should fix or refine…"
            className="w-full px-2.5 py-1.5 text-[12px] rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-secondary)]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowChangesForm(false)}
              className="px-2.5 py-1 text-[11.5px] text-[var(--text-muted)]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!feedback.trim() || busyAction !== null}
              onClick={handleRequestChangesSubmit}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[7px] text-[11.5px] font-medium bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40"
            >
              <Send className="w-3 h-3" />
              Send Feedback &amp; Re-run
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
