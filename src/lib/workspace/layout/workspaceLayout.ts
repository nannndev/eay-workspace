import {
  countLeafPanes,
  ensureValidFocusedPane,
  findLeafPane,
  getFocusedPane,
  insertTabIntoList,
  mapNode,
  nextNodeId,
  removeLeafNode,
  updateLeaf,
} from './workspaceLayoutTree';

export type WorkspaceTab =
  | { id: string; kind: 'session'; sessionId: string }
  | { id: string; kind: 'file'; filePath: string };

export type SplitDirection = 'horizontal' | 'vertical';
export type SplitPlacement = 'left' | 'right' | 'top' | 'bottom';
export type DropPlacement = 'center' | SplitPlacement;

export interface WorkspaceLeafPane {
  type: 'leaf';
  id: string;
  tabs: WorkspaceTab[];
  activeTabId: string | null;
}

export interface WorkspaceSplitNode {
  type: 'split';
  id: string;
  direction: SplitDirection;
  /** Fraction in [MIN_SPLIT_RATIO, MAX_SPLIT_RATIO] allocated to `first`. */
  ratio: number;
  first: WorkspaceLayoutNode;
  second: WorkspaceLayoutNode;
}

export type WorkspaceLayoutNode = WorkspaceLeafPane | WorkspaceSplitNode;

export interface WorkspaceLayoutState {
  root: WorkspaceLayoutNode;
  focusedPaneId: string;
}

export {
  MIN_SPLIT_RATIO,
  MAX_SPLIT_RATIO,
  clampSplitRatio,
  listLeafPanes,
  countLeafPanes,
  findLeafPane,
  findPaneWithTab,
  getFocusedPane,
  collectOpenFilePaths,
  collectOpenSessionIds,
} from './workspaceLayoutTree';
export {
  updateSplitRatio,
  equalizeSplitRatios,
  flattenLayout,
  resolveDropPlacement,
  pruneWorkspaceLayout,
} from './workspaceLayoutTransforms';
export {
  buildLayoutScopeKey,
  loadPersistedLayout,
  savePersistedLayout,
} from './workspaceLayoutPersistence';

export function sessionTabId(sessionId: string): string {
  return `session:${sessionId}`;
}

export function fileTabId(filePath: string): string {
  return `file:${filePath}`;
}

export function createSessionTab(sessionId: string): WorkspaceTab {
  return { id: sessionTabId(sessionId), kind: 'session', sessionId };
}

export function createFileTab(filePath: string): WorkspaceTab {
  return { id: fileTabId(filePath), kind: 'file', filePath };
}

export function createInitialLayout(sessionId?: string | null): WorkspaceLayoutState {
  const paneId = nextNodeId('pane');
  const tabs: WorkspaceTab[] = sessionId ? [createSessionTab(sessionId)] : [];
  return {
    root: {
      type: 'leaf',
      id: paneId,
      tabs,
      activeTabId: tabs[0]?.id ?? null,
    },
    focusedPaneId: paneId,
  };
}

export function focusPane(
  state: WorkspaceLayoutState,
  paneId: string
): WorkspaceLayoutState {
  if (state.focusedPaneId === paneId) return state;
  if (!findLeafPane(state.root, paneId)) return state;
  return { ...state, focusedPaneId: paneId };
}

export function openTabInPane(
  state: WorkspaceLayoutState,
  paneId: string,
  tab: WorkspaceTab,
  options?: { insertAtTabId?: string; edge?: 'before' | 'after'; focus?: boolean }
): WorkspaceLayoutState {
  const targetPane = findLeafPane(state.root, paneId) || getFocusedPane(state);
  const shouldFocus = options?.focus !== false;

  const nextRoot = updateLeaf(state.root, targetPane.id, (pane) => {
    const exists = pane.tabs.some((t) => t.id === tab.id);
    if (exists && !options?.insertAtTabId) {
      if (pane.activeTabId === tab.id) return pane;
      return { ...pane, activeTabId: tab.id };
    }
    const nextTabs = insertTabIntoList(
      pane.tabs,
      tab,
      options?.insertAtTabId,
      options?.edge || 'before'
    );
    return {
      ...pane,
      tabs: nextTabs,
      activeTabId: tab.id,
    };
  });

  const nextFocused = shouldFocus ? targetPane.id : state.focusedPaneId;
  if (nextRoot === state.root && nextFocused === state.focusedPaneId) return state;
  return { root: nextRoot, focusedPaneId: nextFocused };
}

