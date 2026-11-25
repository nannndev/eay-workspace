import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  GatewayConfig,
  GatewaySessionDetail,
  GatewaySessionSummary,
  WorkspaceMessage,
  WorkspaceMode,
  WorkspaceSession,
} from '../../types/gateway';
import { getGatewaySession } from '../../lib/gateway';
import { createSession, loadSessions, saveSessions } from '../../lib/workspace/workspaceStore';
import { buildBranchSession, ForkSessionOptions } from '../../lib/workspace/sessionExport';

/**
 * Browser-local chat sessions (persisted to localStorage) plus import of gateway-stored sessions.
 * The active session id comes from the URL (`/workspace/:sessionId`); actions that change which
 * session is active return the id to navigate to.
 */
export function useWorkspaceSessions(activeSessionId: string | undefined) {
  const [sessions, setSessions] = useState<WorkspaceSession[]>(() => loadSessions());
  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;

  // Remember the last valid session ID so leaving `/workspace/:id` (e.g. to `/projects/:id`
  // or `/agents`) does not snap `activeSession` back to `sessions[0]`.
  const lastValidSessionIdRef = useRef<string | undefined>(activeSessionId);

  useEffect(() => {
    saveSessions(sessions);
  }, [sessions]);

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
      setSessions((prev) => prev.map((s) => (s.id === activeSession.id ? updater(s) : s)));
    },
    [activeSession.id]
  );

  const updateSessionById = useCallback(
    (sessionId: string, updater: (prev: WorkspaceSession) => WorkspaceSession) => {
      setSessions((prev) => prev.map((s) => (s.id === sessionId ? updater(s) : s)));
    },
    []
  );

  /** Create a session and return its id. */
  const addSession = useCallback(
    (mode: WorkspaceMode, projectId: string | null, overrides: Partial<WorkspaceSession> = {}) => {
      const fresh = createSession(mode, projectId, overrides);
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
      return activeSession.id === id ? next[0].id : null;
    },
    [sessions, activeSession.id]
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
  };
}
