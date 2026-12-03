import { GatewaySessionSummary, WorkspaceSession } from '../../types/gateway';

const SYNCED_IDS_KEY = 'eay_workspace_synced_ids_v1';

/** Ids this browser has seen in the gateway DB; lets a reload tell "deleted elsewhere" from "never uploaded". */
export function loadSyncedIds(): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(SYNCED_IDS_KEY) || '[]');
    return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export function saveSyncedIds(ids: Iterable<string>): void {
  try {
    localStorage.setItem(SYNCED_IDS_KEY, JSON.stringify([...ids]));
  } catch {
    // Ignore storage restrictions
  }
}

/** A brand-new chat nobody typed in yet; not worth a DB row until it has content. */
export function isPristine(s: WorkspaceSession): boolean {
  return s.messages.length === 0 && s.artifacts.length === 0;
}

export interface MergeResult {
  sessions: WorkspaceSession[];
  /** Local copies that are newer than (or missing from) the DB and must be uploaded. */
  toUpload: WorkspaceSession[];
}

/**
 * Merges the gateway DB with the browser cache. Newer `updatedAt` wins (tie: DB). A local-only
 * session is uploaded unless it was synced before, which means it was deleted elsewhere.
 */
export function mergeSessions(
  local: WorkspaceSession[],
  remote: WorkspaceSession[],
  syncedIds: Set<string>
): MergeResult {
  const remoteById = new Map(remote.map((r) => [r.id, r]));
  const localIds = new Set(local.map((l) => l.id));
  const toUpload: WorkspaceSession[] = [];
  const kept: WorkspaceSession[] = [];

  for (const l of local) {
    const r = remoteById.get(l.id);
    if (r) {
      if ((l.updatedAt || 0) > (r.updatedAt || 0)) {
        kept.push(l);
        toUpload.push(l);
      } else {
        kept.push(r);
      }
    } else if (!syncedIds.has(l.id)) {
      kept.push(l);
      if (!isPristine(l)) toUpload.push(l);
    }
  }
  const remoteOnly = remote
    .filter((r) => !localIds.has(r.id))
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  return { sessions: [...remoteOnly, ...kept], toUpload };
}

/**
 * Gateway sessions that are not already workspace chats. Workspace chats send their own id as
 * `x-eay-session-id`, so a gateway session named after a workspace chat is the same conversation.
 * What remains was started elsewhere (CLI, scripts, other apps) and is listed beside the chats.
 */
export function externalGatewaySessions(
  gateway: GatewaySessionSummary[],
  workspace: Pick<WorkspaceSession, 'id'>[],
): GatewaySessionSummary[] {
  const known = new Set(workspace.map((s) => s.id));
  return gateway.filter((g) => !known.has(g.session) && !known.has(g.id));
}
