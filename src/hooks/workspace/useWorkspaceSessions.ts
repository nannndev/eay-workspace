import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  GatewayConfig,
  GatewaySessionDetail,
  GatewaySessionSummary,
  WorkspaceMessage,
  WorkspaceMode,
  WorkspaceSession,
} from '../../types/gateway';
import {
  deleteWorkspaceSession,
  getGatewaySession,
  listWorkspaceSessions,
  saveWorkspaceSession,
} from '../../lib/gateway';
import { isPristine, loadSyncedIds, mergeSessions, saveSyncedIds } from '../../lib/workspace/sessionSync';
import { createSession, loadSessions, saveSessions } from '../../lib/workspace/workspaceStore';
import { buildBranchSession, ForkSessionOptions } from '../../lib/workspace/sessionExport';

const SAVE_DEBOUNCE_MS = 800;

/** Apply `updater` to one session. Returns the same list when nothing changed, so React skips the render. */
function updateOne(
  list: WorkspaceSession[],
  id: string,
  updater: (prev: WorkspaceSession) => WorkspaceSession
): WorkspaceSession[] {
  const next = list.map((s) => (s.id === id ? updater(s) : s));
  return next.every((s, i) => s === list[i]) ? list : next;
}

/**
 * Workspace chat sessions, stored in the gateway DB (`/gateway/workspace/sessions`) with
 * localStorage as an offline cache. Pass `config` to sync; without it the hook is browser-only.
 * Also imports gateway conversation-memory sessions.
 * The active session id comes from the URL (`/workspace/:sessionId`); actions that change which
 * session is active return the id to navigate to.
 */
