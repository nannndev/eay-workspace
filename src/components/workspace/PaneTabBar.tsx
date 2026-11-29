import React, { useRef, useState } from 'react';
import { useDrop } from 'react-dnd';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import {
  SortableContext,
  horizontalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ArrowLeftRight,
  ChevronDown,
  Code2,
  Columns2,
  Compass,
  Copy,
  GitBranch,
  GripVertical,
  LayoutGrid,
  LayoutPanelLeft,
  MessageSquare,
  Minimize2,
  MoreHorizontal,
  PenLine,
  Plus,
  Rows2,
  X,
} from 'lucide-react';
import { WorkspaceMode, WorkspaceSession } from '../../types/gateway';
import { ProjectWorkspaceFilesController } from '../../hooks/files/useProjectWorkspaceFiles';
import { renderFileIcon } from '../../lib/files/fileIcons';
import {
  DND_ITEM_TYPES,
  SidebarSessionDragItem,
  TreeEntryDragItem,
} from '../../lib/files/dndTypes';
import { WorkspaceLeafPane, WorkspaceTab } from '../../lib/workspace/workspaceLayout';
import {
  WorkspaceDndActiveData,
  makePaneHandleDndId,
  makePaneTabBarDndId,
  makePaneTabDndId,
} from '../../lib/workspace/workspaceDnd';
import { NAME_PRIVACY_CLASS } from '../../lib/ui/privacy';
import { useContainerWidth } from '../../hooks/ui/useContainerWidth';
import { AnchoredPopover } from '../ui/AnchoredPopover';
import { useContextMenu } from '../ui/ContextMenuProvider';

export const SESSION_MODE_META: Record<
  WorkspaceMode,
  { icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>; color: string }
> = {
  vibe: { icon: Code2, color: 'var(--icon-code)' },
  research: { icon: Compass, color: 'var(--icon-research)' },
  writing: { icon: PenLine, color: 'var(--icon-writing)' },
  general: { icon: MessageSquare, color: 'var(--icon-chat)' },
};

type ExternalPaneTabDropItem = TreeEntryDragItem | SidebarSessionDragItem;

export interface PaneTabBarProps {
  pane: WorkspaceLeafPane;
  isFocused: boolean;
  totalPanes: number;
  sessionsById: Map<string, WorkspaceSession>;
  projectSessions: WorkspaceSession[];
  isSessionStreaming: (sessionId: string) => boolean;
  workspaceFiles?: ProjectWorkspaceFilesController;
  activeDndItem?: WorkspaceDndActiveData | null;
  swapModifierActive?: boolean;
  onSelectTab: (paneId: string, tabId: string) => void;
  onCloseTab: (paneId: string, tabId: string) => void;
  onDropTreeFileInPane: (
    paneId: string,
    filePath: string,
    targetTabId?: string,
    edge?: 'before' | 'after'
  ) => void;
  onDropSidebarSessionInPane: (
    paneId: string,
    sessionId: string,
    targetTabId?: string,
    edge?: 'before' | 'after'
  ) => void;
  onNewChatInPane?: (paneId: string) => void;
  onOpenExistingSessionInPane: (paneId: string, sessionId: string) => void;
  onOpenFileInPane?: (paneId: string, filePath: string) => void;
  onSplitPaneRight: (paneId: string) => void;
  onSplitPaneDown: (paneId: string) => void;
  onSwapPaneWithNext?: (paneId: string) => void;
  onClosePane: (paneId: string) => void;
  onEqualizePanes?: () => void;
  onFlattenLayout?: () => void;
  showSplitLayoutToggle?: boolean;
  splitLayoutVisible?: boolean;
  onToggleSplitLayout?: () => void;
  paneWidth?: number;
}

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

