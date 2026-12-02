import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  FilePlus,
  Folder,
  FolderPlus,
  FolderUp,
  GitCompare,
  Minimize2,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  FileQuickLookData,
  ProjectWorkspaceFilesController,
} from '../../hooks/files/useProjectWorkspaceFiles';
import { FilePreviewDock } from './FilePreviewDock';
import { FileQuickLookPopover } from './FileQuickLookPopover';
import {
  ExplorerContextMenuState,
  ExplorerFsActionState,
  GitStatusVisual,
  buildEffectiveDirsWithDeleted,
  buildFolderStatusMap,
  buildTreeFilterResults,
} from './gitStatusVisuals';
import { ExplorerTreeList } from './ExplorerTreeList';
import { ExplorerSearchTab } from './ExplorerSearchTab';
import { ExplorerChangesTab } from './ExplorerChangesTab';
import { ExplorerContextMenu, ExplorerFsActionForm } from './ExplorerContextMenu';
import { NAME_PRIVACY_CLASS } from '../../lib/ui/privacy';
import { markContextMenuHandled, useContextMenu } from '../ui/ContextMenuProvider';
import { emitToast } from '../ui/ToastProvider';

const QUICK_LOOK_OPEN_DELAY_MS = 480;
const QUICK_LOOK_SWITCH_DELAY_MS = 180;
const QUICK_LOOK_CLOSE_DELAY_MS = 160;

export type { GitStatusVisual };

interface Props {
  controller: ProjectWorkspaceFilesController;
  onSendToChat?: (payload: { prompt: string; title?: string }) => void;
  onOpenProjectModal?: () => void;
  side?: 'left' | 'right';
  onSwapSidebars?: () => void;
}

