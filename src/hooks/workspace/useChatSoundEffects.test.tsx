// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WorkspaceMessage } from '../../types/gateway';
import { BUILTIN_THEMES, DEFAULT_APPEARANCE } from '../../types/theme';
import * as soundEffects from '../../lib/audio/soundEffects';
import { useChatSoundEffects } from './useChatSoundEffects';
import { ThemeAppearanceTab } from '../../components/theme/ThemeAppearanceTab';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('useChatSoundEffects & sound toggle UI', () => {
  it('stays silent on initial mount and session switches, then plays click on send and ping once per agent response', () => {
    const clickSpy = vi.spyOn(soundEffects, 'playAgentClick').mockImplementation(() => {});
    const pingSpy = vi.spyOn(soundEffects, 'playAgentPing').mockImplementation(() => {});

    const initialMessages: WorkspaceMessage[] = [
      { id: 'm1', role: 'user', content: 'Previous prompt', createdAt: 100 },
      { id: 'm2', role: 'assistant', content: 'Previous reply', durationMs: 420, createdAt: 101 },
    ];

    const { rerender } = renderHook(
      ({ sessionId, messages, enabled, soundStyle }) =>
        useChatSoundEffects({ sessionId, messages, enabled, soundStyle }),
      {
        initialProps: {
          sessionId: 'sess-1',
          messages: initialMessages,
          enabled: true,
          soundStyle: 'ping' as 'ping' | 'click',
        },
      }
    );

    expect(clickSpy).not.toHaveBeenCalled();
    expect(pingSpy).not.toHaveBeenCalled();

    // New user prompt + empty assistant streaming placeholder -> plays soft click
    const withNewUser: WorkspaceMessage[] = [
      ...initialMessages,
      { id: 'm3', role: 'user', content: 'Hello agent', createdAt: 200 },
      { id: 'm4', role: 'assistant', content: '', createdAt: 201 },
    ];
    rerender({
      sessionId: 'sess-1',
      messages: withNewUser,
      enabled: true,
      soundStyle: 'ping',
    });

    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(pingSpy).not.toHaveBeenCalled();

    // First token arrives on assistant response -> plays ping once
    const firstChunk: WorkspaceMessage[] = [
      ...withNewUser.slice(0, 3),
      { id: 'm4', role: 'assistant', content: 'Hi ', createdAt: 201 },
    ];
    rerender({
      sessionId: 'sess-1',
      messages: firstChunk,
      enabled: true,
      soundStyle: 'ping',
    });

    expect(pingSpy).toHaveBeenCalledTimes(1);

    // Subsequent streaming chunks & completion do NOT replay ping for m4
    const finalChunk: WorkspaceMessage[] = [
      ...withNewUser.slice(0, 3),
      { id: 'm4', role: 'assistant', content: 'Hi there! Ready.', durationMs: 310, createdAt: 201 },
    ];
    rerender({
      sessionId: 'sess-1',
      messages: finalChunk,
      enabled: true,
      soundStyle: 'ping',
    });

    expect(pingSpy).toHaveBeenCalledTimes(1);

    // Switching to another session stays silent
    rerender({
      sessionId: 'sess-2',
      messages: [
        { id: 'm9', role: 'user', content: 'Other thread', createdAt: 300 },
        { id: 'm10', role: 'assistant', content: 'Other reply', durationMs: 250, createdAt: 301 },
      ],
      enabled: true,
      soundStyle: 'ping',
    });

    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(pingSpy).toHaveBeenCalledTimes(1);
  });

  it('respects muted state and supports click response cue style', () => {
    const clickSpy = vi.spyOn(soundEffects, 'playAgentClick').mockImplementation(() => {});
    const pingSpy = vi.spyOn(soundEffects, 'playAgentPing').mockImplementation(() => {});

    const { rerender } = renderHook(
      ({ messages, enabled, soundStyle }) =>
        useChatSoundEffects({ sessionId: 'sess-1', messages, enabled, soundStyle }),
      {
        initialProps: {
          messages: [] as WorkspaceMessage[],
          enabled: false,
          soundStyle: 'click' as 'ping' | 'click',
        },
      }
    );

    rerender({
      messages: [
        { id: 'u1', role: 'user', content: 'Test muted', createdAt: 10 },
        { id: 'a1', role: 'assistant', content: 'Reply while muted', createdAt: 11 },
      ],
      enabled: false,
      soundStyle: 'click',
    });

    expect(clickSpy).not.toHaveBeenCalled();
    expect(pingSpy).not.toHaveBeenCalled();

    // Turning sound back On does not replay old messages, only plays for genuinely new responses
    rerender({
      messages: [
        { id: 'u1', role: 'user', content: 'Test muted', createdAt: 10 },
        { id: 'a1', role: 'assistant', content: 'Reply while muted', createdAt: 11 },
      ],
      enabled: true,
      soundStyle: 'click',
    });
    expect(clickSpy).not.toHaveBeenCalled();

    rerender({
      messages: [
        { id: 'u1', role: 'user', content: 'Test muted', createdAt: 10 },
        { id: 'a1', role: 'assistant', content: 'Reply while muted', createdAt: 11 },
        { id: 'a2', role: 'assistant', content: 'Fresh click reply', createdAt: 12 },
      ],
      enabled: true,
      soundStyle: 'click',
    });
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });

  it('renders On/Off and Ping/Click toggles in ThemeAppearanceTab', async () => {
    const onUpdateAppearance = vi.fn();
    vi.spyOn(soundEffects, 'playAgentSound').mockImplementation(() => {});

    render(
      <ThemeAppearanceTab
        activeTheme={BUILTIN_THEMES[0]}
        appearance={DEFAULT_APPEARANCE}
        onUpdateAppearance={onUpdateAppearance}
        onPreviewTransition={vi.fn()}
      />
    );

    expect(screen.getByText('Agent Action & Chat Sound Effects')).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: /^Off$/i }));
    expect(onUpdateAppearance).toHaveBeenCalledWith({ agentSoundOn: false });

    await userEvent.click(screen.getByRole('button', { name: /^Click$/i }));
    expect(onUpdateAppearance).toHaveBeenCalledWith({ agentSoundStyle: 'click' });
  });
});
