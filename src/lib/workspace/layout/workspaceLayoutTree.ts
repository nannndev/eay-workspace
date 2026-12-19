import type {
  WorkspaceLayoutNode,
  WorkspaceLayoutState,
  WorkspaceLeafPane,
  WorkspaceTab,
} from './workspaceLayout';

export const MIN_SPLIT_RATIO = 0.18;
export const MAX_SPLIT_RATIO = 0.82;

let idCounter = 0;
export function nextNodeId(prefix: 'pane' | 'split'): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter.toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

export function clampSplitRatio(ratio: number): number {
  if (!Number.isFinite(ratio)) return 0.5;
  return Math.max(MIN_SPLIT_RATIO, Math.min(MAX_SPLIT_RATIO, ratio));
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

export function mapNode(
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

export function updateLeaf(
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

export function removeLeafNode(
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

export function ensureValidFocusedPane(
  root: WorkspaceLayoutNode,
  preferredId: string
): string {
  if (findLeafPane(root, preferredId)) return preferredId;
  const leaves = listLeafPanes(root);
  return leaves[0].id;
}

export function insertTabIntoList(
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
