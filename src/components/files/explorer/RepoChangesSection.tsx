import React, { useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FolderGit2,
  GitBranch,
  GitCommitHorizontal,
  History,
  Loader2,
  Minus,
  Plus,
  Sparkles,
  Undo2,
} from 'lucide-react';
import { ProjectWorkspaceFilesController } from '../../../hooks/files/useProjectWorkspaceFiles';
import {
  ProjectChangeRecord,
  ProjectGitBranch,
  ProjectGitCommit,
  ProjectGitRepoStatus,
} from '../../../lib/gateway';
import { renderFileIcon } from '../../../lib/files/fileIcons';
import { formatGitStatusTooltip, getGitStatusVisual } from './gitStatusVisuals';

interface RepoChangesSectionProps {
  repo: ProjectGitRepoStatus;
  changes: ProjectChangeRecord[];
  defaultExpanded: boolean;
  controller: ProjectWorkspaceFilesController;
  contextMenuPath: string | null;
  copiedPath: string | null;
  onCopyText: (text: string, feedbackPath: string) => void;
  onOpenContextMenu: (
    ev: React.MouseEvent,
    item: { path: string; name: string; isDir: boolean; hasChange: boolean }
  ) => void;
  renderHighlightedName: (name: string) => React.ReactNode;
  onInspectCommit: (commit: ProjectGitCommit, repoPath: string) => void;
}