export function selectTabInPane(
  state: WorkspaceLayoutState,
  paneId: string,
  tabId: string
): WorkspaceLayoutState {
  const pane = findLeafPane(state.root, paneId);
  if (!pane || !pane.tabs.some((t) => t.id === tabId)) return state;
  const nextRoot = updateLeaf(state.root, paneId, (p) =>
    p.activeTabId === tabId ? p : { ...p, activeTabId: tabId }
  );
  if (nextRoot === state.root && state.focusedPaneId === paneId) return state;
  return { root: nextRoot, focusedPaneId: paneId };
}

export function closeTabInPane(
  state: WorkspaceLayoutState,
  paneId: string,
  tabId: string
): WorkspaceLayoutState {
  const pane = findLeafPane(state.root, paneId);
  if (!pane) return state;
  const idx = pane.tabs.findIndex((t) => t.id === tabId);
  if (idx === -1) return state;

  const nextTabs = pane.tabs.filter((t) => t.id !== tabId);

  // If this pane becomes empty and other panes exist, collapse this pane cleanly.
  if (nextTabs.length === 0 && countLeafPanes(state.root) > 1) {
    const pruned = removeLeafNode(state.root, paneId);
    if (pruned) {
      return {
        root: pruned,
        focusedPaneId: ensureValidFocusedPane(pruned, state.focusedPaneId),
      };
    }
  }

  let nextActiveId = pane.activeTabId;
  if (pane.activeTabId === tabId) {
    if (nextTabs.length === 0) {
      nextActiveId = null;
    } else {
      nextActiveId = nextTabs[Math.min(idx, nextTabs.length - 1)].id;
    }
  }

  const nextRoot = updateLeaf(state.root, paneId, (p) => ({
    ...p,
    tabs: nextTabs,
    activeTabId: nextActiveId,
  }));
  return {
    root: nextRoot,
    focusedPaneId: ensureValidFocusedPane(nextRoot, state.focusedPaneId),
  };
}

export function closePane(
  state: WorkspaceLayoutState,
  paneId: string
): WorkspaceLayoutState {
  if (countLeafPanes(state.root) <= 1) {
    return state;
  }
  const pruned = removeLeafNode(state.root, paneId);
  if (!pruned) return state;
  return {
    root: pruned,
    focusedPaneId: ensureValidFocusedPane(pruned, state.focusedPaneId),
  };
}

export function reorderTabInPane(
  state: WorkspaceLayoutState,
  paneId: string,
  fromTabId: string,
  toTabId: string,
  edge: 'before' | 'after' = 'before'
): WorkspaceLayoutState {
  if (fromTabId === toTabId) return state;
  const pane = findLeafPane(state.root, paneId);
  if (!pane) return state;
  const fromTab = pane.tabs.find((t) => t.id === fromTabId);
  if (!fromTab || !pane.tabs.some((t) => t.id === toTabId)) return state;

  const nextTabs = insertTabIntoList(pane.tabs, fromTab, toTabId, edge);
  const nextRoot = updateLeaf(state.root, paneId, (p) => ({
    ...p,
    tabs: nextTabs,
  }));
  return { ...state, root: nextRoot };
}

