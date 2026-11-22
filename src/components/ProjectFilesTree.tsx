import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Archive,
  ArchiveRestore,
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  Eye,
  FileDiff,
  FilePlus,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  FolderUp,
  GitBranch,
  GitCommitHorizontal,
  GitCompare,
  History,
  Loader2,
  Minimize2,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  SendHorizontal,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { ProjectWorkspaceFilesController } from '../hooks/useProjectWorkspaceFiles';
import {
  ProjectChangeRecord,
  ProjectChangeStatus,
  ProjectFileEntry,
  ProjectGitBranch,
  ProjectGitCommit,
  ProjectSearchMatch,
} from '../lib/gatewayClient';
import { renderFileIcon } from '../lib/fileIcons';
import { FilePreviewDock } from './FilePreviewDock';

export interface GitStatusVisual {
  code: ProjectChangeStatus;
  label: string;
  fileTextClass: string;
  folderTextClass: string;
  badgeClass: string;
  dotClass: string;
  priority: number;
}

const GIT_STATUS_VISUALS: Record<ProjectChangeStatus, GitStatusVisual> = {
  A: {
    code: 'A',
    label: 'Added',
    fileTextClass: 'text-emerald-600 dark:text-emerald-400',
    folderTextClass: 'text-emerald-600 dark:text-emerald-400',
    badgeClass: 'text-emerald-600 dark:text-emerald-400',
    dotClass: 'bg-emerald-500 dark:bg-emerald-400',
    priority: 2,
  },
  U: {
    code: 'U',
    label: 'Untracked',
    fileTextClass: 'text-emerald-600 dark:text-emerald-400',
    folderTextClass: 'text-emerald-600 dark:text-emerald-400',
    badgeClass: 'text-emerald-600 dark:text-emerald-400',
    dotClass: 'bg-emerald-500 dark:bg-emerald-400',
    priority: 1,
  },
  M: {
    code: 'M',
    label: 'Modified',
    fileTextClass: 'text-amber-600 dark:text-amber-400',
    folderTextClass: 'text-amber-600 dark:text-amber-400',
    badgeClass: 'text-amber-600 dark:text-amber-400',
    dotClass: 'bg-amber-500 dark:bg-amber-400',
    priority: 3,
  },
  D: {
    code: 'D',
    label: 'Deleted',
    fileTextClass: 'text-red-600 dark:text-red-400 line-through opacity-75',
    folderTextClass: 'text-red-600 dark:text-red-400',
    badgeClass: 'text-red-600 dark:text-red-400',
    dotClass: 'bg-red-500 dark:bg-red-400',
    priority: 4,
  },
  R: {
    code: 'R',
    label: 'Renamed',
    fileTextClass: 'text-sky-600 dark:text-sky-400',
    folderTextClass: 'text-sky-600 dark:text-sky-400',
    badgeClass: 'text-sky-600 dark:text-sky-400',
    dotClass: 'bg-sky-500 dark:bg-sky-400',
    priority: 2,
  },
};

function getGitStatusVisual(status: ProjectChangeStatus): GitStatusVisual {
  return GIT_STATUS_VISUALS[status] || GIT_STATUS_VISUALS.M;
}

function formatGitStatusTooltip(chg: ProjectChangeRecord, visual: GitStatusVisual): string {
  const parts = [`Git status: ${visual.label}`];
  if (chg.staged) parts.push('staged');
  if (typeof chg.added === 'number' && chg.added > 0) parts.push(`+${chg.added}`);
  if (typeof chg.removed === 'number' && chg.removed > 0) parts.push(`-${chg.removed}`);
  return parts.join(' · ');
}

interface Props {
  controller: ProjectWorkspaceFilesController;
  onSendToChat?: (payload: { prompt: string; title?: string }) => void;
  onOpenProjectModal?: () => void;
}

