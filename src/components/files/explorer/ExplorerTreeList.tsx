import React from 'react';
import {
  FolderOpen,
  FolderUp,
} from 'lucide-react';
import {
  ProjectChangeRecord,
  ProjectChangeStatus,
  ProjectFileEntry,
} from '../../../lib/gateway';
import {
  OpenEditorFile,
} from '../../../lib/files/fileIcons';
import {
  DND_ITEM_TYPES,
  resolveTreeDropDestination,
} from '../../../lib/files/dndTypes';
import { useEayDrop } from '../../../lib/files/nativeDrag';
import { CapabilityUnavailable } from '../../ui/CapabilityUnavailable';
import { useOptionalGateway } from '../../../hooks/gateway/useGatewayConnection';
import { gatewayHasCapability } from '../../../lib/gateway/capabilities';
import {
  TreeFilterResults,
} from './gitStatusVisuals';
import { ExplorerTreeRow } from './ExplorerTreeListRow';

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

  const { isOver: isOverRoot, bind: rootDropBind } = useEayDrop({
    enabled: canDragDrop && Boolean(onMoveEntry),
    accept: (item) =>
      item.type === DND_ITEM_TYPES.TREE_ENTRY &&
      resolveTreeDropDestination(item.path, item.isDir, '') !== null,
    onDrop: (item) => {
      if (item.type !== DND_ITEM_TYPES.TREE_ENTRY || !onMoveEntry) return;
      const dest = resolveTreeDropDestination(item.path, item.isDir, '');
      if (!dest) return;
      void onMoveEntry(item.path, dest);
    },
  });
  const canDropRoot = isOverRoot;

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
      {...(canDragDrop ? rootDropBind : {})}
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
  <ExplorerTreeListInner {...props} />
);
