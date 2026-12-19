import type { WorkspaceLayoutNode, WorkspaceLayoutState, WorkspaceTab } from './workspaceLayout';
import { ensureValidFocusedPane } from './workspaceLayoutTree';

const LAYOUT_STORAGE_KEY = 'eay_workspace_layout_v1';
const MAX_PERSISTED_SCOPES = 24;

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
