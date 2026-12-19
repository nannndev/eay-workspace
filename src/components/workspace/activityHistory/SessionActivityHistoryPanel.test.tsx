// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SessionActivityHistoryPanel } from './SessionActivityHistoryPanel';
import { GatewaySessionSummary, WorkspaceSession } from '../../../types/gateway';
import { formatShortDate } from '../../../lib/workspace/activityHistory/sessionActivityHistory';

afterEach(cleanup);

function makeSession(overrides: Partial<WorkspaceSession> & { id: string; title: string }): WorkspaceSession {
  return {
    mode: 'vibe',
    model: 'claude-sonnet',
    projectId: 'proj-alpha',
    teamId: null,
    skills: [],
    mcpServers: [],
    reasoningEffort: 'medium',
    redactSecrets: true,
    maxContextChars: 24000,
    temperature: 0.7,
    messages: [],
    artifacts: [],
    activeArtifactId: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    ...overrides,
  };
}

describe('SessionActivityHistoryPanel', () => {
  const now = new Date();
  const daysAgo = (n: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - n, 11, 15, 0);

  it('renders heatmap and timeline, filters timeline on day cell click, and navigates sessions', () => {
    const todayDate = daysAgo(0);
    const twoDaysAgoDate = daysAgo(2);

    const activeSession = makeSession({
      id: 'sess-1',
      title: 'Workspace Activity Viz',
      projectId: 'proj-alpha',
      createdAt: todayDate.getTime(),
      updatedAt: todayDate.getTime(),
      messages: [
        { id: 'm1', role: 'user', content: 'Add activity heatmap', createdAt: todayDate.getTime() },
        { id: 'm2', role: 'assistant', content: 'Added', createdAt: todayDate.getTime() },
      ],
    });

    const olderSession = makeSession({
      id: 'sess-2',
      title: 'Global Search Modal',
      projectId: 'proj-alpha',
      createdAt: twoDaysAgoDate.getTime(),
      updatedAt: twoDaysAgoDate.getTime(),
      messages: [
        { id: 'm3', role: 'user', content: 'Wire Ctrl+Shift+P', createdAt: twoDaysAgoDate.getTime() },
      ],
    });

    const otherProjectSession = makeSession({
      id: 'sess-3',
      title: 'Gateway Core Refactor',
      projectId: 'proj-beta',
      createdAt: todayDate.getTime(),
      updatedAt: todayDate.getTime(),
      messages: [
        { id: 'm4', role: 'user', content: 'Optimize SSE buffer', createdAt: todayDate.getTime() },
      ],
    });

    const remoteSession: GatewaySessionSummary = {
      id: 'gw-remote-1',
      session: 'gw-remote-1',
      owner: 'dev',
      project: 'proj-alpha',
      title: 'Remote Nightly Check',
      message_count: 4,
      updated_at: Math.floor(twoDaysAgoDate.getTime() / 1000),
    };

    const onSelectSession = vi.fn();
    const onOpenGatewaySession = vi.fn();
    const onClose = vi.fn();

    render(
      <SessionActivityHistoryPanel
        session={activeSession}
        allSessions={[activeSession, olderSession, otherProjectSession]}
        gatewaySessions={[remoteSession]}
        projectName="Alpha Studio"
        onSelectSession={onSelectSession}
        onOpenGatewaySession={onOpenGatewaySession}
        onClose={onClose}
      />
    );

    // Default scope is "This Project": shows Alpha sessions, hides Beta session
    expect(screen.getByText('Workspace Activity Viz')).toBeTruthy();
    expect(screen.getByText('Global Search Modal')).toBeTruthy();
    expect(screen.getByText('Remote Nightly Check')).toBeTruthy();
    expect(screen.queryByText('Gateway Core Refactor')).toBeNull();

    // Click heatmap cell for 2 days ago to filter timeline strictly to that date
    const twoDaysAgoLabel = formatShortDate(twoDaysAgoDate);
    const cellButton = screen.getByRole('button', {
      name: new RegExp(`^${twoDaysAgoLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:`),
    });
    fireEvent.click(cellButton);

    expect(screen.getByText('Global Search Modal')).toBeTruthy();
    expect(screen.queryByText('Workspace Activity Viz')).toBeNull();

    // Clicking a timeline entry navigates directly to that session
    fireEvent.click(screen.getByText('Global Search Modal'));
    expect(onSelectSession).toHaveBeenCalledWith('sess-2');

    // Clicking a remote gateway session opens it via onOpenGatewaySession
    fireEvent.click(screen.getByText('Remote Nightly Check'));
    expect(onOpenGatewaySession).toHaveBeenCalledWith(remoteSession);

    // Clear date filter and switch to All Workspace to see other project's session
    fireEvent.click(screen.getByRole('button', { name: /Show all days/i }));
    fireEvent.click(screen.getByRole('button', { name: 'All Workspace' }));
    expect(screen.getByText('Gateway Core Refactor')).toBeTruthy();

    // Close button invokes onClose
    fireEvent.click(screen.getByRole('button', { name: /Close session activity history/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('switches cleanly between Heatmap-only and Timeline-only views', () => {
    const activeSession = makeSession({
      id: 'sess-1',
      title: 'Solo Thread',
      messages: [{ id: 'm1', role: 'user', content: 'Hello', createdAt: Date.now() }],
    });

    render(
      <SessionActivityHistoryPanel
        session={activeSession}
        allSessions={[activeSession]}
        projectName="Alpha Studio"
        onClose={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Heatmap' }));
    expect(screen.getByRole('grid', { name: 'Activity heatmap' })).toBeTruthy();
    expect(screen.queryByText('Recent Session Timeline')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Timeline' }));
    expect(screen.queryByRole('grid', { name: 'Activity heatmap' })).toBeNull();
    expect(screen.getByText('Recent Session Timeline')).toBeTruthy();
  });
});
