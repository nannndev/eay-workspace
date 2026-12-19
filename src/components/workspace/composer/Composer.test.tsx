// @vitest-environment jsdom
import { createRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Composer } from './Composer';
import { createSession } from '../../../lib/workspace/workspaceStore';
import { mockGateway, renderWithGateway } from '../../../test/render';
import { MessageAttachment, WorkspaceSession } from '../../../types/gateway';

afterEach(cleanup);

function stubGatewayData() {
  return mockGateway({
    'GET /v1/models': {
      body: {
        data: [
          { id: 'claude-3-7-sonnet', owned_by: 'anthropic' },
          { id: 'gpt-4o', owned_by: 'openai' },
        ],
      },
    },
    'GET /gateway/combos': { body: { combos: {} } },
    'GET /gateway/agents': { body: { agents: [] } },
    'GET /gateway/teams': { body: { teams: [] } },
    'GET /gateway/skills': {
      body: {
        skills: [
          { id: 'sk-1', name: 'code-review', description: 'Review PR changes', content: '# Review' },
        ],
      },
    },
    'GET /gateway/mcp': { body: { servers: [] } },
  });
}

function ComposerHarness({
  initialSession,
  initialInput = '',
  isStreaming = false,
  onSend = vi.fn(),
  onStop = vi.fn(),
}: {
  initialSession?: WorkspaceSession;
  initialInput?: string;
  isStreaming?: boolean;
  onSend?: () => void;
  onStop?: () => void;
}) {
  const [session, setSession] = useState<WorkspaceSession>(
    () => initialSession || createSession('vibe', null, { model: 'claude-3-7-sonnet' })
  );
  const [input, setInput] = useState(initialInput);
  const [attachments, setAttachments] = useState<MessageAttachment[]>([]);
  const [scrubCount, setScrubCount] = useState<number | null>(null);
  const textareaRef = createRef<HTMLTextAreaElement>();

  return (
    <Composer
      session={session}
      onUpdateSession={(updater) => setSession((prev) => updater(prev))}
      input={input}
      setInput={setInput}
      attachments={attachments}
      setAttachments={setAttachments}
      textareaRef={textareaRef}
      isStreaming={isStreaming}
      isScrubbing={false}
      scrubCount={scrubCount}
      setScrubCount={setScrubCount}
      isTerminal={false}
      containerWidthClass="max-w-4xl"
      onSend={onSend}
      onStop={onStop}
      onOpenInspector={vi.fn()}
      onOpenMedia={vi.fn()}
    />
  );
}

describe('Composer', () => {
  it('enables send when text is entered and calls onSend on click or Enter', async () => {
    stubGatewayData();
    const onSend = vi.fn();
    renderWithGateway(<ComposerHarness onSend={onSend} />);

    const textarea = screen.getByRole('textbox');
    const sendBtn = screen.getByRole('button', { name: 'Send message' });
    expect((sendBtn as HTMLButtonElement).disabled).toBe(true);

    await userEvent.type(textarea, 'Explain this module');
    expect((sendBtn as HTMLButtonElement).disabled).toBe(false);

    await userEvent.click(sendBtn);
    expect(onSend).toHaveBeenCalledTimes(1);

    await userEvent.keyboard('{Enter}');
    expect(onSend).toHaveBeenCalledTimes(2);
  });

  it('shows Stop generating button while streaming and calls onStop', async () => {
    stubGatewayData();
    const onStop = vi.fn();
    renderWithGateway(<ComposerHarness isStreaming onStop={onStop} />);

    const stopBtn = screen.getByRole('button', { name: 'Stop' });
    await userEvent.click(stopBtn);
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it('opens the model picker, filters models, and switches the session model', async () => {
    stubGatewayData();
    renderWithGateway(<ComposerHarness />);

    const modelTrigger = screen.getByRole('button', { name: /claude-3-7-sonnet/i });
    await userEvent.click(modelTrigger);

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/filter or type model id/i)).toBeTruthy();
    });

    await userEvent.type(screen.getByPlaceholderText(/filter or type model id/i), 'gpt-4o');
    await userEvent.click(screen.getByRole('button', { name: /gpt-4o/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /gpt-4o/i })).toBeTruthy();
    });
  });

  it('opens slash prompt templates popover when typing /rev', async () => {
    stubGatewayData();
    renderWithGateway(<ComposerHarness />);

    const textarea = screen.getByRole('textbox');
    await userEvent.type(textarea, '/rev');

    await waitFor(() => {
      expect(screen.getByText('/review')).toBeTruthy();
    });
  });

  it('defaults to Clean mode with Tools popover and switches cleanly to Pro mode and back', async () => {
    localStorage.removeItem('eay_composer_bar_mode');
    stubGatewayData();
    renderWithGateway(<ComposerHarness />);

    const toolsBtn = screen.getByRole('button', { name: 'Composer tools and settings' });
    expect(toolsBtn.textContent).toContain('Tools');
    expect(screen.queryByRole('button', { name: 'Inspect request payload' })).toBeNull();

    await userEvent.click(toolsBtn);
    await userEvent.click(screen.getByRole('button', { name: 'High' }));
    expect(toolsBtn.textContent).toContain('Think High');

    await userEvent.click(screen.getByRole('button', { name: 'Pro' }));
    expect(screen.getByRole('button', { name: 'Inspect request payload' })).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: 'Switch to Clean composer bar' }));
    expect(screen.getByRole('button', { name: 'Composer tools and settings' })).toBeTruthy();
  });
});
