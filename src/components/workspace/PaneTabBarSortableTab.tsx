import React, { useRef, useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GitBranch, X } from 'lucide-react';
import { WorkspaceSession } from '../../types/gateway';
import { ProjectWorkspaceFilesController } from '../../hooks/files/useProjectWorkspaceFiles';
import { renderFileIcon } from '../../lib/files/fileIcons';
import { DND_ITEM_TYPES } from '../../lib/files/dndTypes';
import { dropEdge as edgeForX, useEayDrop } from '../../lib/files/nativeDrag';
import { WorkspaceTab } from '../../lib/workspace/layout/workspaceLayout';
import { WorkspaceDndActiveData, makePaneTabDndId } from '../../lib/workspace/layout/workspaceDnd';
import { NAME_PRIVACY_CLASS } from '../../lib/ui/privacy';
import { SESSION_MODE_META } from '../../lib/workspace/layout/paneTabBarSessionModeMeta';
import type { PaneTabBarProps } from './PaneTabBar';

interface SortablePaneTabProps {
  paneId: string;
  tab: WorkspaceTab;
  isSelected: boolean;
  isFocusedPane: boolean;
  canClose: boolean;
  compactTab?: boolean;
  session?: WorkspaceSession;
  isStreaming: boolean;
  workspaceFiles?: ProjectWorkspaceFilesController;
  activeDndItem?: WorkspaceDndActiveData | null;
  swapModifierActive?: boolean;
  onSelect: () => void;
  onClose: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  onDropTreeFileInPane: PaneTabBarProps['onDropTreeFileInPane'];
  onDropSidebarSessionInPane: PaneTabBarProps['onDropSidebarSessionInPane'];
}
export const SortablePaneTab: React.FC<SortablePaneTabProps> = ({
  paneId,
  tab,
  isSelected,
  isFocusedPane,
  canClose,
  compactTab = false,
  session,
  isStreaming,
  workspaceFiles,
  activeDndItem,
  swapModifierActive = false,
  onSelect,
  onClose,
  onContextMenu,
  onDropTreeFileInPane,
  onDropSidebarSessionInPane,
}) => {
  const tabRef = useRef<HTMLDivElement | null>(null);
  const [externalDropEdge, setExternalDropEdge] = useState<'before' | 'after' | null>(null);

  const file =
    tab.kind === 'file'
      ? workspaceFiles?.openFiles.find((f) => f.path === tab.filePath) || null
      : null;
  const fileName = tab.kind === 'file' ? tab.filePath.split('/').pop() || tab.filePath : '';
  const isDirty = file ? !file.isBinary && file.draftContent !== file.diskContent : false;
  const chg = tab.kind === 'file' ? workspaceFiles?.changeByPath.get(tab.filePath) : undefined;

  const modeMeta =
    session && session.mode
      ? SESSION_MODE_META[session.mode] || SESSION_MODE_META.general
      : SESSION_MODE_META.general;
  const ModeIcon = modeMeta.icon;
  const isBranch = Boolean(session?.parentSessionId);

  const dndId = makePaneTabDndId(paneId, tab.id);
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
    isOver: isDndKitOver,
  } = useSortable({
    id: dndId,
    data: {
      kind: 'pane-tab',
      paneId,
      tab,
    },
  });

  const { isOver: isOverExternal, bind: externalDropBind } = useEayDrop({
    accept: (item) => {
      if (item.type === DND_ITEM_TYPES.TREE_ENTRY) return !item.isDir;
      return item.type === DND_ITEM_TYPES.SIDEBAR_SESSION;
    },
    onDrop: (item, point) => {
      const edge = edgeForX(tabRef.current?.getBoundingClientRect(), point.x);
      setExternalDropEdge(null);
      if (item.type === DND_ITEM_TYPES.TREE_ENTRY && !item.isDir) {
        onDropTreeFileInPane(paneId, item.path, tab.id, edge);
        return;
      }
      if (item.type === DND_ITEM_TYPES.SIDEBAR_SESSION) {
        onDropSidebarSessionInPane(paneId, item.sessionId, tab.id, edge);
      }
    },
  });

  const attachRef = (node: HTMLDivElement | null) => {
    tabRef.current = node;
    setNodeRef(node);
  };

  const isCrossPaneTabHover =
    isDndKitOver &&
    activeDndItem?.kind === 'pane-tab' &&
    activeDndItem.paneId !== paneId;

  const activeEdge = isOverExternal
    ? externalDropEdge || 'before'
    : isCrossPaneTabHover && !swapModifierActive
    ? 'before'
    : null;

  const isCrossPaneSwapTarget = isCrossPaneTabHover && swapModifierActive;

  const label = tab.kind === 'session' ? session?.title || 'Chat' : fileName;
  const tooltip =
    tab.kind === 'session'
      ? `${label} · Drag to reorder, move, swap (Alt), or split`
      : `${tab.filePath} · Drag to reorder, move, or split`;

  const sortableStyle: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
  };

  return (
    <div
      ref={attachRef}
      style={sortableStyle}
      {...attributes}
      {...listeners}
      {...externalDropBind}
      onDragOver={(ev) => {
        externalDropBind.onDragOver(ev);
        setExternalDropEdge(edgeForX(tabRef.current?.getBoundingClientRect(), ev.clientX));
      }}
      role="tab"
      aria-selected={isSelected}
      data-pane-tab-id={tab.id}
      data-pane-tab-kind={tab.kind}
      data-drop-edge={activeEdge || undefined}
      data-swap-target={isCrossPaneSwapTarget ? 'true' : undefined}
      title={tooltip}
      onContextMenu={onContextMenu}
      onAuxClick={(e) => {
        if (e.button === 1 && canClose) {
          e.preventDefault();
          onClose();
        }
      }}
      className={`group relative h-7 ${
        compactTab ? 'pl-2 pr-1 max-w-[140px]' : 'pl-2.5 pr-1 max-w-[210px]'
      } rounded-[var(--radius-sm)] text-[11.5px] inline-flex items-center gap-1 transition-colors shrink-0 select-none cursor-grab active:cursor-grabbing touch-none ${
        isDragging ? 'opacity-35 z-10' : 'opacity-100'
      } ${
        isCrossPaneSwapTarget
          ? 'ring-1 ring-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
          : isSelected
          ? isFocusedPane
            ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] font-medium border border-[var(--border-subtle)] shadow-2xs'
            : 'bg-[var(--bg-canvas)]/75 text-[var(--text-secondary)] font-medium border border-[var(--border-subtle)]/70'
          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-transparent'
      }`}
    >
      {/* Focused active tab top indicator */}
      {isSelected && isFocusedPane && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-1.5 top-0 h-[1.5px] rounded-full bg-[var(--accent)]"
        />
      )}

      {/* Vertical drop insertion indicator */}
      {activeEdge === 'before' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -left-[3px] top-1 bottom-1 w-[2px] rounded-full bg-[var(--accent)] z-20"
        />
      )}
      {activeEdge === 'after' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-[3px] top-1 bottom-1 w-[2px] rounded-full bg-[var(--accent)] z-20"
        />
      )}

      <button
        type="button"
        onClick={onSelect}
        className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer"
      >
        {tab.kind === 'session' ? (
          isBranch ? (
            <GitBranch className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" />
          ) : (
            <ModeIcon className="w-3.5 h-3.5 shrink-0" style={{ color: modeMeta.color }} />
          )
        ) : (
          renderFileIcon(tab.filePath, 'w-3.5 h-3.5 shrink-0')
        )}
        <span className={`truncate ${tab.kind === 'session' ? NAME_PRIVACY_CLASS : ''}`}>
          {label}
        </span>

        {tab.kind === 'session' && isStreaming && (
          <span
            title="Streaming response"
            className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0"
          />
        )}

        {tab.kind === 'file' &&
          (isDirty ? (
            <span title="Unsaved changes" className="text-[10px] text-amber-500 shrink-0">
              ●
            </span>
          ) : chg ? (
            <span
              className={`font-mono text-[9.5px] font-semibold shrink-0 ${
                chg.status === 'A'
                  ? 'text-emerald-500'
                  : chg.status === 'D'
                  ? 'text-red-400'
                  : 'text-amber-500'
              }`}
            >
              {chg.status}
            </span>
          ) : null)}
      </button>

      {canClose && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          aria-label={`Close ${label}`}
          className={`p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-opacity cursor-pointer ${
            isSelected ? 'opacity-75 hover:opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
        >
          <X className="w-3 h-3" />
        </button>
      )}
    </div>
  );
};
