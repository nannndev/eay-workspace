import {
  CollisionDetection,
  closestCenter,
  pointerWithin,
} from '@dnd-kit/core';
import {
  SplitPlacement,
  WorkspaceLayoutState,
  WorkspaceTab,
  findLeafPane,
  moveTabBetweenPanes,
  reorderTabByIndex,
  splitPaneWithTab,
  swapPanes,
  swapTabsBetweenPanes,
} from './workspaceLayout';

export type PaneDropZonePlacement = 'center' | 'swap' | SplitPlacement;

export type WorkspaceDndActiveData =
  | {
      kind: 'pane-tab';
      paneId: string;
      tab: WorkspaceTab;
    }
  | {
      kind: 'pane-handle';
      paneId: string;
      tabCount: number;
      activeTab: WorkspaceTab | null;
    };

export type WorkspaceDndOverData =
  | {
      kind: 'pane-tab';
      paneId: string;
      tab: WorkspaceTab;
    }
  | {
      kind: 'pane-tabbar';
      paneId: string;
    }
  | {
      kind: 'pane-zone';
      paneId: string;
      placement: PaneDropZonePlacement;
    };

export function makePaneTabDndId(paneId: string, tabId: string): string {
  return `pane-tab::${paneId}::${tabId}`;
}

export function makePaneHandleDndId(paneId: string): string {
  return `pane-handle::${paneId}`;
}

export function makePaneTabBarDndId(paneId: string): string {
  return `pane-tabbar::${paneId}`;
}

export function makePaneZoneDndId(
  paneId: string,
  placement: PaneDropZonePlacement
): string {
  return `pane-zone::${paneId}::${placement}`;
}

function getDroppablePriority(id: string): number {
  if (id.startsWith('pane-tab::')) return 50;
  if (id.startsWith('pane-zone::')) {
    if (id.endsWith('::swap')) return 45;
    if (
      id.endsWith('::left') ||
      id.endsWith('::right') ||
      id.endsWith('::top') ||
      id.endsWith('::bottom')
    ) {
      return 40;
    }
    if (id.endsWith('::center')) return 30;
  }
  if (id.startsWith('pane-tabbar::')) return 20;
  return 10;
}

/**
 * Pointer-first collision detection tuned for multi-pane IDE tab bars & spatial docking zones.
 * Falls back to closestCenter so KeyboardSensor sorting & cross-pane moves work seamlessly.
 */
export const workspaceCollisionDetection: CollisionDetection = (args) => {
  const pointerHits = pointerWithin(args);
  if (pointerHits.length > 0) {
    return [...pointerHits].sort(
      (a, b) => getDroppablePriority(String(b.id)) - getDroppablePriority(String(a.id))
    );
  }
  return closestCenter(args);
};

export interface WorkspaceDndResolution {
  nextState: WorkspaceLayoutState;
  changed: boolean;
  action: 'none' | 'reorder' | 'move' | 'swap-tabs' | 'swap-panes' | 'split';
  focusSessionId?: string;
}

/**
 * Pure, deterministic resolver that translates a dnd-kit drag-end `(active, over)` pair
 * into the next WorkspaceLayoutState (reorder, move, swap tabs, swap panes, or split).
 */
