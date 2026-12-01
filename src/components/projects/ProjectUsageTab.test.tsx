// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ProjectUsageTab } from './ProjectUsageTab';
import type { GatewayProjectUsage } from '../../types/gateway';

const usage = (cortex_comparison?: GatewayProjectUsage['cortex_comparison']): GatewayProjectUsage => ({
  totals: { requests: 10, input_tokens: 1000, output_tokens: 100 },
  cortex_comparison,
});

const cmp = {
  on: { requests: 6, avg_input_tokens: 4000, cache_share: 0.6, runs: 3, avg_turns: 2, avg_file_reads: 1 },
  off: { requests: 4, avg_input_tokens: 10000, cache_share: 0.2, runs: 2, avg_turns: 5, avg_file_reads: 8 },
  savings_pct: { input_tokens: 60, file_reads: 88, turns: 60 },
  has_baseline: true,
};

const renderTab = (u: GatewayProjectUsage, projectId = 'prj_1') =>
  render(<ProjectUsageTab projectId={projectId} days={7} onChangeDays={() => {}} usage={u} loading={false} />);

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe('ProjectUsageTab Cortex comparison', () => {
  it('shows Cortex on vs off with savings', () => {
    renderTab(usage(cmp));
    expect(screen.getByText('With vs without Cortex')).toBeTruthy();
    expect(screen.getByText('Avg file reads / task')).toBeTruthy();
    expect(screen.getByText('−88%')).toBeTruthy();
    expect(screen.getByText('4.0K')).toBeTruthy();
    expect(screen.getByText('10.0K')).toBeTruthy();
  });

  it('explains the missing baseline and older gateways', () => {
    renderTab(usage({ ...cmp, has_baseline: false }));
    expect(screen.getByText(/needs sessions with Cortex on and some with it off/)).toBeTruthy();
    cleanup();
    renderTab(usage(undefined));
    expect(screen.getByText(/does not report Cortex usage yet/)).toBeTruthy();
  });

  it('remembers hiding the comparison per project', () => {
    renderTab(usage(cmp));
    fireEvent.click(screen.getByRole('switch', { name: 'Show Cortex comparison' }));
    expect(screen.queryByText('Avg file reads / task')).toBeNull();
    cleanup();
    renderTab(usage(cmp));
    expect(screen.queryByText('Avg file reads / task')).toBeNull();
    cleanup();
    renderTab(usage(cmp), 'prj_2');
    expect(screen.getByText('Avg file reads / task')).toBeTruthy();
  });
});
