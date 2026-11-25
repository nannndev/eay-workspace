// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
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
  it('renders a brand-pattern hexagonal conduit SVG emblem with accessible label and live mood state', () => {
    render(<AgentCharacterAvatar agentName="architect-lead" mood="working" variant="stage" />);

    const img = screen.getByRole('img', { name: /Arch Spire \(Architect\) · Working/i });
    const svg = img.querySelector('svg');
    expect(svg).toBeTruthy();
    expect(svg?.getAttribute('data-emblem-id')).toBe('architect');
    expect(svg?.getAttribute('data-emblem-mood')).toBe('working');
    expect(svg?.getAttribute('width')).toBe('42');
    expect(svg?.querySelector('.eay-orbit-outer--fast')).toBeTruthy();
  });

  it('renders compact borderless transparent hex emblem for tight containers', () => {
    render(<AgentCharacterAvatar characterId="ops" mood="idle" variant="compact" />);
    const img = screen.getByRole('img', { name: /Orbit Hub \(Ops\) · Idle/i });
    expect(img.className).toContain('bg-transparent');
    expect(img.style.borderColor).toBe('');
    const svg = img.querySelector('svg');
    expect(svg).toBeTruthy();
    expect(svg?.getAttribute('data-emblem-id')).toBe('ops');
    expect(svg?.getAttribute('width')).toBe('28');
  });

  it('renders crisp inline hex emblems in tight metadata headers and official EayLogo for eay core', () => {
    const { rerender } = render(
      <AgentCharacterAvatar characterId="scribe" mood="done" variant="inline" />
    );

    const scribeImg = screen.getByRole('img', { name: /Quill Folio \(Scribe\) · Completed/i });
    const scribeSvg = scribeImg.querySelector('svg');
    expect(scribeSvg?.getAttribute('data-emblem-id')).toBe('scribe');
    expect(scribeSvg?.getAttribute('width')).toBe('18');
    expect(scribeSvg?.querySelector('.eay-success-ring')).toBeTruthy();

    rerender(<AgentCharacterAvatar characterId="eay" mood="thinking" variant="stage" />);
    const eayImg = screen.getByRole('img', { name: /Eay Core \(Companion\) · Thinking/i });
    const eaySvg = eayImg.querySelector('svg');
    expect(eaySvg?.getAttribute('data-eay-state')).toBe('thinking');
  });

  it('allows selecting a specific character, Auto, and previewing moods in AgentCharacterPicker', async () => {
    const onChange = vi.fn();
    render(<AgentCharacterPicker agentName="my-bot" value={null} onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: /^working$/i }));
    expect(screen.getAllByRole('img', { name: /Working/i }).length).toBe(9);

    await userEvent.click(screen.getByRole('button', { name: /Forge Core/i }));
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

    const avatar = screen.getByRole('img', { name: /Pulse Trace/i });
    fireEvent.contextMenu(avatar);

    expect(screen.getByRole('menu')).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /Restart Agent/i })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /View Logs/i })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /Reset Personality/i })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /Swap Character/i })).toBeTruthy();

    // Swap Character opens modal and updates live character immediately
    await userEvent.click(screen.getByRole('menuitem', { name: /Swap Character/i }));
    expect(screen.getByRole('dialog', { name: /Swap character/i })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /Quill Folio/i }));
    expect(getSavedAgentCharacterId('architect-lead')).toBe('scribe');
    expect(screen.getByRole('img', { name: /Quill Folio \(Scribe\)/i })).toBeTruthy();

    // Right-click again -> View Logs opens logs dialog
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    fireEvent.contextMenu(screen.getByRole('img', { name: /Quill Folio/i }));
    await userEvent.click(screen.getByRole('menuitem', { name: /View Logs/i }));
    expect(screen.getByRole('dialog', { name: /Logs for Quill Folio/i })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /Close agent logs modal/i }));

    // Right-click again -> Restart Agent triggers handler & status toast
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    fireEvent.contextMenu(screen.getByRole('img', { name: /Quill Folio/i }));
    await userEvent.click(screen.getByRole('menuitem', { name: /Restart Agent/i }));
    expect(onRestartAgent).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status').textContent).toMatch(/Restarted agent\/architect-lead/i);

    // Right-click again -> Reset Personality triggers handler
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    fireEvent.contextMenu(screen.getByRole('img', { name: /Quill Folio/i }));
    await userEvent.click(screen.getByRole('menuitem', { name: /Reset Personality/i }));
    expect(onResetPersonality).toHaveBeenCalledTimes(1);
  });

  it('respects animationStyle="minimal" as static and clears personality prefs on built-in reset', async () => {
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

    const img = screen.getByRole('img', { name: /Quill Folio/i });
    const svg = img.querySelector('svg');
    expect(svg?.getAttribute('data-animation-static')).toBe('true');
    expect(svg?.querySelector('.eay-orbit-outer--fast')).toBeNull();

    fireEvent.contextMenu(img);
    await userEvent.click(screen.getByRole('menuitem', { name: /Reset Personality/i }));
    expect(resolveAgentPersonalityPrefs('calm-bot')).toEqual({
      animationStyle: 'expressive',
      responseTone: 'concise',
    });
  });
});
