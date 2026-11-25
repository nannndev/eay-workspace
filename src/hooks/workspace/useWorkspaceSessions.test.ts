// @vitest-environment jsdom
import { renderHook, act } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useWorkspaceSessions } from './useWorkspaceSessions';
import { saveSessions, createSession } from '../../lib/workspace/workspaceStore';

vi.mock('../../lib/gateway', () => ({
  getGatewaySession: vi.fn(),
}));

import { getGatewaySession } from '../../lib/gateway';

describe('useWorkspaceSessions', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('preserves the last active session when navigating away from /workspace/:sessionId', () => {
    const s1 = createSession('vibe', 'prj_1', { id: 'sess_1', title: 'First chat' });
    const s2 = createSession('vibe', 'prj_2', { id: 'sess_2', title: 'Second chat' });
    saveSessions([s1, s2]);

    const { result, rerender } = renderHook(
      ({ id }: { id: string | undefined }) => useWorkspaceSessions(id),
      { initialProps: { id: 'sess_2' as string | undefined } }
    );

    expect(result.current.activeSession.id).toBe('sess_2');

    // Simulate navigating to /projects/prj_1 where sessionMatch is undefined
    rerender({ id: undefined });
    expect(result.current.activeSession.id).toBe('sess_2');

    // Simulate clicking sess_1 from /projects/prj_1
    rerender({ id: 'sess_1' });
    expect(result.current.activeSession.id).toBe('sess_1');
  });

  it('returns the existing local session id when importing a matching gateway session', async () => {
    const existing = createSession('general', 'prj_1', {
      id: 'gw_raw_id',
      title: 'Existing local',
    });
    saveSessions([existing]);

    vi.mocked(getGatewaySession).mockResolvedValue({
      id: 'gw_raw_id',
      session: 'ws_alias_id',
      project: 'prj_1',
      title: 'Updated title',
      messages: [{ role: 'user', content: 'hello', ts: 1700000000 }],
    });

    const { result } = renderHook(() => useWorkspaceSessions('gw_raw_id'));

    let returnedId: string | null = null;
    await act(async () => {
      returnedId = await result.current.importGatewaySession(
        { baseUrl: 'http://localhost:20129', adminToken: '', virtualKey: '' },
        {
          id: 'gw_raw_id',
          session: 'ws_alias_id',
          owner: 'user',
          project: 'prj_1',
          messages: 1,
        }
      );
    });

    expect(returnedId).toBe('gw_raw_id');
    expect(result.current.sessions.find((s) => s.id === returnedId)?.title).toBe('Updated title');
  });
});