export function useWorkspaceSessions(activeSessionId: string | undefined, config?: GatewayConfig, connected = false) {
  const [sessions, setSessions] = useState<WorkspaceSession[]>(() => loadSessions());
  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;

  // Remember the last valid session ID so leaving `/workspace/:id` (e.g. to `/projects/:id`
  // or `/agents`) does not snap `activeSession` back to `sessions[0]`.
  const lastValidSessionIdRef = useRef<string | undefined>(activeSessionId);

  // Debounced write to localStorage so high-frequency streaming chunks never block the main thread
  // with synchronous JSON.stringify of all sessions on every token.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveSessions(sessionsRef.current);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [sessions]);

  useEffect(() => {
    const flush = () => saveSessions(sessionsRef.current);
    window.addEventListener('beforeunload', flush);
    return () => {
      window.removeEventListener('beforeunload', flush);
      flush();
    };
  }, []);

  // ---- Gateway DB sync ----
  const configRef = useRef(config);
  configRef.current = config;
  /** Last session object sent to (or loaded from) the DB, by id; identity tells what changed. */
  const syncedRef = useRef(new Map<string, WorkspaceSession>());
  const syncedIdsRef = useRef<Set<string>>(loadSyncedIds());
  const [hydrated, setHydrated] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const markSynced = useCallback((id: string, s: WorkspaceSession | null) => {
    if (s) {
      syncedRef.current.set(id, s);
      syncedIdsRef.current.add(id);
    } else {
      syncedRef.current.delete(id);
      syncedIdsRef.current.delete(id);
    }
    saveSyncedIds(syncedIdsRef.current);
  }, []);

  const upload = useCallback(
    async (s: WorkspaceSession) => {
      const cfg = configRef.current;
      if (!cfg) return;
      try {
        await saveWorkspaceSession(cfg, s);
        markSynced(s.id, s);
        setSyncError(null);
      } catch (e) {
        setSyncError(e instanceof Error ? e.message : 'Failed to save session to gateway');
      }
    },
    [markSynced]
  );

  // Load from the DB once the gateway is reachable; merge with (and migrate) the browser cache.
  useEffect(() => {
    if (!config || !connected || hydrated) return;
    let cancelled = false;
    listWorkspaceSessions(config)
      .then((remote) => {
        if (cancelled) return;
        const { sessions: merged, toUpload } = mergeSessions(sessionsRef.current, remote, syncedIdsRef.current);
        for (const r of remote) {
          const kept = merged.find((m) => m.id === r.id);
          if (kept === r) markSynced(r.id, r);
        }
        // Drop ids that vanished from the DB so they are not mistaken for deletions later.
        for (const id of [...syncedIdsRef.current]) {
          if (!remote.some((r) => r.id === id)) syncedIdsRef.current.delete(id);
        }
        saveSyncedIds(syncedIdsRef.current);
        setSessions(merged.length > 0 ? merged : [createSession('vibe')]);
        setHydrated(true);
        for (const s of toUpload) void upload(s);
      })
      .catch((e) => {
        // Old gateway without the endpoint, or offline: stay on the browser cache.
        if (!cancelled) setSyncError(e instanceof Error ? e.message : 'Failed to load sessions from gateway');
      });
    return () => {
      cancelled = true;
    };
  }, [config, connected, hydrated, markSynced, upload]);

  // Debounced write-through of changed sessions after hydration.
  useEffect(() => {
    if (!hydrated || !connected) return;
    const timer = window.setTimeout(() => {
      for (const s of sessionsRef.current) {
        if (syncedRef.current.get(s.id) === s) continue;
        if (isPristine(s) && !syncedIdsRef.current.has(s.id)) continue;
        void upload(s);
      }
    }, SAVE_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [sessions, hydrated, connected, upload]);

  const removeRemote = useCallback(
    (id: string) => {
      const cfg = configRef.current;
      if (!cfg || !syncedIdsRef.current.has(id)) return;
      deleteWorkspaceSession(cfg, id)
        .then(() => markSynced(id, null))
        .catch((e) => setSyncError(e instanceof Error ? e.message : 'Failed to delete session from gateway'));
    },
    [markSynced]
  );

  const activeSession = useMemo(() => {
    if (activeSessionId) {
      const matched = sessions.find((s) => s.id === activeSessionId);
      if (matched) {
        lastValidSessionIdRef.current = matched.id;
        return matched;
      }
    }
    if (lastValidSessionIdRef.current) {
      const last = sessions.find((s) => s.id === lastValidSessionIdRef.current);
      if (last) return last;
    }
    return sessions[0];
  }, [sessions, activeSessionId]);

  const updateActiveSession = useCallback(
    (updater: (prev: WorkspaceSession) => WorkspaceSession) => {
      setSessions((prev) => updateOne(prev, activeSession.id, updater));
    },
    [activeSession.id]
  );

  const updateSessionById = useCallback(
    (sessionId: string, updater: (prev: WorkspaceSession) => WorkspaceSession) => {
      setSessions((prev) => updateOne(prev, sessionId, updater));
    },
    []
  );

  /** Create a session and return its id. */
  const addSession = useCallback(
    (mode: WorkspaceMode, projectId: string | null, overrides: Partial<WorkspaceSession> = {}) => {
      const fresh = createSession(mode, projectId, overrides);
      sessionsRef.current = [fresh, ...sessionsRef.current];
      setSessions((prev) => [fresh, ...prev]);
      return fresh.id;
    },
    []
  );

  /**
   * Fork/branch an existing session up to a specific message ID or message count without
   * mutating the source thread. Returns the new branch session ID, or null if not found.
   */
  const forkSession = useCallback(
    (sourceId: string, options: Omit<ForkSessionOptions, 'existingBranchCount'> = {}): string | null => {
      const source = sessions.find((s) => s.id === sourceId);
      if (!source) return null;
      const existingBranchCount = sessions.filter((s) => s.parentSessionId === source.id).length;
      const branched = buildBranchSession(source, { ...options, existingBranchCount });
      setSessions((prev) => {
        const sourceIdx = prev.findIndex((s) => s.id === source.id);
        if (sourceIdx === -1) return [branched, ...prev];
        const next = [...prev];
        next.splice(sourceIdx + 1, 0, branched);
        return next;
      });
      return branched.id;
    },
    [sessions]
  );

  /** Insert an already-parsed imported session into local sessions and return its ID. */
  const importJsonSession = useCallback((imported: WorkspaceSession): string => {
    setSessions((prev) => [imported, ...prev]);
    return imported.id;
  }, []);

  const renameSession = useCallback((id: string, title: string) => {
    setSessions((prev) => prev.map((x) => (x.id === id ? { ...x, title } : x)));
  }, []);

  /**
   * Delete a chat; the list is never left empty. Returns the id to show next when the deleted
   * chat was the active one, otherwise null.
   */
  const deleteSession = useCallback(
    (id: string, fallbackProjectId: string | null): string | null => {
      const remaining = sessions.filter((s) => s.id !== id);
      const next = remaining.length === 0 ? [createSession('vibe', fallbackProjectId)] : remaining;
      setSessions(next);
      removeRemote(id);
      return activeSession.id === id ? next[0].id : null;
    },
    [sessions, activeSession.id, removeRemote]
  );

  /** Fetch a gateway session and merge it into the local list. Returns its local id, or null on failure. */
  const importGatewaySession = useCallback(
    async (config: GatewayConfig, summary: GatewaySessionSummary): Promise<string | null> => {
      let detail: GatewaySessionDetail;
      try {
        detail = await getGatewaySession(config, summary.id);
      } catch {
        return null;
      }
      const messages: WorkspaceMessage[] = (detail.messages || [])
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .map((m, idx) => ({
          id: `gw_${summary.id}_${idx}`,
          role: m.role,
          content:
            typeof m.content === 'string'
              ? m.content
              : Array.isArray(m.content)
              ? m.content.map((p) => p.text || '').join('\n')
              : '',
          createdAt: m.ts ? m.ts * 1000 : Date.now(),
        }));
      const firstUser = messages.find((m) => m.role === 'user')?.content;
      const title =
        detail.title ||
        summary.title ||
        (firstUser
          ? firstUser.slice(0, 40) + (firstUser.length > 40 ? '...' : '')
          : summary.session || summary.id);
      const existingNow = sessionsRef.current.find(
        (s) => s.id === summary.session || s.id === summary.id
      );
      const localId = existingNow?.id || summary.session || summary.id;

      setSessions((prev) => {
        const existing = prev.find(
          (s) => s.id === localId || s.id === summary.session || s.id === summary.id
        );
        if (existing) {
          return prev.map((s) =>
            s.id === existing.id
              ? {
                  ...s,
                  title,
                  projectId: detail.project ?? summary.project ?? s.projectId,
                  teamId: detail.team ?? summary.team ?? s.teamId,
                  messages,
                  updatedAt: Date.now(),
                }
              : s
          );
        }
        const imported = createSession('general', detail.project ?? summary.project ?? null, {
          id: localId,
          title,
          teamId: detail.team ?? summary.team ?? null,
          messages,
        });
        return [imported, ...prev];
      });
      return localId;
    },
    []
  );

  const refreshFromGateway = useCallback(async () => {
    const cfg = configRef.current;
    if (!cfg || !connected) return;
    try {
      const remote = await listWorkspaceSessions(cfg);
      if (!remote.length) return;
      setSessions((prev) => {
        const byId = new Map(prev.map((s) => [s.id, s]));
        let changed = false;
        for (const r of remote) {
          const existing = byId.get(r.id);
          if (!existing || (r.updatedAt || 0) > (existing.updatedAt || 0)) {
            byId.set(r.id, r);
            markSynced(r.id, r);
            changed = true;
          }
        }
        if (!changed) return prev;
        return Array.from(byId.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      });
    } catch {
      // Ignore transient network errors
    }
  }, [connected, markSynced]);

  return {
    sessions,
    activeSession,
    updateActiveSession,
    updateSessionById,
    addSession,
    forkSession,
    importJsonSession,
    renameSession,
    deleteSession,
    importGatewaySession,
    refreshFromGateway,
    /** True once sessions were loaded from the gateway DB. */
    syncedWithGateway: hydrated,
    syncError,
  };
}
