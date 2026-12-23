import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildChatRequestSpec, streamChatCompletion } from './chat';

function reply(...events: unknown[]) {
  const body = [...events.map((e) => `data: ${JSON.stringify(e)}\n\n`), 'data: [DONE]\n\n'].join('');
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(body, { headers: { 'content-type': 'text/event-stream' } }))
  );
}

async function run() {
  let text = '';
  const done = streamChatCompletion({
    config: { baseUrl: 'http://gw', adminToken: '', virtualKey: '' },
    model: 'auto',
    messages: [{ role: 'user', content: 'hi' }],
    sessionId: 's',
    runId: 'r',
    onToken: (t) => {
      text += t.content || '';
    },
  });
  const error = await done.then(
    () => null,
    (e: Error) => e.message
  );
  return { text, error };
}

afterEach(() => vi.unstubAllGlobals());

describe('streamChatCompletion', () => {
  const chunk = { choices: [{ delta: { content: 'partial' } }] };

  it('finishes normally without an error event', async () => {
    reply(chunk, { choices: [], usage: { prompt_tokens: 1 } });
    expect(await run()).toEqual({ text: 'partial', error: null });
  });

  it.each([
    ['chat completions', { error: { message: 'upstream died' } }],
    ['messages', { type: 'error', error: { type: 'api_error', message: 'upstream died' } }],
    ['responses', { type: 'error', message: 'upstream died' }],
  ])('reports a failure after the first text (%s)', async (_name, event) => {
    reply(chunk, event);
    expect(await run()).toEqual({ text: 'partial', error: 'upstream died' });
  });
});

it('sends the admin token next to the virtual key', () => {
  const headers = (adminToken: string) =>
    buildChatRequestSpec({
      config: { baseUrl: 'http://gw', adminToken, virtualKey: 'gw-sk-1' },
      model: 'auto',
      messages: [{ role: 'user', content: 'hi' }],
      sessionId: 's',
      runId: 'r',
    }).headers;
  expect(headers(' secret ')).toMatchObject({ 'x-admin-token': 'secret', authorization: 'Bearer gw-sk-1' });
  expect(headers('')).not.toHaveProperty('x-admin-token');
});
