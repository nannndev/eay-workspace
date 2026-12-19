import type {
  DropPlacement,
  SplitDirection,
  WorkspaceLayoutNode,
  WorkspaceLayoutState,
  WorkspaceTab,
} from './workspaceLayout';
import {
  clampSplitRatio,
  ensureValidFocusedPane,
  getFocusedPane,
  listLeafPanes,
  mapNode,
} from './workspaceLayoutTree';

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
