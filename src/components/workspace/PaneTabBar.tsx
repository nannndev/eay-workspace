import React, { useRef, useState } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, horizontalListSortingStrategy } from '@dnd-kit/sortable';
import {
  ArrowLeftRight,
  ChevronDown,
  Columns2,
  Copy,
  LayoutGrid,
  LayoutPanelLeft,
  Minimize2,
  MoreHorizontal,
  Plus,
  Rows2,
  X,
} from 'lucide-react';
import { WorkspaceSession } from '../../types/gateway';
import { ProjectWorkspaceFilesController } from '../../hooks/files/useProjectWorkspaceFiles';
import { DND_ITEM_TYPES } from '../../lib/files/dndTypes';
import { useEayDrop } from '../../lib/files/nativeDrag';
import { WorkspaceLeafPane } from '../../lib/workspace/layout/workspaceLayout';
import {
  WorkspaceDndActiveData,
  makePaneTabBarDndId,
  makePaneTabDndId,
} from '../../lib/workspace/layout/workspaceDnd';
import { useContainerWidth } from '../../hooks/ui/useContainerWidth';
import { AnchoredPopover } from '../ui/AnchoredPopover';
import { useContextMenu } from '../ui/ContextMenuProvider';
import { SortablePaneTab } from './PaneTabBarSortableTab';
import { PaneDragHandle } from './PaneTabBarDragHandle';
import { renderPaneTabBarPickerContent } from './PaneTabBarPickerContent';
import { PaneTabBarOverflowActions } from './PaneTabBarOverflowActions';

export { SESSION_MODE_META } from '../../lib/workspace/layout/paneTabBarSessionModeMeta';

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

  const { isOver: isOverExternalBar, bind: externalBarDropBind } = useEayDrop({
    accept: (item) => {
      if (item.type === DND_ITEM_TYPES.TREE_ENTRY) return !item.isDir;
      return item.type === DND_ITEM_TYPES.SIDEBAR_SESSION;
    },
    onDrop: (item) => {
      if (item.type === DND_ITEM_TYPES.TREE_ENTRY && !item.isDir) {
        onDropTreeFileInPane(pane.id, item.path);
        return;
      }
      if (item.type === DND_ITEM_TYPES.SIDEBAR_SESSION) {
        onDropSidebarSessionInPane(pane.id, item.sessionId);
      }
    },
  });

  const isCrossPaneBarHover =
    isDndBarOver && Boolean(activeDndItem && activeDndItem.paneId !== pane.id);
  const highlightBar = isOverExternalBar || isCrossPaneBarHover;

  const openTabIds = new Set(pane.tabs.map((t) => t.id));
  const openWorkspaceFiles = workspaceFiles?.openFiles || [];
  const hasPickerItems = projectSessions.length > 0 || openWorkspaceFiles.length > 0;
  const sortableItemIds = pane.tabs.map((t) => makePaneTabDndId(pane.id, t.id));
  const { openContextMenu } = useContextMenu();

  const renderPickerContent = (closeMenu: () => void) =>
    renderPaneTabBarPickerContent(
      {
        pane,
        projectSessions,
        openTabIds,
        openWorkspaceFiles,
        onNewChatInPane,
        onOpenExistingSessionInPane,
        onOpenFileInPane,
      },
      closeMenu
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
          ref={setDndBarRef}
          {...externalBarDropBind}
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
              <PaneTabBarOverflowActions
                pane={pane}
                totalPanes={totalPanes}
                isCompactBar={isCompactBar}
                setOverflowOpen={setOverflowOpen}
                onNewChatInPane={onNewChatInPane}
                onSplitPaneRight={onSplitPaneRight}
                onSplitPaneDown={onSplitPaneDown}
                onSwapPaneWithNext={onSwapPaneWithNext}
                onEqualizePanes={onEqualizePanes}
                onFlattenLayout={onFlattenLayout}
                showSplitLayoutToggle={showSplitLayoutToggle}
                splitLayoutVisible={splitLayoutVisible}
                onToggleSplitLayout={onToggleSplitLayout}
              />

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
