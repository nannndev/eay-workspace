// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { WorkspaceView } from './WorkspaceView';
import { createSession } from '../../lib/workspace/workspaceStore';
import { loadAppearance } from '../../lib/theme/themeEngine';
import { WorkspaceSession } from '../../types/gateway';
import { renderWithGateway } from '../../test/render';

afterEach(cleanup);

beforeEach(() => {
  localStorage.clear();
  Element.prototype.scrollIntoView = () => {};
});

function MultiSessionHarness() {
  const [sessions, setSessions] = useState<WorkspaceSession[]>(() => [
    createSession('vibe', 'proj_1', { id: 'sess_a', title: 'Auth Refactor' }),
    createSession('research', 'proj_1', { id: 'sess_b', title: 'API Latency Notes' }),
  ]);
  const [activeId, setActiveId] = useState('sess_a');
  const activeSession = sessions.find((s) => s.id === activeId) || sessions[0];

  const handleCreate = () => {
    const nextNum = sessions.length + 1;
    const created = createSession('vibe', 'proj_1', {
      id: `sess_${nextNum}`,
      title: `Chat Session ${nextNum}`,
    });
    setSessions((prev) => [created, ...prev]);
    setActiveId(created.id);
    return created.id;
  };

  return (
    <WorkspaceView
      session={activeSession}
      allSessions={sessions}
      projectName="Demo Project"
      appearance={loadAppearance()}
      showCanvas={false}
      onToggleCanvas={() => {}}
      onUpdateSession={(fn) =>
        setSessions((prev) => prev.map((s) => (s.id === activeSession.id ? fn(s) : s)))
      }
      onUpdateSessionById={(sid, fn) =>
        setSessions((prev) => prev.map((s) => (s.id === sid ? fn(s) : s)))
      }
      onSelectSession={(sid) => setActiveId(sid)}
      onCreateSessionInProject={handleCreate}
      onOpenGatewaySettings={() => {}}
    />
  );
}

