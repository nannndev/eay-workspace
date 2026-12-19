import React from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  ChevronDown,
  GitBranch,
  GitCommitHorizontal,
  Loader2,
  Minus,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import { ProjectWorkspaceFilesController } from '../../../hooks/files/useProjectWorkspaceFiles';
import { ProjectGitBranch, ProjectGitCommit } from '../../../lib/gateway';

interface ExplorerChangesGitBarProps {
  controller: ProjectWorkspaceFilesController;
  commitMessage: string;
  setCommitMessage: React.Dispatch<React.SetStateAction<string>>;
  branchMenuOpen: boolean;
  setBranchMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  branches: ProjectGitBranch[];
  setBranches: React.Dispatch<React.SetStateAction<ProjectGitBranch[]>>;
  newBranchName: string;
  setNewBranchName: React.Dispatch<React.SetStateAction<string>>;
  historyOpen: boolean;
  setCommits: React.Dispatch<React.SetStateAction<ProjectGitCommit[]>>;
  generatingCommitMsg: boolean;
  setGeneratingCommitMsg: React.Dispatch<React.SetStateAction<boolean>>;
}

/** Single-repo git branch, sync, branch switcher and commit bar of the Changes tab. */
export const ExplorerChangesGitBar: React.FC<ExplorerChangesGitBarProps> = ({
  controller,
  commitMessage,
  setCommitMessage,
  branchMenuOpen,
  setBranchMenuOpen,
  branches,
  setBranches,
  newBranchName,
  setNewBranchName,
  historyOpen,
  setCommits,
  generatingCommitMsg,
  setGeneratingCommitMsg,
}) => {
  const {
    gitMeta,
    gitBusy,
    gitNotice,
    clearGitNotice,
    runGitAction,
    loadGitBranches,
    loadGitLog,
    generateCommitMessage,
    mergedChanges,
  } = controller;

  return (
    <div className="shrink-0 mb-2 px-2 py-1.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-2">
      <div className="flex items-center justify-between gap-1.5 text-[11px] font-mono">
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            disabled={gitBusy}
            onClick={async () => {
              const next = !branchMenuOpen;
              setBranchMenuOpen(next);
              if (next && loadGitBranches) {
                const list = await loadGitBranches();
                setBranches(list);
              }
            }}
            title="Switch or create branch"
            className="inline-flex items-center gap-1 min-w-0 px-1 py-0.5 rounded hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
          >
            <GitBranch className="w-3 h-3 text-[var(--accent)] shrink-0" />
            <span className="truncate font-medium">{gitMeta.branch || 'HEAD'}</span>
            <ChevronDown className="w-2.5 h-2.5 text-[var(--text-muted)] shrink-0" />
          </button>
          {(gitMeta.ahead > 0 || gitMeta.behind > 0) && (
            <span className="text-[10px] text-[var(--text-muted)] tabular-nums shrink-0">
              {gitMeta.ahead > 0 ? `↑${gitMeta.ahead}` : ''}
              {gitMeta.behind > 0 ? ` ↓${gitMeta.behind}` : ''}
            </span>
          )}
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            disabled={gitBusy}
            onClick={() => void runGitAction({ action: 'pull' })}
            title="git pull --ff-only"
            aria-label="Git pull"
            className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
          >
            <ArrowDownToLine className="w-3 h-3" />
          </button>
          <button
            type="button"
            disabled={gitBusy}
            onClick={() => void runGitAction({ action: 'push' })}
            title="git push"
            aria-label="Git push"
            className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
          >
            <ArrowUpFromLine className="w-3 h-3" />
          </button>
          {mergedChanges.length > 0 && (
            <button
              type="button"
              disabled={gitBusy}
              onClick={() => void runGitAction({ action: 'stash' })}
              title="Stash changes (git stash push -u)"
              aria-label="Git stash"
              className="p-1 rounded text-[var(--text-muted)] hover:text-sky-400 hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
            >
              <Archive className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            disabled={gitBusy}
            onClick={() => void runGitAction({ action: 'stash_pop' })}
            title="Pop latest stash (git stash pop)"
            aria-label="Git stash pop"
            className="p-1 rounded text-[var(--text-muted)] hover:text-sky-400 hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
          >
            <ArchiveRestore className="w-3 h-3" />
          </button>
          {mergedChanges.length > 0 && (
            <>
              <button
                type="button"
                disabled={gitBusy}
                onClick={() => void runGitAction({ action: 'stage' })}
                title="Stage all changes (git add -A)"
                aria-label="Stage all changes"
                className="p-1 rounded text-[var(--text-muted)] hover:text-emerald-400 hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
              </button>
              <button
                type="button"
                disabled={gitBusy}
                onClick={() => void runGitAction({ action: 'unstage' })}
                title="Unstage all changes (git reset HEAD)"
                aria-label="Unstage all changes"
                className="p-1 rounded text-[var(--text-muted)] hover:text-amber-400 hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                <Minus className="w-3 h-3" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Branch Switcher & Create Branch Panel */}
      {branchMenuOpen && (
        <div className="p-1.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1.5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const name = newBranchName.trim();
              if (!name || gitBusy) return;
              const ok = await runGitAction({ action: 'create_branch', branch: name });
              if (ok) {
                setNewBranchName('');
                setBranchMenuOpen(false);
              }
            }}
            className="flex items-center gap-1"
          >
            <input
              type="text"
              value={newBranchName}
              onChange={(e) => setNewBranchName(e.target.value)}
              placeholder="New branch name..."
              className="flex-1 min-w-0 px-2 py-0.5 text-[10.5px] font-mono rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              disabled={gitBusy || !newBranchName.trim()}
              className="px-2 py-0.5 text-[10px] font-medium rounded bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40 cursor-pointer shrink-0"
            >
              Create
            </button>
          </form>
          <div className="max-h-32 overflow-y-auto space-y-0.5">
            {branches.map((b) => (
              <button
                key={b.name}
                type="button"
                disabled={gitBusy || b.current}
                onClick={async () => {
                  const ok = await runGitAction({ action: 'checkout', branch: b.name });
                  if (ok) setBranchMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-1.5 px-1.5 py-1 rounded text-[10.5px] font-mono text-left transition-colors ${
                  b.current
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer'
                }`}
              >
                <span className="truncate">{b.name}</span>
                {b.current && <Check className="w-3 h-3 text-emerald-400 shrink-0" />}
              </button>
            ))}
          </div>
        </div>
      )}

      {mergedChanges.length > 0 && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!commitMessage.trim() || gitBusy) return;
            const hasStaged = mergedChanges.some((c) => c.staged);
            const ok = await runGitAction({
              action: 'commit',
              message: commitMessage.trim(),
              stage_all: !hasStaged,
            });
            if (ok) {
              setCommitMessage('');
              if (historyOpen && loadGitLog) {
                void loadGitLog(20).then(setCommits);
              }
            }
          }}
          className="flex items-center gap-1"
        >
          <input
            type="text"
            value={commitMessage}
            onChange={(e) => setCommitMessage(e.target.value)}
            placeholder={
              mergedChanges.some((c) => c.staged)
                ? 'Commit staged changes...'
                : 'Commit message (stages all)...'
            }
            className="flex-1 min-w-0 px-2 py-1 text-[11px] rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
          />
          {generateCommitMessage && (
            <button
              type="button"
              disabled={gitBusy || generatingCommitMsg}
              onClick={async () => {
                setGeneratingCommitMsg(true);
                try {
                  const msg = await generateCommitMessage();
                  if (msg) setCommitMessage(msg);
                } finally {
                  setGeneratingCommitMsg(false);
                }
              }}
              title="Generate AI commit message from diff"
              aria-label="Generate AI commit message"
              className="p-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer shrink-0"
            >
              {generatingCommitMsg ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Sparkles className="w-3 h-3" />
              )}
            </button>
          )}
          <button
            type="submit"
            disabled={gitBusy || !commitMessage.trim()}
            title="Commit changes"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 cursor-pointer shrink-0"
          >
            {gitBusy ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <GitCommitHorizontal className="w-3 h-3" />
            )}
            <span>Commit</span>
          </button>
        </form>
      )}

      {gitNotice && (
        <div className="flex items-center justify-between gap-1.5 text-[10px] font-mono text-[var(--text-secondary)] bg-[var(--bg-surface)] px-2 py-1 rounded border border-[var(--border-subtle)]">
          <span className="truncate" title={gitNotice}>
            {gitNotice}
          </span>
          <button
            type="button"
            onClick={clearGitNotice}
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
          >
            <X className="w-2.5 h-2.5" />
          </button>
        </div>
      )}
    </div>
  );
};
