// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ChatBranchExportControls } from './ChatBranchExportControls';
import { WorkspaceSession } from '../../../types/gateway';

afterEach(cleanup);

function makeSession(overrides: Partial<WorkspaceSession> = {}): WorkspaceSession {
  return {
    id: 'ws_root',
    title: 'Architecture Review',
    mode: 'vibe',
    model: 'auto',
    projectId: null,
    teamId: null,
    skills: [],
    mcpServers: [],
    reasoningEffort: 'medium',
    redactSecrets: false,
    maxContextChars: 0,
    temperature: 0.2,
    messages: [
      { id: 'u1', role: 'user', content: 'Design an event bus', createdAt: 1000 },
      { id: 'a1', role: 'assistant', content: 'Here is a clean design.', createdAt: 2000 },
    ],
    artifacts: [],
    activeArtifactId: null,
    createdAt: 1000,
    updatedAt: 2000,
    ...overrides,
  };
}

describe('ChatBranchExportControls', () => {
  it('opens Export menu with Markdown, JSON, copy, and import options', () => {
    const root = makeSession();
    render(
      <ChatBranchExportControls
        session={root}
        allSessions={[root]}
        onForkSession={vi.fn()}
        onImportJsonSession={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Export/i }));
    expect(screen.getByText('Download Markdown')).toBeTruthy();
    expect(screen.getByText('Download JSON Archive')).toBeTruthy();
    expect(screen.getByText('Copy as Markdown')).toBeTruthy();
    expect(screen.getByText('Copy as JSON')).toBeTruthy();
    expect(screen.getByText('Import Session (.json)')).toBeTruthy();
  });

  it('displays parent jump link and branch switcher when viewing a forked branch', () => {
    const root = makeSession();
    const branch = makeSession({
      id: 'ws_branch_1',
      title: 'Architecture Review (Branch 1)',
      parentSessionId: 'ws_root',
      parentSessionTitle: 'Architecture Review',
      forkedFromMessageId: 'a1',
      forkedAtMessageCount: 2,
      branchLabel: 'Branch 1',
      createdAt: 3000,
    });
    const onSelectSession = vi.fn();
    const onForkSession = vi.fn();

    render(
      <ChatBranchExportControls
        session={branch}
        allSessions={[root, branch]}
        onSelectSession={onSelectSession}
        onForkSession={onForkSession}
      />
    );

    // Quick jump back to parent thread
    const parentBtn = screen.getByTitle('Back to parent thread: Architecture Review');
    fireEvent.click(parentBtn);
    expect(onSelectSession).toHaveBeenCalledWith('ws_root');

    // Open branch switcher popover and trigger new branch
    fireEvent.click(screen.getByRole('button', { name: /Branch 1/i }));
    expect(screen.getByText('Conversation Branches')).toBeTruthy();
    fireEvent.click(screen.getByText('New Branch from Latest'));
    expect(onForkSession).toHaveBeenCalledTimes(1);
  });
});
