// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { MessageList } from './MessageList';
import { createSession } from '../../../lib/workspace/workspaceStore';
import { WorkspaceMessage } from '../../../types/gateway';

afterEach(cleanup);

const msg = (role: 'user' | 'assistant', content: string, extra: Partial<WorkspaceMessage> = {}) =>
  ({ id: `${role}_${content}`, role, content, createdAt: 0, ...extra }) as WorkspaceMessage;

function setup(messages: WorkspaceMessage[] = [], overrides = {}) {
  const props = makeProps(messages, overrides);
  const view = render(<MessageList {...props} />);
  return Object.assign(props, { rerender: (o = {}) => view.rerender(<MessageList {...props} {...o} />) });
}

function makeProps(messages: WorkspaceMessage[], overrides = {}) {
  const session = createSession('vibe', null, { messages });
  const props = {
    session,
    visibleMessages: messages,
    isStreaming: false,
    isScrubbing: false,
    isTerminal: false,
    containerWidthClass: '',
    activeRunEvents: [],
    messagesEndRef: createRef<HTMLDivElement>(),
    onPickStarter: vi.fn(),
    onOpenArtifact: vi.fn(),
    onPinMessage: vi.fn(),
    onReadAloud: vi.fn(),
    onRunLocalDemo: vi.fn(),
    ...overrides,
  };
  return props;
}

describe('MessageList', () => {
  it('shows mode starters on an empty session and hands the prompt to the composer', async () => {
    const props = setup();
    await userEvent.click(screen.getByRole('button', { name: /Build an interactive HTML prototype/ }));
    expect(props.onPickStarter).toHaveBeenCalledWith(expect.stringContaining('Pomodoro'));
  });

  it('renders user and assistant messages', () => {
    setup([msg('user', 'hello there'), msg('assistant', 'general kenobi')]);
    expect(screen.getByText('hello there')).toBeTruthy();
    expect(screen.getByText('general kenobi')).toBeTruthy();
  });

  it('shows the gateway error instead of content when a turn failed', () => {
    setup([msg('user', 'q'), msg('assistant', '', { error: 'upstream 429' })]);
    expect(screen.getByText('upstream 429')).toBeTruthy();
  });

  it('wires read-aloud and pin to the parent', async () => {
    const a = msg('assistant', 'answer text');
    const props = setup([msg('user', 'q'), a]);
    await userEvent.click(screen.getByTitle('Read aloud via /v1/audio/speech'));
    expect(props.onReadAloud).toHaveBeenCalledWith('answer text');
    await userEvent.click(screen.getByRole('button', { name: /pin/i }));
    expect(props.onPinMessage).toHaveBeenCalledWith(a);
  });

  it('copies a response and flips the label', async () => {
    const writeText = vi.fn();
    Object.assign(navigator, { clipboard: { writeText } });
    setup([msg('user', 'q'), msg('assistant', 'copy me')]);
    await userEvent.click(screen.getByTitle('Copy response'));
    expect(writeText).toHaveBeenCalledWith('copy me');
    expect(screen.getByText('Copied')).toBeTruthy();
  });

  it('hides actions on the reply that is still streaming', () => {
    setup([msg('user', 'q'), msg('assistant', 'partial')], { isStreaming: true });
    expect(screen.queryByTitle('Copy response')).toBeNull();
  });

  it('shows prompt-jump buttons once there are two user turns and scrolls to a prompt', async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    setup([msg('user', 'one'), msg('assistant', 'a'), msg('user', 'two'), msg('assistant', 'b')]);
    await userEvent.click(screen.getByLabelText('Jump to next prompt'));
    expect(scrollIntoView).toHaveBeenCalled();
  });

  it('collapses the reasoning trace once the answer starts streaming', async () => {
    const turns = [msg('user', 'q'), msg('assistant', '', { reasoning: 'thinking hard' })];
    const props = setup(turns, { isStreaming: true });
    expect(screen.getByText('thinking hard')).toBeTruthy();
    const withAnswer = [turns[0], { ...turns[1], content: 'answer' }];
    props.rerender({ visibleMessages: withAnswer, session: { ...props.session, messages: withAnswer } });
    await waitFor(() => expect(screen.queryByText('thinking hard')).toBeNull());
  });

  it('virtualizes large conversations so only the visible window plus overscan mounts in the DOM', async () => {
    const originalClientHeight = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'clientHeight'
    );
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
      configurable: true,
      get() {
        return 600;
      },
    });

    try {
      const longThread: WorkspaceMessage[] = Array.from({ length: 100 }, (_, i) =>
        msg(i % 2 === 0 ? 'user' : 'assistant', `Message number ${i}`, { id: `m_${i}` })
      );
      const props = makeProps(longThread, { virtualizeThreshold: 16, virtualizeOverscan: 3 });
      const { container } = render(<MessageList {...props} />);

      const listEl = container.querySelector('[data-virtualized]');
      expect(listEl?.getAttribute('data-virtualized')).toBe('true');

      const mountedRows = container.querySelectorAll('[data-message-id]');
      expect(mountedRows.length).toBeLessThan(25);
      expect(mountedRows.length).toBeGreaterThan(3);
      expect(container.querySelector('[data-virtual-spacer="bottom"]')).toBeTruthy();
    } finally {
      if (originalClientHeight) {
        Object.defineProperty(HTMLElement.prototype, 'clientHeight', originalClientHeight);
      } else {
        delete (HTMLElement.prototype as { clientHeight?: number }).clientHeight;
      }
    }
  });

  it('keeps the active streaming assistant turn mounted even when scrolled to the top of a long thread', async () => {
    const originalClientHeight = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'clientHeight'
    );
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
      configurable: true,
      get() {
        return 600;
      },
    });

    try {
      const longThread: WorkspaceMessage[] = Array.from({ length: 80 }, (_, i) =>
        msg(
          i % 2 === 0 ? 'user' : 'assistant',
          i === 79 ? 'Streaming token chunk 1' : `Historical turn ${i}`,
          { id: `m_${i}` }
        )
      );
      const props = makeProps(longThread, {
        isStreaming: true,
        virtualizeThreshold: 16,
        virtualizeOverscan: 2,
      });
      const { container, rerender } = render(<MessageList {...props} />);

      // Top items are mounted, middle items are virtualized out, and the streaming tail stays mounted
      expect(container.querySelector('[data-message-id="m_0"]')).toBeTruthy();
      expect(container.querySelector('[data-message-id="m_40"]')).toBeNull();
      expect(container.querySelector('[data-message-id="m_79"]')).toBeTruthy();
      expect(screen.getByText('Streaming token chunk 1')).toBeTruthy();

      // Updating the streaming message updates only the tail cleanly
      const updated = [
        ...longThread.slice(0, 79),
        { ...longThread[79], content: 'Streaming token chunk 1 + chunk 2' },
      ];
      rerender(
        <MessageList
          {...props}
          visibleMessages={updated}
          session={{ ...props.session, messages: updated }}
        />
      );
      expect(screen.getByText('Streaming token chunk 1 + chunk 2')).toBeTruthy();
    } finally {
      if (originalClientHeight) {
        Object.defineProperty(HTMLElement.prototype, 'clientHeight', originalClientHeight);
      } else {
        delete (HTMLElement.prototype as { clientHeight?: number }).clientHeight;
      }
    }
  });
});
