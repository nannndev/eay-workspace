import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GatewayEvent, WorkspaceSession } from '../../types/gateway';

export type EyaSessionNoticeKind = 'running' | 'done' | 'error';

export interface EyaSessionNotice {
  id: string;
  sessionId: string;
  projectId: string | null;
  title: string;
  kind: EyaSessionNoticeKind;
  updatedAt: number;
}

export interface UseEyaSessionNoticeOptions {
  sessions: WorkspaceSession[];
  activeSessionId?: string;
  activeRunsBySession: Record<string, string>;
  liveEvents?: GatewayEvent[];
  /** How long a finished/error session notice stays visible before gently fading (default 15s) */
  doneRetentionMs?: number;
}

const DEFAULT_DONE_RETENTION_MS = 15_000;

function formatSessionTitle(title?: string | null): string {
  const clean = (title || '').trim();
  return clean || 'Untitled session';
}

/**
 * Resolves the highest-priority running session notice from active chat streams,
 * preferring background sessions over the currently viewed session when multiple run.
 */
export function pickRunningSessionNotice(
  sessions: WorkspaceSession[],
  activeRunsBySession: Record<string, string>,
  activeSessionId?: string
): EyaSessionNotice | null {
  const runningIds = Object.keys(activeRunsBySession);
  if (runningIds.length === 0) return null;

  // Prefer a background session if one is running while the user is elsewhere
  const preferredId =
    runningIds.find((sid) => sid !== activeSessionId) ?? runningIds[0];
  const session = sessions.find((s) => s.id === preferredId);
  const runId = activeRunsBySession[preferredId] || preferredId;

  return {
    id: `running:${preferredId}:${runId}`,
    sessionId: preferredId,
    projectId: session?.projectId ?? null,
    title: formatSessionTitle(session?.title),
    kind: 'running',
    updatedAt: session?.updatedAt ?? Date.now(),
  };
}

/**
 * Tracks workspace sessions that are currently running or have just finished (or errored)
 * so Eya can show a clickable speech bubble that jumps straight to that session.
 */
export function useEyaSessionNotice({
  sessions,
  activeSessionId,
  activeRunsBySession,
  liveEvents = [],
  doneRetentionMs = DEFAULT_DONE_RETENTION_MS,
}: UseEyaSessionNoticeOptions) {
  const [completedNotice, setCompletedNotice] = useState<EyaSessionNotice | null>(null);
  const [dismissedNoticeId, setDismissedNoticeId] = useState<string | null>(null);

  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;

  const prevRunsRef = useRef<Record<string, string>>(activeRunsBySession);
  const lastTaskEventKeyRef = useRef<string>('');
  const retentionTimerRef = useRef<number | null>(null);

  const pushCompletedNotice = useCallback(
    (notice: EyaSessionNotice) => {
      setCompletedNotice(notice);
      setDismissedNoticeId(null);
      if (retentionTimerRef.current !== null) {
        window.clearTimeout(retentionTimerRef.current);
      }
      if (doneRetentionMs > 0) {
        retentionTimerRef.current = window.setTimeout(() => {
          setCompletedNotice((cur) => (cur?.id === notice.id ? null : cur));
        }, doneRetentionMs);
      }
    },
    [doneRetentionMs]
  );

  // Detect transitions from running -> finished/errored in local chat streams
  useEffect(() => {
    const prevRuns = prevRunsRef.current;
    const finishedSessionIds = Object.keys(prevRuns).filter(
      (sid) => !activeRunsBySession[sid]
    );
    prevRunsRef.current = activeRunsBySession;

    if (finishedSessionIds.length === 0) return;

    const latestSid = finishedSessionIds[finishedSessionIds.length - 1];
    const finishedRunId = prevRuns[latestSid] || String(Date.now());
    const session = sessionsRef.current.find((s) => s.id === latestSid);
    const lastAssistant = [...(session?.messages ?? [])]
      .reverse()
      .find((m) => m.role === 'assistant');

    // Don't notify as "done" if user explicitly aborted with no error? Actually show done cleanly unless aborted
    const wasAborted =
      !lastAssistant?.error &&
      lastAssistant?.content?.trim() === 'Generation stopped.';
    if (wasAborted) return;

    const kind: EyaSessionNoticeKind = lastAssistant?.error ? 'error' : 'done';

    pushCompletedNotice({
      id: `${kind}:${latestSid}:${finishedRunId}`,
      sessionId: latestSid,
      projectId: session?.projectId ?? null,
      title: formatSessionTitle(session?.title),
      kind,
      updatedAt: Date.now(),
    });
  }, [activeRunsBySession, pushCompletedNotice]);

  // Also detect server-side task session completions via gateway liveEvents
  const latestEvent = liveEvents.length > 0 ? liveEvents[0] : null;
  const latestEventKey = latestEvent
    ? `${latestEvent.id || ''}:${latestEvent.phase}:${latestEvent.ts ?? 0}`
    : '';

  useEffect(() => {
    if (!latestEvent || !latestEventKey || latestEventKey === lastTaskEventKeyRef.current) {
      return;
    }
    if (latestEvent.phase !== 'task_run_finished') return;
    lastTaskEventKeyRef.current = latestEventKey;

    const meta = latestEvent.meta;
    const rawSessionId =
      typeof meta?.session_id === 'string' && meta.session_id.trim()
        ? meta.session_id.trim()
        : null;
    if (!rawSessionId) return;

    const session = sessionsRef.current.find((s) => s.id === rawSessionId);
    const hasErr =
      meta?.status === 'failed' ||
      meta?.status === 'error' ||
      Boolean(meta?.error);
    const kind: EyaSessionNoticeKind = hasErr ? 'error' : 'done';
    const metaTitle =
      typeof meta?.task_title === 'string'
        ? meta.task_title
        : typeof meta?.title === 'string'
        ? meta.title
        : undefined;

    pushCompletedNotice({
      id: `${kind}:${rawSessionId}:${latestEventKey}`,
      sessionId: rawSessionId,
      projectId: session?.projectId ?? null,
      title: formatSessionTitle(session?.title || metaTitle),
      kind,
      updatedAt: Date.now(),
    });
  }, [latestEvent, latestEventKey, pushCompletedNotice]);

  // Cleanup retention timer on unmount
  useEffect(() => {
    return () => {
      if (retentionTimerRef.current !== null) {
        window.clearTimeout(retentionTimerRef.current);
      }
    };
  }, []);

  const runningNotice = useMemo(
    () => pickRunningSessionNotice(sessions, activeRunsBySession, activeSessionId),
    [sessions, activeRunsBySession, activeSessionId]
  );

  // Recently completed/errored session takes precedence over currently running so "Session done!" is never missed
  const activeNotice = useMemo<EyaSessionNotice | null>(() => {
    if (completedNotice && completedNotice.id !== dismissedNoticeId) {
      return completedNotice;
    }
    if (runningNotice && runningNotice.id !== dismissedNoticeId) {
      return runningNotice;
    }
    return null;
  }, [completedNotice, runningNotice, dismissedNoticeId]);

  const dismissNotice = useCallback(() => {
    if (!activeNotice) return;
    setDismissedNoticeId(activeNotice.id);
    if (completedNotice?.id === activeNotice.id) {
      setCompletedNotice(null);
    }
  }, [activeNotice, completedNotice]);

  return {
    sessionNotice: activeNotice,
    dismissSessionNotice: dismissNotice,
  };
}
