import { describe, expect, it } from 'vitest';
import { GatewayAnalytics, GatewaySubagentRun, GatewayUsageRow } from '../../types/gateway';
import { computeAgentMetrics, isUsageSuccess, normalizeAgentKey, percentile } from './agentMetrics';

function row(overrides: Partial<GatewayUsageRow>): GatewayUsageRow {
  return {
    id: 'r',
    ts: 0,
    provider: 'p',
    model: 'm',
    agent: 'coder',
    input_tokens: 0,
    output_tokens: 0,
    duration_ms: 0,
    status: 'ok',
    status_code: 200,
    ...overrides,
  };
}

describe('normalizeAgentKey', () => {
  it('strips agent prefix, trims and lowercases', () => {
    expect(normalizeAgentKey('  Agent/Coder ')).toBe('coder');
    expect(normalizeAgentKey('agent:Planner')).toBe('planner');
    expect(normalizeAgentKey(null)).toBe('');
    expect(normalizeAgentKey(undefined)).toBe('');
  });
});

describe('percentile', () => {
  it('returns null for empty input and nearest-rank otherwise', () => {
    expect(percentile([], 95)).toBeNull();
    expect(percentile([10], 95)).toBe(10);
    expect(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 95)).toBe(10);
    expect(percentile([1, 2, 3, 4], 50)).toBe(2);
    expect(percentile([1, 2, 3], 0)).toBe(1);
  });
});

describe('isUsageSuccess', () => {
  it('treats error text as failure', () => {
    expect(isUsageSuccess(row({ error: 'boom' }))).toBe(false);
  });
  it('uses status_code when positive', () => {
    expect(isUsageSuccess(row({ status_code: 302, status: 'error' }))).toBe(true);
    expect(isUsageSuccess(row({ status_code: 500, status: 'ok' }))).toBe(false);
  });
  it('falls back to the status string', () => {
    expect(isUsageSuccess(row({ status_code: 0, status: 'Timeout' }))).toBe(false);
    expect(isUsageSuccess(row({ status_code: 0, status: 'failed' }))).toBe(false);
    expect(isUsageSuccess(row({ status_code: 0, status: 'done' }))).toBe(true);
  });
});

describe('computeAgentMetrics', () => {
  it('aggregates matching usage logs', () => {
    const logs = [
      row({ id: 'a', ts: 3, duration_ms: 300, input_tokens: 10, output_tokens: 5 }),
      row({ id: 'b', ts: 1, duration_ms: 100, input_tokens: -4, output_tokens: 1, status_code: 500 }),
      row({ id: 'c', ts: 2, duration_ms: 0 }),
      row({ id: 'other', ts: 4, agent: 'reviewer', duration_ms: 999 }),
    ];
    const m = computeAgentMetrics('Agent/Coder', logs, null);
    expect(m.requests).toBe(3);
    expect(m.successCount).toBe(2);
    expect(m.errorCount).toBe(1);
    expect(m.successRate).toBe(66.7);
    expect(m.avgLatencyMs).toBe(200);
    expect(m.minLatencyMs).toBe(100);
    expect(m.maxLatencyMs).toBe(300);
    expect(m.p95LatencyMs).toBe(300);
    expect(m.inputTokens).toBe(10);
    expect(m.outputTokens).toBe(6);
    expect(m.totalTokens).toBe(16);
    expect(m.estimatedCostUsd).toBeNull();
    expect(m.recentLatencies).toEqual([100, 300]);
    expect(m.recentLogs.map((r) => r.id)).toEqual(['a', 'c', 'b']);
  });

  it('takes the max of log and analytics totals and the analytics cost', () => {
    const analytics: GatewayAnalytics = {
      agents: [{ agent: 'agent:coder', requests: 50, tokens: 1000, cost: 0.42 }],
    };
    const m = computeAgentMetrics('coder', [row({ input_tokens: 5 })], analytics);
    expect(m.requests).toBe(50);
    expect(m.totalTokens).toBe(1000);
    expect(m.estimatedCostUsd).toBe(0.42);
    expect(m.successRate).toBe(100);
  });

  it('falls back to nested subagent runs when there are no logs', () => {
    const tree: GatewaySubagentRun[] = [
      {
        id: 'root',
        role: 'lead',
        children: [
          { id: 's1', agent: 'coder', phase: 'completed', duration_ms: 40 },
          { id: 's2', role: 'Coder', status: 'failed', duration_ms: 60 },
          { id: 's3', agent: 'coder', phase: 'running', error: 'x' },
          { id: 's4', agent: 'coder', phase: 'running' },
        ],
      },
    ];
    const m = computeAgentMetrics('coder', [], null, tree);
    expect(m.successCount).toBe(1);
    expect(m.errorCount).toBe(2);
    expect(m.requests).toBe(3);
    expect(m.recentLatencies).toEqual([40, 60]);
  });

  it('ignores subagents when logs exist and returns nulls when empty', () => {
    const tree: GatewaySubagentRun[] = [{ id: 's', agent: 'coder', phase: 'failed' }];
    expect(computeAgentMetrics('coder', [row({})], null, tree).errorCount).toBe(0);
    const empty = computeAgentMetrics('coder', [], null);
    expect(empty.requests).toBe(0);
    expect(empty.successRate).toBeNull();
    expect(empty.avgLatencyMs).toBeNull();
    expect(empty.p95LatencyMs).toBeNull();
  });

  it('keeps only the last 16 latencies and 5 newest logs', () => {
    const logs = Array.from({ length: 20 }, (_, i) => row({ id: `r${i}`, ts: i, duration_ms: i + 1 }));
    const m = computeAgentMetrics('coder', logs, null);
    expect(m.recentLatencies).toHaveLength(16);
    expect(m.recentLatencies[0]).toBe(5);
    expect(m.recentLogs.map((r) => r.id)).toEqual(['r19', 'r18', 'r17', 'r16', 'r15']);
  });
});