/** IDE-grade Project Explorer & Changes sidebar synced directly with Workspace file tabs. */
export const ProjectFilesTree: React.FC<Props> = ({
  controller,
  onSendToChat,
  onOpenProjectModal,
}) => {
  const [sidebarTab, setSidebarTab] = useState<'files' | 'search' | 'changes'>('files');
  const [filterQuery, setFilterQuery] = useState('');
  const [fsAction, setFsAction] = useState<{
    kind: 'new_file' | 'new_folder' | 'rename';
    basePath: string;
    value: string;
  } | null>(null);
  const [fsBusy, setFsBusy] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchCaseSensitive, setSearchCaseSensitive] = useState(false);
  const [searchMatches, setSearchMatches] = useState<ProjectSearchMatch[]>([]);
  const [searchTruncated, setSearchTruncated] = useState(false);
  const [searchingFiles, setSearchingFiles] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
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
  const [inlinePreviewExpanded, setInlinePreviewExpanded] = useState(true);
  const [copiedAllDiff, setCopiedAllDiff] = useState(false);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    path: string;
    name: string;
    isDir: boolean;
    hasChange: boolean;
  } | null>(null);

  const folderInputRef = useRef<HTMLInputElement>(null);
  const copyTimerRef = useRef<number | null>(null);
  const contextMenuRef = useRef<HTMLDivElement>(null);

  const {
    dirs,
    expanded,
    error,
    gatewayFilesUnsupported,
    loadingRoot,
    localFolderName,
    isLocalMode,
    hasGatewayRoot,
    displayTitle,
    refreshingChanges,
    gitMeta,
    gitBusy,
    gitNotice,
    clearGitNotice,
    runGitAction,
    loadGitBranches,
    loadGitLog,
    showGitCommit,
    generateCommitMessage,
    createFile,
    createFolder,
    renameEntry,
    deleteEntry,
    searchFiles,
    mergedChanges,
    changeByPath,
    totals,
    openFiles,
    activeWorkspaceTab,
    peekFilePath,
    handlePickLocalFolder,
    toggleDir,
    collapseAllDirs,
    refreshAll,
    openFile,
    closeAllFileTabs,
    buildCombinedPatch,
  } = controller;

  // Set non-standard webkitdirectory attribute cleanly on file input
  useEffect(() => {
    const el = folderInputRef.current;
    if (el) {
      el.setAttribute('webkitdirectory', '');
      el.setAttribute('directory', '');
    }
  }, []);

  // Global Find-in-Files shortcut (Cmd+Shift+F / Ctrl+Shift+F)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setSidebarTab('search');
        requestAnimationFrame(() => searchInputRef.current?.focus());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!contextMenu) return;

    const handleMouseDown = (ev: MouseEvent) => {
      if (contextMenuRef.current && !contextMenuRef.current.contains(ev.target as Node)) {
        setContextMenu(null);
      }
    };
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setContextMenu(null);
      }
    };
    const handleDismiss = () => setContextMenu(null);

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleDismiss);
    window.addEventListener('scroll', handleDismiss, true);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleDismiss);
      window.removeEventListener('scroll', handleDismiss, true);
    };
  }, [contextMenu]);

  const handleCopyText = (text: string, feedbackPath: string) => {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      void navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedPath(feedbackPath);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedPath((prev) => (prev === feedbackPath ? null : prev));
      copyTimerRef.current = null;
    }, 1600);
  };

  const openContextMenu = (
    ev: React.MouseEvent,
    item: { path: string; name: string; isDir: boolean; hasChange: boolean }
  ) => {
    ev.preventDefault();
    ev.stopPropagation();
    const menuWidth = 208;
    const menuHeight = item.isDir ? 104 : item.hasChange ? 204 : 172;
    const x = Math.max(8, Math.min(ev.clientX, window.innerWidth - menuWidth - 8));
    const y = Math.max(8, Math.min(ev.clientY, window.innerHeight - menuHeight - 8));
    setContextMenu({ x, y, ...item });
  };

  const handleRefreshAll = () => {
    if (isLocalMode) {
      folderInputRef.current?.click();
      return;
    }
    refreshAll();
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

  // Include deleted files from git status in loaded directories so they stay visible in the tree
  const effectiveDirs = useMemo<Record<string, ProjectFileEntry[]>>(() => {
    const deleted = mergedChanges.filter((c) => c.status === 'D');
    if (deleted.length === 0) return dirs;

    let nextDirs: Record<string, ProjectFileEntry[]> | null = null;
    for (const chg of deleted) {
      const normalized = chg.path.replace(/\\/g, '/').replace(/^\/+/, '');
      if (!normalized) continue;
      const slashIdx = normalized.lastIndexOf('/');
      const parentDir = slashIdx === -1 ? '' : normalized.slice(0, slashIdx);
      const name = slashIdx === -1 ? normalized : normalized.slice(slashIdx + 1);
      const baseList = (nextDirs || dirs)[parentDir];
      if (!baseList || baseList.some((entry) => entry.name === name)) continue;
      if (!nextDirs) nextDirs = { ...dirs };
      nextDirs[parentDir] = [...baseList, { name, dir: false }].sort((a, b) => {
        if (a.dir !== b.dir) return a.dir ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
    }
    return nextDirs || dirs;
  }, [dirs, mergedChanges]);

  // Propagate git status up to parent directories so collapsed folders show change context
  const folderStatusMap = useMemo(() => {
    const map = new Map<string, { status: ProjectChangeStatus; count: number }>();
    for (const chg of mergedChanges) {
      const parts = chg.path.replace(/\\/g, '/').split('/').filter(Boolean);
      const incomingVisual = getGitStatusVisual(chg.status);
      for (let i = 1; i < parts.length; i++) {
        const folderPath = parts.slice(0, i).join('/');
        const existing = map.get(folderPath);
        if (!existing) {
          map.set(folderPath, { status: chg.status, count: 1 });
        } else {
          const existingVisual = getGitStatusVisual(existing.status);
          map.set(folderPath, {
            status:
              incomingVisual.priority > existingVisual.priority
                ? chg.status
                : existing.status,
            count: existing.count + 1,
          });
        }
      }
    }
    return map;
  }, [mergedChanges]);

  const q = filterQuery.trim().toLowerCase();

  const searchResults = useMemo(() => {
    if (!q) {
      return {
        visiblePaths: null as Set<string> | null,
        autoExpandPaths: new Set<string>(),
        directMatches: new Set<string>(),
        matchedFilePaths: [] as string[],
      };
    }

    const visiblePaths = new Set<string>();
    const autoExpandPaths = new Set<string>();
    const directMatches = new Set<string>();
    const matchedFilePaths: string[] = [];
    const matchByPath = q.includes('/');

    const visit = (dirPath: string): boolean => {
      const entries = effectiveDirs[dirPath] || [];
      let anyMatchInSubtree = false;

      for (const entry of entries) {
        const childPath = dirPath ? `${dirPath}/${entry.name}` : entry.name;
        const target = matchByPath ? childPath.toLowerCase() : entry.name.toLowerCase();
        const isDirect = target.includes(q);
        const hasDescendantMatch = entry.dir ? visit(childPath) : false;

        if (isDirect) {
          directMatches.add(childPath);
          if (!entry.dir) matchedFilePaths.push(childPath);
        }

        if (isDirect || hasDescendantMatch) {
          visiblePaths.add(childPath);
          if (hasDescendantMatch) {
            autoExpandPaths.add(childPath);
          }
          anyMatchInSubtree = true;
        }
      }

      return anyMatchInSubtree;
    };

    visit('');

    return { visiblePaths, autoExpandPaths, directMatches, matchedFilePaths };
  }, [effectiveDirs, q]);

  const highlightTerm = useMemo(() => {
    if (!q) return '';
    return q.includes('/') ? q.split('/').filter(Boolean).pop() || '' : q;
  }, [q]);

  const renderHighlightedName = (name: string): React.ReactNode => {
    if (!highlightTerm) return name;
    const idx = name.toLowerCase().indexOf(highlightTerm);
    if (idx === -1) return name;
    const end = idx + highlightTerm.length;
    return (
      <>
        {name.slice(0, idx)}
        <mark className="bg-[var(--accent-soft)] text-[var(--text-primary)] rounded-[2px] px-[1px]">
          {name.slice(idx, end)}
        </mark>
        {name.slice(end)}
      </>
    );
  };

  const renderDir = (path: string, depth: number): React.ReactNode =>
    (effectiveDirs[path] || [])
      .filter((e) => {
        if (!searchResults.visiblePaths) return true;
        const child = path ? `${path}/${e.name}` : e.name;
        return searchResults.visiblePaths.has(child);
      })
      .map((e) => {
        const child = path ? `${path}/${e.name}` : e.name;
        const isOpen = expanded.has(child) || searchResults.autoExpandPaths.has(child);
        const isActiveTab = activeWorkspaceTab === child;
        const openTab = openFiles.find((f) => f.path === child);
        const isDirty = openTab && !openTab.isBinary ? openTab.draftContent !== openTab.diskContent : false;
        const chg = changeByPath.get(child);
        const fileStatusVisual = !e.dir && chg ? getGitStatusVisual(chg.status) : null;
        const folderStatus = e.dir ? folderStatusMap.get(child) : undefined;
        const folderStatusVisual = folderStatus ? getGitStatusVisual(folderStatus.status) : null;

        const isContextTarget = contextMenu?.path === child;
        const isCopied = copiedPath === child;

        return (
          <React.Fragment key={child}>
            <div
              style={{ paddingLeft: 6 + depth * 12 }}
              onContextMenu={(ev) =>
                openContextMenu(ev, {
                  path: child,
                  name: e.name,
                  isDir: e.dir,
                  hasChange: Boolean(chg),
                })
              }
              className={`group relative w-full flex items-center gap-1 pr-1.5 py-[3px] text-[11.5px] rounded-[var(--radius-sm)] transition-colors ${
                isActiveTab
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                  : isContextTarget
                  ? 'bg-[var(--bg-hover)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
              title={child}
            >
              <button
                type="button"
                onClick={() =>
                  e.dir
                    ? toggleDir(child)
                    : void openFile(child, {
                        preferDiff: chg?.status === 'D',
                        activateTab: true,
                      })
                }
                className="flex-1 min-w-0 flex items-center gap-1.5 py-[1px] text-left"
              >
                {e.dir ? (
                  isOpen ? (
                    <ChevronDown className="w-3 h-3 shrink-0 text-[var(--text-muted)]" />
                  ) : (
                    <ChevronRight className="w-3 h-3 shrink-0 text-[var(--text-muted)]" />
                  )
                ) : (
                  <span className="w-3 shrink-0" />
                )}
                {e.dir ? (
                  isOpen ? (
                    <FolderOpen
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: 'var(--icon-folder-open)' }}
                    />
                  ) : (
                    <Folder
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: 'var(--icon-folder)' }}
                    />
                  )
                ) : (
                  renderFileIcon(child, 'w-3.5 h-3.5 shrink-0')
                )}
                <span
                  className={`truncate flex-1 min-w-0 ${
                    fileStatusVisual
                      ? fileStatusVisual.fileTextClass
                      : folderStatusVisual
                      ? folderStatusVisual.folderTextClass
                      : ''
                  }`}
                >
                  {renderHighlightedName(e.name)}
                </span>
              </button>
              <div
                className={`absolute right-1 top-1/2 -translate-y-1/2 z-10 flex items-center gap-0.5 pl-2 pr-0.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)]/95 backdrop-blur-[2px] transition-opacity ${
                  isCopied || (peekFilePath === child && activeWorkspaceTab === 'chat')
                    ? 'opacity-100 pointer-events-auto'
                    : 'opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto'
                }`}
              >
                <button
                  type="button"
                  onClick={(ev) => {
                    ev.stopPropagation();
                    handleCopyText(child, child);
                  }}
                  title={isCopied ? 'Copied relative path!' : `Copy relative path (${child})`}
                  aria-label={`Copy relative path for ${e.name}`}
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
                {!e.dir && (
                  <button
                    type="button"
                    onClick={() => {
                      setInlinePreviewExpanded(true);
                      void openFile(child, { preferDiff: false, activateTab: false });
                    }}
                    title={`Quick peek ${e.name}`}
                    aria-label={`Quick peek ${e.name}`}
                    className="p-0.5 rounded hover:bg-[var(--bg-canvas)]/70 transition-colors shrink-0"
                    style={{ color: 'var(--icon-eye)' }}
                  >
                    <Eye className="w-3 h-3" />
                  </button>
                )}
              </div>
              {e.dir && folderStatus && folderStatusVisual && (
                <span
                  data-git-folder-status={folderStatus.status}
                  aria-label={`Folder contains ${folderStatus.count} ${
                    folderStatus.count === 1 ? 'change' : 'changes'
                  } (${folderStatusVisual.label})`}
                  title={`Contains ${folderStatus.count} ${
                    folderStatus.count === 1 ? 'change' : 'changes'
                  } (${folderStatusVisual.label})`}
                  className={`w-1.5 h-1.5 rounded-full shrink-0 mr-0.5 ${folderStatusVisual.dotClass}`}
                />
              )}
              {!e.dir && isDirty && (
                <span
                  title="Unsaved draft edits"
                  aria-label="Unsaved draft edits"
                  className="font-mono text-[10px] font-semibold shrink-0 text-amber-600 dark:text-amber-400"
                >
                  ●
                </span>
              )}
              {!e.dir && chg && fileStatusVisual && (
                <span
                  data-git-status={chg.status}
                  aria-label={`Git status: ${fileStatusVisual.label}`}
                  title={formatGitStatusTooltip(chg, fileStatusVisual)}
                  className={`font-mono text-[10px] font-semibold shrink-0 w-3 text-center ${fileStatusVisual.badgeClass}`}
                >
                  {fileStatusVisual.code}
                </span>
              )}
            </div>
            {e.dir && isOpen && renderDir(child, depth + 1)}
          </React.Fragment>
        );
      });

  const filteredChanges = useMemo(() => {
    if (!q) return mergedChanges;
    return mergedChanges.filter((c) => c.path.toLowerCase().includes(q));
  }, [mergedChanges, q]);

  const activePreviewFile = useMemo(
    () =>
      openFiles.find((f) => f.path === peekFilePath) ||
      openFiles[openFiles.length - 1] ||
      null,
    [openFiles, peekFilePath]
  );

  const hasLoadedTree = Boolean(dirs[''] && dirs[''].length > 0);

  return (
    <div className="w-full flex-1 min-w-0 min-h-0 flex flex-col">
      {/* Hidden browser folder picker input */}
      <input
        ref={folderInputRef}
        type="file"
        multiple
        onChange={handlePickLocalFolder}
        className="hidden"
      />

      {/* Header: Project folder & quick actions */}
      <div className="flex items-center justify-between gap-1.5 px-1 pb-2">
        <span
          className="text-[11px] font-medium text-[var(--text-primary)] truncate"
          title={localFolderName ? `Local folder: ${localFolderName}` : displayTitle}
        >
          {displayTitle}
        </span>
        <div className="flex items-center gap-0.5 shrink-0">
          {hasGatewayRoot && !isLocalMode && createFile && (
            <button
              type="button"
              onClick={() => {
                setSidebarTab('files');
                setFsAction({ kind: 'new_file', basePath: '', value: '' });
              }}
              title="New File"
              aria-label="New file"
              className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
            >
              <FilePlus className="w-3 h-3" />
            </button>
          )}
          {hasGatewayRoot && !isLocalMode && createFolder && (
            <button
              type="button"
              onClick={() => {
                setSidebarTab('files');
                setFsAction({ kind: 'new_folder', basePath: '', value: '' });
              }}
              title="New Folder"
              aria-label="New folder"
              className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
            >
              <FolderPlus className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() => folderInputRef.current?.click()}
            title="Open a local folder in browser"
            aria-label="Open local folder"
            className="p-1 rounded-[var(--radius-sm)] hover:bg-[var(--bg-hover)] transition-colors"
            style={{ color: 'var(--icon-folder)' }}
          >
            <FolderUp className="w-3 h-3" />
          </button>
          {sidebarTab === 'files' && expanded.size > 0 && (
            <button
              type="button"
              onClick={collapseAllDirs}
              title="Collapse all folders"
              aria-label="Collapse all folders"
              className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <Minimize2 className="w-3 h-3" />
            </button>
          )}
          {hasGatewayRoot && !isLocalMode && (
            <button
              type="button"
              onClick={handleRefreshAll}
              title="Refresh files & changes"
              aria-label="Refresh files and changes"
              className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <RefreshCw
                className={`w-3 h-3 ${loadingRoot || refreshingChanges ? 'animate-spin' : ''}`}
              />
            </button>
          )}
        </div>
      </div>

      {/* Segmented Switcher: Files | Search | Changes */}
      <div className="flex items-center gap-0.5 p-0.5 mb-2 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={() => setSidebarTab('files')}
          className={`flex-1 flex items-center justify-center gap-1 py-1 text-[11px] font-medium rounded-[calc(var(--radius-sm)-2px)] transition-colors whitespace-nowrap ${
            sidebarTab === 'files'
              ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Folder className="w-3 h-3" style={{ color: 'var(--icon-folder)' }} />
          <span>Files</span>
        </button>
        {hasGatewayRoot && !isLocalMode && searchFiles && (
          <button
            type="button"
            onClick={() => {
              setSidebarTab('search');
              requestAnimationFrame(() => searchInputRef.current?.focus());
            }}
            title="Global Find-in-Files (Cmd+Shift+F)"
            className={`flex-1 flex items-center justify-center gap-1 py-1 text-[11px] font-medium rounded-[calc(var(--radius-sm)-2px)] transition-colors whitespace-nowrap ${
              sidebarTab === 'search'
                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Search className="w-3 h-3 text-[var(--text-muted)]" />
            <span>Search</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setSidebarTab('changes')}
          className={`flex-1 flex items-center justify-center gap-1 py-1 text-[11px] font-medium rounded-[calc(var(--radius-sm)-2px)] transition-colors whitespace-nowrap ${
            sidebarTab === 'changes'
              ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <GitCompare className="w-3 h-3" style={{ color: 'var(--icon-changes)' }} />
          <span>Changes</span>
          {mergedChanges.length > 0 && (
            <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
              {mergedChanges.length}
            </span>
          )}
        </button>
      </div>

      {/* Inline New File / New Folder / Rename Input */}
      {fsAction && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const val = fsAction.value.trim();
            if (!val || fsBusy) return;
            setFsBusy(true);
            try {
              if (fsAction.kind === 'new_file' && createFile) {
                const target = fsAction.basePath ? `${fsAction.basePath}/${val}` : val;
                const ok = await createFile(target);
                if (ok) {
                  setFsAction(null);
                  void openFile(target, { preferDiff: false, activateTab: true });
                }
              } else if (fsAction.kind === 'new_folder' && createFolder) {
                const target = fsAction.basePath ? `${fsAction.basePath}/${val}` : val;
                const ok = await createFolder(target);
                if (ok) setFsAction(null);
              } else if (fsAction.kind === 'rename' && renameEntry) {
                const ok = await renameEntry(fsAction.basePath, val);
                if (ok) setFsAction(null);
              }
            } finally {
              setFsBusy(false);
            }
          }}
          className="shrink-0 mb-2 p-1.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--accent)]/60 space-y-1.5"
        >
          <div className="flex items-center justify-between text-[10px] font-mono text-[var(--text-muted)]">
            <span>
              {fsAction.kind === 'new_file'
                ? `New file${fsAction.basePath ? ` in ${fsAction.basePath}/` : ''}`
                : fsAction.kind === 'new_folder'
                ? `New folder${fsAction.basePath ? ` in ${fsAction.basePath}/` : ''}`
                : `Rename ${fsAction.basePath}`}
            </span>
            <button
              type="button"
              onClick={() => setFsAction(null)}
              className="hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
          <div className="flex items-center gap-1">
            <input
              type="text"
              autoFocus
              value={fsAction.value}
              onChange={(e) => setFsAction((prev) => (prev ? { ...prev, value: e.target.value } : null))}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setFsAction(null);
              }}
              placeholder={
                fsAction.kind === 'new_file'
                  ? 'e.g. src/utils/helper.ts'
                  : fsAction.kind === 'new_folder'
                  ? 'e.g. src/components'
                  : 'New relative path...'
              }
              className="flex-1 min-w-0 px-2 py-1 text-[11px] font-mono rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              disabled={fsBusy || !fsAction.value.trim()}
              className="px-2 py-1 text-[10.5px] font-medium rounded bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40 cursor-pointer shrink-0"
            >
              {fsBusy ? '…' : 'OK'}
            </button>
          </div>
        </form>
      )}

      {/* Quick-Find Search Bar */}
      {(hasLoadedTree || mergedChanges.length > 0 || Boolean(filterQuery)) && (
        <div className="relative mb-2">
          <Search
            className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: filterQuery ? 'var(--icon-search)' : 'var(--text-muted)' }}
          />
          <input
            type="search"
            role="searchbox"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && filterQuery) {
                e.preventDefault();
                setFilterQuery('');
              } else if (e.key === 'Enter' && q) {
                if (sidebarTab === 'files' && searchResults.matchedFilePaths.length > 0) {
                  e.preventDefault();
                  void openFile(searchResults.matchedFilePaths[0], {
                    preferDiff: false,
                    activateTab: true,
                  });
                } else if (sidebarTab === 'changes' && filteredChanges.length > 0) {
                  e.preventDefault();
                  void openFile(filteredChanges[0].path, {
                    preferDiff: true,
                    activateTab: true,
                  });
                }
              }
            }}
            aria-label={
              sidebarTab === 'files'
                ? 'Quick-find files and folders'
                : 'Quick-find changed files'
            }
            placeholder={
              sidebarTab === 'files' ? 'Quick-find files & folders...' : 'Quick-find changes...'
            }
            className={`w-full pl-7 py-1 text-[11px] rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--border-strong)] [&::-webkit-search-cancel-button]:hidden ${
              filterQuery ? 'pr-12' : 'pr-2.5'
            }`}
          />
          {filterQuery && (
            <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
              <span
                aria-live="polite"
                className="font-mono text-[10px] tabular-nums text-[var(--text-muted)] px-1"
                title={
                  sidebarTab === 'files'
                    ? `${searchResults.directMatches.size} matching items`
                    : `${filteredChanges.length} matching changes`
                }
              >
                {sidebarTab === 'files'
                  ? searchResults.directMatches.size
                  : filteredChanges.length}
              </span>
              <button
                type="button"
                onClick={() => setFilterQuery('')}
                aria-label="Clear quick-find"
                title="Clear quick-find (Esc)"
                className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Tab Body */}
      {sidebarTab === 'files' ? (
        <div className="flex-1 min-h-0 overflow-y-auto space-y-[1px]">
          {error && <p className="px-1.5 py-1 text-[11px] text-red-500 dark:text-red-400 m-0">{error}</p>}

          {!isLocalMode && (!hasGatewayRoot || gatewayFilesUnsupported) ? (
            <div className="px-2 py-5 text-center space-y-3">
              <div className="w-9 h-9 mx-auto rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-center justify-center">
                <FolderOpen className="w-4 h-4" style={{ color: 'var(--icon-folder-open)' }} />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-medium text-[var(--text-primary)] m-0">
                  {gatewayFilesUnsupported ? 'Gateway file API unavailable' : 'No folder open'}
                </p>
                <p className="text-[11px] text-[var(--text-muted)] m-0 leading-relaxed">
                  {gatewayFilesUnsupported
                    ? 'Connected gateway does not expose /projects/:id/files yet. Open a local folder in your browser to preview code, images, SVGs, and CSVs in workspace tabs.'
                    : 'Open a local folder or link a gateway project to browse files as Workspace tabs with full code, image, SVG, and CSV previews.'}
                </p>
              </div>
              <div className="flex flex-col gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => folderInputRef.current?.click()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity"
                >
                  <FolderUp className="w-3.5 h-3.5" />
                  <span>Open Local Folder</span>
                </button>
                {onOpenProjectModal && !hasGatewayRoot && (
                  <button
                    type="button"
                    onClick={onOpenProjectModal}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    <span>Link Gateway Project</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {!error && loadingRoot && !dirs[''] && (
                <div className="px-2 py-3 space-y-1.5">
                  <div className="h-3.5 w-3/4 rounded bg-[var(--bg-hover)] animate-pulse" />
                  <div className="h-3.5 w-1/2 rounded bg-[var(--bg-hover)] animate-pulse" />
                  <div className="h-3.5 w-2/3 rounded bg-[var(--bg-hover)] animate-pulse" />
                </div>
              )}
              {!error && dirs[''] && dirs[''].length === 0 && (
                <p className="px-1.5 text-[11px] text-[var(--text-muted)] m-0">Empty folder</p>
              )}
              {q && dirs[''] && dirs[''].length > 0 && searchResults.directMatches.size === 0 ? (
                <div className="px-2 py-5 text-center space-y-2">
                  <p className="text-xs font-medium text-[var(--text-secondary)] m-0">
                    No matching files or folders
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] m-0">
                    No items match &ldquo;{filterQuery.trim()}&rdquo;.
                  </p>
                  <button
                    type="button"
                    onClick={() => setFilterQuery('')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    <span>Clear quick-find</span>
                  </button>
                </div>
              ) : (
                renderDir('', 0)
              )}
            </>
          )}
        </div>
      ) : sidebarTab === 'search' ? (
        <div className="flex-1 min-h-0 flex flex-col">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!searchFiles || !searchQuery.trim()) return;
              setSearchingFiles(true);
              try {
                const res = await searchFiles(searchQuery.trim(), !searchCaseSensitive);
                setSearchMatches(res.matches);
                setSearchTruncated(res.truncated);
              } finally {
                setSearchingFiles(false);
              }
            }}
            className="shrink-0 mb-2 flex items-center gap-1"
          >
            <div className="relative flex-1 min-w-0">
              <Search className="w-3 h-3 text-[var(--text-muted)] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search across files..."
                className="w-full pl-6 pr-2 py-1 text-[11px] rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
              />
            </div>
            <button
              type="button"
              onClick={() => setSearchCaseSensitive((v) => !v)}
              title={searchCaseSensitive ? 'Case-sensitive ON' : 'Case-sensitive OFF'}
              className={`px-1.5 py-1 rounded-[var(--radius-sm)] text-[10.5px] font-mono border cursor-pointer shrink-0 ${
                searchCaseSensitive
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                  : 'bg-[var(--bg-canvas)] text-[var(--text-muted)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
              }`}
            >
              Aa
            </button>
            <button
              type="submit"
              disabled={searchingFiles || !searchQuery.trim()}
              className="px-2 py-1 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] text-[10.5px] font-medium disabled:opacity-40 cursor-pointer shrink-0"
            >
              {searchingFiles ? '…' : 'Find'}
            </button>
          </form>
          <div className="flex-1 min-h-0 overflow-y-auto space-y-1">
            {searchingFiles ? (
              <div className="py-6 text-center text-[11px] font-mono text-[var(--text-muted)]">
                Searching project…
              </div>
            ) : searchMatches.length === 0 ? (
              <div className="py-6 px-2 text-center text-[11px] text-[var(--text-muted)]">
                {searchQuery.trim()
                  ? 'Press Enter to search across all project files.'
                  : 'Global Find-in-Files (Cmd+Shift+F). Skips node_modules, .git, target, dist.'}
              </div>
            ) : (
              <>
                <div className="px-1 text-[10px] font-mono text-[var(--text-muted)]">
                  {searchMatches.length} match{searchMatches.length === 1 ? '' : 'es'}
                  {searchTruncated ? ' (truncated)' : ''}
                </div>
                {searchMatches.map((m, idx) => (
                  <button
                    key={`${m.path}:${m.line}:${idx}`}
                    type="button"
                    onClick={() => void openFile(m.path, { preferDiff: false, activateTab: true })}
                    title={`${m.path}:${m.line}`}
                    className="w-full text-left px-2 py-1.5 rounded-[var(--radius-sm)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-1.5 min-w-0">
                      <span className="text-[11px] font-medium text-[var(--text-primary)] truncate">
                        {m.path}
                      </span>
                      <span className="font-mono text-[9.5px] text-[var(--accent)] shrink-0">
                        :{m.line}
                      </span>
                    </div>
                    <div className="font-mono text-[10px] text-[var(--text-muted)] truncate mt-0.5">
                      {m.text}
                    </div>
                  </button>
                ))}
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col">
          {/* Git Branch & Sync Bar */}
          {hasGatewayRoot && !isLocalMode && gitMeta.isGit && (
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
                    <span className="truncate font-medium">
                      {gitMeta.branch || 'HEAD'}
                    </span>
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

          {/* Changed Files List */}
          <div className="flex-1 min-h-0 overflow-y-auto space-y-0.5">
            {filteredChanges.length === 0 ? (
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
                const isContextTarget = contextMenu?.path === chg.path;
                const isCopied = copiedPath === chg.path;
                const statusVisual = getGitStatusVisual(chg.status);
                return (
                  <div
                    key={chg.path}
                    onContextMenu={(ev) =>
                      openContextMenu(ev, {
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
                          <span className={`text-[11.5px] font-medium truncate ${statusVisual.fileTextClass}`}>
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
                          handleCopyText(chg.path, chg.path);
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

          {/* Collapsible Git Commit History */}
          {hasGatewayRoot && !isLocalMode && gitMeta.isGit && loadGitLog && (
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
        </div>
      )}

      {activePreviewFile && (
        <FilePreviewDock
          activePreviewFile={activePreviewFile}
          expanded={inlinePreviewExpanded}
          onExpandedChange={setInlinePreviewExpanded}
          onOpenEditor={() =>
            void openFile(activePreviewFile.path, { preferDiff: false, activateTab: true })
          }
        />
      )}

      {/* Open Tabs Quick Strip at Bottom of Explorer */}
      {openFiles.length > 0 && (
        <div className="shrink-0 mt-2 pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-[11px]">
          <button
            type="button"
            onClick={() => {
              const target =
                activePreviewFile?.path || openFiles[openFiles.length - 1]?.path;
              if (target) void openFile(target, { activateTab: true });
            }}
            className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] truncate text-left transition-colors"
          >
            Workspace · {openFiles.length} {openFiles.length === 1 ? 'tab' : 'tabs'} open
          </button>
          <button
            type="button"
            onClick={closeAllFileTabs}
            className="text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
          >
            Close all
          </button>
        </div>
      )}
      {/* Floating File/Folder Context Menu (smooth spring animation) */}
      {contextMenu && (
        <motion.div
          ref={contextMenuRef}
          key={`ctx-${contextMenu.path}-${contextMenu.x}-${contextMenu.y}`}
          role="menu"
          aria-label={`Actions for ${contextMenu.path}`}
          initial={{ opacity: 0, scale: 0.94, y: -4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 520, damping: 32, mass: 0.6 }}
          style={{ left: contextMenu.x, top: contextMenu.y, transformOrigin: 'top left' }}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          className="fixed z-50 w-52 py-1 rounded-[var(--radius-md)] bg-[var(--bg-surface)]/95 backdrop-blur-md border border-[var(--border-strong)] shadow-2xl text-[11.5px] text-[var(--text-primary)] select-none"
        >
          <div
            className="px-2.5 py-1 mb-0.5 border-b border-[var(--border-subtle)] text-[10px] font-mono text-[var(--text-muted)] truncate"
            title={contextMenu.path}
          >
            {contextMenu.path}
          </div>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              handleCopyText(contextMenu.path, contextMenu.path);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors"
          >
            <Copy className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
            <span className="truncate">Copy Relative Path</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              handleCopyText(contextMenu.name, contextMenu.path);
              setContextMenu(null);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors"
          >
            <FileText className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
            <span className="truncate">Copy Name</span>
          </button>
          {!contextMenu.isDir && (
            <>
              <div className="my-1 border-t border-[var(--border-subtle)]" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  void openFile(contextMenu.path, { preferDiff: false, activateTab: true });
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                <span className="truncate">Open in Workspace Tab</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setInlinePreviewExpanded(true);
                  void openFile(contextMenu.path, { preferDiff: false, activateTab: false });
                  setContextMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors"
              >
                <Eye className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--icon-eye)' }} />
                <span className="truncate">Quick Peek</span>
              </button>
              {contextMenu.hasChange && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    void openFile(contextMenu.path, { preferDiff: true, activateTab: true });
                    setContextMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <FileDiff className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                  <span className="truncate">Inspect Diff</span>
                </button>
              )}
            </>
          )}
          {hasGatewayRoot && !isLocalMode && (createFile || renameEntry || deleteEntry) && (
            <>
              <div className="my-1 border-t border-[var(--border-subtle)]" />
              {contextMenu.isDir && createFile && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSidebarTab('files');
                    setFsAction({ kind: 'new_file', basePath: contextMenu.path, value: '' });
                    setContextMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <FilePlus className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                  <span className="truncate">New File Here</span>
                </button>
              )}
              {contextMenu.isDir && createFolder && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setSidebarTab('files');
                    setFsAction({ kind: 'new_folder', basePath: contextMenu.path, value: '' });
                    setContextMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <FolderPlus className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                  <span className="truncate">New Folder Here</span>
                </button>
              )}
              {renameEntry && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setFsAction({
                      kind: 'rename',
                      basePath: contextMenu.path,
                      value: contextMenu.path,
                    });
                    setContextMenu(null);
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                  <span className="truncate">Rename / Move</span>
                </button>
              )}
              {deleteEntry && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const target = contextMenu.path;
                    const isDir = contextMenu.isDir;
                    setContextMenu(null);
                    if (window.confirm(`Delete "${target}"?`)) {
                      void deleteEntry(target, isDir);
                    }
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 text-left text-red-400 hover:bg-red-500/10 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Delete</span>
                </button>
              )}
            </>
          )}
        </motion.div>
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
                  onClick={() => handleCopyText(inspectCommit.patch, `commit:${inspectCommit.commit.hash}`)}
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
                <div className="py-8 text-center text-[var(--text-muted)]">Loading commit diff…</div>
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
