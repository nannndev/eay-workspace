// @vitest-environment jsdom
import { renderHook, act } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useWorkspaceSessions } from './useWorkspaceSessions';
import { saveSessions, createSession } from '../../lib/workspace/workspaceStore';

vi.mock('../../lib/gateway', () => ({
  getGatewaySession: vi.fn(),
  listWorkspaceSessions: vi.fn(),
  saveWorkspaceSession: vi.fn(),
  deleteWorkspaceSession: vi.fn(),
}));

import {
  deleteWorkspaceSession,
  getGatewaySession,
  listWorkspaceSessions,
  saveWorkspaceSession,
} from '../../lib/gateway';
import { waitFor } from '@testing-library/react';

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

  it('keeps the same list when an update changes nothing, so effects that update a session cannot loop', () => {
    saveSessions([createSession('vibe', null, { id: 'sess_1' })]);
    const { result } = renderHook(() => useWorkspaceSessions('sess_1'));
    const before = result.current.sessions;

    act(() => result.current.updateSessionById('sess_1', (s) => s));
    act(() => result.current.updateActiveSession((s) => s));
    expect(result.current.sessions).toBe(before);

    act(() => result.current.updateSessionById('sess_1', (s) => ({ ...s, title: 'New' })));
    expect(result.current.sessions[0].title).toBe('New');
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

  it('hydrates from the gateway DB, migrates local chats, writes changes through and deletes remotely', async () => {
    const cfg = { baseUrl: 'http://gw', adminToken: '', virtualKey: '' };
    const msg = { id: 'm1', role: 'user' as const, content: 'hi', createdAt: 1 };
    const localOnly = createSession('vibe', null, { id: 'local_1', messages: [msg], updatedAt: 10 });
    const remote = createSession('research', 'prj_9', { id: 'remote_1', messages: [msg], updatedAt: 20 });
    saveSessions([localOnly]);
    vi.mocked(listWorkspaceSessions).mockResolvedValue([remote]);
    vi.mocked(saveWorkspaceSession).mockResolvedValue();
    vi.mocked(deleteWorkspaceSession).mockResolvedValue();

    const { result } = renderHook(() => useWorkspaceSessions('remote_1', cfg, true));
    await waitFor(() => expect(result.current.syncedWithGateway).toBe(true));
    expect(result.current.sessions.map((x) => x.id)).toEqual(['remote_1', 'local_1']);
    await waitFor(() => expect(saveWorkspaceSession).toHaveBeenCalledWith(cfg, expect.objectContaining({ id: 'local_1' })));

    vi.mocked(saveWorkspaceSession).mockClear();
    act(() => result.current.renameSession('remote_1', 'Renamed'));
    await waitFor(
      () => expect(saveWorkspaceSession).toHaveBeenCalledWith(cfg, expect.objectContaining({ id: 'remote_1', title: 'Renamed' })),
      { timeout: 2000 }
    );

    act(() => {
      result.current.deleteSession('remote_1', null);
    });
    await waitFor(() => expect(deleteWorkspaceSession).toHaveBeenCalledWith(cfg, 'remote_1'));
  });
});
