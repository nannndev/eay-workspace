// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CommandPalette } from './CommandPalette';
import { BUILTIN_THEMES, DEFAULT_APPEARANCE } from '../../../types/theme';
import { createSession } from '../../../lib/workspace/workspaceStore';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

function renderPalette(overrides: Partial<React.ComponentProps<typeof CommandPalette>> = {}) {
  const activeSession = createSession('vibe', 'proj-1', { title: 'Refactor Session' });
  const props: React.ComponentProps<typeof CommandPalette> = {
    isOpen: true,
    onClose: vi.fn(),
    navSection: 'workspace',
    sidebarOpen: true,
    showCanvas: false,
    activeProjectId: 'proj-1',
    projects: [
      { id: 'proj-1', name: 'Eay Gateway', root: '/repo/eay' },
      { id: 'proj-2', name: 'Docs Portal', root: '/repo/docs' },
    ],
    sessions: [activeSession],
    activeSession,
    gatewaySessions: [],
    agents: [
      {
        name: 'Architect',
        model: 'claude-3-7-sonnet',
      },
    ],
    teams: [],
    subagentTree: [],
    activeTheme: BUILTIN_THEMES[0],
    customThemes: [],
    appearance: DEFAULT_APPEARANCE,
    onSelectProject: vi.fn(),
    onCreateProject: vi.fn(),
    onSelectSession: vi.fn(),
    onOpenGatewaySession: vi.fn(),
    onNewSession: vi.fn(),
    onNavigate: vi.fn(),
    onToggleSidebar: vi.fn(),
    onToggleCanvas: vi.fn(),
    onOpenThemeStudio: vi.fn(),
    onSelectTheme: vi.fn(),
    onUpdateAppearance: vi.fn(),
    onUpdateActiveSession: vi.fn(),
    onRefreshGateway: vi.fn(),
    ...overrides,
  };
  return { ...render(<CommandPalette {...props} />), props };
}

describe('CommandPalette', () => {
  it('renders nothing when closed', () => {
    renderPalette({ isOpen: false });
    expect(screen.queryByPlaceholderText(/search projects/i)).toBeNull();
  });

  it('filters commands by query and executes the selected action on Enter', async () => {
    const { props } = renderPalette();
    const input = screen.getByPlaceholderText(/search projects/i);

    await userEvent.type(input, 'Appearance & Theme');
    expect(screen.getByText(/Open Appearance & Theme Studio/i)).toBeTruthy();

    await userEvent.keyboard('{Enter}');
    expect(props.onOpenThemeStudio).toHaveBeenCalledTimes(1);
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('supports # prefix shortcut to scope results to projects', async () => {
    const { props } = renderPalette();
    const input = screen.getByPlaceholderText(/search projects/i);

    await userEvent.type(input, '#Docs');
    expect(screen.getByText('Docs Portal')).toBeTruthy();

    await userEvent.keyboard('{Enter}');
    expect(props.onSelectProject).toHaveBeenCalledWith('proj-2');
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('closes cleanly when Escape is pressed', async () => {
    const { props } = renderPalette();
    const input = screen.getByPlaceholderText(/search projects/i);

    await userEvent.click(input);
    await userEvent.keyboard('{Escape}');
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });
});
