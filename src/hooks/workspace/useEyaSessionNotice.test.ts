// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import {
  pickRunningSessionNotice,
  useEyaSessionNotice,
} from './useEyaSessionNotice';
import type { GatewayEvent, WorkspaceSession } from '../../types/gateway';

function makeSession(overrides: Partial<WorkspaceSession> = {}): WorkspaceSession {
  return {
    id: 'sess-1',
    projectId: 'proj-1',
    teamId: null,
    title: 'Build API server',
    mode: 'vibe',
    model: 'gpt-4.1',
    protocol: 'responses',
    skills: [],
    mcpServers: [],
    reasoningEffort: 'medium',
    redactSecrets: true,
    maxContextChars: 32000,
    temperature: 0.7,
    messages: [],
    artifacts: [],
    activeArtifactId: null,
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('pickRunningSessionNotice', () => {
  it('prefers a background running session when multiple sessions run concurrently', () => {
    const s1 = makeSession({ id: 'sess-1', title: 'Current Chat' });
    const s2 = makeSession({ id: 'sess-2', projectId: 'proj-2', title: 'Background Build' });

    const notice = pickRunningSessionNotice(
      [s1, s2],
      { 'sess-1': 'run-1', 'sess-2': 'run-2' },
      'sess-1'
    );

    expect(notice).toMatchObject({
      sessionId: 'sess-2',
      projectId: 'proj-2',
      title: 'Background Build',
      kind: 'running',
    });
  });
});

describe('useEyaSessionNotice', () => {
  it('emits a running notice and transitions to a done notice when a session stream finishes', () => {
    vi.useFakeTimers();
    const s1 = makeSession({
      id: 'sess-1',
      projectId: 'proj-a',
      title: 'Refactor Auth',
      messages: [
        { id: 'm1', role: 'user', content: 'Refactor auth', createdAt: 1 },
        { id: 'm2', role: 'assistant', content: 'All done!', createdAt: 2 },
      ],
    });

    const { result, rerender } = renderHook(
      ({ activeRuns }: { activeRuns: Record<string, string> }) =>
        useEyaSessionNotice({
          sessions: [s1],
          activeSessionId: 'sess-other',
          activeRunsBySession: activeRuns,
          doneRetentionMs: 5000,
        }),
      { initialProps: { activeRuns: { 'sess-1': 'run-42' } as Record<string, string> } }
    );

    expect(result.current.sessionNotice).toMatchObject({
      sessionId: 'sess-1',
      projectId: 'proj-a',
      title: 'Refactor Auth',
      kind: 'running',
    });

    // Stream finishes -> transitions to "done"
    rerender({ activeRuns: {} });
    expect(result.current.sessionNotice).toMatchObject({
      sessionId: 'sess-1',
      projectId: 'proj-a',
      title: 'Refactor Auth',
      kind: 'done',
    });

    // Auto-fades after doneRetentionMs
    act(() => {
      vi.advanceTimersByTime(5100);
    });
    expect(result.current.sessionNotice).toBeNull();
  });

  it('emits an error notice when a finished session ended with an assistant error and supports dismissal', () => {
    const errored = makeSession({
      id: 'sess-err',
      title: 'Deploy Script',
      messages: [
        { id: 'm1', role: 'assistant', content: '', error: 'Timeout', createdAt: 2 },
      ],
    });

    const { result, rerender } = renderHook(
      ({ activeRuns }: { activeRuns: Record<string, string> }) =>
        useEyaSessionNotice({
          sessions: [errored],
          activeRunsBySession: activeRuns,
        }),
      { initialProps: { activeRuns: { 'sess-err': 'run-err' } as Record<string, string> } }
    );

    rerender({ activeRuns: {} });
    expect(result.current.sessionNotice).toMatchObject({
      sessionId: 'sess-err',
      title: 'Deploy Script',
      kind: 'error',
    });

    act(() => {
      result.current.dismissSessionNotice();
    });
    expect(result.current.sessionNotice).toBeNull();
  });

  it('detects server-side task_run_finished events from liveEvents', () => {
    const taskSession = makeSession({
      id: 'task-sess-9',
      projectId: 'proj-task',
      title: 'Nightly QA Check',
    });

    const { result, rerender } = renderHook(
      ({ liveEvents }: { liveEvents: GatewayEvent[] }) =>
        useEyaSessionNotice({
          sessions: [taskSession],
          activeRunsBySession: {},
          liveEvents,
        }),
      { initialProps: { liveEvents: [] as GatewayEvent[] } }
    );

    expect(result.current.sessionNotice).toBeNull();

    rerender({
      liveEvents: [
        {
          id: 'ev-task-done',
          phase: 'task_run_finished',
          ts: 12345,
          meta: { session_id: 'task-sess-9', status: 'done' },
        },
      ],
    });

    expect(result.current.sessionNotice).toMatchObject({
      sessionId: 'task-sess-9',
      projectId: 'proj-task',
      title: 'Nightly QA Check',
      kind: 'done',
    });
  });
});
