// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  CHARACTER_BY_ID,
  MOOD_FRAME_INTERVAL_MS,
  getCharacterFrames,
  getCharacterInlineFrames,
} from '../../lib/agents/agentCharacters';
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
});