export function reorderTabByIndex(
  state: WorkspaceLayoutState,
  paneId: string,
  oldIndex: number,
  newIndex: number
): WorkspaceLayoutState {
  if (oldIndex === newIndex) return state;
  const pane = findLeafPane(state.root, paneId);
  if (!pane) return state;
  if (
    oldIndex < 0 ||
    oldIndex >= pane.tabs.length ||
    newIndex < 0 ||
    newIndex >= pane.tabs.length
  ) {
    return state;
  }

  const nextTabs = [...pane.tabs];
  const [moved] = nextTabs.splice(oldIndex, 1);
  nextTabs.splice(newIndex, 0, moved);

  const nextRoot = updateLeaf(state.root, paneId, (p) => ({
    ...p,
    tabs: nextTabs,
  }));
  return { ...state, root: nextRoot };
}

/**
 * Atomically swaps the entire tab sets and active tabs of two split panes
 * while preserving the split tree hierarchy and pane proportions.
 */
export function swapPanes(
  state: WorkspaceLayoutState,
  paneIdA: string,
  paneIdB: string
): WorkspaceLayoutState {
  if (paneIdA === paneIdB) return state;
  const paneA = findLeafPane(state.root, paneIdA);
  const paneB = findLeafPane(state.root, paneIdB);
  if (!paneA || !paneB) return state;

  const nextRoot = mapNode(state.root, (node) => {
    if (node.type !== 'leaf') return node;
    if (node.id === paneIdA) {
      return {
        ...node,
        tabs: paneB.tabs,
        activeTabId: paneB.activeTabId,
      };
    }
    if (node.id === paneIdB) {
      return {
        ...node,
        tabs: paneA.tabs,
        activeTabId: paneA.activeTabId,
      };
    }
    return node;
  });

  const nextFocused =
    state.focusedPaneId === paneIdA
      ? paneIdB
      : state.focusedPaneId === paneIdB
      ? paneIdA
      : state.focusedPaneId;

  return {
    root: nextRoot,
    focusedPaneId: ensureValidFocusedPane(nextRoot, nextFocused),
  };
}

/**
 * Atomically swaps a specific tab in `paneIdA` with a specific tab in `paneIdB`,
 * preserving each tab's slot position and activating the swapped tabs in their new panes.
 */
export function swapTabsBetweenPanes(
  state: WorkspaceLayoutState,
  paneIdA: string,
  tabIdA: string,
  paneIdB: string,
  tabIdB: string
): WorkspaceLayoutState {
  if (paneIdA === paneIdB) {
    const pane = findLeafPane(state.root, paneIdA);
    if (!pane) return state;
    const idxA = pane.tabs.findIndex((t) => t.id === tabIdA);
    const idxB = pane.tabs.findIndex((t) => t.id === tabIdB);
    if (idxA === -1 || idxB === -1 || idxA === idxB) return state;
    const nextTabs = [...pane.tabs];
    [nextTabs[idxA], nextTabs[idxB]] = [nextTabs[idxB], nextTabs[idxA]];
    const nextRoot = updateLeaf(state.root, paneIdA, (p) => ({
      ...p,
      tabs: nextTabs,
    }));
    return { ...state, root: nextRoot };
  }

  const paneA = findLeafPane(state.root, paneIdA);
  const paneB = findLeafPane(state.root, paneIdB);
  if (!paneA || !paneB) return state;

  const idxA = paneA.tabs.findIndex((t) => t.id === tabIdA);
  const idxB = paneB.tabs.findIndex((t) => t.id === tabIdB);
  if (idxA === -1 || idxB === -1) return state;

  const tabA = paneA.tabs[idxA];
  const tabB = paneB.tabs[idxB];

  // Build updated tab lists avoiding duplicate IDs if one pane already held the other tab
  const nextTabsA = paneA.tabs
    .map((t, i) => (i === idxA ? tabB : t))
    .filter((t, i, arr) => arr.findIndex((x) => x.id === t.id) === i);
  const nextTabsB = paneB.tabs
    .map((t, i) => (i === idxB ? tabA : t))
    .filter((t, i, arr) => arr.findIndex((x) => x.id === t.id) === i);

  const nextRoot = mapNode(state.root, (node) => {
    if (node.type !== 'leaf') return node;
    if (node.id === paneIdA) {
      return {
        ...node,
        tabs: nextTabsA,
        activeTabId: tabB.id,
      };
    }
    if (node.id === paneIdB) {
      return {
        ...node,
        tabs: nextTabsB,
        activeTabId: tabA.id,
      };
    }
    return node;
  });

  return {
    root: nextRoot,
    focusedPaneId: ensureValidFocusedPane(nextRoot, paneIdB),
  };
}

