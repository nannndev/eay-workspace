// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useChatStream } from './useChatStream';
import { createSession } from '../../lib/workspace/workspaceStore';
import type { GatewayConfig, WorkspaceSession } from '../../types/gateway';

const createProjectCheckpointMock = vi.fn();
const streamChatCompletionMock = vi.fn();
const cancelSubagentMock = vi.fn();

vi.mock('../../lib/gateway', () => ({
  createProjectCheckpoint: (...args: unknown[]) => createProjectCheckpointMock(...args),
  streamChatCompletion: (...args: unknown[]) => streamChatCompletionMock(...args),
  cancelSubagent: (...args: unknown[]) => cancelSubagentMock(...args),
}));

const config: GatewayConfig = {
  baseUrl: 'http://127.0.0.1:20129',
  adminToken: '',
  virtualKey: '',
};

function makeSession(overrides: Partial<WorkspaceSession> = {}): WorkspaceSession {
  return createSession('vibe', 'prj_1', {
    id: 'sess_1',
    title: 'New Session',
    model: 'auto',
    protocol: 'chat_completions',
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  });
}

describe('useChatStream', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cancelSubagentMock.mockResolvedValue(undefined);
  });

  it('commits user message and streaming state immediately before project checkpoint resolves', async () => {
    let resolveCheckpoint!: (value: { id: string } | null) => void;
    createProjectCheckpointMock.mockReturnValue(
      new Promise<{ id: string } | null>((resolve) => {
        resolveCheckpoint = resolve;
      })
    );
    streamChatCompletionMock.mockImplementation(async ({ onToken }: { onToken: (t: { content?: string }) => void }) => {
      onToken({ content: 'Hello back!' });
    });

    let currentSession = makeSession();
    const updateById = vi.fn((_id: string, updater: (prev: WorkspaceSession) => WorkspaceSession) => {
      currentSession = updater(currentSession);
    });

    const { result } = renderHook(() => useChatStream(config, () => {}, updateById));

    let sendPromise!: Promise<void>;
    act(() => {
      sendPromise = result.current.send(currentSession, [], 'Halo baru', []);
    });

    // Immediately after calling send (while createProjectCheckpoint is still pending):
    expect(currentSession.messages).toHaveLength(2);
    expect(currentSession.messages[0]).toMatchObject({ role: 'user', content: 'Halo baru' });
    expect(currentSession.messages[1]).toMatchObject({ role: 'assistant', content: '' });
    expect(currentSession.title).toBe('Halo baru');
    expect(result.current.isSessionStreaming('sess_1')).toBe(true);
    expect(streamChatCompletionMock).not.toHaveBeenCalled();

    // Once checkpoint resolves, checkpointId is attached and stream runs to completion
    await act(async () => {
      resolveCheckpoint({ id: 'chk_123' });
      await sendPromise;
    });

    expect(currentSession.messages[0].checkpointId).toBe('chk_123');
    expect(currentSession.messages[1].content).toBe('Hello back!');
    expect(result.current.isSessionStreaming('sess_1')).toBe(false);
  });
});
