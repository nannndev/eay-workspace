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

export const MIN_SPLIT_RATIO = 0.18;
export const MAX_SPLIT_RATIO = 0.82;

const LAYOUT_STORAGE_KEY = 'eay_workspace_layout_v1';
const MAX_PERSISTED_SCOPES = 24;

let idCounter = 0;
function nextNodeId(prefix: 'pane' | 'split'): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter.toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

export function clampSplitRatio(ratio: number): number {
  if (!Number.isFinite(ratio)) return 0.5;
  return Math.max(MIN_SPLIT_RATIO, Math.min(MAX_SPLIT_RATIO, ratio));
}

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

export function listLeafPanes(node: WorkspaceLayoutNode): WorkspaceLeafPane[] {
  if (node.type === 'leaf') return [node];
  return [...listLeafPanes(node.first), ...listLeafPanes(node.second)];
}

export function countLeafPanes(node: WorkspaceLayoutNode): number {
  if (node.type === 'leaf') return 1;
  return countLeafPanes(node.first) + countLeafPanes(node.second);
}

export function findLeafPane(
  node: WorkspaceLayoutNode,
  paneId: string
): WorkspaceLeafPane | null {
  if (node.type === 'leaf') {
    return node.id === paneId ? node : null;
  }
  return findLeafPane(node.first, paneId) || findLeafPane(node.second, paneId);
}

export function findPaneWithTab(
  node: WorkspaceLayoutNode,
  tabId: string
): WorkspaceLeafPane | null {
  if (node.type === 'leaf') {
    return node.tabs.some((t) => t.id === tabId) ? node : null;
  }
  return findPaneWithTab(node.first, tabId) || findPaneWithTab(node.second, tabId);
}

export function getFocusedPane(state: WorkspaceLayoutState): WorkspaceLeafPane {
  return findLeafPane(state.root, state.focusedPaneId) || listLeafPanes(state.root)[0];
}

export function collectOpenFilePaths(node: WorkspaceLayoutNode): Set<string> {
  const out = new Set<string>();
  for (const pane of listLeafPanes(node)) {
    for (const tab of pane.tabs) {
      if (tab.kind === 'file') out.add(tab.filePath);
    }
  }
  return out;
}

export function collectOpenSessionIds(node: WorkspaceLayoutNode): Set<string> {
  const out = new Set<string>();
  for (const pane of listLeafPanes(node)) {
    for (const tab of pane.tabs) {
      if (tab.kind === 'session') out.add(tab.sessionId);
    }
  }
  return out;
}

function mapNode(
  node: WorkspaceLayoutNode,
  fn: (n: WorkspaceLayoutNode) => WorkspaceLayoutNode
): WorkspaceLayoutNode {
  if (node.type === 'leaf') {
    return fn(node);
  }
  const nextFirst = mapNode(node.first, fn);
  const nextSecond = mapNode(node.second, fn);
  const updated =
    nextFirst === node.first && nextSecond === node.second
      ? node
      : { ...node, first: nextFirst, second: nextSecond };
  return fn(updated);
}

function updateLeaf(
  node: WorkspaceLayoutNode,
  paneId: string,
  updater: (pane: WorkspaceLeafPane) => WorkspaceLeafPane
): WorkspaceLayoutNode {
  if (node.type === 'leaf') {
    return node.id === paneId ? updater(node) : node;
  }
  const nextFirst = updateLeaf(node.first, paneId, updater);
  const nextSecond = updateLeaf(node.second, paneId, updater);
  if (nextFirst === node.first && nextSecond === node.second) return node;
  return { ...node, first: nextFirst, second: nextSecond };
}

function removeLeafNode(
  node: WorkspaceLayoutNode,
  paneId: string
): WorkspaceLayoutNode | null {
  if (node.type === 'leaf') {
    return node.id === paneId ? null : node;
  }
  const nextFirst = removeLeafNode(node.first, paneId);
  const nextSecond = removeLeafNode(node.second, paneId);
  if (nextFirst === null && nextSecond === null) return null;
  if (nextFirst === null) return nextSecond;
  if (nextSecond === null) return nextFirst;
  if (nextFirst === node.first && nextSecond === node.second) return node;
  return { ...node, first: nextFirst, second: nextSecond };
}

function ensureValidFocusedPane(
  root: WorkspaceLayoutNode,
  preferredId: string
): string {
  if (findLeafPane(root, preferredId)) return preferredId;
  const leaves = listLeafPanes(root);
  return leaves[0].id;
}

