import React, { useMemo, useRef, useState } from 'react';
import {
  FileQuickLookData,
  ProjectWorkspaceFilesController,
} from '../../../hooks/files/useProjectWorkspaceFiles';
import { useProjectFilesTreeQuickLook } from '../../../hooks/files/useProjectFilesTreeQuickLook';
import { useProjectFilesTreeEffects } from '../../../hooks/files/useProjectFilesTreeEffects';
import { FilePreviewDock } from '../FilePreviewDock';
import { FileQuickLookPopover } from '../FileQuickLookPopover';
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
import { ProjectFilesTreeHeader } from './ProjectFilesTreeHeader';
import { ProjectFilesTreeTabSwitcher } from './ProjectFilesTreeTabSwitcher';
import { ProjectFilesTreeQuickFind } from './ProjectFilesTreeQuickFind';
import { markContextMenuHandled, useContextMenu } from '../../ui/ContextMenuProvider';
import { emitToast } from '../../ui/ToastProvider';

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

  const {
    clearQuickLookTimers,
    dismissQuickLook,
    cancelCloseQuickLook,
    scheduleCloseQuickLook,
    handleFileHoverStart,
  } = useProjectFilesTreeQuickLook({
    contextMenu,
    fsAction,
    readFilePreview,
    openFiles,
    quickLookOpenTimerRef,
    quickLookCloseTimerRef,
    quickLookReqIdRef,
    quickLookPathRef,
    setQuickLookPath,
    setQuickLookAnchor,
    setQuickLookData,
    setQuickLookLoading,
  });

  useProjectFilesTreeEffects({
    folderInputRef,
    searchInputRef,
    copyTimerRef,
    contextMenuRef,
    contextAnchorRef,
    sidebarTab,
    setSidebarTab,
    contextMenu,
    setContextMenu,
    fsAction,
    quickLookPath,
    clearQuickLookTimers,
    dismissQuickLook,
  });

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
      <ProjectFilesTreeHeader
        displayTitle={displayTitle}
        localFolderName={localFolderName}
        hasGatewayRoot={hasGatewayRoot}
        isLocalMode={isLocalMode}
        createFile={createFile}
        createFolder={createFolder}
        expanded={expanded}
        collapseAllDirs={collapseAllDirs}
        loadingRoot={loadingRoot}
        refreshingChanges={refreshingChanges}
        sidebarTab={sidebarTab}
        setSidebarTab={setSidebarTab}
        setFsAction={setFsAction}
        folderInputRef={folderInputRef}
        handleRefreshAll={handleRefreshAll}
        side={side}
        onSwapSidebars={onSwapSidebars}
      />

      {/* Segmented Switcher: Files | Search | Changes */}
      <ProjectFilesTreeTabSwitcher
        sidebarTab={sidebarTab}
        setSidebarTab={setSidebarTab}
        hasGatewayRoot={hasGatewayRoot}
        isLocalMode={isLocalMode}
        searchFiles={searchFiles}
        searchInputRef={searchInputRef}
        mergedChanges={mergedChanges}
      />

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
        <ProjectFilesTreeQuickFind
          filterQuery={filterQuery}
          setFilterQuery={setFilterQuery}
          q={q}
          sidebarTab={sidebarTab}
          searchResults={searchResults}
          filteredChanges={filteredChanges}
          openFile={openFile}
        />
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