export function resolveWorkspaceDndDrop(
  state: WorkspaceLayoutState,
  active: WorkspaceDndActiveData,
  over: WorkspaceDndOverData | null,
  options?: { swapModifier?: boolean }
): WorkspaceDndResolution {
  if (!over) {
    return { nextState: state, changed: false, action: 'none' };
  }

  // 1. Dragging an entire pane grip swaps the two panes atomically
  if (active.kind === 'pane-handle') {
    const targetPaneId = over.paneId;
    if (!targetPaneId || targetPaneId === active.paneId) {
      return { nextState: state, changed: false, action: 'none' };
    }
    const nextState = swapPanes(state, active.paneId, targetPaneId);
    const focusSessionId =
      active.activeTab?.kind === 'session' ? active.activeTab.sessionId : undefined;
    return {
      nextState,
      changed: nextState !== state,
      action: 'swap-panes',
      focusSessionId,
    };
  }

  // 2. Dragging a chat session (or file) tab
  const sourcePaneId = active.paneId;
  const draggedTab = active.tab;
  const focusSessionId =
    draggedTab.kind === 'session' ? draggedTab.sessionId : undefined;

  if (over.kind === 'pane-tab') {
    if (over.paneId === sourcePaneId) {
      if (over.tab.id === draggedTab.id) {
        return { nextState: state, changed: false, action: 'none' };
      }
      const pane = findLeafPane(state.root, sourcePaneId);
      if (!pane) return { nextState: state, changed: false, action: 'none' };
      const oldIndex = pane.tabs.findIndex((t) => t.id === draggedTab.id);
      const newIndex = pane.tabs.findIndex((t) => t.id === over.tab.id);
      if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) {
        return { nextState: state, changed: false, action: 'none' };
      }
      const nextState = reorderTabByIndex(state, sourcePaneId, oldIndex, newIndex);
      return {
        nextState,
        changed: nextState !== state,
        action: 'reorder',
        focusSessionId,
      };
    }

    // Cross-pane drop onto another tab: Alt swaps the two tabs; otherwise moves & inserts
    if (options?.swapModifier) {
      const nextState = swapTabsBetweenPanes(
        state,
        sourcePaneId,
        draggedTab.id,
        over.paneId,
        over.tab.id
      );
      return {
        nextState,
        changed: nextState !== state,
        action: 'swap-tabs',
        focusSessionId,
      };
    }

    const nextState = moveTabBetweenPanes(state, sourcePaneId, draggedTab.id, over.paneId, {
      targetTabId: over.tab.id,
      edge: 'before',
    });
    return {
      nextState,
      changed: nextState !== state,
      action: 'move',
      focusSessionId,
    };
  }

  if (over.kind === 'pane-tabbar') {
    if (over.paneId === sourcePaneId) {
      return { nextState: state, changed: false, action: 'none' };
    }
    const nextState = moveTabBetweenPanes(state, sourcePaneId, draggedTab.id, over.paneId);
    return {
      nextState,
      changed: nextState !== state,
      action: 'move',
      focusSessionId,
    };
  }

  // over.kind === 'pane-zone'
  const targetPaneId = over.paneId;
  const placement = over.placement;

  if (placement === 'swap') {
    if (targetPaneId === sourcePaneId) {
      return { nextState: state, changed: false, action: 'none' };
    }
    const sourcePane = findLeafPane(state.root, sourcePaneId);
    const targetPane = findLeafPane(state.root, targetPaneId);
    if (!sourcePane || !targetPane) {
      return { nextState: state, changed: false, action: 'none' };
    }
    const targetActiveTab =
      targetPane.tabs.find((t) => t.id === targetPane.activeTabId) || targetPane.tabs[0];

    if (!targetActiveTab) {
      const nextState = moveTabBetweenPanes(state, sourcePaneId, draggedTab.id, targetPaneId);
      return {
        nextState,
        changed: nextState !== state,
        action: 'move',
        focusSessionId,
      };
    }

    if (sourcePane.tabs.length === 1 && targetPane.tabs.length === 1) {
      const nextState = swapPanes(state, sourcePaneId, targetPaneId);
      return {
        nextState,
        changed: nextState !== state,
        action: 'swap-panes',
        focusSessionId,
      };
    }

    const nextState = swapTabsBetweenPanes(
      state,
      sourcePaneId,
      draggedTab.id,
      targetPaneId,
      targetActiveTab.id
    );
    return {
      nextState,
      changed: nextState !== state,
      action: 'swap-tabs',
      focusSessionId,
    };
  }

  if (placement === 'center') {
    if (targetPaneId === sourcePaneId) {
      return { nextState: state, changed: false, action: 'none' };
    }
    if (options?.swapModifier) {
      const targetPane = findLeafPane(state.root, targetPaneId);
      const targetActiveTab =
        targetPane?.tabs.find((t) => t.id === targetPane.activeTabId) || targetPane?.tabs[0];
      if (targetActiveTab) {
        const nextState = swapTabsBetweenPanes(
          state,
          sourcePaneId,
          draggedTab.id,
          targetPaneId,
          targetActiveTab.id
        );
        return {
          nextState,
          changed: nextState !== state,
          action: 'swap-tabs',
          focusSessionId,
        };
      }
    }
    const nextState = moveTabBetweenPanes(state, sourcePaneId, draggedTab.id, targetPaneId);
    return {
      nextState,
      changed: nextState !== state,
      action: 'move',
      focusSessionId,
    };
  }

  // Split placements: left | right | top | bottom
  const nextState = splitPaneWithTab(state, targetPaneId, placement, draggedTab, {
    moveFromPaneId: sourcePaneId,
  });
  return {
    nextState,
    changed: nextState !== state,
    action: 'split',
    focusSessionId,
  };
}

export function describeActiveDropHint(
  active: WorkspaceDndActiveData | null,
  over: WorkspaceDndOverData | null,
  swapModifier = false
): string | null {
  if (!active || !over) return null;

  if (active.kind === 'pane-handle') {
    if (over.paneId === active.paneId) return null;
    return 'Swap Panes';
  }

  if (over.kind === 'pane-tab') {
    if (over.paneId === active.paneId) {
      return over.tab.id === active.tab.id ? null : 'Reorder';
    }
    return swapModifier ? 'Swap Sessions' : 'Move Here';
  }

  if (over.kind === 'pane-tabbar') {
    return over.paneId === active.paneId ? null : 'Move to Pane';
  }

  if (over.placement === 'swap') {
    return over.paneId === active.paneId ? null : 'Swap';
  }
  if (over.placement === 'center') {
    if (over.paneId === active.paneId) return null;
    return swapModifier ? 'Swap' : 'Move Here';
  }
  if (over.placement === 'left') return 'Split Left';
  if (over.placement === 'right') return 'Split Right';
  if (over.placement === 'top') return 'Split Up';
  return 'Split Down';
}
