import {
  WorkspaceLayoutState,
  createInitialLayout,
  createSessionTab,
  findPaneWithTab,
  loadPersistedLayout,
  openTabInPane,
  pruneWorkspaceLayout,
  selectTabInPane,
  sessionTabId,
} from './workspaceLayout';

export const SPLIT_LAYOUT_VISIBLE_STORAGE_KEY = 'eay_workspace_split_layout_visible_v1';

export function hydrateLayoutForScope(
  scopeKey: string,
  activeSessionId: string,
  validSessionIds: Set<string>,
  hasFilesSupport: boolean
): WorkspaceLayoutState {
  const persisted = loadPersistedLayout(scopeKey);
  if (persisted) {
    let next = pruneWorkspaceLayout(
      persisted,
      validSessionIds,
      hasFilesSupport ? null : new Set<string>()
    );
    const activeTabId = sessionTabId(activeSessionId);
    const existingPane = findPaneWithTab(next.root, activeTabId);
    if (existingPane) {
      next = selectTabInPane(next, existingPane.id, activeTabId);
    } else {
      next = openTabInPane(next, next.focusedPaneId, createSessionTab(activeSessionId));
    }
    return next;
  }
  return createInitialLayout(activeSessionId);
}
