import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  Folder,
  FolderOpen,
  MoreHorizontal,
} from 'lucide-react';
import {
  ProjectChangeRecord,
  ProjectChangeStatus,
  ProjectFileEntry,
} from '../../../lib/gateway';
import {
  getFileExtensionAccent,
  renderFileIcon,
} from '../../../lib/files/fileIcons';
import {
  DND_ITEM_TYPES,
  TreeEntryDragItem,
  getParentDirPath,
  resolveTreeDropDestination,
} from '../../../lib/files/dndTypes';
import { beginNativeDrag, endNativeDrag, useEayDrop } from '../../../lib/files/nativeDrag';
import {
  formatGitStatusTooltip,
  getGitStatusVisual,
} from './gitStatusVisuals';

const AUTO_EXPAND_HOVER_MS = 520;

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

export const ExplorerTreeRow: React.FC<ExplorerTreeRowProps> = ({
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

  const [isDragging, setIsDragging] = useState(false);
  const { isOver: isOverCurrent, bind: rowDropBind } = useEayDrop({
    enabled: canDragDrop && Boolean(onMoveEntry),
    accept: (item) =>
      item.type === DND_ITEM_TYPES.TREE_ENTRY &&
      resolveTreeDropDestination(item.path, item.isDir, targetDirPath) !== null,
    onDrop: (item) => {
      if (item.type !== DND_ITEM_TYPES.TREE_ENTRY || !onMoveEntry) return;
      const dest = resolveTreeDropDestination(item.path, item.isDir, targetDirPath);
      if (!dest) return;
      if (entry.dir && !isOpen) onExpandDir?.(childPath);
      void onMoveEntry(item.path, dest);
    },
  });
  const canDropHere = isOverCurrent;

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
  };

  const isValidDropHighlight = isOverCurrent && canDropHere;

  return (
    <div
      ref={attachRef}
      draggable={canDragEntry}
      onDragStart={(ev) => {
        if (!canDragEntry) return;
        onDragStartEntry?.();
        const dragItem: TreeEntryDragItem = {
          type: DND_ITEM_TYPES.TREE_ENTRY,
          path: childPath,
          name: entry.name,
          isDir: entry.dir,
        };
        beginNativeDrag(dragItem, ev.dataTransfer);
        setIsDragging(true);
      }}
      onDragEnd={() => {
        setIsDragging(false);
        endNativeDrag();
      }}
      {...(canDragDrop ? rowDropBind : {})}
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
