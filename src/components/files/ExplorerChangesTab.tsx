import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FileDiff,
  GitBranch,
  GitCommitHorizontal,
  History,
  Loader2,
  Minus,
  Plus,
  SendHorizontal,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import { ProjectWorkspaceFilesController } from '../../hooks/files/useProjectWorkspaceFiles';
import {
  ProjectChangeRecord,
  ProjectGitBranch,
  ProjectGitCommit,
  ProjectGitRepoStatus,
} from '../../lib/gateway';
import { renderFileIcon } from '../../lib/files/fileIcons';
import { formatGitStatusTooltip, getGitStatusVisual } from './gitStatusVisuals';
import { RepoChangesSection } from './RepoChangesSection';

interface ExplorerChangesTabProps {
  controller: ProjectWorkspaceFilesController;
  filteredChanges: ProjectChangeRecord[];
  contextMenuPath: string | null;
  copiedPath: string | null;
  onCopyText: (text: string, feedbackPath: string) => void;
  onOpenContextMenu: (
    ev: React.MouseEvent,
    item: { path: string; name: string; isDir: boolean; hasChange: boolean }
  ) => void;
  renderHighlightedName: (name: string) => React.ReactNode;
  onSendToChat?: (payload: { prompt: string; title?: string }) => void;
}

