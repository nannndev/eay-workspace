// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AgentTreeCanvas } from './AgentTreeCanvas';
import { GatewaySubagentRun } from '../../types/gateway';
import { TEST_CONFIG } from '../../test/render';

afterEach(cleanup);

beforeAll(() => {
  // jsdom has no ResizeObserver; the canvas only needs it to measure the viewport.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

const run = (over: Partial<GatewaySubagentRun>) =>
  ({ id: 'r1', role: 'researcher', model: 'auto', phase: 'thinking', created_at: 1, updated_at: 1, ...over }) as GatewaySubagentRun;

const props = {
  config: TEST_CONFIG,
  isConnected: true,
  agents: [],
  teams: [],
  events: [],
  approvals: [],
  onRefresh: async () => {},
  onLaunchChat: vi.fn(),
};

describe('AgentTreeCanvas', () => {
  it('renders live subagent runs as nodes', () => {
    render(<AgentTreeCanvas {...props} subagentTree={[run({ id: 'r1', role: 'researcher' }), run({ id: 'r2', role: 'writer', phase: 'completed' })]} />);
    expect(screen.getAllByText(/researcher/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/writer/i).length).toBeGreaterThan(0);
  });

  it('opens the inspector when a node is clicked', async () => {
    render(<AgentTreeCanvas {...props} subagentTree={[run({ id: 'r1', role: 'researcher' })]} />);
    await userEvent.click(screen.getAllByText(/researcher/i)[0]);
    expect(await screen.findByRole('complementary')).toBeTruthy();
  });

  it('shows the demo tree when the gateway is offline', () => {
    render(<AgentTreeCanvas {...props} isConnected={false} subagentTree={[]} />);
    // The built-in demo roster, not live runs.
    expect(screen.getAllByText('lead-architect').length).toBeGreaterThan(0);
    expect(screen.getAllByText('frontend-coder').length).toBeGreaterThan(0);
  });

  it('does not crash when pointerMove and pointerUp fire in the same batch', () => {
    const { container } = render(
      <AgentTreeCanvas {...props} subagentTree={[run({ id: 'r1', role: 'researcher' })]} />
    );
    const canvas = container.querySelector('.cursor-grab') as HTMLElement;
    expect(canvas).toBeTruthy();
    fireEvent.pointerDown(canvas, { clientX: 100, clientY: 100 });
    fireEvent.pointerMove(canvas, { clientX: 140, clientY: 130 });
    fireEvent.pointerUp(canvas);
    expect(screen.getAllByText(/researcher/i).length).toBeGreaterThan(0);
  });
});