function insertTabIntoList(
  tabs: WorkspaceTab[],
  tab: WorkspaceTab,
  insertAtTabId?: string,
  edge: 'before' | 'after' = 'before'
): WorkspaceTab[] {
  const without = tabs.filter((t) => t.id !== tab.id);
  if (!insertAtTabId) {
    return [...without, tab];
  }
  const targetIdx = without.findIndex((t) => t.id === insertAtTabId);
  if (targetIdx === -1) {
    return [...without, tab];
  }
  const insertIdx = edge === 'after' ? targetIdx + 1 : targetIdx;
  const next = [...without];
  next.splice(insertIdx, 0, tab);
  return next;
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

export function updateSplitRatio(
  state: WorkspaceLayoutState,
  splitId: string,
  ratio: number
): WorkspaceLayoutState {
  const clamped = clampSplitRatio(ratio);
  const nextRoot = mapNode(state.root, (node) => {
    if (node.type === 'split' && node.id === splitId) {
      if (Math.abs(node.ratio - clamped) < 0.0005) return node;
      return { ...node, ratio: clamped };
    }
    return node;
  });
  if (nextRoot === state.root) return state;
  return { ...state, root: nextRoot };
}

function countWeightAlongDirection(
  node: WorkspaceLayoutNode,
  direction: SplitDirection
): number {
  if (node.type === 'leaf') return 1;
  if (node.direction === direction) {
    return (
      countWeightAlongDirection(node.first, direction) +
      countWeightAlongDirection(node.second, direction)
    );
  }
  return 1;
}

/**
 * Rebalances every split node proportionally so chained horizontal or vertical
 * splits share space evenly (e.g. 3 side-by-side panes become 33.3% each).
 */
export function equalizeSplitRatios(
  state: WorkspaceLayoutState
): WorkspaceLayoutState {
  const rebalance = (node: WorkspaceLayoutNode): WorkspaceLayoutNode => {
    if (node.type === 'leaf') return node;
    const first = rebalance(node.first);
    const second = rebalance(node.second);
    const firstWeight = countWeightAlongDirection(first, node.direction);
    const secondWeight = countWeightAlongDirection(second, node.direction);
    const targetRatio = clampSplitRatio(firstWeight / (firstWeight + secondWeight));
    if (
      first === node.first &&
      second === node.second &&
      Math.abs(node.ratio - targetRatio) < 0.0005
    ) {
      return node;
    }
    return { ...node, ratio: targetRatio, first, second };
  };

  const nextRoot = rebalance(state.root);
  if (nextRoot === state.root) return state;
  return { ...state, root: nextRoot };
}

/**
 * Merges all split panes back into a single pane while preserving every unique
 * open session and file tab and keeping the focused pane's active tab active.
 */
export function flattenLayout(state: WorkspaceLayoutState): WorkspaceLayoutState {
  const leaves = listLeafPanes(state.root);
  if (leaves.length <= 1) return state;

  const focused = getFocusedPane(state);
  const seen = new Set<string>();
  const mergedTabs: WorkspaceTab[] = [];
  for (const leaf of leaves) {
    for (const tab of leaf.tabs) {
      if (!seen.has(tab.id)) {
        seen.add(tab.id);
        mergedTabs.push(tab);
      }
    }
  }

  const activeTabId =
    focused.activeTabId && seen.has(focused.activeTabId)
      ? focused.activeTabId
      : mergedTabs[0]?.id ?? null;

  return {
    root: {
      type: 'leaf',
      id: focused.id,
      tabs: mergedTabs,
      activeTabId,
    },
    focusedPaneId: focused.id,
  };
}

/**
 * Resolves a drop target placement (`left` | `right` | `top` | `bottom` | `center`)
 * given a pane body's bounding box and pointer coordinates.
 */
export function resolveDropPlacement(
  rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
  clientX: number,
  clientY: number,
  edgeThreshold = 0.24
): DropPlacement {
  const relX = (clientX - rect.left) / Math.max(1, rect.width);
  const relY = (clientY - rect.top) / Math.max(1, rect.height);

  const distLeft = relX;
  const distRight = 1 - relX;
  const distTop = relY;
  const distBottom = 1 - relY;

  const minDist = Math.min(distLeft, distRight, distTop, distBottom);
  if (minDist > edgeThreshold) return 'center';

  if (minDist === distLeft) return 'left';
  if (minDist === distRight) return 'right';
  if (minDist === distTop) return 'top';
  return 'bottom';
}

export function pruneWorkspaceLayout(
  state: WorkspaceLayoutState,
  validSessionIds: Set<string>,
  validFilePaths?: Set<string> | null
): WorkspaceLayoutState {
  const pruneNode = (node: WorkspaceLayoutNode): WorkspaceLayoutNode | null => {
    if (node.type === 'leaf') {
      const nextTabs = node.tabs.filter((tab) => {
        if (tab.kind === 'session') return validSessionIds.has(tab.sessionId);
        if (validFilePaths) return validFilePaths.has(tab.filePath);
        return true;
      });
      if (nextTabs.length === 0) return null;
      const nextActive =
        node.activeTabId && nextTabs.some((t) => t.id === node.activeTabId)
          ? node.activeTabId
          : nextTabs[0].id;
      if (nextTabs.length === node.tabs.length && nextActive === node.activeTabId) {
        return node;
      }
      return { ...node, tabs: nextTabs, activeTabId: nextActive };
    }

    const first = pruneNode(node.first);
    const second = pruneNode(node.second);
    if (!first && !second) return null;
    if (!first) return second;
    if (!second) return first;
    if (first === node.first && second === node.second) return node;
    return { ...node, first, second };
  };

  const pruned = pruneNode(state.root);
  if (!pruned) {
    // Keep a single empty leaf pane if everything was pruned
    const firstLeaf = listLeafPanes(state.root)[0];
    return {
      root: {
        type: 'leaf',
        id: firstLeaf.id,
        tabs: [],
        activeTabId: null,
      },
      focusedPaneId: firstLeaf.id,
    };
  }
  const focusedPaneId = ensureValidFocusedPane(pruned, state.focusedPaneId);
  if (pruned === state.root && focusedPaneId === state.focusedPaneId) return state;
  return { root: pruned, focusedPaneId };
}

// ---- Per-project layout persistence ----

interface PersistedLayoutStore {
  version: 1;
  scopes: Record<string, { state: WorkspaceLayoutState; updatedAt: number }>;
}

export function buildLayoutScopeKey(projectId: string | null | undefined): string {
  return projectId ? `project:${projectId}` : 'general';
}

function isValidTab(raw: unknown): raw is WorkspaceTab {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  if (obj.kind === 'session') {
    return typeof obj.id === 'string' && typeof obj.sessionId === 'string' && obj.sessionId.length > 0;
  }
  if (obj.kind === 'file') {
    return typeof obj.id === 'string' && typeof obj.filePath === 'string' && obj.filePath.length > 0;
  }
  return false;
}

function isValidNode(raw: unknown, depth = 0): raw is WorkspaceLayoutNode {
  if (depth > 12 || !raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  if (obj.type === 'leaf') {
    return (
      typeof obj.id === 'string' &&
      obj.id.length > 0 &&
      Array.isArray(obj.tabs) &&
      obj.tabs.every(isValidTab) &&
      (obj.activeTabId === null || typeof obj.activeTabId === 'string')
    );
  }
  if (obj.type === 'split') {
    return (
      typeof obj.id === 'string' &&
      obj.id.length > 0 &&
      (obj.direction === 'horizontal' || obj.direction === 'vertical') &&
      typeof obj.ratio === 'number' &&
      isValidNode(obj.first, depth + 1) &&
      isValidNode(obj.second, depth + 1)
    );
  }
  return false;
}

function readLayoutStore(): PersistedLayoutStore {
  try {
    const raw = localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (!raw) return { version: 1, scopes: {} };
    const parsed = JSON.parse(raw) as Partial<PersistedLayoutStore>;
    if (parsed && parsed.version === 1 && parsed.scopes && typeof parsed.scopes === 'object') {
      return { version: 1, scopes: parsed.scopes };
    }
  } catch {
    // Ignore storage read/parse errors
  }
  return { version: 1, scopes: {} };
}

export function loadPersistedLayout(scopeKey: string): WorkspaceLayoutState | null {
  const store = readLayoutStore();
  const entry = store.scopes[scopeKey];
  if (!entry || !entry.state || !isValidNode(entry.state.root)) return null;
  const focusedPaneId = ensureValidFocusedPane(
    entry.state.root,
    typeof entry.state.focusedPaneId === 'string' ? entry.state.focusedPaneId : ''
  );
  return { root: entry.state.root, focusedPaneId };
}

export function savePersistedLayout(scopeKey: string, state: WorkspaceLayoutState): void {
  try {
    const store = readLayoutStore();
    store.scopes[scopeKey] = {
      state,
      updatedAt: Date.now(),
    };
    const keys = Object.keys(store.scopes);
    if (keys.length > MAX_PERSISTED_SCOPES) {
      keys
        .sort((a, b) => (store.scopes[a]?.updatedAt || 0) - (store.scopes[b]?.updatedAt || 0))
        .slice(0, keys.length - MAX_PERSISTED_SCOPES)
        .forEach((k) => {
          delete store.scopes[k];
        });
    }
    localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota/availability restrictions
  }
}
