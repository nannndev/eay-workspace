import { describe, expect, it } from 'vitest';
import { GatewayEvent, GatewayUsageRow } from '../../types/gateway';
import { UnifiedTreeNode } from './layout';
import { LatencyInputs, nodeEventRows, nodeLatencySignal } from './signals';

const node = (over: Partial<UnifiedTreeNode> = {}) =>
  ({ id: 'n', name: 'coder', subtitle: '', model: 'auto', state: 'working', phase: 'thinking', children: [], ...over }) as UnifiedTreeNode;

const base: LatencyInputs = {
  liveGatewayLatencyMs: 12,
  gatewayPingSamples: [10, 11, 12],
  lastHeartbeatTs: 100,
  gatewayStatus: 'ok',
  simStep: 0,
  events: [],
  usageLogs: [],
};

const usage = (agent: string, ms: number) => ({ agent, duration_ms: ms }) as GatewayUsageRow;
const event = (over: Partial<GatewayEvent>) => ({ phase: 'completed', ...over }) as GatewayEvent;

describe('nodeLatencySignal', () => {
  it('uses gateway pings for the root', () => {
    const sig = nodeLatencySignal(node({ state: 'root' }), base);
    expect(sig).toMatchObject({ latestMs: 12, samples: [10, 11, 12], scale: 'gateway', status: 'ok' });
  });

  it('prefers the latest SSE duration for the agent over usage logs', () => {
    const sig = nodeLatencySignal(node(), {
      ...base,
      usageLogs: [usage('coder', 900)],
      // events arrive newest-first
      events: [event({ agent: 'coder', meta: { duration_ms: 300 } }), event({ agent: 'coder', meta: { duration_ms: 200 } })],
    });
    expect(sig.latestMs).toBe(300);
    expect(sig.samples).toEqual([900, 200, 300]);
    expect(sig.status).toBe('ok');
  });

  it('matches agent names with or without the agent/ prefix, case-insensitively', () => {
    const sig = nodeLatencySignal(node({ name: 'Coder' }), { ...base, usageLogs: [usage('agent/coder', 450)] });
    expect(sig.latestMs).toBe(450);
  });

  it('is standby with no data and offline when the node failed', () => {
    expect(nodeLatencySignal(node(), base).status).toBe('standby');
    expect(nodeLatencySignal(node({ state: 'failed' }), base).status).toBe('offline');
  });
});

describe('nodeEventRows', () => {
  it('keeps only this run\'s events and builds a readable detail line', () => {
    const rows = nodeEventRows(node({ runId: 'r1' }), [
      event({ run_id: 'r1', phase: 'calling_tool', provider: 'ds', meta: { tool: 'read_file', duration_ms: 40 } }),
      event({ run_id: 'r2', phase: 'completed' }),
    ]);
    expect(rows).toEqual([{ phase: 'calling_tool', detail: 'ds · read_file', ms: 40 }]);
  });

  it('builds a synthetic trace for demo nodes', () => {
    const rows = nodeEventRows(node({ isSimulated: true, phase: 'generating', durationMs: 500 }), []);
    expect(rows.map((r) => r.phase)).toEqual(['queued', 'routing', 'generating']);
    expect(rows[2].ms).toBe(500);
  });
});