export const ExplorerChangesTab: React.FC<ExplorerChangesTabProps> = ({
  controller,
  filteredChanges,
  contextMenuPath,
  copiedPath,
  onCopyText,
  onOpenContextMenu,
  renderHighlightedName,
  onSendToChat,
}) => {
  const {
    hasGatewayRoot,
    isLocalMode,
    displayTitle,
    gitMeta,
    gitBusy,
    gitNotice,
    clearGitNotice,
    runGitAction,
    loadGitBranches,
    loadGitLog,
    showGitCommit,
    generateCommitMessage,
    mergedChanges,
    totals,
    activeWorkspaceTab,
    openFile,
    buildCombinedPatch,
  } = controller;

  const [commitMessage, setCommitMessage] = useState('');
  const [branchMenuOpen, setBranchMenuOpen] = useState(false);
  const [branches, setBranches] = useState<ProjectGitBranch[]>([]);
  const [newBranchName, setNewBranchName] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [commits, setCommits] = useState<ProjectGitCommit[]>([]);
  const [loadingCommits, setLoadingCommits] = useState(false);
  const [inspectCommit, setInspectCommit] = useState<{
    commit: ProjectGitCommit;
    patch: string;
    loading: boolean;
  } | null>(null);
  const [generatingCommitMsg, setGeneratingCommitMsg] = useState(false);
  const [copiedAllDiff, setCopiedAllDiff] = useState(false);

  const isMultiRepo = Boolean(
    hasGatewayRoot &&
      !isLocalMode &&
      gitMeta.isGit &&
      gitMeta.multiRepo &&
      (gitMeta.repos?.length ?? 0) > 0
  );

  const multiRepoGroups = useMemo(() => {
    if (!isMultiRepo || !gitMeta.repos) return null;
    const changesByRepo = new Map<string, ProjectChangeRecord[]>();
    for (const r of gitMeta.repos) {
      changesByRepo.set(r.path, []);
    }
    const ungrouped: ProjectChangeRecord[] = [];
    for (const chg of filteredChanges) {
      let matchedKey: string | null = null;
      if (typeof chg.repo === 'string' && changesByRepo.has(chg.repo)) {
        matchedKey = chg.repo;
      } else {
        for (const r of gitMeta.repos) {
          if (r.path && (chg.path === r.path || chg.path.startsWith(`${r.path}/`))) {
            matchedKey = r.path;
            break;
          }
        }
      }
      if (matchedKey !== null) {
        changesByRepo.get(matchedKey)!.push(chg);
      } else {
        ungrouped.push(chg);
      }
    }

    const sortedRepos: Array<{ repo: ProjectGitRepoStatus; changes: ProjectChangeRecord[] }> =
      gitMeta.repos
        .map((repo) => ({ repo, changes: changesByRepo.get(repo.path) || [] }))
        .sort((a, b) => {
          const aDirty = a.changes.length > 0 ? 1 : 0;
          const bDirty = b.changes.length > 0 ? 1 : 0;
          if (aDirty !== bDirty) return bDirty - aDirty;
          return a.repo.name.localeCompare(b.repo.name);
        });

    return { sortedRepos, ungrouped };
  }, [isMultiRepo, gitMeta.repos, filteredChanges]);

  const handleInspectCommit = async (commit: ProjectGitCommit, repoPath?: string) => {
    if (!showGitCommit) return;
    setInspectCommit({ commit, patch: '', loading: true });
    try {
      const patch = await showGitCommit(commit.hash, repoPath);
      setInspectCommit({ commit, patch, loading: false });
    } catch {
      setInspectCommit({
        commit,
        patch: 'Failed to load commit diff.',
        loading: false,
      });
    }
  };

  const handleCopyAllDiffs = () => {
    const text = buildCombinedPatch();
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedAllDiff(true);
    window.setTimeout(() => setCopiedAllDiff(false), 1600);
  };

  const handleReviewAllWithAi = () => {
    if (!onSendToChat || mergedChanges.length === 0) return;
    const summary = mergedChanges
      .map((c) => `- ${c.status} \`${c.path}\` (+${c.added ?? 0} -${c.removed ?? 0})`)
      .join('\n');
    const patch = buildCombinedPatch().slice(0, 12000);
    onSendToChat({
      title: `${displayTitle} changes`,
      prompt: `Review the current changes in **${displayTitle}**:\n\n${summary}\n\n\`\`\`diff\n${patch}\n\`\`\`\n\nSummarize the changes and highlight any potential bugs or edge cases.`,
    });
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Multi-repo notice banner */}
      {isMultiRepo && gitNotice && (
        <div className="shrink-0 mb-2 flex items-center justify-between gap-1.5 text-[10px] font-mono text-[var(--text-secondary)] bg-[var(--bg-canvas)] px-2 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)]">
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

      {/* Single-Repo Git Branch & Sync Bar */}
      {hasGatewayRoot && !isLocalMode && gitMeta.isGit && !isMultiRepo && (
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
      )}

      {/* Aggregate Changes Summary Bar */}
      {mergedChanges.length > 0 && (
        <div className="shrink-0 mb-2 px-2 py-1.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
            <span className="text-[var(--text-secondary)]">
              {mergedChanges.length} {mergedChanges.length === 1 ? 'file' : 'files'}
              {isMultiRepo && gitMeta.repos ? ` · ${gitMeta.repos.length} repos` : ''}
            </span>
            <span className="flex items-center gap-1.5">
              <span style={{ color: 'var(--diff-add-text)' }}>+{totals.added}</span>
              <span style={{ color: 'var(--diff-del-text)' }}>-{totals.removed}</span>
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() =>
                void openFile(mergedChanges[0].path, { preferDiff: true, activateTab: true })
              }
              className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap"
            >
              <FileDiff className="w-3 h-3" />
              <span>Review Diffs</span>
            </button>
            <button
              type="button"
              onClick={handleCopyAllDiffs}
              title="Copy combined patch"
              className="p-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              {copiedAllDiff ? (
                <Check className="w-3 h-3 text-emerald-400" />
              ) : (
                <Copy className="w-3 h-3" />
              )}
            </button>
            {onSendToChat && (
              <button
                type="button"
                onClick={handleReviewAllWithAi}
                title="Send changes to AI chat for review"
                className="p-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                <SendHorizontal className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Changed Files List (Multi-repo grouped sections OR Single-repo flat list) */}
      <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5">
        {isMultiRepo && multiRepoGroups ? (
          <>
            {multiRepoGroups.sortedRepos.map(({ repo, changes }) => (
              <RepoChangesSection
                key={repo.path || repo.name}
                repo={repo}
                changes={changes}
                defaultExpanded={changes.length > 0}
                controller={controller}
                contextMenuPath={contextMenuPath}
                copiedPath={copiedPath}
                onCopyText={onCopyText}
                onOpenContextMenu={onOpenContextMenu}
                renderHighlightedName={renderHighlightedName}
                onInspectCommit={(commit, repoPath) => void handleInspectCommit(commit, repoPath)}
              />
            ))}
            {multiRepoGroups.ungrouped.length > 0 && (
              <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2 space-y-1">
                <div className="text-[10.5px] font-semibold text-[var(--text-secondary)]">
                  Workspace Root ({multiRepoGroups.ungrouped.length})
                </div>
                {multiRepoGroups.ungrouped.map((chg) => {
                  const fileName = chg.path.split('/').pop() || chg.path;
                  const statusVisual = getGitStatusVisual(chg.status);
                  return (
                    <button
                      key={chg.path}
                      type="button"
                      onClick={() => void openFile(chg.path, { preferDiff: true, activateTab: true })}
                      className="w-full flex items-center justify-between gap-2 px-1.5 py-1 rounded text-left hover:bg-[var(--bg-hover)]"
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        {renderFileIcon(chg.path, 'w-3.5 h-3.5 shrink-0')}
                        <span className={`text-[11px] truncate ${statusVisual.fileTextClass}`}>
                          {renderHighlightedName(fileName)}
                        </span>
                      </span>
                      <span className={`font-mono text-[10px] font-semibold ${statusVisual.badgeClass}`}>
                        {statusVisual.code}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        ) : filteredChanges.length === 0 ? (
          <div className="px-2 py-6 text-center space-y-1.5">
            <p className="text-xs font-medium text-[var(--text-secondary)] m-0">
              {mergedChanges.length === 0 ? 'Working tree clean' : 'No matching changes'}
            </p>
            <p className="text-[11px] text-[var(--text-muted)] m-0 leading-relaxed">
              {mergedChanges.length === 0
                ? 'Edits made by agents, git diffs, or in-editor changes appear here with unified and split diff review.'
                : 'Clear the filter to see all changed files.'}
            </p>
          </div>
        ) : (
          filteredChanges.map((chg) => {
            const fileName = chg.path.split('/').pop() || chg.path;
            const dirPath = chg.path.includes('/')
              ? chg.path.slice(0, chg.path.lastIndexOf('/'))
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
                className={`group relative w-full flex items-center gap-1 pr-1.5 rounded-[var(--radius-sm)] transition-colors ${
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
                  className="flex-1 min-w-0 flex items-center justify-between gap-2 pl-2 py-1.5 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {renderFileIcon(chg.path, 'w-3.5 h-3.5 shrink-0')}
                      <span
                        className={`text-[11.5px] font-medium truncate ${statusVisual.fileTextClass}`}
                      >
                        {renderHighlightedName(fileName)}
                      </span>
                    </div>
                    <div className="pl-5 text-[10px] font-mono text-[var(--text-muted)] truncate">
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
                  {hasGatewayRoot && !isLocalMode && gitMeta.isGit && chg.source === 'git' && (
                    <>
                      <button
                        type="button"
                        disabled={gitBusy}
                        onClick={(ev) => {
                          ev.stopPropagation();
                          void runGitAction({
                            action: chg.staged ? 'unstage' : 'stage',
                            paths: [chg.path],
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
                          void runGitAction({ action: 'discard', paths: [chg.path] });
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
          })
        )}
      </div>

      {/* Collapsible Git Commit History (Single-repo only; multi-repo has per-repo history) */}
      {hasGatewayRoot && !isLocalMode && gitMeta.isGit && !isMultiRepo && loadGitLog && (
        <div className="shrink-0 mt-2 pt-2 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={async () => {
              const next = !historyOpen;
              setHistoryOpen(next);
              if (next) {
                setLoadingCommits(true);
                try {
                  const list = await loadGitLog(20);
                  setCommits(list);
                } finally {
                  setLoadingCommits(false);
                }
              }
            }}
            className="w-full flex items-center justify-between gap-1.5 px-1.5 py-1 rounded text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <History className="w-3 h-3 text-[var(--text-muted)]" />
              <span>Commit History</span>
            </span>
            {historyOpen ? (
              <ChevronDown className="w-3 h-3 text-[var(--text-muted)]" />
            ) : (
              <ChevronRight className="w-3 h-3 text-[var(--text-muted)]" />
            )}
          </button>

          {historyOpen && (
            <div className="mt-1 max-h-44 overflow-y-auto space-y-0.5 pr-0.5">
              {loadingCommits ? (
                <div className="py-3 text-center text-[10.5px] font-mono text-[var(--text-muted)]">
                  Loading git log…
                </div>
              ) : commits.length === 0 ? (
                <div className="py-2 text-center text-[10.5px] text-[var(--text-muted)]">
                  No commits yet
                </div>
              ) : (
                commits.map((c) => (
                  <button
                    key={c.hash}
                    type="button"
                    onClick={async () => {
                      if (!showGitCommit) return;
                      setInspectCommit({ commit: c, patch: '', loading: true });
                      try {
                        const patch = await showGitCommit(c.hash);
                        setInspectCommit({ commit: c, patch, loading: false });
                      } catch {
                        setInspectCommit({
                          commit: c,
                          patch: 'Failed to load commit diff.',
                          loading: false,
                        });
                      }
                    }}
                    title={`${c.short_hash} · ${c.subject} (${c.author}, ${c.date_relative})`}
                    className="w-full text-left px-1.5 py-1 rounded hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono text-[10px] text-[var(--accent)] shrink-0">
                        {c.short_hash}
                      </span>
                      <span className="text-[11px] text-[var(--text-primary)] truncate">
                        {c.subject}
                      </span>
                    </div>
                    <div className="text-[9.5px] font-mono text-[var(--text-muted)] truncate">
                      {c.author} · {c.date_relative}
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Commit Diff Inspector Modal */}
      {inspectCommit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[3px] p-4"
          onClick={() => setInspectCommit(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[82vh] flex flex-col rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[var(--border-subtle)]">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <GitCommitHorizontal className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <span className="font-mono text-[var(--accent)] shrink-0">
                    {inspectCommit.commit.short_hash}
                  </span>
                  <span className="truncate">{inspectCommit.commit.subject}</span>
                </div>
                <div className="text-[10.5px] font-mono text-[var(--text-muted)] mt-0.5">
                  {inspectCommit.commit.author} · {inspectCommit.commit.date_relative}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    onCopyText(inspectCommit.patch, `commit:${inspectCommit.commit.hash}`)
                  }
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  {copiedPath === `commit:${inspectCommit.commit.hash}` ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>Copy</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInspectCommit(null)}
                  className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-4 bg-[var(--bg-code)] font-mono text-[11.5px] leading-relaxed">
              {inspectCommit.loading ? (
                <div className="py-8 text-center text-[var(--text-muted)]">
                  Loading commit diff…
                </div>
              ) : (
                <pre className="whitespace-pre-wrap break-words m-0">
                  {inspectCommit.patch.split('\n').map((line, i) => {
                    const colorClass =
                      line.startsWith('+') && !line.startsWith('+++')
                        ? 'text-emerald-400'
                        : line.startsWith('-') && !line.startsWith('---')
                        ? 'text-red-400'
                        : line.startsWith('@@')
                        ? 'text-sky-400'
                        : 'text-[var(--text-secondary)]';
                    return (
                      <div key={i} className={colorClass}>
                        {line || ' '}
                      </div>
                    );
                  })}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
