import React, { useEffect, useRef } from 'react';
import { useDrag, useDrop } from 'react-dnd';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  Folder,
  FolderOpen,
  FolderUp,
  MoreHorizontal,
} from 'lucide-react';
import {
  ProjectChangeRecord,
  ProjectChangeStatus,
  ProjectFileEntry,
} from '../../lib/gateway';
import {
  OpenEditorFile,
  getFileExtensionAccent,
  renderFileIcon,
} from '../../lib/files/fileIcons';
import {
  DND_ITEM_TYPES,
  TreeEntryDragItem,
  getParentDirPath,
  resolveTreeDropDestination,
} from '../../lib/files/dndTypes';
import { SafeDndProvider } from '../ui/SafeDndProvider';
import { CapabilityUnavailable } from '../ui/CapabilityUnavailable';
import { useOptionalGateway } from '../../hooks/gateway/useGatewayConnection';
import { gatewayHasCapability } from '../../lib/gateway/capabilities';
import {
  TreeFilterResults,
  formatGitStatusTooltip,
  getGitStatusVisual,
} from './gitStatusVisuals';

const AUTO_EXPAND_HOVER_MS = 520;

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
  onExpandDir?: (path: string) => void;
  onMoveEntry?: (fromPath: string, toPath: string) => Promise<boolean>;
  onDragStartEntry?: () => void;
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

interface ExplorerTreeRowProps {
  entry: ProjectFileEntry;
  childPath: string;
  depth: number;
  isOpen: boolean;
  isActiveTab: boolean;
  isDirty: boolean;
  isContextTarget: boolean;
  isQuickLookTarget: boolean;
  isCopied: boolean;
  canDragDrop: boolean;
  chg?: ProjectChangeRecord;
  folderStatus?: { status: ProjectChangeStatus; count: number };
  peekFilePath: string | null;
  activeWorkspaceTab: 'chat' | string;
  onToggleDir: (path: string) => void;
  onExpandDir?: (path: string) => void;
  onMoveEntry?: (fromPath: string, toPath: string) => Promise<boolean>;
  onDragStartEntry?: () => void;
  onOpenFile: (path: string, options?: { preferDiff?: boolean; activateTab?: boolean }) => Promise<void>;
  onQuickPeek: (path: string) => void;
  onCopyText: (text: string, feedbackPath: string) => void;
  onOpenContextMenu: (
    ev: React.MouseEvent,
    item: { path: string; name: string; isDir: boolean; hasChange: boolean }
  ) => void;
  onFileHoverStart?: (path: string, rect: DOMRect) => void;
  onFileHoverEnd?: (path: string) => void;
  renderHighlightedName: (name: string) => React.ReactNode;
}