export const RepoChangesSection: React.FC<RepoChangesSectionProps> = ({
  repo,
  changes,
  defaultExpanded,
  controller,
  contextMenuPath,
  copiedPath,
  onCopyText,
  onOpenContextMenu,
  renderHighlightedName,
  onInspectCommit,
}) => {
  const {
    gitBusy,
    runGitAction,
    loadGitBranches,
    loadGitLog,
    generateCommitMessage,
    activeWorkspaceTab,
    openFile,
  } = controller;

  const [expanded, setExpanded] = useState(defaultExpanded);
  const [commitMessage, setCommitMessage] = useState('');
  const [branchMenuOpen, setBranchMenuOpen] = useState(false);
  const [branches, setBranches] = useState<ProjectGitBranch[]>([]);
  const [newBranchName, setNewBranchName] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [commits, setCommits] = useState<ProjectGitCommit[]>([]);
  const [loadingCommits, setLoadingCommits] = useState(false);
  const [generatingCommitMsg, setGeneratingCommitMsg] = useState(false);

  const isDirty = changes.length > 0;
  const hasStaged = changes.some((c) => c.staged);

  const toggleBranches = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!expanded) setExpanded(true);
    const next = !branchMenuOpen;
    setBranchMenuOpen(next);
    if (next && loadGitBranches) {
      const list = await loadGitBranches(repo.path);
      setBranches(list);
    }
  };

  const toggleHistory = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!expanded) setExpanded(true);
    const next = !historyOpen;
    setHistoryOpen(next);
    if (next && loadGitLog) {
      setLoadingCommits(true);
      try {
        const list = await loadGitLog(15, repo.path);
        setCommits(list);
      } finally {
        setLoadingCommits(false);
      }
    }
  };

  return (
    <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] overflow-hidden">
      {/* Repo Header */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setExpanded((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setExpanded((v) => !v);
          }
        }}
        className="w-full flex items-center justify-between gap-1 px-2 py-1.5 hover:bg-[var(--bg-hover)] transition-colors cursor-pointer select-none"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {expanded ? (
            <ChevronDown className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
          ) : (
            <ChevronRight className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
          )}
          <FolderGit2
            className={`w-3.5 h-3.5 shrink-0 ${
              isDirty ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
            }`}
          />
          <span className="text-[11.5px] font-semibold text-[var(--text-primary)] truncate">
            {repo.name}
          </span>
          <span
            className={`px-1.5 py-0.2 rounded-full text-[9.5px] font-mono tabular-nums shrink-0 ${
              isDirty
                ? 'bg-[var(--accent)]/15 text-[var(--accent)] font-semibold'
                : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
            }`}
          >
            {changes.length}
          </span>
        </div>

        {/* Branch Pill */}
        <button
          type="button"
          disabled={gitBusy}
          onClick={toggleBranches}
          title={`Switch or create branch in ${repo.name}`}
          className="inline-flex items-center gap-1 max-w-[110px] px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-[10px] font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
        >
          <GitBranch className="w-2.5 h-2.5 text-[var(--accent)] shrink-0" />
          <span className="truncate">{repo.branch || 'HEAD'}</span>
          {(repo.ahead > 0 || repo.behind > 0) && (
            <span className="text-[9px] text-[var(--text-muted)] tabular-nums shrink-0">
              {repo.ahead > 0 ? `↑${repo.ahead}` : ''}
              {repo.behind > 0 ? `↓${repo.behind}` : ''}
            </span>
          )}
        </button>
      </div>

      {expanded && (
        <div className="border-t border-[var(--border-subtle)] px-2 py-1.5 space-y-2 bg-[var(--bg-surface)]/40">
          {/* Repo Quick Actions Bar */}
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-mono text-[var(--text-muted)] truncate">
              {repo.path || '.'}
            </span>
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                disabled={gitBusy}
                onClick={() => void runGitAction({ action: 'pull', repo: repo.path })}
                title={`git pull --ff-only (${repo.name})`}
                aria-label={`Git pull ${repo.name}`}
                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                <ArrowDownToLine className="w-3 h-3" />
              </button>
              <button
                type="button"
                disabled={gitBusy}
                onClick={() => void runGitAction({ action: 'push', repo: repo.path })}
                title={`git push (${repo.name})`}
                aria-label={`Git push ${repo.name}`}
                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                <ArrowUpFromLine className="w-3 h-3" />
              </button>
              {isDirty && (
                <>
                  <button
                    type="button"
                    disabled={gitBusy}
                    onClick={() => void runGitAction({ action: 'stash', repo: repo.path })}
                    title={`Stash changes (${repo.name})`}
                    aria-label={`Git stash ${repo.name}`}
                    className="p-1 rounded text-[var(--text-muted)] hover:text-sky-400 hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
                  >
                    <Archive className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={gitBusy}
                    onClick={() => void runGitAction({ action: 'stage', repo: repo.path })}
                    title={`Stage all (${repo.name})`}
                    aria-label={`Stage all in ${repo.name}`}
                    className="p-1 rounded text-[var(--text-muted)] hover:text-emerald-400 hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={gitBusy}
                    onClick={() => void runGitAction({ action: 'unstage', repo: repo.path })}
                    title={`Unstage all (${repo.name})`}
                    aria-label={`Unstage all in ${repo.name}`}
                    className="p-1 rounded text-[var(--text-muted)] hover:text-amber-400 hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={gitBusy}
                onClick={() => void runGitAction({ action: 'stash_pop', repo: repo.path })}
                title={`Pop latest stash (${repo.name})`}
                aria-label={`Git stash pop ${repo.name}`}
                className="p-1 rounded text-[var(--text-muted)] hover:text-sky-400 hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                <ArchiveRestore className="w-3 h-3" />
              </button>
              {loadGitLog && (
                <button
                  type="button"
                  onClick={toggleHistory}
                  title={`Commit history (${repo.name})`}
                  aria-label={`Commit history for ${repo.name}`}
                  className={`p-1 rounded hover:bg-[var(--bg-hover)] cursor-pointer ${
                    historyOpen
                      ? 'text-[var(--accent)] bg-[var(--bg-hover)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <History className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Branch Switcher */}
          {branchMenuOpen && (
            <div className="p-1.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1.5">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const name = newBranchName.trim();
                  if (!name || gitBusy) return;
                  const ok = await runGitAction({
                    action: 'create_branch',
                    branch: name,
                    repo: repo.path,
                  });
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
                  placeholder={`New branch in ${repo.name}...`}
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
              <div className="max-h-28 overflow-y-auto space-y-0.5">
                {branches.map((b) => (
                  <button
                    key={b.name}
                    type="button"
                    disabled={gitBusy || b.current}
                    onClick={async () => {
                      const ok = await runGitAction({
                        action: 'checkout',
                        branch: b.name,
                        repo: repo.path,
                      });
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

          {/* Per-Repo Commit Form */}
          {isDirty && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!commitMessage.trim() || gitBusy) return;
                const ok = await runGitAction({
                  action: 'commit',
                  message: commitMessage.trim(),
                  stage_all: !hasStaged,
                  repo: repo.path,
                });
                if (ok) {
                  setCommitMessage('');
                  if (historyOpen && loadGitLog) {
                    void loadGitLog(15, repo.path).then(setCommits);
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
                  hasStaged
                    ? `Commit staged (${repo.name})...`
                    : `Commit ${repo.name} (stages all)...`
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
                      const msg = await generateCommitMessage(repo.path);
                      if (msg) setCommitMessage(msg);
                    } finally {
                      setGeneratingCommitMsg(false);
                    }
                  }}
                  title={`Generate AI commit message for ${repo.name}`}
                  aria-label={`Generate AI commit message for ${repo.name}`}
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
                title={`Commit changes in ${repo.name}`}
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

          {/* File Changes List */}
          {changes.length === 0 ? (
            <div className="px-1.5 py-1.5 text-[10.5px] text-[var(--text-muted)]">
              Working tree clean
            </div>
          ) : (
            <div className="space-y-0.5">
              {changes.map((chg) => {
                const displayRel =
                  chg.repoPath ||
                  (repo.path && chg.path.startsWith(`${repo.path}/`)
                    ? chg.path.slice(repo.path.length + 1)
                    : chg.path);
                const fileName = displayRel.split('/').pop() || displayRel;
                const dirPath = displayRel.includes('/')
                  ? displayRel.slice(0, displayRel.lastIndexOf('/'))
                  : '';
                const isSelected = activeWorkspaceTab === chg.path;
                const isContextTarget = contextMenuPath === chg.path;
                const isCopied = copiedPath === chg.path;
                const statusVisual = getGitStatusVisual(chg.status);

                return (
                  <div
                    key={chg.path}
                    onContextMenu={(ev) =>
                      onOpenContextMenu(ev, {
                        path: chg.path,
                        name: fileName,
                        isDir: false,
                        hasChange: true,
                      })
                    }
                    className={`group relative w-full flex items-center gap-1 pr-1 rounded-[var(--radius-sm)] transition-colors ${
                      isSelected
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                        : isContextTarget
                        ? 'bg-[var(--bg-hover)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => void openFile(chg.path, { preferDiff: true, activateTab: true })}
                      title={`Inspect diff for ${chg.path}`}
                      className="flex-1 min-w-0 flex items-center justify-between gap-2 pl-1.5 py-1 text-left"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {renderFileIcon(chg.path, 'w-3.5 h-3.5 shrink-0')}
                          <span
                            className={`text-[11px] font-medium truncate ${statusVisual.fileTextClass}`}
                          >
                            {renderHighlightedName(fileName)}
                          </span>
                        </div>
                        <div className="pl-5 text-[9.5px] font-mono text-[var(--text-muted)] truncate">
                          {dirPath || '.'}
                          {chg.agent ? ` · ${chg.agent}` : chg.source === 'local' ? ' · draft' : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10px] tabular-nums">
                        {typeof chg.added === 'number' && chg.added > 0 && (
                          <span style={{ color: 'var(--diff-add-text)' }}>+{chg.added}</span>
                        )}
                        {typeof chg.removed === 'number' && chg.removed > 0 && (
                          <span style={{ color: 'var(--diff-del-text)' }}>-{chg.removed}</span>
                        )}
                        <span
                          data-git-status={chg.status}
                          aria-label={`Git status: ${statusVisual.label}`}
                          title={formatGitStatusTooltip(chg, statusVisual)}
                          className={`font-semibold w-3 text-center ${statusVisual.badgeClass}`}
                        >
                          {statusVisual.code}
                        </span>
                      </div>
                    </button>
                    <div
                      className={`absolute right-1 top-1/2 -translate-y-1/2 z-10 flex items-center gap-0.5 pl-2 pr-0.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)]/95 backdrop-blur-[2px] transition-opacity ${
                        isCopied
                          ? 'opacity-100 pointer-events-auto'
                          : 'opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto'
                      }`}
                    >
                      {chg.source === 'git' && (
                        <>
                          <button
                            type="button"
                            disabled={gitBusy}
                            onClick={(ev) => {
                              ev.stopPropagation();
                              void runGitAction({
                                action: chg.staged ? 'unstage' : 'stage',
                                paths: [chg.path],
                                repo: repo.path,
                              });
                            }}
                            title={chg.staged ? `Unstage ${fileName}` : `Stage ${fileName}`}
                            aria-label={chg.staged ? `Unstage ${fileName}` : `Stage ${fileName}`}
                            className="p-0.5 rounded text-[var(--text-muted)] hover:text-emerald-400 hover:bg-[var(--bg-canvas)]/70 transition-colors cursor-pointer"
                          >
                            {chg.staged ? (
                              <Minus className="w-3 h-3" />
                            ) : (
                              <Plus className="w-3 h-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={gitBusy}
                            onClick={(ev) => {
                              ev.stopPropagation();
                              void runGitAction({
                                action: 'discard',
                                paths: [chg.path],
                                repo: repo.path,
                              });
                            }}
                            title={`Discard changes in ${fileName}`}
                            aria-label={`Discard changes in ${fileName}`}
                            className="p-0.5 rounded text-[var(--text-muted)] hover:text-red-400 hover:bg-[var(--bg-canvas)]/70 transition-colors cursor-pointer"
                          >
                            <Undo2 className="w-3 h-3" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          onCopyText(chg.path, chg.path);
                        }}
                        title={isCopied ? 'Copied relative path!' : `Copy relative path (${chg.path})`}
                        aria-label={`Copy relative path for ${fileName}`}
                        className={`p-0.5 rounded hover:bg-[var(--bg-canvas)]/70 transition-colors shrink-0 ${
                          isCopied
                            ? 'text-emerald-500'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {isCopied ? (
                          <Check className="w-3 h-3 text-emerald-500" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Per-Repo Commit History */}
          {historyOpen && (
            <div className="pt-1.5 border-t border-[var(--border-subtle)] max-h-36 overflow-y-auto space-y-0.5">
              {loadingCommits ? (
                <div className="py-2 text-center text-[10px] font-mono text-[var(--text-muted)]">
                  Loading git log…
                </div>
              ) : commits.length === 0 ? (
                <div className="py-1.5 text-center text-[10px] text-[var(--text-muted)]">
                  No commits yet
                </div>
              ) : (
                commits.map((c) => (
                  <button
                    key={c.hash}
                    type="button"
                    onClick={() => onInspectCommit(c, repo.path)}
                    title={`${c.short_hash} · ${c.subject} (${c.author}, ${c.date_relative})`}
                    className="w-full text-left px-1.5 py-1 rounded hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono text-[9.5px] text-[var(--accent)] shrink-0">
                        {c.short_hash}
                      </span>
                      <span className="text-[10.5px] text-[var(--text-primary)] truncate">
                        {c.subject}
                      </span>
                    </div>
                    <div className="text-[9px] font-mono text-[var(--text-muted)] truncate">
                      {c.author} · {c.date_relative}
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

