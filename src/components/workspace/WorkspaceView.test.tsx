// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { WorkspaceView } from './WorkspaceView';
import { createSession } from '../../lib/workspace/workspaceStore';
import { loadAppearance } from '../../lib/theme/themeEngine';
import { WorkspaceSession } from '../../types/gateway';
import { renderWithGateway, TEST_CONFIG } from '../../test/render';

afterEach(cleanup);

// jsdom has no layout APIs the view calls on mount.
beforeEach(() => {
  Element.prototype.scrollIntoView = () => {};
});

const sse = (chunks: string[]) =>
  new Response(
    new ReadableStream({
      start(c) {
        const enc = new TextEncoder();
        for (const ch of chunks) c.enqueue(enc.encode(ch));
        c.close();
      },
    }),
    { headers: { 'content-type': 'text/event-stream' } }
  );

const frame = (obj: unknown) => `data: ${JSON.stringify(obj)}\n\n`;

/** Holds the session in state like App does, so streamed updates re-render. */
function Harness({ onSession }: { onSession: (s: WorkspaceSession) => void }) {
  const [session, setSession] = useState(() => createSession('general'));
  onSession(session);
  return (
    <WorkspaceView
      session={session}
      appearance={loadAppearance()}
      showCanvas={false}
      onToggleCanvas={() => {}}
      onUpdateSession={(fn) => setSession((prev) => fn(prev))}
      onOpenGatewaySettings={() => {}}
    />
  );
}

describe('WorkspaceView chat', () => {
  it('sends a prompt and streams the reply, reasoning and usage into the session', async () => {
    let request: { url: string; body: any } | null = null;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/v1/chat/completions')) {
        request = { url, body: JSON.parse(String(init?.body)) };
        return sse([
          frame({ model: 'ds/deepseek-chat', choices: [{ delta: { reasoning_content: 'thinking…' } }] }),
          frame({ choices: [{ delta: { content: 'Hello' } }] }),
          // split mid-frame to prove the parser buffers partial lines
          'data: {"choices":[{"delta":{"content":" world"}}]',
          '}\n\n',
          frame({ choices: [], usage: { prompt_tokens: 5, completion_tokens: 2, total_tokens: 7 } }),
          'data: [DONE]\n\n',
        ]);
      }
      return new Response(JSON.stringify({}), { headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;

    let latest!: WorkspaceSession;
    renderWithGateway(<Harness onSession={(s) => (latest = s)} />);

    await userEvent.type(screen.getByRole('textbox', { name: 'Prompt' }), 'Say hi');
    await userEvent.click(screen.getByRole('button', { name: 'Send message' }));

    expect(await screen.findByText('Hello world')).toBeTruthy();
    await waitFor(() => expect(latest.messages[1].durationMs).toBeTypeOf('number'));

    const [user, reply] = latest.messages;
    expect(user).toMatchObject({ role: 'user', content: 'Say hi' });
    expect(reply).toMatchObject({
      role: 'assistant',
      content: 'Hello world',
      reasoning: 'thinking…',
      model: 'ds/deepseek-chat',
      usage: { total_tokens: 7 },
    });
    expect(latest.title).toBe('Say hi');
    expect(request!.url).toBe(`${TEST_CONFIG.baseUrl}/v1/chat/completions`);
    expect(request!.body).toMatchObject({ stream: true, model: latest.model });
    expect(request!.body.messages.at(-1)).toMatchObject({ role: 'user', content: 'Say hi' });
  });

  it('records the gateway error on the reply when the request fails', async () => {
    globalThis.fetch = (async (input: RequestInfo | URL) =>
      String(input).endsWith('/v1/chat/completions')
        ? new Response(JSON.stringify({ error: { message: 'no provider connected' } }), {
            status: 503,
            headers: { 'content-type': 'application/json' },
          })
        : new Response('{}', { headers: { 'content-type': 'application/json' } })) as typeof fetch;

    let latest!: WorkspaceSession;
    renderWithGateway(<Harness onSession={(s) => (latest = s)} />);
    await userEvent.type(screen.getByRole('textbox', { name: 'Prompt' }), 'hi');
    await userEvent.click(screen.getByRole('button', { name: 'Send message' }));

    await waitFor(() => expect(latest.messages[1]?.error).toBeTruthy());
    expect(latest.messages[1].error).toMatch(/no provider connected|503/);
  });
});
