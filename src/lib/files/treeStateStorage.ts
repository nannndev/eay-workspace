export const PROJECT_TREE_EXPANDED_STORAGE_KEY = 'eay_project_tree_expanded_v1';

const MAX_PERSISTED_SCOPES = 40;
const MAX_PATHS_PER_SCOPE = 500;

interface TreeScopeInput {
  projectId?: string | null;
  projectRoot?: string | null;
  localFolderName?: string | null;
}

/** Normalize a relative directory path (forward slashes, no leading/trailing slashes). */
export function normalizeTreePath(raw: string): string {
  return raw.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').trim();
}

/** Build a stable persistence scope key for either a gateway project or local browser folder. */
export function buildTreeScopeKey({
  projectId,
  projectRoot,
  localFolderName,
}: TreeScopeInput): string | null {
  if (localFolderName && localFolderName.trim()) {
    return `local:${localFolderName.trim()}`;
  }
  if (projectId && projectRoot) {
    return `project:${projectId}:${projectRoot}`;
  }
  return null;
}

function readStore(): Record<string, string[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(PROJECT_TREE_EXPANDED_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (Array.isArray(v)) {
        const paths = v
          .filter((item): item is string => typeof item === 'string')
          .map(normalizeTreePath)
          .filter(Boolean);
        clean[k] = Array.from(new Set(paths)).slice(0, MAX_PATHS_PER_SCOPE);
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function writeStore(store: Record<string, string[]>): void {
  if (typeof window === 'undefined') return;
  try {
    const entries = Object.entries(store);
    const trimmed =
      entries.length > MAX_PERSISTED_SCOPES
        ? Object.fromEntries(entries.slice(entries.length - MAX_PERSISTED_SCOPES))
        : store;
    window.localStorage.setItem(PROJECT_TREE_EXPANDED_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota or private mode failures
  }
}

/** Load persisted expanded folder paths for the given workspace scope. */
export function loadPersistedExpandedDirs(scopeKey: string | null): Set<string> {
  if (!scopeKey) return new Set();
  const store = readStore();
  return new Set(store[scopeKey] || []);
}

/** Persist the expanded folder paths for the given workspace scope (touches recency order). */
export function savePersistedExpandedDirs(scopeKey: string | null, expanded: Set<string>): void {
  if (!scopeKey) return;
  const store = readStore();
  // Delete and re-insert so most recently active workspaces stay at the end for LRU trimming
  delete store[scopeKey];
  const normalized = Array.from(
    new Set(Array.from(expanded).map(normalizeTreePath).filter(Boolean))
  )
    .sort((a, b) => a.localeCompare(b))
    .slice(0, MAX_PATHS_PER_SCOPE);
  store[scopeKey] = normalized;
  writeStore(store);
}

/**
 * Expand a set of persisted folder paths into all paths that need to be loaded
 * (including any ancestor directories), ordered shallowest-first.
 */
export function collectDirectoriesToHydrate(expanded: Set<string>): string[] {
  const needed = new Set<string>();
  for (const raw of expanded) {
    const norm = normalizeTreePath(raw);
    if (!norm) continue;
    const parts = norm.split('/').filter(Boolean);
    let acc = '';
    for (const part of parts) {
      acc = acc ? `${acc}/${part}` : part;
      needed.add(acc);
    }
  }
  return Array.from(needed).sort((a, b) => {
    const depthDiff = a.split('/').length - b.split('/').length;
    return depthDiff !== 0 ? depthDiff : a.localeCompare(b);
  });
}

/** Remap expanded folder paths when a directory is renamed or moved. */
export function remapExpandedPaths(
  expanded: Set<string>,
  fromPath: string,
  toPath: string
): Set<string> {
  const from = normalizeTreePath(fromPath);
  const to = normalizeTreePath(toPath);
  if (!from || !to || from === to) return expanded;

  let changed = false;
  const next = new Set<string>();
  for (const p of expanded) {
    if (p === from) {
      next.add(to);
      changed = true;
    } else if (p.startsWith(`${from}/`)) {
      next.add(`${to}${p.slice(from.length)}`);
      changed = true;
    } else {
      next.add(p);
    }
  }
  return changed ? next : expanded;
}

/** Remove a deleted directory and any of its nested descendants from the expanded set. */
export function pruneDeletedExpandedPaths(
  expanded: Set<string>,
  deletedPath: string
): Set<string> {
  const target = normalizeTreePath(deletedPath);
  if (!target) return expanded;

  let changed = false;
  const next = new Set<string>();
  for (const p of expanded) {
    if (p === target || p.startsWith(`${target}/`)) {
      changed = true;
    } else {
      next.add(p);
    }
  }
  return changed ? next : expanded;
}
