import React from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  Folder,
  FolderOpen,
  FolderUp,
} from 'lucide-react';
import {
  ProjectChangeRecord,
  ProjectChangeStatus,
  ProjectFileEntry,
} from '../../lib/gateway';
import { OpenEditorFile, renderFileIcon } from '../../lib/files/fileIcons';
import {
  TreeFilterResults,
  formatGitStatusTooltip,
  getGitStatusVisual,
} from './gitStatusVisuals';

interface ExplorerTreeListProps {
  dirs: Record<string, ProjectFileEntry[]>;
  effectiveDirs: Record<string, ProjectFileEntry[]>;
  expanded: Set<string>;
  searchResults: TreeFilterResults;
  folderStatusMap: Map<string, { status: ProjectChangeStatus; count: number }>;
  changeByPath: Map<string, ProjectChangeRecord>;
  openFiles: OpenEditorFile[];
  activeWorkspaceTab: 'chat' | string;
  peekFilePath: string | null;
  quickLookPath?: string | null;
  contextMenuPath: string | null;
  copiedPath: string | null;
  error: string;
  loadingRoot: boolean;
  isLocalMode: boolean;
  hasGatewayRoot: boolean;
  gatewayFilesUnsupported: boolean;
  filterQuery: string;
  normalizedQuery: string;
  onClearFilter: () => void;
  onToggleDir: (path: string) => void;
  onOpenFile: (path: string, options?: { preferDiff?: boolean; activateTab?: boolean }) => Promise<void>;
  onQuickPeek: (path: string) => void;
  onCopyText: (text: string, feedbackPath: string) => void;
  onOpenContextMenu: (
    ev: React.MouseEvent,
    item: { path: string; name: string; isDir: boolean; hasChange: boolean }
  ) => void;
  onFileHoverStart?: (path: string, rect: DOMRect) => void;
  onFileHoverEnd?: (path: string) => void;
  onTreeScroll?: () => void;
  onPickLocalFolderClick: () => void;
  onOpenProjectModal?: () => void;
  renderHighlightedName: (name: string) => React.ReactNode;
}

export const ExplorerTreeList: React.FC<ExplorerTreeListProps> = ({
  dirs,
  effectiveDirs,
  expanded,
  searchResults,
  folderStatusMap,
  changeByPath,
  openFiles,
  activeWorkspaceTab,
  peekFilePath,
  quickLookPath = null,
  contextMenuPath,
  copiedPath,
  error,
  loadingRoot,
  isLocalMode,
  hasGatewayRoot,
  gatewayFilesUnsupported,
  filterQuery,
  normalizedQuery,
  onClearFilter,
  onToggleDir,
  onOpenFile,
  onQuickPeek,
  onCopyText,
  onOpenContextMenu,
  onFileHoverStart,
  onFileHoverEnd,
  onTreeScroll,
  onPickLocalFolderClick,
  onOpenProjectModal,
  renderHighlightedName,
}) => {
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
        const isDirty =
          openTab && !openTab.isBinary ? openTab.draftContent !== openTab.diskContent : false;
        const chg = changeByPath.get(child);
        const fileStatusVisual = !e.dir && chg ? getGitStatusVisual(chg.status) : null;
        const folderStatus = e.dir ? folderStatusMap.get(child) : undefined;
        const folderStatusVisual = folderStatus ? getGitStatusVisual(folderStatus.status) : null;

        const isContextTarget = contextMenuPath === child;
        const isQuickLookTarget = !e.dir && quickLookPath === child;
        const isCopied = copiedPath === child;

        return (
          <React.Fragment key={child}>
            <div
              style={{ paddingLeft: 6 + depth * 12 }}
              onMouseEnter={
                !e.dir && onFileHoverStart
                  ? (ev) => onFileHoverStart(child, ev.currentTarget.getBoundingClientRect())
                  : undefined
              }
              onMouseLeave={!e.dir && onFileHoverEnd ? () => onFileHoverEnd(child) : undefined}
              onContextMenu={(ev) =>
                onOpenContextMenu(ev, {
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
                  : isQuickLookTarget
                  ? 'bg-[var(--bg-hover)] text-[var(--text-primary)] ring-1 ring-[var(--border-strong)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
              title={child}
            >
              <button
                type="button"
                onClick={() =>
                  e.dir
                    ? onToggleDir(child)
                    : void onOpenFile(child, {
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
                    onCopyText(child, child);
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
                    onClick={() => onQuickPeek(child)}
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

  return (
    <div onScroll={onTreeScroll} className="flex-1 min-h-0 overflow-y-auto space-y-[1px]">
      {error && (
        <p className="px-1.5 py-1 text-[11px] text-red-500 dark:text-red-400 m-0">{error}</p>
      )}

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
              onClick={onPickLocalFolderClick}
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
          {normalizedQuery &&
          dirs[''] &&
          dirs[''].length > 0 &&
          searchResults.directMatches.size === 0 ? (
            <div className="px-2 py-5 text-center space-y-2">
              <p className="text-xs font-medium text-[var(--text-secondary)] m-0">
                No matching files or folders
              </p>
              <p className="text-[11px] text-[var(--text-muted)] m-0">
                No items match &ldquo;{filterQuery.trim()}&rdquo;.
              </p>
              <button
                type="button"
                onClick={onClearFilter}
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
  );
};
