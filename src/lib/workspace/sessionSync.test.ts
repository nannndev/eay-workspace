import { describe, expect, it } from 'vitest';
import { mergeSessions } from './sessionSync';
import { createSession } from './workspaceStore';
import { WorkspaceMessage } from '../../types/gateway';

const msg: WorkspaceMessage = { id: 'm', role: 'user', content: 'hi', createdAt: 1 };
const s = (id: string, updatedAt: number, withMsg = true) =>
  createSession('vibe', null, { id, updatedAt, messages: withMsg ? [msg] : [] });

describe('mergeSessions', () => {
  it('keeps the newer copy and uploads local-newer and never-synced sessions', () => {
    const local = [s('a', 5), s('b', 1), s('new', 3), s('blank', 3, false)];
    const remote = [s('a', 2), s('b', 4), s('remoteOnly', 9)];
    const { sessions, toUpload } = mergeSessions(local, remote, new Set(['a', 'b']));
    expect(sessions.map((x) => x.id)).toEqual(['remoteOnly', 'a', 'b', 'new', 'blank']);
    expect(sessions.find((x) => x.id === 'a')!.updatedAt).toBe(5);
    expect(sessions.find((x) => x.id === 'b')!.updatedAt).toBe(4);
    expect(toUpload.map((x) => x.id)).toEqual(['a', 'new']);
  });

  it('drops a local session that was synced before but is gone from the DB', () => {
    const { sessions, toUpload } = mergeSessions([s('gone', 1), s('keep', 1)], [s('keep', 1)], new Set(['gone', 'keep']));
    expect(sessions.map((x) => x.id)).toEqual(['keep']);
    expect(toUpload).toEqual([]);
  });
});