describe('WorkspaceView multi-session splittable layout', () => {
  it('supports opening multiple chat session tabs in one pane and switching between them', async () => {
    const user = userEvent.setup();
    renderWithGateway(<MultiSessionHarness />);

    expect(screen.getByRole('tab', { name: /Auth Refactor/i })).toBeTruthy();

    // Click "+" to create a second chat tab inside the same pane
    await user.click(screen.getByRole('button', { name: 'New chat tab' }));

    expect(screen.getByRole('tab', { name: /Auth Refactor/i })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Chat Session 3/i })).toBeTruthy();

    // Open an existing project session from the pane picker menu
    await user.click(screen.getByRole('button', { name: 'Open session or file in pane' }));
    await user.click(screen.getByRole('menuitem', { name: /API Latency Notes/i }));

    expect(screen.getByRole('tab', { name: /API Latency Notes/i })).toBeTruthy();
  });

  it('splits a pane side-by-side into two independent chat panes and closes the secondary pane cleanly', async () => {
    const user = userEvent.setup();
    const { container } = renderWithGateway(<MultiSessionHarness />);

    expect(container.querySelectorAll('[data-workspace-pane-id]')).toHaveLength(1);

    // Split right -> opens a new chat session side-by-side
    await user.click(screen.getByRole('button', { name: 'Split pane right' }));

    expect(container.querySelectorAll('[data-workspace-pane-id]')).toHaveLength(2);
    expect(container.querySelector('[data-split-direction="horizontal"]')).toBeTruthy();
    // Both chat panes render their own independent prompt composers simultaneously
    expect(screen.getAllByRole('textbox', { name: 'Prompt' })).toHaveLength(2);

    // Split one pane vertically downward
    const splitDownButtons = screen.getAllByRole('button', { name: 'Split pane down' });
    await user.click(splitDownButtons[1]);
    expect(container.querySelectorAll('[data-workspace-pane-id]')).toHaveLength(3);
    expect(container.querySelector('[data-split-direction="vertical"]')).toBeTruthy();

    // Close panes until back to 1
    let closeButtons = screen.getAllByRole('button', { name: 'Close pane' });
    await user.click(closeButtons[closeButtons.length - 1]);
    expect(container.querySelectorAll('[data-workspace-pane-id]')).toHaveLength(2);

    closeButtons = screen.getAllByRole('button', { name: 'Close pane' });
    await user.click(closeButtons[closeButtons.length - 1]);
    expect(container.querySelectorAll('[data-workspace-pane-id]')).toHaveLength(1);
  });

  it('resizes split pane proportions via divider keyboard controls, equalizes ratios, and merges panes', async () => {
    const user = userEvent.setup();
    const { container } = renderWithGateway(<MultiSessionHarness />);

    await user.click(screen.getByRole('button', { name: 'Split pane right' }));

    const divider = screen.getByRole('separator');
    expect(divider.getAttribute('aria-valuenow')).toBe('50');

    // Focus divider and nudge right with Shift+ArrowRight (+8%)
    divider.focus();
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
    expect(divider.getAttribute('aria-valuenow')).toBe('58');

    // Equalize restores balanced 50% proportion
    await user.click(screen.getByRole('button', { name: 'Equalize pane sizes' }));
    expect(divider.getAttribute('aria-valuenow')).toBe('50');

    // Nudge left and double-click to reset to 50%
    divider.focus();
    await user.keyboard('{ArrowLeft}');
    expect(divider.getAttribute('aria-valuenow')).toBe('48');
    await user.dblClick(divider);
    expect(divider.getAttribute('aria-valuenow')).toBe('50');

    // Merge all panes collapses back to 1 pane while keeping both session tabs open
    await user.click(screen.getByRole('button', { name: 'Merge all panes' }));
    expect(container.querySelectorAll('[data-workspace-pane-id]')).toHaveLength(1);
    expect(screen.getByRole('tab', { name: /Auth Refactor/i })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Chat Session 3/i })).toBeTruthy();
  });

  it('toggles visibility of the multi-pane split layout manager while preserving split panes', async () => {
    const user = userEvent.setup();
    const { container } = renderWithGateway(<MultiSessionHarness />);

    // Split into 2 panes first
    await user.click(screen.getByRole('button', { name: 'Split pane right' }));
    expect(container.querySelectorAll('[data-workspace-pane-id]')).toHaveLength(2);
    expect(container.querySelector('[data-split-layout-manager="visible"]')).toBeTruthy();

    // Toggle multi-pane split layout OFF -> switches to focused single view
    const toggleBtn = screen.getByRole('button', { name: 'Toggle multi-pane split layout' });
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('true');
    await user.click(toggleBtn);

    expect(container.querySelector('[data-split-layout-manager="hidden"]')).toBeTruthy();
    expect(container.querySelectorAll('[data-workspace-pane-id]')).toHaveLength(0);
    expect(screen.getAllByRole('textbox', { name: 'Prompt' })).toHaveLength(1);
    expect(
      screen.getByRole('button', { name: 'Toggle multi-pane split layout' }).getAttribute('aria-pressed')
    ).toBe('false');

    // Toggle multi-pane split layout back ON -> restores both split panes intact
    await user.click(screen.getByRole('button', { name: 'Toggle multi-pane split layout' }));
    expect(container.querySelector('[data-split-layout-manager="visible"]')).toBeTruthy();
    expect(container.querySelectorAll('[data-workspace-pane-id]')).toHaveLength(2);
    expect(screen.getAllByRole('textbox', { name: 'Prompt' })).toHaveLength(2);
  });

  it('exposes sortable session tabs, pane drag handles, and swaps chat sessions cleanly across split panes', async () => {
    const user = userEvent.setup();
    const { container } = renderWithGateway(<MultiSessionHarness />);

    // Sortable tab exposes dnd-kit keyboard/pointer sortable metadata
    const initialTab = screen.getByRole('tab', { name: /Auth Refactor/i });
    expect(initialTab.getAttribute('aria-roledescription')).toBe('sortable');

    // Split right -> creates 2 panes side-by-side (Auth Refactor on left, Chat Session 3 on right)
    await user.click(screen.getByRole('button', { name: 'Split pane right' }));

    const panesBefore = container.querySelectorAll('[data-workspace-pane-id]');
    expect(panesBefore).toHaveLength(2);
    expect(panesBefore[0].textContent).toContain('Auth Refactor');
    expect(panesBefore[1].textContent).toContain('Chat Session 3');

    // Both panes expose drag-to-swap grip handles and quick Swap pane controls
    expect(screen.getAllByRole('button', { name: 'Drag pane to swap' })).toHaveLength(2);
    const swapButtons = screen.getAllByRole('button', { name: 'Swap pane' });
    expect(swapButtons).toHaveLength(2);

    // Click Swap pane on the first pane -> sessions swap positions atomically
    await user.click(swapButtons[0]);

    const panesAfter = container.querySelectorAll('[data-workspace-pane-id]');
    expect(panesAfter).toHaveLength(2);
    expect(panesAfter[0].textContent).toContain('Chat Session 3');
    expect(panesAfter[1].textContent).toContain('Auth Refactor');
  });
});