/** IDE-grade Project Explorer & Changes sidebar synced directly with Workspace file tabs. */
export const ProjectFilesTree: React.FC<Props> = ({
  controller,
  onSendToChat,
  onOpenProjectModal,
  side = 'right',
  onSwapSidebars,
}) => {
  const [sidebarTab, setSidebarTab] = useState<'files' | 'search' | 'changes'>('files');
  const [filterQuery, setFilterQuery] = useState('');
  const [fsAction, setFsAction] = useState<ExplorerFsActionState | null>(null);
  const [fsBusy, setFsBusy] = useState(false);
  const [inlinePreviewExpanded, setInlinePreviewExpanded] = useState(true);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ExplorerContextMenuState | null>(null);

  // Quick-Look floating hover preview state (ephemeral, never opens a workspace tab)
  const [quickLookPath, setQuickLookPath] = useState<string | null>(null);
  const [quickLookAnchor, setQuickLookAnchor] = useState<{
    top: number;
    left: number;
    right: number;
    height: number;
  } | null>(null);
  const [quickLookData, setQuickLookData] = useState<FileQuickLookData | null>(null);
  const [quickLookLoading, setQuickLookLoading] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const copyTimerRef = useRef<number | null>(null);
  const contextMenuRef = useRef<HTMLDivElement>(null);
  const contextAnchorRef = useRef<Node | null>(null);
  const { closeContextMenu: closeGlobalContextMenu } = useContextMenu();
  const quickLookOpenTimerRef = useRef<number | null>(null);
  const quickLookCloseTimerRef = useRef<number | null>(null);
  const quickLookReqIdRef = useRef(0);
  const quickLookPathRef = useRef<string | null>(null);
  quickLookPathRef.current = quickLookPath;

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
    createFile,
    createFolder,
    renameEntry,
    deleteEntry,
    searchFiles,
    mergedChanges,
    changeByPath,
    openFiles,
    activeWorkspaceTab,
    splitFilePath,
    peekFilePath,
    handlePickLocalFolder,
    toggleDir,
    expandDir,
    collapseAllDirs,
    refreshAll,
    openFile,
    openFileInSplit,
    dismissPeek,
    readFilePreview,
  } = controller;

  const clearQuickLookTimers = useCallback(() => {
    if (quickLookOpenTimerRef.current !== null) {
      window.clearTimeout(quickLookOpenTimerRef.current);
      quickLookOpenTimerRef.current = null;
    }
    if (quickLookCloseTimerRef.current !== null) {
      window.clearTimeout(quickLookCloseTimerRef.current);
      quickLookCloseTimerRef.current = null;
    }
  }, []);

  const dismissQuickLook = useCallback(() => {
    clearQuickLookTimers();
    quickLookReqIdRef.current += 1;
    quickLookPathRef.current = null;
    setQuickLookPath(null);
    setQuickLookAnchor(null);
    setQuickLookData(null);
    setQuickLookLoading(false);
  }, [clearQuickLookTimers]);

  const cancelCloseQuickLook = useCallback(() => {
    if (quickLookCloseTimerRef.current !== null) {
      window.clearTimeout(quickLookCloseTimerRef.current);
      quickLookCloseTimerRef.current = null;
    }
  }, []);

  const scheduleCloseQuickLook = useCallback(() => {
    if (quickLookOpenTimerRef.current !== null) {
      window.clearTimeout(quickLookOpenTimerRef.current);
      quickLookOpenTimerRef.current = null;
    }
    if (!quickLookPathRef.current) return;
    cancelCloseQuickLook();
    quickLookCloseTimerRef.current = window.setTimeout(() => {
      quickLookCloseTimerRef.current = null;
      dismissQuickLook();
    }, QUICK_LOOK_CLOSE_DELAY_MS);
  }, [cancelCloseQuickLook, dismissQuickLook]);

  const handleFileHoverStart = useCallback(
    (path: string, rect: DOMRect) => {
      if (contextMenu || fsAction) return;
      cancelCloseQuickLook();
      if (quickLookOpenTimerRef.current !== null) {
        window.clearTimeout(quickLookOpenTimerRef.current);
        quickLookOpenTimerRef.current = null;
      }

      const snapshot = {
        top: rect.top,
        left: rect.left,
        right: rect.right,
        height: rect.height,
      };

      if (quickLookPathRef.current === path) {
        setQuickLookAnchor(snapshot);
        return;
      }

      const delay = quickLookPathRef.current
        ? QUICK_LOOK_SWITCH_DELAY_MS
        : QUICK_LOOK_OPEN_DELAY_MS;

      quickLookOpenTimerRef.current = window.setTimeout(() => {
        quickLookOpenTimerRef.current = null;
        quickLookPathRef.current = path;
        setQuickLookPath(path);
        setQuickLookAnchor(snapshot);

        const reqId = ++quickLookReqIdRef.current;

        if (readFilePreview) {
          setQuickLookLoading(true);
          void readFilePreview(path)
            .then((result) => {
              if (quickLookReqIdRef.current !== reqId) return;
              setQuickLookData(result);
              setQuickLookLoading(false);
            })
            .catch((err) => {
              if (quickLookReqIdRef.current !== reqId) return;
              setQuickLookData({
                path,
                content: '',
                isBinary: false,
                error: err instanceof Error ? err.message : 'Unable to preview file',
              });
              setQuickLookLoading(false);
            });
          return;
        }

        const existing = openFiles.find((f) => f.path === path);
        if (existing) {
          setQuickLookData({
            path,
            content: existing.draftContent,
            dataUrl: existing.dataUrl,
            mimeType: existing.mimeType,
            isBinary: Boolean(existing.isBinary),
            size: existing.size,
            error: existing.error,
          });
        } else {
          setQuickLookData(null);
        }
        setQuickLookLoading(false);
      }, delay);
    },
    [contextMenu, fsAction, cancelCloseQuickLook, readFilePreview, openFiles]
  );

  useEffect(() => {
    const el = folderInputRef.current;
    if (el) {
      el.setAttribute('webkitdirectory', '');
      el.setAttribute('directory', '');
    }
  }, []);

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
      clearQuickLookTimers();
    };
  }, [clearQuickLookTimers]);

  useEffect(() => {
    if (sidebarTab !== 'files' || contextMenu || fsAction) {
      dismissQuickLook();
    }
  }, [sidebarTab, contextMenu, fsAction, dismissQuickLook]);

  useEffect(() => {
    if (!quickLookPath) return;
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        dismissQuickLook();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', dismissQuickLook);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', dismissQuickLook);
    };
  }, [quickLookPath, dismissQuickLook]);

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
    const handleResize = () => setContextMenu(null);
    const handleScroll = (ev: Event) => {
      const scrollTarget = ev.target;
      if (contextMenuRef.current && scrollTarget instanceof Node && contextMenuRef.current.contains(scrollTarget)) {
        return;
      }
      if (
        scrollTarget instanceof Node &&
        contextAnchorRef.current &&
        scrollTarget.contains(contextAnchorRef.current)
      ) {
        setContextMenu(null);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleScroll, true);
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
    markContextMenuHandled(ev);
    closeGlobalContextMenu();
    dismissQuickLook();
    contextAnchorRef.current = ev.currentTarget as Node;
    const menuWidth = 224;
    const menuHeight = 220;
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

  const handleSubmitFsAction = async () => {
    if (!fsAction || fsBusy) return;
    if (fsAction.kind === 'delete') {
      if (!deleteEntry || !fsAction.basePath) return;
      setFsBusy(true);
      try {
        const ok = await deleteEntry(fsAction.basePath, Boolean(fsAction.isDir));
        if (ok) {
          emitToast(
            `Deleted ${fsAction.isDir ? 'folder' : 'file'} ${fsAction.basePath}`,
            'success'
          );
          setFsAction(null);
        } else {
          emitToast(`Failed to delete ${fsAction.basePath}`, 'error');
        }
      } finally {
        setFsBusy(false);
      }
      return;
    }

    const val = fsAction.value.trim();
    if (!val) return;
    setFsBusy(true);
    try {
      if (fsAction.kind === 'new_file' && createFile) {
        const target = fsAction.basePath ? `${fsAction.basePath}/${val.replace(/^\/+/, '')}` : val;
        const ok = await createFile(target);
        if (ok) {
          if (fsAction.basePath) expandDir?.(fsAction.basePath);
          setFsAction(null);
          emitToast(`Created file ${target}`, 'success');
          void openFile(target, { preferDiff: false, activateTab: true });
        } else {
          emitToast(`Failed to create ${target}`, 'error');
        }
      } else if (fsAction.kind === 'new_folder' && createFolder) {
        const target = fsAction.basePath ? `${fsAction.basePath}/${val.replace(/^\/+/, '')}` : val;
        const ok = await createFolder(target);
        if (ok) {
          if (fsAction.basePath) expandDir?.(fsAction.basePath);
          expandDir?.(target);
          setFsAction(null);
          emitToast(`Created folder ${target}`, 'success');
        } else {
          emitToast(`Failed to create folder ${target}`, 'error');
        }
      } else if (fsAction.kind === 'rename' && renameEntry) {
        if (val === fsAction.basePath) {
          setFsAction(null);
          return;
        }
        const ok = await renameEntry(fsAction.basePath, val);
        if (ok) {
          setFsAction(null);
          emitToast(`Renamed to ${val}`, 'success');
        } else {
          emitToast(`Failed to rename ${fsAction.basePath}`, 'error');
        }
      }
    } finally {
      setFsBusy(false);
    }
  };

  const effectiveDirs = useMemo(
    () => buildEffectiveDirsWithDeleted(dirs, mergedChanges),
    [dirs, mergedChanges]
  );

  const folderStatusMap = useMemo(
    () => buildFolderStatusMap(mergedChanges),
    [mergedChanges]
  );

  const q = filterQuery.trim().toLowerCase();

  const searchResults = useMemo(
    () => buildTreeFilterResults(effectiveDirs, q),
    [effectiveDirs, q]
  );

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

  const filteredChanges = useMemo(() => {
    if (!q) return mergedChanges;
    return mergedChanges.filter((c) => c.path.toLowerCase().includes(q));
  }, [mergedChanges, q]);

  const activePreviewFile = useMemo(() => {
    if (!peekFilePath) return null;
    if (peekFilePath === activeWorkspaceTab || peekFilePath === splitFilePath) return null;
    return openFiles.find((f) => f.path === peekFilePath) || null;
  }, [openFiles, peekFilePath, activeWorkspaceTab, splitFilePath]);

  const quickLookDirty = useMemo(() => {
    if (!quickLookPath) return false;
    const openTab = openFiles.find((f) => f.path === quickLookPath);
    return Boolean(openTab && !openTab.isBinary && openTab.draftContent !== openTab.diskContent);
  }, [openFiles, quickLookPath]);

  const quickLookChangeRecord = quickLookPath ? changeByPath.get(quickLookPath) : undefined;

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
          className={`text-[11px] font-medium text-[var(--text-primary)] truncate ${NAME_PRIVACY_CLASS}`}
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
          {onSwapSidebars && (
            <button
              type="button"
              onClick={onSwapSidebars}
              title={
                side === 'left'
                  ? 'Swap sidebars (move files to right & main sidebar to left)'
                  : 'Swap sidebars (move files to left & main sidebar to right)'
              }
              aria-label={
                side === 'left'
                  ? 'Move files sidebar to right'
                  : 'Move files sidebar to left'
              }
              className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
            >
              <ArrowLeftRight className="w-3 h-3" />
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
        <ExplorerFsActionForm
          fsAction={fsAction}
          fsBusy={fsBusy}
          onChangeValue={(value) => setFsAction((prev) => (prev ? { ...prev, value } : null))}
          onClose={() => setFsAction(null)}
          onSubmit={handleSubmitFsAction}
        />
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
        <ExplorerTreeList
          dirs={dirs}
          effectiveDirs={effectiveDirs}
          expanded={expanded}
          searchResults={searchResults}
          folderStatusMap={folderStatusMap}
          changeByPath={changeByPath}
          openFiles={openFiles}
          activeWorkspaceTab={activeWorkspaceTab}
          peekFilePath={peekFilePath}
          quickLookPath={quickLookPath}
          contextMenuPath={contextMenu?.path ?? null}
          copiedPath={copiedPath}
          error={error}
          loadingRoot={loadingRoot}
          isLocalMode={isLocalMode}
          hasGatewayRoot={hasGatewayRoot}
          gatewayFilesUnsupported={gatewayFilesUnsupported}
          filterQuery={filterQuery}
          normalizedQuery={q}
          onClearFilter={() => setFilterQuery('')}
          onToggleDir={(path) => {
            dismissQuickLook();
            toggleDir(path);
          }}
          onExpandDir={expandDir}
          onMoveEntry={
            renameEntry
              ? async (fromPath, toPath) => {
                  dismissQuickLook();
                  return renameEntry(fromPath, toPath);
                }
              : undefined
          }
          onDragStartEntry={dismissQuickLook}
          onOpenFile={async (path, options) => {
            dismissQuickLook();
            await openFile(path, options);
          }}
          onQuickPeek={(path) => {
            dismissQuickLook();
            setInlinePreviewExpanded(true);
            void openFile(path, { preferDiff: false, activateTab: false });
          }}
          onCopyText={handleCopyText}
          onOpenContextMenu={openContextMenu}
          onFileHoverStart={handleFileHoverStart}
          onFileHoverEnd={scheduleCloseQuickLook}
          onTreeScroll={dismissQuickLook}
          onPickLocalFolderClick={() => folderInputRef.current?.click()}
          onOpenProjectModal={onOpenProjectModal}
          renderHighlightedName={renderHighlightedName}
        />
      ) : sidebarTab === 'search' ? (
        <ExplorerSearchTab
          searchInputRef={searchInputRef}
          searchFiles={searchFiles}
          onOpenFile={openFile}
        />
      ) : (
        <ExplorerChangesTab
          controller={controller}
          filteredChanges={filteredChanges}
          contextMenuPath={contextMenu?.path ?? null}
          copiedPath={copiedPath}
          onCopyText={handleCopyText}
          onOpenContextMenu={openContextMenu}
          renderHighlightedName={renderHighlightedName}
          onSendToChat={onSendToChat}
        />
      )}

      {activePreviewFile && (
        <FilePreviewDock
          activePreviewFile={activePreviewFile}
          expanded={inlinePreviewExpanded}
          onExpandedChange={setInlinePreviewExpanded}
          onOpenEditor={() =>
            void openFile(activePreviewFile.path, { preferDiff: false, activateTab: true })
          }
          onClose={dismissPeek}
        />
      )}

      {contextMenu && (
        <ExplorerContextMenu
          contextMenu={contextMenu}
          menuRef={contextMenuRef}
          canMutateFs={Boolean(
            hasGatewayRoot && !isLocalMode && (createFile || renameEntry || deleteEntry)
          )}
          canCreateFile={Boolean(createFile)}
          canCreateFolder={Boolean(createFolder)}
          canRename={Boolean(renameEntry)}
          canDelete={Boolean(deleteEntry)}
          onCopyText={handleCopyText}
          onOpenFile={openFile}
          onOpenInSplit={
            openFileInSplit ? (path) => void openFileInSplit(path) : undefined
          }
          onQuickPeek={(path) => {
            setInlinePreviewExpanded(true);
            void openFile(path, { preferDiff: false, activateTab: false });
          }}
          onToggleDir={toggleDir}
          onSendToChat={
            onSendToChat
              ? (path, isDir) =>
                  onSendToChat({
                    prompt: isDir ? `@${path}/ ` : `@${path} `,
                    title: path,
                  })
              : undefined
          }
          onRefresh={handleRefreshAll}
          onStartFsAction={(action) => {
            if (action.kind === 'new_file' || action.kind === 'new_folder') {
              setSidebarTab('files');
            }
            setFsAction(action);
          }}
          onDelete={(target, isDir) => {
            setFsAction({
              kind: 'delete',
              basePath: target,
              value: target,
              isDir,
            });
          }}
          onClose={() => setContextMenu(null)}
        />
      )}

      <FileQuickLookPopover
        path={quickLookPath}
        anchorRect={quickLookAnchor}
        data={quickLookData}
        loading={quickLookLoading}
        isDirty={quickLookDirty}
        changeRecord={quickLookChangeRecord}
        onMouseEnter={cancelCloseQuickLook}
        onMouseLeave={scheduleCloseQuickLook}
        onOpenFile={(path) => void openFile(path, { preferDiff: false, activateTab: true })}
        onOpenInSplit={openFileInSplit ? (path) => void openFileInSplit(path) : undefined}
        onDismiss={dismissQuickLook}
      />
    </div>
  );
};
