import { describe, expect, it } from 'vitest';
import { buildChatRequestSpec } from './chat';

const base = {
  config: { baseUrl: 'http://gw', adminToken: '', virtualKey: '' },
  model: 'auto',
  messages: [{ role: 'user' as const, content: 'hi' }],
  sessionId: 'ws_1',
  runId: 'run_1',
};

describe('x-eay-cortex header', () => {
  const header = (opts: Partial<Parameters<typeof buildChatRequestSpec>[0]>) =>
    (buildChatRequestSpec({ ...base, ...opts }) as { headers: Record<string, string> }).headers['x-eay-cortex'];

  it('is sent only when the session turns Cortex off inside a project', () => {
    expect(header({ projectId: 'prj_1', cortexOff: true })).toBe('off');
    expect(header({ projectId: 'prj_1', cortexOff: false })).toBeUndefined();
    expect(header({ projectId: 'prj_1' })).toBeUndefined();
    expect(header({ cortexOff: true })).toBeUndefined();
  });
});
