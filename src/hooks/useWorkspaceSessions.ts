import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  GatewayConfig,
  GatewaySessionDetail,
  GatewaySessionSummary,
  WorkspaceMessage,
  WorkspaceMode,
  WorkspaceSession,
} from '../types/gateway';
import { getGatewaySession } from '../lib/gatewayClient';
import { createSession, loadSessions, saveSessions } from '../lib/workspaceStore';

/**
 * Browser-local chat sessions (persisted to localStorage) plus import of gateway-stored sessions.
 * The active session id comes from the URL (`/workspace/:sessionId`); actions that change which
 * session is active return the id to navigate to.
 */
export function useWorkspaceSessions(activeSessionId: string | undefined) {
  const [sessions, setSessions] = useState<WorkspaceSession[]>(() => loadSessions());

  useEffect(() => {
    saveSessions(sessions);
  }, [sessions]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) || sessions[0],
    [sessions, activeSessionId]
  );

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
      const localId = summary.session || summary.id;

      setSessions((prev) => {
        const existing = prev.find((s) => s.id === summary.session || s.id === summary.id);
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
    renameSession,
    deleteSession,
    importGatewaySession,
  };
}
