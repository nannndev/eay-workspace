export const DND_ITEM_TYPES = {
  TREE_ENTRY: 'EAY_PROJECT_TREE_ENTRY',
  WORKSPACE_TAB: 'EAY_WORKSPACE_FILE_TAB',
  WORKSPACE_PANE_TAB: 'EAY_WORKSPACE_PANE_TAB',
  SIDEBAR_SESSION: 'EAY_SIDEBAR_SESSION',
} as const;

export interface TreeEntryDragItem {
  type: typeof DND_ITEM_TYPES.TREE_ENTRY;
  path: string;
  name: string;
  isDir: boolean;
}

export interface WorkspaceTabDragItem {
  type: typeof DND_ITEM_TYPES.WORKSPACE_TAB;
  path: string;
}

export interface WorkspacePaneTabDragItem {
  type: typeof DND_ITEM_TYPES.WORKSPACE_PANE_TAB;
  paneId: string;
  tabId: string;
  kind: 'session' | 'file';
  sessionId?: string;
  filePath?: string;
}

export interface SidebarSessionDragItem {
  type: typeof DND_ITEM_TYPES.SIDEBAR_SESSION;
  sessionId: string;
  projectId: string | null;
}

export function normalizeRelPath(raw: string): string {
  return raw.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
}

export function getParentDirPath(relPath: string): string {
  const clean = normalizeRelPath(relPath);
  const idx = clean.lastIndexOf('/');
  return idx === -1 ? '' : clean.slice(0, idx);
}

/**
 * Computes the destination path when dragging a file or folder into `targetDirPath`.
 * Returns `null` when the move is a no-op or illegal (e.g. dropping a folder into itself).
 */
export function resolveTreeDropDestination(
  sourcePath: string,
  sourceIsDir: boolean,
  targetDirPath: string
): string | null {
  const cleanSource = normalizeRelPath(sourcePath);
  const cleanTargetDir = normalizeRelPath(targetDirPath);
  if (!cleanSource) return null;

  const entryName = cleanSource.split('/').pop();
  if (!entryName) return null;

  // Prevent moving a folder into itself or one of its own descendants
  if (
    sourceIsDir &&
    (cleanTargetDir === cleanSource || cleanTargetDir.startsWith(`${cleanSource}/`))
  ) {
    return null;
  }

  const dest = cleanTargetDir ? `${cleanTargetDir}/${entryName}` : entryName;
  if (dest === cleanSource) return null;
  return dest;
}

/**
 * Reorders a list of items that have a unique `path` field, placing `fromPath`
 * immediately before or after `toPath`.
 */
export function reorderByPath<T extends { path: string }>(
  items: T[],
  fromPath: string,
  toPath: string,
  edge: 'before' | 'after' = 'before'
): T[] {
  if (fromPath === toPath) return items;
  const fromIdx = items.findIndex((i) => i.path === fromPath);
  const toIdx = items.findIndex((i) => i.path === toPath);
  if (fromIdx === -1 || toIdx === -1) return items;

  const next = [...items];
  const [moved] = next.splice(fromIdx, 1);
  const adjustedTargetIdx = next.findIndex((i) => i.path === toPath);
  if (adjustedTargetIdx === -1) return items;

  const insertAt = edge === 'after' ? adjustedTargetIdx + 1 : adjustedTargetIdx;
  next.splice(insertAt, 0, moved);
  return next;
}