export function moveTabBetweenPanes(
  state: WorkspaceLayoutState,
  fromPaneId: string,
  tabId: string,
  toPaneId: string,
  options?: { targetTabId?: string; edge?: 'before' | 'after' }
): WorkspaceLayoutState {
  if (fromPaneId === toPaneId) {
    if (options?.targetTabId && options.targetTabId !== tabId) {
      return reorderTabInPane(
        state,
        fromPaneId,
        tabId,
        options.targetTabId,
        options.edge || 'before'
      );
    }
    return selectTabInPane(state, toPaneId, tabId);
  }

  const sourcePane = findLeafPane(state.root, fromPaneId);
  const destPane = findLeafPane(state.root, toPaneId);
  if (!sourcePane || !destPane) return state;
  const tab = sourcePane.tabs.find((t) => t.id === tabId);
  if (!tab) return state;

  // 1. Add / activate tab in destination pane
  let nextState = openTabInPane(state, toPaneId, tab, {
    insertAtTabId: options?.targetTabId,
    edge: options?.edge,
    focus: true,
  });

  // 2. Remove tab from source pane (collapsing source pane if it becomes empty)
  nextState = closeTabInPane(nextState, fromPaneId, tabId);

  // Keep focus on destination pane
  return {
    root: nextState.root,
    focusedPaneId: ensureValidFocusedPane(nextState.root, toPaneId),
  };
}

export function splitPaneWithTab(
  state: WorkspaceLayoutState,
  targetPaneId: string,
  placement: SplitPlacement,
  tab: WorkspaceTab,
  options?: { moveFromPaneId?: string }
): WorkspaceLayoutState {
  const targetPane = findLeafPane(state.root, targetPaneId);
  if (!targetPane) return state;

  // Prevent no-op self-split when dragging the sole tab of a pane onto its own edge.
  if (
    options?.moveFromPaneId === targetPaneId &&
    targetPane.tabs.length <= 1 &&
    targetPane.tabs[0]?.id === tab.id
  ) {
    return state;
  }

  const newPaneId = nextNodeId('pane');
  const newLeaf: WorkspaceLeafPane = {
    type: 'leaf',
    id: newPaneId,
    tabs: [tab],
    activeTabId: tab.id,
  };

  const direction: SplitDirection =
    placement === 'left' || placement === 'right' ? 'horizontal' : 'vertical';
  const putNewFirst = placement === 'left' || placement === 'top';

  const nextRoot = mapNode(state.root, (node) => {
    if (node.type === 'leaf' && node.id === targetPaneId) {
      return {
        type: 'split',
        id: nextNodeId('split'),
        direction,
        ratio: 0.5,
        first: putNewFirst ? newLeaf : node,
        second: putNewFirst ? node : newLeaf,
      };
    }
    return node;
  });

  let nextState: WorkspaceLayoutState = {
    root: nextRoot,
    focusedPaneId: newPaneId,
  };

  if (options?.moveFromPaneId) {
    nextState = closeTabInPane(nextState, options.moveFromPaneId, tab.id);
    nextState = {
      ...nextState,
      focusedPaneId: ensureValidFocusedPane(nextState.root, newPaneId),
    };
  }

  return nextState;
}