const ExplorerTreeRow: React.FC<ExplorerTreeRowProps> = ({
  entry,
  childPath,
  depth,
  isOpen,
  isActiveTab,
  isDirty,
  isContextTarget,
  isQuickLookTarget,
  isCopied,
  canDragDrop,
  chg,
  folderStatus,
  peekFilePath,
  activeWorkspaceTab,
  onToggleDir,
  onExpandDir,
  onMoveEntry,
  onDragStartEntry,
  onOpenFile,
  onQuickPeek,
  onCopyText,
  onOpenContextMenu,
  onFileHoverStart,
  onFileHoverEnd,
  renderHighlightedName,
}) => {
  const rowRef = useRef<HTMLDivElement | null>(null);
  const autoExpandTimerRef = useRef<number | null>(null);

  const fileStatusVisual = !entry.dir && chg ? getGitStatusVisual(chg.status) : null;
  const folderStatusVisual = folderStatus ? getGitStatusVisual(folderStatus.status) : null;
  const extAccent = !entry.dir ? getFileExtensionAccent(childPath) : null;

  const targetDirPath = entry.dir ? childPath : getParentDirPath(childPath);

  const canDragEntry = canDragDrop || !entry.dir;

  const [{ isDragging }, dragRef] = useDrag(
    () => ({
      type: DND_ITEM_TYPES.TREE_ENTRY,
      canDrag: () => canDragEntry,
      item: () => {
        onDragStartEntry?.();
        const dragItem: TreeEntryDragItem = {
          type: DND_ITEM_TYPES.TREE_ENTRY,
          path: childPath,
          name: entry.name,
          isDir: entry.dir,
        };
        return dragItem;
      },
      collect: (monitor) => ({
        isDragging: monitor.isDragging(),
      }),
    }),
    [canDragEntry, childPath, entry.name, entry.dir, onDragStartEntry]
  );

  const [{ isOverCurrent, canDropHere }, dropRef] = useDrop(
    () => ({
      accept: DND_ITEM_TYPES.TREE_ENTRY,
      canDrop: (item: TreeEntryDragItem) => {
        if (!canDragDrop || !onMoveEntry) return false;
        return resolveTreeDropDestination(item.path, item.isDir, targetDirPath) !== null;
      },
      drop: (item: TreeEntryDragItem, monitor) => {
        if (monitor.didDrop() || !onMoveEntry) return;
        const dest = resolveTreeDropDestination(item.path, item.isDir, targetDirPath);
        if (!dest) return;
        if (entry.dir && !isOpen) {
          onExpandDir?.(childPath);
        }
        void onMoveEntry(item.path, dest);
        return { movedTo: dest };
      },
      collect: (monitor) => ({
        isOverCurrent: monitor.isOver({ shallow: true }),
        canDropHere: monitor.canDrop(),
      }),
    }),
    [canDragDrop, onMoveEntry, targetDirPath, entry.dir, isOpen, onExpandDir, childPath]
  );

  // Auto-expand collapsed folder when user hovers a dragged file over it
  useEffect(() => {
    if (entry.dir && !isOpen && isOverCurrent && canDropHere && onExpandDir) {
      autoExpandTimerRef.current = window.setTimeout(() => {
        autoExpandTimerRef.current = null;
        onExpandDir(childPath);
      }, AUTO_EXPAND_HOVER_MS);
    }
    return () => {
      if (autoExpandTimerRef.current !== null) {
        window.clearTimeout(autoExpandTimerRef.current);
        autoExpandTimerRef.current = null;
      }
    };
  }, [entry.dir, isOpen, isOverCurrent, canDropHere, onExpandDir, childPath]);

  const attachRef = (node: HTMLDivElement | null) => {
    rowRef.current = node;
    if (canDragDrop) {
      dragRef(dropRef(node));
    } else if (canDragEntry) {
      dragRef(node);
    }
  };

  const isValidDropHighlight = isOverCurrent && canDropHere;

  return (
    <div
      ref={attachRef}
      data-tree-path={childPath}
      data-tree-dir={entry.dir ? 'true' : 'false'}
      data-ext-accent={extAccent?.tone}
      data-drop-active={isValidDropHighlight ? 'true' : undefined}
      style={{
        paddingLeft: 4 + depth * 12,
        // Browser-native virtualization for huge expanded trees (skip offscreen layout/paint).
        contentVisibility: 'auto',
        containIntrinsicSize: 'auto 22px',
      }}
      onMouseEnter={
        !entry.dir && onFileHoverStart
          ? (ev) => onFileHoverStart(childPath, ev.currentTarget.getBoundingClientRect())
          : undefined
      }
      onMouseLeave={!entry.dir && onFileHoverEnd ? () => onFileHoverEnd(childPath) : undefined}
      onContextMenu={(ev) =>
        onOpenContextMenu(ev, {
          path: childPath,
          name: entry.name,
          isDir: entry.dir,
          hasChange: Boolean(chg),
        })
      }
      className={`group relative w-full flex items-center gap-1 pr-1.5 py-[3px] text-[11.5px] rounded-[var(--radius-sm)] border-l-2 transition-colors ${
        isDragging ? 'opacity-40' : 'opacity-100'
      } ${
        isValidDropHighlight
          ? 'border-l-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] ring-1 ring-[var(--accent)]/60'
          : extAccent
          ? isActiveTab || isQuickLookTarget
            ? extAccent.activeBorderClass
            : extAccent.borderClass
          : 'border-l-transparent'
      } ${
        isValidDropHighlight
          ? ''
          : isActiveTab
          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
          : isContextTarget
          ? 'bg-[var(--bg-hover)] text-[var(--text-primary)]'
          : isQuickLookTarget
          ? 'bg-[var(--bg-hover)] text-[var(--text-primary)] ring-1 ring-[var(--border-strong)]'
          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
      }`}
      title={canDragDrop ? `${childPath} · Drag to move` : childPath}
    >
      <button
        type="button"
        onClick={() =>
          entry.dir
            ? onToggleDir(childPath)
            : void onOpenFile(childPath, {
                preferDiff: chg?.status === 'D',
                activateTab: true,
              })
        }
        className="flex-1 min-w-0 flex items-center gap-1.5 py-[1px] text-left cursor-pointer"
      >
        {entry.dir ? (
          isOpen ? (
            <ChevronDown className="w-3 h-3 shrink-0 text-[var(--text-muted)]" />
          ) : (
            <ChevronRight className="w-3 h-3 shrink-0 text-[var(--text-muted)]" />
          )
        ) : (
          <span className="w-3 shrink-0" />
        )}
        {entry.dir ? (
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
          <span
            className={`inline-flex items-center justify-center w-[18px] h-[18px] rounded-[4px] shrink-0 transition-colors ${
              extAccent?.iconTintClass ?? ''
            }`}
          >
            {renderFileIcon(childPath, 'w-3 h-3 shrink-0')}
          </span>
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
          {renderHighlightedName(entry.name)}
        </span>
      </button>
      <div
        className={`absolute right-1 top-1/2 -translate-y-1/2 z-10 flex items-center gap-0.5 pl-2 pr-0.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)]/95 backdrop-blur-[2px] transition-opacity ${
          isCopied || (peekFilePath === childPath && activeWorkspaceTab === 'chat')
            ? 'opacity-100 pointer-events-auto'
            : 'opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto'
        }`}
      >
        <button
          type="button"
          onClick={(ev) => {
            ev.stopPropagation();
            onCopyText(childPath, childPath);
          }}
          title={isCopied ? 'Copied relative path!' : `Copy relative path (${childPath})`}
          aria-label={`Copy relative path for ${entry.name}`}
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
        {!entry.dir && (
          <button
            type="button"
            onClick={() => onQuickPeek(childPath)}
            title={`Quick peek ${entry.name}`}
            aria-label={`Quick peek ${entry.name}`}
            className="p-0.5 rounded hover:bg-[var(--bg-canvas)]/70 transition-colors shrink-0 cursor-pointer"
            style={{ color: 'var(--icon-eye)' }}
          >
            <Eye className="w-3 h-3" />
          </button>
        )}
        <button
          type="button"
          onClick={(ev) => {
            ev.stopPropagation();
            onOpenContextMenu(ev, {
              path: childPath,
              name: entry.name,
              isDir: entry.dir,
              hasChange: Boolean(chg),
            });
          }}
          title={`More actions for ${entry.name}`}
          aria-label={`More actions for ${entry.name}`}
          className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-canvas)]/70 transition-colors shrink-0 cursor-pointer"
        >
          <MoreHorizontal className="w-3 h-3" />
        </button>
      </div>
      {entry.dir && folderStatus && folderStatusVisual && (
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
      {!entry.dir && isDirty && (
        <span
          title="Unsaved draft edits"
          aria-label="Unsaved draft edits"
          className="font-mono text-[10px] font-semibold shrink-0 text-amber-600 dark:text-amber-400"
        >
          ●
        </span>
      )}
      {!entry.dir && chg && fileStatusVisual && (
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
  );
};

const ExplorerTreeListInner: React.FC<ExplorerTreeListProps> = ({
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
  onExpandDir,
  onMoveEntry,
  onDragStartEntry,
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
  const health = useOptionalGateway()?.health;
  const filesCap = gatewayHasCapability(health, 'project_files');
  const filesCapabilityBlocked = filesCap === false;
  const canDragDrop = Boolean(hasGatewayRoot && !isLocalMode && onMoveEntry && !filesCapabilityBlocked);

  const [{ isOverRoot, canDropRoot }, rootDropRef] = useDrop(
    () => ({
      accept: DND_ITEM_TYPES.TREE_ENTRY,
      canDrop: (item: TreeEntryDragItem) => {
        if (!canDragDrop || !onMoveEntry) return false;
        return resolveTreeDropDestination(item.path, item.isDir, '') !== null;
      },
      drop: (item: TreeEntryDragItem, monitor) => {
        if (monitor.didDrop() || !onMoveEntry) return;
        const dest = resolveTreeDropDestination(item.path, item.isDir, '');
        if (!dest) return;
        void onMoveEntry(item.path, dest);
        return { movedTo: dest };
      },
      collect: (monitor) => ({
        isOverRoot: monitor.isOver({ shallow: true }),
        canDropRoot: monitor.canDrop(),
      }),
    }),
    [canDragDrop, onMoveEntry]
  );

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
        const folderStatus = e.dir ? folderStatusMap.get(child) : undefined;
        const isContextTarget = contextMenuPath === child;
        const isQuickLookTarget = !e.dir && quickLookPath === child;
        const isCopied = copiedPath === child;

        return (
          <React.Fragment key={child}>
            <ExplorerTreeRow
              entry={e}
              childPath={child}
              depth={depth}
              isOpen={isOpen}
              isActiveTab={isActiveTab}
              isDirty={isDirty}
              isContextTarget={isContextTarget}
              isQuickLookTarget={isQuickLookTarget}
              isCopied={isCopied}
              canDragDrop={canDragDrop}
              chg={chg}
              folderStatus={folderStatus}
              peekFilePath={peekFilePath}
              activeWorkspaceTab={activeWorkspaceTab}
              onToggleDir={onToggleDir}
              onExpandDir={onExpandDir}
              onMoveEntry={onMoveEntry}
              onDragStartEntry={onDragStartEntry}
              onOpenFile={onOpenFile}
              onQuickPeek={onQuickPeek}
              onCopyText={onCopyText}
              onOpenContextMenu={onOpenContextMenu}
              onFileHoverStart={onFileHoverStart}
              onFileHoverEnd={onFileHoverEnd}
              renderHighlightedName={renderHighlightedName}
            />
            {e.dir && isOpen && renderDir(child, depth + 1)}
          </React.Fragment>
        );
      });

  return (
    <div
      ref={(node) => {
        if (canDragDrop) rootDropRef(node);
      }}
      data-tree-root-drop={isOverRoot && canDropRoot ? 'true' : undefined}
      onScroll={onTreeScroll}
      onContextMenu={(ev) => {
        if (ev.target === ev.currentTarget && (hasGatewayRoot || isLocalMode)) {
          onOpenContextMenu(ev, {
            path: '',
            name: 'Project Root',
            isDir: true,
            hasChange: false,
          });
        }
      }}
      className={`flex-1 min-h-0 overflow-y-auto space-y-[1px] rounded-[var(--radius-sm)] transition-colors ${
        isOverRoot && canDropRoot
          ? 'bg-[var(--accent-soft)]/50 ring-1 ring-inset ring-[var(--accent)]/50'
          : ''
      }`}
    >
      {error && (
        <p className="px-1.5 py-1 text-[11px] text-red-500 dark:text-red-400 m-0">{error}</p>
      )}

      {!isLocalMode && (filesCapabilityBlocked || !hasGatewayRoot || gatewayFilesUnsupported) ? (
        filesCapabilityBlocked || gatewayFilesUnsupported ? (
          <CapabilityUnavailable
            title="Files unavailable on this gateway"
            detail="This eay-core build does not expose project files. Upgrade eay-core, or open a local folder to preview code."
            className="px-2 py-5"
          />
        ) : (
        <div className="px-2 py-5 text-center space-y-3">
          <div className="w-9 h-9 mx-auto rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-center justify-center">
            <FolderOpen className="w-4 h-4" style={{ color: 'var(--icon-folder-open)' }} />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-medium text-[var(--text-primary)] m-0">No folder open</p>
            <p className="text-[11px] text-[var(--text-muted)] m-0 leading-relaxed">
              Open a local folder or link a gateway project to browse files as Workspace tabs with full code, image, SVG, and CSV previews.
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
        )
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
          {isOverRoot && canDropRoot && (
            <div className="mx-1 mt-1 px-2 py-1 rounded-[var(--radius-sm)] border border-dashed border-[var(--accent)]/60 text-[10.5px] font-mono text-[var(--accent)] text-center">
              Drop to move to project root
            </div>
          )}
        </>
      )}
    </div>
  );
};

export const ExplorerTreeList: React.FC<ExplorerTreeListProps> = (props) => (
  <SafeDndProvider>
    <ExplorerTreeListInner {...props} />
  </SafeDndProvider>
);
