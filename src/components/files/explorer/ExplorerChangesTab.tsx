import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FileDiff,
  History,
  SendHorizontal,
  X,
} from 'lucide-react';
import { ProjectWorkspaceFilesController } from '../../../hooks/files/useProjectWorkspaceFiles';
import {
  ProjectChangeRecord,
  ProjectGitBranch,
  ProjectGitCommit,
  ProjectGitRepoStatus,
} from '../../../lib/gateway';
import { renderFileIcon } from '../../../lib/files/fileIcons';
import { getGitStatusVisual } from './gitStatusVisuals';
import { RepoChangesSection } from './RepoChangesSection';
import { ExplorerChangesGitBar } from './ExplorerChangesGitBar';
import { ExplorerChangesFileRow } from './ExplorerChangesFileRow';
import { ExplorerChangesCommitInspector } from './ExplorerChangesCommitInspector';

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
    gitNotice,
    clearGitNotice,
    loadGitLog,
    showGitCommit,
    mergedChanges,
    totals,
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
        <ExplorerChangesGitBar
          controller={controller}
          commitMessage={commitMessage}
          setCommitMessage={setCommitMessage}
          branchMenuOpen={branchMenuOpen}
          setBranchMenuOpen={setBranchMenuOpen}
          branches={branches}
          setBranches={setBranches}
          newBranchName={newBranchName}
          setNewBranchName={setNewBranchName}
          historyOpen={historyOpen}
          setCommits={setCommits}
          generatingCommitMsg={generatingCommitMsg}
          setGeneratingCommitMsg={setGeneratingCommitMsg}
        />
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
          filteredChanges.map((chg) => (
            <ExplorerChangesFileRow
              key={chg.path}
              chg={chg}
              controller={controller}
              contextMenuPath={contextMenuPath}
              copiedPath={copiedPath}
              onCopyText={onCopyText}
              onOpenContextMenu={onOpenContextMenu}
              renderHighlightedName={renderHighlightedName}
            />
          ))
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
        <ExplorerChangesCommitInspector
          inspectCommit={inspectCommit}
          setInspectCommit={setInspectCommit}
          copiedPath={copiedPath}
          onCopyText={onCopyText}
        />
      )}
    </div>
  );
};