const SortablePaneTab: React.FC<SortablePaneTabProps> = ({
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

  // External HTML5 react-dnd drops from ProjectFilesTree & SidebarProjectGroup
  const [{ isOverExternal }, externalDropRef] = useDrop(
    () => ({
      accept: [DND_ITEM_TYPES.TREE_ENTRY, DND_ITEM_TYPES.SIDEBAR_SESSION],
      canDrop: (item: ExternalPaneTabDropItem) => {
        if (item.type === DND_ITEM_TYPES.TREE_ENTRY) {
          return !item.isDir;
        }
        return true;
      },
      hover: (_item: ExternalPaneTabDropItem, monitor) => {
        const rect = tabRef.current?.getBoundingClientRect();
        const clientOffset = monitor.getClientOffset();
        if (!rect || !clientOffset) {
          setExternalDropEdge('before');
          return;
        }
        setExternalDropEdge(clientOffset.x >= rect.left + rect.width / 2 ? 'after' : 'before');
      },
      drop: (item: ExternalPaneTabDropItem, monitor) => {
        const rect = tabRef.current?.getBoundingClientRect();
        const clientOffset = monitor.getClientOffset();
        const edge: 'before' | 'after' =
          rect && clientOffset && clientOffset.x >= rect.left + rect.width / 2
            ? 'after'
            : 'before';
        setExternalDropEdge(null);

        if (item.type === DND_ITEM_TYPES.TREE_ENTRY && !item.isDir) {
          onDropTreeFileInPane(paneId, item.path, tab.id, edge);
          return;
        }
        if (item.type === DND_ITEM_TYPES.SIDEBAR_SESSION) {
          onDropSidebarSessionInPane(paneId, item.sessionId, tab.id, edge);
        }
      },
      collect: (monitor) => ({
        isOverExternal: monitor.isOver({ shallow: true }) && monitor.canDrop(),
      }),
    }),
    [paneId, tab.id, onDropTreeFileInPane, onDropSidebarSessionInPane]
  );

  const attachRef = (node: HTMLDivElement | null) => {
    tabRef.current = node;
    setNodeRef(node);
    externalDropRef(node);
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

interface PaneDragHandleProps {
  pane: WorkspaceLeafPane;
}

const PaneDragHandle: React.FC<PaneDragHandleProps> = ({ pane }) => {
  const activeTab =
    pane.tabs.find((t) => t.id === pane.activeTabId) || pane.tabs[0] || null;

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: makePaneHandleDndId(pane.id),
    data: {
      kind: 'pane-handle',
      paneId: pane.id,
      tabCount: pane.tabs.length,
      activeTab,
    } satisfies WorkspaceDndActiveData,
  });

  return (
    <button
      ref={setNodeRef}
      type="button"
      {...attributes}
      {...listeners}
      aria-label="Drag pane to swap"
      title="Drag onto another split pane to swap positions"
      className={`h-6 w-5 -ml-0.5 rounded-[var(--radius-sm)] inline-flex items-center justify-center shrink-0 cursor-grab active:cursor-grabbing touch-none transition-colors ${
        isDragging
          ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
      }`}
    >
      <GripVertical className="w-3.5 h-3.5" />
    </button>
  );
};

export const PaneTabBar: React.FC<PaneTabBarProps> = ({
  pane,
  isFocused,
  totalPanes,
  sessionsById,
  projectSessions,
  isSessionStreaming,
  workspaceFiles,
  activeDndItem,
  swapModifierActive = false,
  onSelectTab,
  onCloseTab,
  onDropTreeFileInPane,
  onDropSidebarSessionInPane,
  onNewChatInPane,
  onOpenExistingSessionInPane,
  onOpenFileInPane,
  onSplitPaneRight,
  onSplitPaneDown,
  onSwapPaneWithNext,
  onClosePane,
  onEqualizePanes,
  onFlattenLayout,
  showSplitLayoutToggle = false,
  splitLayoutVisible = true,
  onToggleSplitLayout,
  paneWidth,
}) => {
  const { ref: barWidthRef, width: measuredWidth } = useContainerWidth<HTMLDivElement>(paneWidth);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [overflowOpen, setOverflowOpen] = useState(false);
  const pickerBtnRef = useRef<HTMLButtonElement | null>(null);
  const overflowBtnRef = useRef<HTMLButtonElement | null>(null);

  // Container-aware density so tabs always remain visible even with 3–4 split panes
  const isCompactBar = measuredWidth > 0 && measuredWidth < 330;
  const isMediumBar = measuredWidth >= 330 && measuredWidth < 460;
  const isWideBar = !isCompactBar && !isMediumBar;

  // dnd-kit droppable tab strip for cross-pane tab append & pane swap
  const { setNodeRef: setDndBarRef, isOver: isDndBarOver } = useDroppable({
    id: makePaneTabBarDndId(pane.id),
    data: {
      kind: 'pane-tabbar',
      paneId: pane.id,
    },
  });

  // External HTML5 react-dnd drops from ProjectFilesTree & SidebarProjectGroup
  const [{ isOverExternalBar }, externalBarDropRef] = useDrop(
    () => ({
      accept: [DND_ITEM_TYPES.TREE_ENTRY, DND_ITEM_TYPES.SIDEBAR_SESSION],
      canDrop: (item: ExternalPaneTabDropItem) => {
        if (item.type === DND_ITEM_TYPES.TREE_ENTRY) return !item.isDir;
        return true;
      },
      drop: (item: ExternalPaneTabDropItem, monitor) => {
        if (monitor.didDrop()) return;
        if (item.type === DND_ITEM_TYPES.TREE_ENTRY && !item.isDir) {
          onDropTreeFileInPane(pane.id, item.path);
          return;
        }
        if (item.type === DND_ITEM_TYPES.SIDEBAR_SESSION) {
          onDropSidebarSessionInPane(pane.id, item.sessionId);
        }
      },
      collect: (monitor) => ({
        isOverExternalBar: monitor.isOver({ shallow: true }) && monitor.canDrop(),
      }),
    }),
    [pane.id, onDropTreeFileInPane, onDropSidebarSessionInPane]
  );

  const isCrossPaneBarHover =
    isDndBarOver && Boolean(activeDndItem && activeDndItem.paneId !== pane.id);
  const highlightBar = isOverExternalBar || isCrossPaneBarHover;

  const openTabIds = new Set(pane.tabs.map((t) => t.id));
  const openWorkspaceFiles = workspaceFiles?.openFiles || [];
  const hasPickerItems = projectSessions.length > 0 || openWorkspaceFiles.length > 0;
  const sortableItemIds = pane.tabs.map((t) => makePaneTabDndId(pane.id, t.id));
  const { openContextMenu } = useContextMenu();

  const renderPickerContent = (closeMenu: () => void) => (
    <div className="py-1">
      {onNewChatInPane && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            closeMenu();
            onNewChatInPane(pane.id);
          }}
          className="w-full px-2.5 py-1.5 text-left text-[11.5px] font-medium text-[var(--accent)] hover:bg-[var(--bg-hover)] flex items-center gap-2 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span>New Chat Session</span>
        </button>
      )}

      {projectSessions.length > 0 && (
        <>
          <div className="px-2.5 pt-1.5 pb-1 text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] border-t border-[var(--border-subtle)]/70 mt-1">
            Chat Sessions
          </div>
          {projectSessions.map((s) => {
            const meta = SESSION_MODE_META[s.mode] || SESSION_MODE_META.general;
            const Icon = meta.icon;
            const alreadyInPane = openTabIds.has(`session:${s.id}`);
            return (
              <button
                key={s.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  closeMenu();
                  onOpenExistingSessionInPane(pane.id, s.id);
                }}
                className="w-full px-2.5 py-1.5 text-left text-[11.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-2 cursor-pointer"
              >
                {s.parentSessionId ? (
                  <GitBranch className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" />
                ) : (
                  <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: meta.color }} />
                )}
                <span className={`truncate flex-1 ${NAME_PRIVACY_CLASS}`}>
                  {s.title || 'Untitled chat'}
                </span>
                {alreadyInPane && (
                  <span className="text-[9.5px] font-mono text-[var(--text-muted)] shrink-0">
                    open
                  </span>
                )}
              </button>
            );
          })}
        </>
      )}

      {openWorkspaceFiles.length > 0 && onOpenFileInPane && (
        <>
          <div className="px-2.5 pt-1.5 pb-1 text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] border-t border-[var(--border-subtle)]/70 mt-1">
            Open Files
          </div>
          {openWorkspaceFiles.map((f) => {
            const name = f.path.split('/').pop() || f.path;
            const alreadyInPane = openTabIds.has(`file:${f.path}`);
            return (
              <button
                key={f.path}
                type="button"
                role="menuitem"
                onClick={() => {
                  closeMenu();
                  onOpenFileInPane(pane.id, f.path);
                }}
                className="w-full px-2.5 py-1.5 text-left text-[11.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-2 cursor-pointer"
              >
                {renderFileIcon(f.path, 'w-3.5 h-3.5 shrink-0')}
                <span className="truncate flex-1">{name}</span>
                {alreadyInPane && (
                  <span className="text-[9.5px] font-mono text-[var(--text-muted)] shrink-0">
                    open
                  </span>
                )}
              </button>
            );
          })}
        </>
      )}
    </div>
  );

  return (
    <div
      ref={barWidthRef}
      data-pane-tabbar-density={isCompactBar ? 'compact' : isMediumBar ? 'medium' : 'wide'}
      className={`shrink-0 h-9 px-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-1 transition-colors ${
        highlightBar ? 'bg-[var(--accent-soft)]/50' : ''
      }`}
    >
      {/* Pane drag grip for effortless pane-to-pane swapping when split */}
      {totalPanes > 1 && <PaneDragHandle pane={pane} />}

      {/* Scrollable mixed tabs strip (dnd-kit sortable + external drop target) */}
      <SortableContext items={sortableItemIds} strategy={horizontalListSortingStrategy}>
        <div
          ref={(node) => {
            setDndBarRef(node);
            externalBarDropRef(node);
          }}
          role="tablist"
          aria-label="Pane tabs"
          className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto no-scrollbar py-1"
        >
          {pane.tabs.map((tab) => {
            const sess = tab.kind === 'session' ? sessionsById.get(tab.sessionId) : undefined;
            const canClose = !(
              totalPanes === 1 &&
              pane.tabs.length === 1 &&
              tab.kind === 'session'
            );
            return (
              <SortablePaneTab
                key={tab.id}
                paneId={pane.id}
                tab={tab}
                isSelected={pane.activeTabId === tab.id}
                isFocusedPane={isFocused}
                canClose={canClose}
                compactTab={isCompactBar}
                session={sess}
                isStreaming={tab.kind === 'session' ? isSessionStreaming(tab.sessionId) : false}
                workspaceFiles={workspaceFiles}
                activeDndItem={activeDndItem}
                swapModifierActive={swapModifierActive}
                onSelect={() => onSelectTab(pane.id, tab.id)}
                onClose={() => onCloseTab(pane.id, tab.id)}
                onContextMenu={(ev) => {
                  const tabTitle =
                    tab.kind === 'session'
                      ? sess?.title || 'Chat'
                      : tab.filePath.split('/').pop() || tab.filePath;
                  openContextMenu(ev, {
                    title: tabTitle,
                    subtitle: tab.kind === 'file' ? tab.filePath : 'Chat Session Tab',
                    items: [
                      {
                        id: 'tab-split-right',
                        label: 'Split Pane Right',
                        icon: <Columns2 className="w-3.5 h-3.5 text-[var(--accent)]" />,
                        onSelect: () => {
                          onSelectTab(pane.id, tab.id);
                          onSplitPaneRight(pane.id);
                        },
                      },
                      {
                        id: 'tab-split-down',
                        label: 'Split Pane Down',
                        icon: <Rows2 className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
                        onSelect: () => {
                          onSelectTab(pane.id, tab.id);
                          onSplitPaneDown(pane.id);
                        },
                      },
                      {
                        id: 'tab-copy',
                        label: tab.kind === 'file' ? 'Copy File Path' : 'Copy Chat Title',
                        icon: <Copy className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
                        onSelect: () => {
                          const txt = tab.kind === 'file' ? tab.filePath : tabTitle;
                          void navigator.clipboard?.writeText(txt).catch(() => {});
                        },
                      },
                      { type: 'separator', id: 'sep-tab-close' },
                      ...(pane.tabs.length > 1
                        ? [
                            {
                              id: 'tab-close-others',
                              label: 'Close Other Tabs',
                              icon: <X className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
                              onSelect: () => {
                                onSelectTab(pane.id, tab.id);
                                pane.tabs
                                  .filter((other) => other.id !== tab.id)
                                  .forEach((other) => onCloseTab(pane.id, other.id));
                              },
                            },
                          ]
                        : []),
                      ...(canClose
                        ? [
                            {
                              id: 'tab-close',
                              label: 'Close Tab',
                              danger: true,
                              icon: <X className="w-3.5 h-3.5" />,
                              onSelect: () => onCloseTab(pane.id, tab.id),
                            },
                          ]
                        : []),
                    ],
                  });
                }}
                onDropTreeFileInPane={onDropTreeFileInPane}
                onDropSidebarSessionInPane={onDropSidebarSessionInPane}
              />
            );
          })}

          {pane.tabs.length === 0 && (
            <span className="px-2 text-[11px] font-mono text-[var(--text-muted)] whitespace-nowrap">
              Empty pane
            </span>
          )}
        </div>
      </SortableContext>

      {/* Right pane actions — collapses cleanly into overflow menu when pane is narrow */}
      <div className="shrink-0 flex items-center gap-0.5 pl-1 border-l border-[var(--border-subtle)]/70">
        {onNewChatInPane && (isWideBar || isMediumBar || totalPanes === 1) && (
          <button
            type="button"
            onClick={() => onNewChatInPane(pane.id)}
            title="New chat session tab in this pane"
            aria-label="New chat tab"
            className="h-6 w-6 rounded-[var(--radius-sm)] inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        )}

        {hasPickerItems && isWideBar && (
          <>
            <button
              ref={pickerBtnRef}
              type="button"
              onClick={() => {
                setOverflowOpen(false);
                setPickerOpen((v) => !v);
              }}
              title="Open an existing chat session or file in this pane"
              aria-label="Open session or file in pane"
              aria-expanded={pickerOpen}
              className={`h-6 w-6 rounded-[var(--radius-sm)] inline-flex items-center justify-center transition-colors cursor-pointer ${
                pickerOpen
                  ? 'bg-[var(--bg-hover)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>

            <AnchoredPopover
              open={pickerOpen}
              anchorRef={pickerBtnRef}
              onClose={() => setPickerOpen(false)}
              placement="bottom-end"
              width={256}
              maxHeight={320}
              ariaLabel="Open session or file in pane"
            >
              {renderPickerContent(() => setPickerOpen(false))}
            </AnchoredPopover>
          </>
        )}

        {(isWideBar || isMediumBar) && (
          <button
            type="button"
            onClick={() => onSplitPaneRight(pane.id)}
            title="Split pane right (side-by-side)"
            aria-label="Split pane right"
            className="h-6 w-6 rounded-[var(--radius-sm)] inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            <Columns2 className="w-3.5 h-3.5" />
          </button>
        )}

        {isWideBar && (
          <>
            <button
              type="button"
              onClick={() => onSplitPaneDown(pane.id)}
              title="Split pane down (stacked)"
              aria-label="Split pane down"
              className="h-6 w-6 rounded-[var(--radius-sm)] inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
            >
              <Rows2 className="w-3.5 h-3.5" />
            </button>

            {totalPanes > 1 && onSwapPaneWithNext && (
              <button
                type="button"
                onClick={() => onSwapPaneWithNext(pane.id)}
                title="Swap this pane with adjacent split pane"
                aria-label="Swap pane"
                className="h-6 w-6 rounded-[var(--radius-sm)] inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
              </button>
            )}

            {totalPanes > 1 && isFocused && onEqualizePanes && (
              <button
                type="button"
                onClick={onEqualizePanes}
                title="Equalize split pane proportions"
                aria-label="Equalize pane sizes"
                className="h-6 w-6 rounded-[var(--radius-sm)] inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
            )}

            {totalPanes > 1 && isFocused && onFlattenLayout && (
              <button
                type="button"
                onClick={onFlattenLayout}
                title="Merge all panes into one (keeps all tabs)"
                aria-label="Merge all panes"
                className="h-6 w-6 rounded-[var(--radius-sm)] inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <Minimize2 className="w-3.5 h-3.5" />
              </button>
            )}

            {showSplitLayoutToggle && onToggleSplitLayout && (
              <button
                type="button"
                onClick={onToggleSplitLayout}
                aria-pressed={splitLayoutVisible}
                aria-label="Toggle multi-pane split layout"
                title={
                  splitLayoutVisible
                    ? 'Hide multi-pane split layout (focus single view)'
                    : 'Show multi-pane split layout manager'
                }
                className="h-6 w-6 rounded-[var(--radius-sm)] inline-flex items-center justify-center text-[var(--accent)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <LayoutPanelLeft className="w-3.5 h-3.5" />
              </button>
            )}
          </>
        )}

        {/* Consolidated Pane Actions overflow menu when pane is compact or medium */}
        {!isWideBar && (
          <>
            <button
              ref={overflowBtnRef}
              type="button"
              onClick={() => {
                setPickerOpen(false);
                setOverflowOpen((v) => !v);
              }}
              aria-label="More pane actions"
              aria-expanded={overflowOpen}
              title="Pane actions (split, swap, merge, open session)"
              className={`h-6 w-6 rounded-[var(--radius-sm)] inline-flex items-center justify-center transition-colors cursor-pointer ${
                overflowOpen
                  ? 'bg-[var(--bg-hover)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>

            <AnchoredPopover
              open={overflowOpen}
              anchorRef={overflowBtnRef}
              onClose={() => setOverflowOpen(false)}
              placement="bottom-end"
              width={240}
              maxHeight={380}
              ariaLabel="More pane actions"
            >
              <div className="py-1">
                <div className="px-2.5 pt-1 pb-1 text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                  Pane Actions
                </div>
                {onNewChatInPane && isCompactBar && totalPanes > 1 && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOverflowOpen(false);
                      onNewChatInPane(pane.id);
                    }}
                    className="w-full px-2.5 py-1.5 text-left text-[11.5px] font-medium text-[var(--accent)] hover:bg-[var(--bg-hover)] flex items-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span>New Chat Tab</span>
                  </button>
                )}
                {isCompactBar && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOverflowOpen(false);
                      onSplitPaneRight(pane.id);
                    }}
                    className="w-full px-2.5 py-1.5 text-left text-[11.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-2 cursor-pointer"
                  >
                    <Columns2 className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                    <span>Split Right</span>
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOverflowOpen(false);
                    onSplitPaneDown(pane.id);
                  }}
                  className="w-full px-2.5 py-1.5 text-left text-[11.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-2 cursor-pointer"
                >
                  <Rows2 className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                  <span>Split Down</span>
                </button>
                {totalPanes > 1 && onSwapPaneWithNext && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOverflowOpen(false);
                      onSwapPaneWithNext(pane.id);
                    }}
                    className="w-full px-2.5 py-1.5 text-left text-[11.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-2 cursor-pointer"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                    <span>Swap Pane</span>
                  </button>
                )}
                {totalPanes > 1 && onEqualizePanes && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOverflowOpen(false);
                      onEqualizePanes();
                    }}
                    className="w-full px-2.5 py-1.5 text-left text-[11.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-2 cursor-pointer"
                  >
                    <LayoutGrid className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                    <span>Equalize Pane Sizes</span>
                  </button>
                )}
                {totalPanes > 1 && onFlattenLayout && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOverflowOpen(false);
                      onFlattenLayout();
                    }}
                    className="w-full px-2.5 py-1.5 text-left text-[11.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-2 cursor-pointer"
                  >
                    <Minimize2 className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                    <span>Merge All Panes</span>
                  </button>
                )}
                {showSplitLayoutToggle && onToggleSplitLayout && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOverflowOpen(false);
                      onToggleSplitLayout();
                    }}
                    className="w-full px-2.5 py-1.5 text-left text-[11.5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-2 cursor-pointer"
                  >
                    <LayoutPanelLeft className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" />
                    <span>{splitLayoutVisible ? 'Focus Single View' : 'Show Split Layout'}</span>
                  </button>
                )}
              </div>

              {hasPickerItems && (
                <div className="border-t border-[var(--border-subtle)]">
                  {renderPickerContent(() => setOverflowOpen(false))}
                </div>
              )}
            </AnchoredPopover>
          </>
        )}

        {totalPanes > 1 && (
          <button
            type="button"
            onClick={() => onClosePane(pane.id)}
            title="Close pane"
            aria-label="Close pane"
            className="h-6 w-6 rounded-[var(--radius-sm)] inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};
