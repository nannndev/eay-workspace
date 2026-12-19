import React from 'react';
import { GitBranch, GitPullRequest, Loader2 } from 'lucide-react';
import { TaskDetailDrawerQueries } from '../../../hooks/tasks/useTaskDetailDrawerQueries';

interface TaskDetailReviewTabProps {
  projectRoot?: string | null;
  worktreeQuery: TaskDetailDrawerQueries['worktreeQuery'];
  changesQuery: TaskDetailDrawerQueries['changesQuery'];
  diffQuery: TaskDetailDrawerQueries['diffQuery'];
  scopedChanges: TaskDetailDrawerQueries['scopedChanges'];
  worktreeFileDiff: string;
  selectedDiffFile: string | null;
  setSelectedDiffFile: React.Dispatch<React.SetStateAction<string | null>>;
  busyAction: string | null;
  handleCreatePrClick: () => Promise<void>;
}

/** "Review & Diff" tab body of TaskDetailDrawer. */
export const TaskDetailReviewTab: React.FC<TaskDetailReviewTabProps> = ({
  projectRoot,
  worktreeQuery,
  changesQuery,
  diffQuery,
  scopedChanges,
  worktreeFileDiff,
  selectedDiffFile,
  setSelectedDiffFile,
  busyAction,
  handleCreatePrClick,
}) => {
  return (
    <div className="space-y-4">
      {!projectRoot ? (
        <div className="p-6 text-center rounded-[10px] border border-dashed border-[var(--border-subtle)] text-[12.5px] text-[var(--text-muted)]">
          Attach a local folder to this project to inspect Git diffs inside the Review Gate.
        </div>
      ) : worktreeQuery.isLoading || changesQuery.isLoading ? (
        <div className="flex items-center justify-center py-10 text-[12px] text-[var(--text-muted)] gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading workspace changes…
        </div>
      ) : (
        <>
          {worktreeQuery.data?.exists && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[9px] border border-[var(--accent-secondary)]/35 bg-[var(--accent-secondary-soft)]/40 text-[11.5px]">
              <div className="flex items-center gap-2 font-mono text-[var(--text-primary)] min-w-0">
                <GitBranch className="w-3.5 h-3.5 text-[var(--accent-secondary)] shrink-0" />
                <span className="truncate">{worktreeQuery.data.branch_name}</span>
                <span className="text-[var(--text-muted)]">→</span>
                <span className="text-[var(--text-secondary)]">
                  {worktreeQuery.data.base_branch || 'main'}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] text-[10px] text-[var(--text-muted)]">
                  isolated worktree
                </span>
              </div>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleCreatePrClick}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] text-[11px] font-medium border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-secondary)] disabled:opacity-40"
              >
                {busyAction === 'pr' ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <GitPullRequest className="w-3 h-3 text-[var(--accent-secondary)]" />
                )}
                Create PR
              </button>
            </div>
          )}

          <div className="space-y-1.5">
            <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Changed Files ({scopedChanges.length})
            </span>
            {scopedChanges.length === 0 ? (
              <p className="text-[12.5px] text-[var(--text-muted)] py-6 text-center rounded-[10px] border border-dashed border-[var(--border-subtle)]">
                Working tree is clean.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] rounded-[9px] border border-[var(--border-subtle)] overflow-hidden">
                {scopedChanges.map((f) => (
                  <button
                    key={f.path}
                    type="button"
                    onClick={() =>
                      setSelectedDiffFile((prev) => (prev === f.path ? null : f.path))
                    }
                    className={`w-full flex items-center justify-between px-3 py-2 text-left text-[12px] font-mono transition-colors ${
                      selectedDiffFile === f.path
                        ? 'bg-[var(--accent-secondary-soft)] text-[var(--text-primary)]'
                        : 'bg-[var(--bg-elevated)]/50 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <span className="truncate">{f.path}</span>
                    <span className="text-[10.5px] font-mono text-[var(--status-warn)] shrink-0 ml-2">
                      {f.status}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {(selectedDiffFile || (worktreeQuery.data?.exists && worktreeQuery.data.diff)) && (
            <div className="space-y-1.5">
              <span className="text-[11px] font-mono text-[var(--text-muted)]">
                Diff: {selectedDiffFile || 'All worktree changes'}
              </span>
              <pre className="p-3 rounded-[9px] bg-[var(--bg-code)] border border-[var(--border-subtle)] text-[11px] font-mono overflow-x-auto max-h-96 leading-relaxed text-[var(--text-secondary)]">
                {worktreeQuery.data?.exists
                  ? worktreeFileDiff || 'No diff available.'
                  : diffQuery.isLoading
                  ? 'Loading diff…'
                  : diffQuery.data?.diff || 'No diff available.'}
              </pre>
            </div>
          )}
        </>
      )}
    </div>
  );
};
