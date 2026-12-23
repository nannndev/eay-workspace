// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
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

  it('shows what a skill approval would install', () => {
    mockGateway({ 'GET /gateway/workspace/sessions': { body: { sessions: [] } } });
    renderWithGateway(
      <AssistantPanel
        open
        onClose={() => {}}
        uiContext={ctx}
        approvals={[{ id: 'ap2', agent: 'eay-assistant', tool: 'mcp__eay_skills__install_skill', arguments: { source: 'acme/skills', skill_id: 'react-testing' } }]}
        onApprovalAnswered={() => {}}
        onOpenSettings={() => {}}
      />
    );
    expect(screen.getByText('install_skill')).toBeTruthy();
    expect(screen.getByText(/acme\/skills/).textContent).toContain('react-testing');
  });

  it('dispatches context-aware quick prompts, supports retry, and closes on Escape', async () => {
    const onClose = vi.fn();
    let count = 0;
    const calls = mockGateway({
      'GET /gateway/workspace/sessions': { body: { sessions: [] } },
      'POST /v1/chat/completions': () => {
        count += 1;
        return { body: { choices: [{ message: { role: 'assistant', content: `Answer #${count}` } }] } };
      },
    });
    renderWithGateway(
      <AssistantPanel
        open
        onClose={onClose}
        uiContext={ctx}
        approvals={[]}
        onApprovalAnswered={() => {}}
        onOpenSettings={() => {}}
        motionPreset="reduced"
      />
    );

    await userEvent.click(screen.getByRole('button', { name: /Providers & model routing/i }));
    expect(await screen.findByText('Answer #1')).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: 'Retry response' }));
    expect(await screen.findByText('Answer #2')).toBeTruthy();
    expect(calls.filter((c) => c.path === '/v1/chat/completions')).toHaveLength(2);

    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('opens thread history drawer to switch and delete saved conversations', async () => {
    const calls = mockGateway({
      'GET /gateway/workspace/sessions': {
        body: {
          sessions: [
            {
              id: 'assistant-2',
              kind: 'assistant',
              title: 'Recent Theme Change',
              projectId: null,
              updatedAt: 2000,
              messages: [{ id: 'm1', role: 'user', content: 'Switch theme', createdAt: 2000 }],
            },
            {
              id: 'assistant-1',
              kind: 'assistant',
              title: 'Earlier Providers Audit',
              projectId: null,
              updatedAt: 1000,
              messages: [{ id: 'm0', role: 'user', content: 'List providers', createdAt: 1000 }],
            },
          ],
        },
      },
      'DELETE /gateway/workspace/sessions/assistant-1': { body: {} },
    });

    renderWithGateway(
      <AssistantPanel
        open
        onClose={() => {}}
        uiContext={ctx}
        approvals={[]}
        onApprovalAnswered={() => {}}
        onOpenSettings={() => {}}
        motionPreset="reduced"
      />
    );

    expect(await screen.findByText('Switch theme')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Conversation history' }));
    expect(await screen.findByText('Earlier Providers Audit')).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: /^Earlier Providers Audit/i }));
    expect(await screen.findByText('List providers')).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: 'Conversation history' }));
    await userEvent.click(screen.getByRole('button', { name: 'Delete conversation Earlier Providers Audit' }));
    await waitFor(() =>
      expect(calls.some((c) => c.method === 'DELETE' && c.path === '/gateway/workspace/sessions/assistant-1')).toBe(true)
    );
  });

  it('switches template tabs, triggers keyword gestures (idea/cool), and highlights newly answered replies', async () => {
    const onStateChange = vi.fn();
    mockGateway({
      'GET /gateway/workspace/sessions': { body: { sessions: [] } },
      'POST /v1/chat/completions': {
        body: {
          choices: [{ message: { role: 'assistant', content: 'Super cool idea — let us build it!' } }],
        },
      },
    });

    const { container } = renderWithGateway(
      <AssistantPanel
        open
        onClose={() => {}}
        uiContext={ctx}
        approvals={[]}
        onApprovalAnswered={() => {}}
        onOpenSettings={() => {}}
        onStateChange={onStateChange}
      />
    );

    // Switch to Ideas & Debug template tab and launch the idea template
    await userEvent.click(screen.getByRole('tab', { name: /Ideas & Debug/i }));
    await userEvent.click(screen.getByRole('button', { name: /Brainstorm a fresh idea/i }));

    expect(await screen.findByText('Super cool idea — let us build it!')).toBeTruthy();
    expect(container.querySelector('[data-eya-answered="true"]')).toBeTruthy();
    expect(screen.getByText('Answered')).toBeTruthy();
    expect(container.querySelector('[data-eya-gesture="idea"]')).toBeTruthy();
    expect(
      onStateChange.mock.calls.some(([state]) => state?.gesture === 'idea')
    ).toBe(true);
  });
});
