// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  CHARACTER_BY_ID,
  MOOD_FRAME_INTERVAL_MS,
  getCharacterFrames,
  getCharacterInlineFrames,
  getSavedAgentCharacterId,
  saveAgentCharacter,
} from '../../lib/agents/agentCharacters';
import {
  resolveAgentPersonalityPrefs,
  saveAgentPersonalityPrefs,
} from '../../lib/agents/agentPersonalities';
import { ContextMenuProvider } from '../ui/ContextMenuProvider';
import { AgentCharacterAvatar, AgentCharacterPicker } from './AgentCharacterAvatar';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.localStorage.clear();
});

describe('AgentCharacterAvatar & AgentCharacterPicker', () => {
  it('renders a multi-line animated ASCII sprite with accessible label and advances frames', () => {
    vi.useFakeTimers();
    render(<AgentCharacterAvatar agentName="architect-lead" mood="working" variant="stage" />);

    const img = screen.getByRole('img', { name: /Arch Owl \(Architect\) · Working/i });
    const pre = img.querySelector('pre');
    expect(pre).toBeTruthy();
    expect(img.querySelector('svg')).toBeNull();

    const frames = getCharacterFrames(CHARACTER_BY_ID.architect, 'working');
    expect(pre?.textContent).toBe(frames[0].join(''));

    act(() => {
      vi.advanceTimersByTime(MOOD_FRAME_INTERVAL_MS.working);
    });
    expect(pre?.textContent).toBe(frames[1].join(''));
  });

  it('renders compact 2-line borderless transparent ASCII sprite for tight containers', () => {
    render(<AgentCharacterAvatar characterId="ops" mood="idle" variant="compact" />);
    const img = screen.getByRole('img', { name: /Orbit Drone \(Ops\) · Idle/i });
    expect(img.className).toContain('bg-transparent');
    expect(img.style.borderColor).toBe('');
    const pre = img.querySelector('pre');
    expect(pre).toBeTruthy();
    expect(pre?.querySelectorAll('span.block').length).toBe(2);
  });

  it('renders and animates inline ASCII expressions in tight metadata headers', () => {
    vi.useFakeTimers();
    render(<AgentCharacterAvatar characterId="scribe" mood="done" variant="inline" />);

    const faces = getCharacterInlineFrames(CHARACTER_BY_ID.scribe, 'done');
    expect(screen.getByText(faces[0])).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(MOOD_FRAME_INTERVAL_MS.done);
    });
    expect(screen.getByText(faces[1])).toBeTruthy();
  });

  it('allows selecting a specific character, Auto, and previewing moods in AgentCharacterPicker', async () => {
    const onChange = vi.fn();
    render(<AgentCharacterPicker agentName="my-bot" value={null} onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: /^working$/i }));
    expect(screen.getAllByRole('img', { name: /Working/i }).length).toBe(9);

    await userEvent.click(screen.getByRole('button', { name: /Forge Mech/i }));
    expect(onChange).toHaveBeenCalledWith('builder');

    await userEvent.click(screen.getByRole('button', { name: /Auto/i }));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it('opens a right-click context menu on the character with Restart Agent, View Logs, Reset Personality, and Swap Character', async () => {
    const onRestartAgent = vi.fn();
    const onResetPersonality = vi.fn();
    saveAgentCharacter('architect-lead', 'spark');

    render(
      <ContextMenuProvider>
        <AgentCharacterAvatar
          agentName="architect-lead"
          variant="stage"
          onRestartAgent={onRestartAgent}
          onResetPersonality={onResetPersonality}
        />
      </ContextMenuProvider>
    );

    const avatar = screen.getByRole('img', { name: /Glitch Bug/i });
    fireEvent.contextMenu(avatar);

    expect(screen.getByRole('menu')).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /Restart Agent/i })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /View Logs/i })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /Reset Personality/i })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /Swap Character/i })).toBeTruthy();

    // Swap Character opens modal and updates live character immediately
    await userEvent.click(screen.getByRole('menuitem', { name: /Swap Character/i }));
    expect(screen.getByRole('dialog', { name: /Swap character/i })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /Inky Cat/i }));
    expect(getSavedAgentCharacterId('architect-lead')).toBe('scribe');
    expect(screen.getByRole('img', { name: /Inky Cat \(Scribe\)/i })).toBeTruthy();

    // Right-click again -> View Logs opens logs dialog
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    fireEvent.contextMenu(screen.getByRole('img', { name: /Inky Cat/i }));
    await userEvent.click(screen.getByRole('menuitem', { name: /View Logs/i }));
    expect(screen.getByRole('dialog', { name: /Logs for Inky Cat/i })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /Close agent logs modal/i }));

    // Right-click again -> Restart Agent triggers handler & status toast
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    fireEvent.contextMenu(screen.getByRole('img', { name: /Inky Cat/i }));
    await userEvent.click(screen.getByRole('menuitem', { name: /Restart Agent/i }));
    expect(onRestartAgent).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status').textContent).toMatch(/Restarted agent\/architect-lead/i);

    // Right-click again -> Reset Personality triggers handler
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    fireEvent.contextMenu(screen.getByRole('img', { name: /Inky Cat/i }));
    await userEvent.click(screen.getByRole('menuitem', { name: /Reset Personality/i }));
    expect(onResetPersonality).toHaveBeenCalledTimes(1);
  });

  it('respects animationStyle="minimal" as static and clears personality prefs on built-in reset', async () => {
    vi.useFakeTimers();
    saveAgentPersonalityPrefs('calm-bot', {
      animationStyle: 'minimal',
      responseTone: 'terminal',
    });
    saveAgentCharacter('calm-bot', 'scribe');

    render(
      <ContextMenuProvider>
        <AgentCharacterAvatar agentName="calm-bot" mood="working" variant="stage" />
      </ContextMenuProvider>
    );

    const img = screen.getByRole('img', { name: /Inky Cat/i });
    const pre = img.querySelector('pre');
    const frames = getCharacterFrames(CHARACTER_BY_ID.scribe, 'working');
    expect(pre?.textContent).toBe(frames[0].join(''));

    act(() => {
      vi.advanceTimersByTime(MOOD_FRAME_INTERVAL_MS.working * 3);
    });
    // Minimal style keeps static pose across intervals
    expect(pre?.textContent).toBe(frames[0].join(''));

    vi.useRealTimers();
    fireEvent.contextMenu(img);
    await userEvent.click(screen.getByRole('menuitem', { name: /Reset Personality/i }));
    expect(resolveAgentPersonalityPrefs('calm-bot')).toEqual({
      animationStyle: 'expressive',
      responseTone: 'concise',
    });
  });
});
