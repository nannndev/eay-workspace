import React from 'react';
import { ArrowLeftRight, Columns2, LayoutGrid, LayoutPanelLeft, Minimize2, Plus, Rows2 } from 'lucide-react';
import { WorkspaceLeafPane } from '../../lib/workspace/layout/workspaceLayout';
import type { PaneTabBarProps } from './PaneTabBar';

export interface PaneTabBarOverflowActionsProps {
  pane: WorkspaceLeafPane;
  totalPanes: number;
  isCompactBar: boolean;
  setOverflowOpen: (open: boolean) => void;
  onNewChatInPane?: PaneTabBarProps['onNewChatInPane'];
  onSplitPaneRight: PaneTabBarProps['onSplitPaneRight'];
  onSplitPaneDown: PaneTabBarProps['onSplitPaneDown'];
  onSwapPaneWithNext?: PaneTabBarProps['onSwapPaneWithNext'];
  onEqualizePanes?: PaneTabBarProps['onEqualizePanes'];
  onFlattenLayout?: PaneTabBarProps['onFlattenLayout'];
  showSplitLayoutToggle: boolean;
  splitLayoutVisible: boolean;
  onToggleSplitLayout?: PaneTabBarProps['onToggleSplitLayout'];
}

export const PaneTabBarOverflowActions: React.FC<PaneTabBarOverflowActionsProps> = ({
  pane,
  totalPanes,
  isCompactBar,
  setOverflowOpen,
  onNewChatInPane,
  onSplitPaneRight,
  onSplitPaneDown,
  onSwapPaneWithNext,
  onEqualizePanes,
  onFlattenLayout,
  showSplitLayoutToggle,
  splitLayoutVisible,
  onToggleSplitLayout,
}) => (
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
);
