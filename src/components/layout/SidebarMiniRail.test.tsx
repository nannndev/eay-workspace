// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MessageSquare } from 'lucide-react';
import { SidebarMiniRail } from './SidebarMiniRail';
import { createSession } from '../../lib/workspace/workspaceStore';

afterEach(cleanup);

const baseNav = [
  { id: 'workspace' as const, label: 'Workspace', icon: MessageSquare, iconColor: 'var(--accent)' },
];

describe('SidebarMiniRail', () => {
  it('opens a flyout popover on hovering a project icon and switches sessions without expanding', async () => {
    const onSelectSession = vi.fn();
    const s1 = createSession('vibe', 'proj-1', { title: 'Refactor Auth Flow', model: 'claude-3-7-sonnet' });
    const s2 = createSession('research', 'proj-1', { title: 'Benchmark Caching', model: 'gpt-4o' });
    const s3 = createSession('general', null, { title: 'Quick Scratch', model: 'auto' });

    render(
      <SidebarMiniRail
        navItems={baseNav}
        navSection="workspace"
        onNavigate={vi.fn()}
        onExpand={vi.fn()}
        isTerminal={false}
        themeName="Graphite Mono"
        health={{ status: 'ok', version: '0.6' }}
        approvalsCount={0}
        groups={[
          {
            id: 'proj-1',
            name: 'Core API',
            project: { id: 'proj-1', name: 'Core API', instructions: '', metadata: {} },
            isHidden: false,
          },
          { id: null, name: 'General', project: null, isHidden: false },
        ]}
        activeProjectId="proj-1"
        sessions={[s1, s2, s3]}
        activeSessionId={s1.id}
        gatewaySessions={[]}
        source="local"
        onToggleSource={vi.fn()}
        sessionStatusMap={new Map()}
        onSelectProject={vi.fn()}
        onSelectSession={onSelectSession}
        onNewSession={vi.fn()}
        onOpenGatewaySession={vi.fn()}
        onOpenProjectModal={vi.fn()}
        onOpenThemeStudio={vi.fn()}
        onToggleTerminalMode={vi.fn()}
      />
    );

    const projectBtn = screen.getByRole('button', { name: /Project Core API/i });
    await userEvent.hover(projectBtn);

    expect(await screen.findByText('Benchmark Caching')).toBeTruthy();
    await userEvent.click(screen.getByText('Benchmark Caching'));
    expect(onSelectSession).toHaveBeenCalledWith('proj-1', s2.id);
  });

  it('opens searchable cross-project flyout when hovering the Projects & Sessions trigger', async () => {
    const onSelectSession = vi.fn();
    const s1 = createSession('vibe', 'proj-a', { title: 'Landing Hero', model: 'auto' });
    const s2 = createSession('vibe', 'proj-b', { title: 'Billing Webhook', model: 'auto' });

    render(
      <SidebarMiniRail
        navItems={baseNav}
        navSection="workspace"
        onNavigate={vi.fn()}
        onExpand={vi.fn()}
        isTerminal={false}
        themeName="Graphite Mono"
        health={{ status: 'ok', version: '0.6' }}
        approvalsCount={0}
        groups={[
          {
            id: 'proj-a',
            name: 'Marketing',
            project: { id: 'proj-a', name: 'Marketing', instructions: '', metadata: {} },
            isHidden: false,
          },
          {
            id: 'proj-b',
            name: 'Payments',
            project: { id: 'proj-b', name: 'Payments', instructions: '', metadata: {} },
            isHidden: false,
          },
        ]}
        activeProjectId="proj-a"
        sessions={[s1, s2]}
        activeSessionId={s1.id}
        gatewaySessions={[]}
        source="local"
        onToggleSource={vi.fn()}
        sessionStatusMap={new Map()}
        onSelectProject={vi.fn()}
        onSelectSession={onSelectSession}
        onNewSession={vi.fn()}
        onOpenGatewaySession={vi.fn()}
        onOpenProjectModal={vi.fn()}
        onOpenThemeStudio={vi.fn()}
        onToggleTerminalMode={vi.fn()}
      />
    );

    await userEvent.hover(screen.getByRole('button', { name: 'Projects and sessions' }));
    const searchInput = await screen.findByPlaceholderText('Jump to project or chat...');
    await userEvent.type(searchInput, 'Webhook');

    expect(screen.queryByText('Landing Hero')).toBeNull();
    await userEvent.click(screen.getByText('Billing Webhook'));
    expect(onSelectSession).toHaveBeenCalledWith('proj-b', s2.id);
  });
});
