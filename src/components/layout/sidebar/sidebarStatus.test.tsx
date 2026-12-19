// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import {
  StatusIndicator,
  computeLiveAgentActivity,
  computeSessionStatusMap,
} from './sidebarStatus';
import { createSession } from '../../../lib/workspace/workspaceStore';

afterEach(cleanup);

describe('sidebarStatus health indicators', () => {
  it('classifies running, approval, error (message/tool/event), done, and idle sessions', () => {
    const now = Date.now();
    const sActive = createSession('vibe', null, { title: 'Active Session', model: 'auto' });
    const sApproval = createSession('vibe', null, { title: 'Approval Session', model: 'agent/coder' });
    const sError = createSession('vibe', null, { title: 'Error Session', model: 'auto' });
    sError.messages.push({
      id: 'm1',
      role: 'assistant',
      content: '',
      error: 'Provider timeout',
      createdAt: now - 5000,
    });
    const sToolError = createSession('vibe', null, { title: 'Tool Error Session', model: 'auto' });
    sToolError.messages.push({
      id: 'm2',
      role: 'assistant',
      content: 'Failed tool',
      durationMs: 420,
      createdAt: now - 5000,
      toolEvents: [{ phase: 'tool_error', tool: 'bash' }],
    });
    const sDone = createSession('vibe', null, { title: 'Done Session', model: 'auto' });
    sDone.updatedAt = now - 3000;
    sDone.messages.push({
      id: 'm3',
      role: 'assistant',
      content: 'All set',
      durationMs: 300,
      createdAt: now - 3000,
    });
    const sIdle = createSession('vibe', null, { title: 'Idle Session', model: 'auto' });
    sIdle.updatedAt = now - 600_000;

    const activity = computeLiveAgentActivity(
      [{ id: 'ap1', agent: 'coder', tool: 'write_file', arguments: {} }],
      [],
      [{ id: 'ev1', run_id: 'run-active', phase: 'tool_start', ts: now }]
    );

    const statusMap = computeSessionStatusMap(
      [sActive, sApproval, sError, sToolError, sDone, sIdle],
      sActive.id,
      activity,
      1,
      { [sActive.id]: 'run-active' }
    );

    expect(statusMap.get(sActive.id)?.kind).toBe('running');
    expect(statusMap.get(sApproval.id)?.kind).toBe('approval');
    expect(statusMap.get(sError.id)?.kind).toBe('error');
    expect(statusMap.get(sToolError.id)?.kind).toBe('error');
    expect(statusMap.get(sDone.id)?.kind).toBe('done');
    expect(statusMap.get(sIdle.id)?.kind).toBe('idle');
  });

  it('renders pulsing halo for active and approval states and static dots for error/done/idle', () => {
    const { container, rerender } = render(
      <StatusIndicator status={{ kind: 'running', label: 'streaming' }} showIdle />
    );
    expect(screen.getByRole('status', { name: 'Active: streaming' })).toBeTruthy();
    expect(container.querySelector('[data-health-pulse="true"]')).toBeTruthy();

    rerender(<StatusIndicator status={{ kind: 'error', label: 'run error' }} showIdle />);
    expect(screen.getByRole('status', { name: 'Error: run error' })).toBeTruthy();
    expect(container.querySelector('[data-health-pulse="true"]')).toBeNull();

    rerender(<StatusIndicator status={{ kind: 'idle' }} showIdle />);
    expect(screen.getByRole('status', { name: 'Idle · Ready' })).toBeTruthy();

    rerender(<StatusIndicator status={{ kind: 'idle' }} showIdle={false} />);
    expect(screen.queryByRole('status')).toBeNull();
  });
});
