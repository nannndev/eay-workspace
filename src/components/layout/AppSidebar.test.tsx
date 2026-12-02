// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AppSidebar } from './AppSidebar';
import { createSession } from '../../lib/workspace/workspaceStore';

function renderSidebar(overrides: Partial<React.ComponentProps<typeof AppSidebar>> = {}) {
  const s1 = createSession('vibe', null, { title: 'Test Chat', model: 'auto' });
  const props: React.ComponentProps<typeof AppSidebar> = {
    navSection: 'workspace',
    onNavigate: vi.fn(),
    collapsed: false,
    onCollapse: vi.fn(),
    onExpand: vi.fn(),
    side: 'left',
    onSwapSidebars: vi.fn(),
    isTerminal: false,
    themeName: 'Graphite Mono',
    health: { status: 'ok', version: '0.6' },
    approvalsCount: 0,
    projects: [],
    activeProjectId: null,
    sessions: [s1],
    activeSessionId: s1.id,
    gatewaySessions: [],
    onSelectProject: vi.fn(),
    onSelectSession: vi.fn(),
    onNewSession: vi.fn(),
    onRenameSession: vi.fn(),
    onDeleteSession: vi.fn(),
    onOpenGatewaySession: vi.fn(),
    onRenameGatewaySession: vi.fn(),
    onDeleteGatewaySession: vi.fn(),
    onOpenProjectModal: vi.fn(),
    onOpenThemeStudio: vi.fn(),
    onToggleTerminalMode: vi.fn(),
    ...overrides,
  };
  return { ...render(<AppSidebar {...props} />), props };
}

describe('AppSidebar collapsible navigation & side swap', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('collapses primary navigation into a compact 1-row icon dock and persists preference', () => {
    const onNavigate = vi.fn();
    const { container } = renderSidebar({ onNavigate });

    expect(container.querySelector('[data-nav-mode="expanded"]')).toBeTruthy();

    const toggleBtn = screen.getByRole('button', { name: /collapse navigation/i });
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(toggleBtn);

    expect(container.querySelector('[data-nav-mode="compact"]')).toBeTruthy();
    expect(localStorage.getItem('eay_sidebar_nav_collapsed')).toBe('1');
    expect(screen.getByRole('button', { name: /expand navigation/i }).getAttribute('aria-expanded')).toBe('false');

    // Compact icon dock still navigates in 1 click
    fireEvent.click(screen.getByRole('button', { name: 'Gateway & Routing' }));
    expect(onNavigate).toHaveBeenCalledWith('gateway');
  });

  it('exposes sidebar side swap button and updates aria-label based on side prop', () => {
    const onSwapSidebars = vi.fn();
    const { rerender, props } = renderSidebar({ side: 'left', onSwapSidebars });

    const swapToRight = screen.getByRole('button', { name: /move main sidebar to right/i });
    fireEvent.click(swapToRight);
    expect(onSwapSidebars).toHaveBeenCalledTimes(1);

    rerender(<AppSidebar {...props} side="right" onSwapSidebars={onSwapSidebars} />);
    expect(screen.getByRole('button', { name: /move main sidebar to left/i })).toBeTruthy();
  });

  it('toggles collapse all and expand all across visible project groups', () => {
    const s1 = createSession('vibe', 'p1', { title: 'Alpha Chat', model: 'auto' });
    const s2 = createSession('vibe', null, { title: 'General Chat', model: 'auto' });

    renderSidebar({
      projects: [{ id: 'p1', name: 'Alpha Project', instructions: '', metadata: {} }],
      sessions: [s1, s2],
      activeSessionId: s1.id,
    });

    // Both chats visible initially
    expect(screen.getByText('Alpha Chat')).toBeTruthy();
    expect(screen.getByText('General Chat')).toBeTruthy();

    // Collapse all visible project groups
    const collapseAllBtn = screen.getByRole('button', { name: /collapse all projects/i });
    fireEvent.click(collapseAllBtn);

    expect(screen.getByRole('button', { name: /expand all projects/i })).toBeTruthy();

    // Expand all visible project groups back
    fireEvent.click(screen.getByRole('button', { name: /expand all projects/i }));
    expect(screen.getByRole('button', { name: /collapse all projects/i })).toBeTruthy();
    expect(screen.getByText('Alpha Chat')).toBeTruthy();
    expect(screen.getByText('General Chat')).toBeTruthy();
  });

  it('preserves eay workspace brand in ASCII mode and renders 3-letter nav codes without ASCII Palette bar', () => {
    renderSidebar({
      isAscii: true,
    });

    // Original brand text stays unchanged
    expect(screen.getByText('eay workspace')).toBeTruthy();
    expect(screen.queryByText('EAY::ASCII')).toBeNull();

    // 3-letter ASCII nav codes rendered
    expect(screen.getByText('WRK')).toBeTruthy();
    expect(screen.getByText('TSK')).toBeTruthy();

    // ASCII Palette bar removed so ASCII mode adapts to active theme preference
    expect(screen.queryByText('ASCII PALETTE')).toBeNull();
  });
});
