// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AssistantPanel } from './AssistantPanel';
import { mockGateway, renderWithGateway } from '../../test/render';

afterEach(cleanup);

const ctx = { page: 'skills', projectId: null, theme: 'deep-obsidian', themes: [{ id: 'deep-obsidian', name: 'Deep Obsidian' }] };

describe('AssistantPanel', () => {
  it('sends the message with UI context to agent/eay-assistant and saves the thread', async () => {
    const calls = mockGateway({
      'GET /gateway/workspace/sessions': { body: { sessions: [{ id: 'chat', title: 'x', messages: [] }] } },
      'POST /v1/chat/completions': { body: { choices: [{ message: { role: 'assistant', content: 'Switched to Paper Studio.' } }] } },
    });
    renderWithGateway(
      <AssistantPanel open onClose={() => {}} uiContext={ctx} approvals={[]} onApprovalAnswered={() => {}} onOpenSettings={() => {}} />
    );
    await userEvent.type(screen.getByLabelText('Message the assistant'), 'ganti tema ke paper{Enter}');
    expect(await screen.findByText('Switched to Paper Studio.')).toBeTruthy();

    const chat = calls.find((c) => c.path === '/v1/chat/completions')!.body as { model: string; messages: Array<{ role: string; content: string }> };
    expect(chat.model).toBe('agent/eay-assistant');
    expect(chat.messages[0].content).toContain('Page: skills');
    expect(chat.messages.at(-1)).toEqual({ role: 'user', content: 'ganti tema ke paper' });
    await waitFor(() => {
      const saved = calls.find((c) => c.method === 'PUT')?.body as { kind: string; messages: unknown[] } | undefined;
      expect(saved?.kind).toBe('assistant');
      expect(saved?.messages).toHaveLength(2);
    });
  });

  it('shows assistant approvals and answers them', async () => {
    const calls = mockGateway({
      'GET /gateway/workspace/sessions': { body: { sessions: [] } },
      'POST /gateway/approvals/ap1': { body: {} },
    });
    renderWithGateway(
      <AssistantPanel
        open
        onClose={() => {}}
        uiContext={ctx}
        approvals={[{ id: 'ap1', agent: 'eay-assistant', tool: 'mcp__eay_control__toggle_skill', arguments: { name: 'x' } }]}
        onApprovalAnswered={() => {}}
        onOpenSettings={() => {}}
      />
    );
    expect(screen.getByText('toggle_skill')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /Allow/ }));
    await waitFor(() => expect(calls.find((c) => c.path === '/gateway/approvals/ap1')?.body).toEqual({ approve: true }));
  });
});
