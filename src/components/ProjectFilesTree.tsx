import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  FileDiff,
  Folder,
  FolderOpen,
  FolderUp,
  GitCompare,
  Minimize2,
  RefreshCw,
  Search,
  SendHorizontal,
  X,
} from 'lucide-react';
import { ProjectWorkspaceFilesController } from '../hooks/useProjectWorkspaceFiles';
import { renderFileIcon } from '../lib/fileIcons';
import { FilePreviewDock } from './FilePreviewDock';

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
  const [sidebarTab, setSidebarTab] = useState<'files' | 'changes'>('files');
  const [filterQuery, setFilterQuery] = useState('');
  const [inlinePreviewExpanded, setInlinePreviewExpanded] = useState(true);
  const [copiedAllDiff, setCopiedAllDiff] = useState(false);

  const folderInputRef = useRef<HTMLInputElement>(null);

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

  const q = filterQuery.trim().toLowerCase();

  const matchesFilter = (entryPath: string, isDir: boolean): boolean => {
    if (!q) return true;
    if (entryPath.toLowerCase().includes(q)) return true;
    if (!isDir) return false;
    const children = dirs[entryPath];
    if (!children) return false;
    return children.some((c) => matchesFilter(`${entryPath}/${c.name}`, c.dir));
  };

  const renderDir = (path: string, depth: number): React.ReactNode =>
    (dirs[path] || [])
      .filter((e) => {
        const child = path ? `${path}/${e.name}` : e.name;
        return matchesFilter(child, e.dir);
      })
      .map((e) => {
        const child = path ? `${path}/${e.name}` : e.name;
        const isOpen = expanded.has(child);
        const isActiveTab = activeWorkspaceTab === child;
        const openTab = openFiles.find((f) => f.path === child);
        const isDirty = openTab && !openTab.isBinary ? openTab.draftContent !== openTab.diskContent : false;
        const chg = changeByPath.get(child);

        return (
          <React.Fragment key={child}>
            <div
              style={{ paddingLeft: 6 + depth * 12 }}
              className={`group w-full flex items-center gap-1 pr-1.5 py-[3px] text-[11.5px] rounded-[var(--radius-sm)] transition-colors ${
                isActiveTab
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
              title={child}
            >
              <button
                type="button"
                onClick={() =>
                  e.dir
                    ? toggleDir(child)
                    : void openFile(child, { preferDiff: false, activateTab: true })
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
                    chg?.status === 'D' ? 'line-through opacity-60' : ''
                  }`}
                >
                  {e.name}
                </span>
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
                  className={`p-0.5 rounded hover:bg-[var(--bg-canvas)]/70 transition-opacity shrink-0 ${
                    peekFilePath === child && activeWorkspaceTab === 'chat'
                      ? 'opacity-100'
                      : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
                  }`}
                  style={{ color: 'var(--icon-eye)' }}
                >
                  <Eye className="w-3 h-3" />
                </button>
              )}
              {!e.dir && (isDirty || chg) && (
                <span
                  className={`font-mono text-[10px] font-semibold shrink-0 pr-0.5 ${
                    isDirty
                      ? 'text-amber-600 dark:text-amber-400'
                      : chg?.status === 'A'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : chg?.status === 'D'
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {isDirty ? '●' : chg?.status}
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
    <div className="flex-1 min-h-0 flex flex-col">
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

      {/* Segmented Switcher: Files | Changes */}
      <div className="flex items-center gap-0.5 p-0.5 mb-2 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={() => setSidebarTab('files')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1 text-[11px] font-medium rounded-[calc(var(--radius-sm)-2px)] transition-colors whitespace-nowrap ${
            sidebarTab === 'files'
              ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Folder className="w-3 h-3" style={{ color: 'var(--icon-folder)' }} />
          <span>Files</span>
        </button>
        <button
          type="button"
          onClick={() => setSidebarTab('changes')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1 text-[11px] font-medium rounded-[calc(var(--radius-sm)-2px)] transition-colors whitespace-nowrap ${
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

      {/* Quick Filter Input */}
      {(hasLoadedTree || mergedChanges.length > 0) && (
        <div className="relative mb-2">
          <Search
            className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: filterQuery ? 'var(--icon-search)' : 'var(--text-muted)' }}
          />
          <input
            type="text"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder={sidebarTab === 'files' ? 'Filter files...' : 'Filter changes...'}
            className="w-full pl-7 pr-6 py-1 text-[11px] rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--border-strong)]"
          />
          {filterQuery && (
            <button
              type="button"
              onClick={() => setFilterQuery('')}
              aria-label="Clear filter"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="w-3 h-3" />
            </button>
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
              {renderDir('', 0)}
            </>
          )}
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col">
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
                return (
                  <button
                    key={chg.path}
                    type="button"
                    onClick={() => void openFile(chg.path, { preferDiff: true, activateTab: true })}
                    title={`Inspect diff for ${chg.path}`}
                    className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-[var(--radius-sm)] text-left transition-colors ${
                      isSelected
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {renderFileIcon(chg.path, 'w-3.5 h-3.5 shrink-0')}
                        <span className="text-[11.5px] font-medium truncate">{fileName}</span>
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
                        className={`font-semibold w-3 text-center ${
                          chg.status === 'A'
                            ? 'text-emerald-400'
                            : chg.status === 'D'
                            ? 'text-red-400'
                            : 'text-amber-400'
                        }`}
                      >
                        {chg.status}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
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
    </div>
  );
};
