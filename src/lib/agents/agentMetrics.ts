import type { GatewayAnalytics, GatewaySubagentRun, GatewayUsageRow } from '../../types/gateway';

export interface ComputedAgentMetrics {
  agentName: string;
  requests: number;
  successCount: number;
  errorCount: number;
  successRate: number | null;
  avgLatencyMs: number | null;
  p95LatencyMs: number | null;
  minLatencyMs: number | null;
  maxLatencyMs: number | null;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimatedCostUsd: number | null;
  recentLatencies: number[];
  recentLogs: GatewayUsageRow[];
}

export function normalizeAgentKey(raw?: string | null): string {
  if (!raw) return '';
  return raw.trim().replace(/^agent[/:]/i, '').toLowerCase();
}

function flattenSubagents(runs: GatewaySubagentRun[] = []): GatewaySubagentRun[] {
  const result: GatewaySubagentRun[] = [];
  const walk = (nodes: GatewaySubagentRun[]) => {
    for (const n of nodes) {
      result.push(n);
      if (n.children && n.children.length > 0) {
        walk(n.children);
      }
    }
  };
  walk(runs);
  return result;
}

export function percentile(sortedAsc: number[], p: number): number | null {
  if (sortedAsc.length === 0) return null;
  const idx = Math.min(
    sortedAsc.length - 1,
    Math.max(0, Math.ceil((p / 100) * sortedAsc.length) - 1)
  );
  return sortedAsc[idx];
}

export function isUsageSuccess(row: GatewayUsageRow): boolean {
  if (row.error) return false;
  if (typeof row.status_code === 'number' && row.status_code > 0) {
    return row.status_code >= 200 && row.status_code < 400;
  }
  const st = (row.status || '').toLowerCase();
  return st !== 'error' && st !== 'failed' && st !== 'timeout';
}

export function computeAgentMetrics(
  agentName: string,
  usageLogs: GatewayUsageRow[],
  analytics: GatewayAnalytics | null,
  subagentTree: GatewaySubagentRun[] = []
): ComputedAgentMetrics {
  const key = normalizeAgentKey(agentName);

  const matchedLogs = usageLogs
    .filter((row) => normalizeAgentKey(row.agent) === key)
    .sort((a, b) => a.ts - b.ts);

  const flatSubs = flattenSubagents(subagentTree).filter(
    (r) => normalizeAgentKey(r.agent || r.role) === key
  );

  const analyticsEntry = analytics?.agents?.find(
    (entry) => normalizeAgentKey(entry.agent) === key
  );

  let successCount = 0;
  let errorCount = 0;
  const latencies: number[] = [];
  let inputTokens = 0;
  let outputTokens = 0;

  for (const row of matchedLogs) {
    if (isUsageSuccess(row)) {
      successCount += 1;
    } else {
      errorCount += 1;
    }
    if (typeof row.duration_ms === 'number' && row.duration_ms > 0) {
      latencies.push(row.duration_ms);
    }
    inputTokens += Math.max(0, row.input_tokens || 0);
    outputTokens += Math.max(0, row.output_tokens || 0);
  }

  // Supplement with terminal subagent runs if usage logs are empty for this agent
  if (matchedLogs.length === 0 && flatSubs.length > 0) {
    for (const sub of flatSubs) {
      const state = (sub.phase || sub.status || '').toLowerCase();
      if (state === 'completed' || state === 'done' || state === 'ok') {
        successCount += 1;
      } else if (state === 'failed' || state === 'error' || state === 'cancelled' || sub.error) {
        errorCount += 1;
      }
      if (typeof sub.duration_ms === 'number' && sub.duration_ms > 0) {
        latencies.push(sub.duration_ms);
      }
    }
  }

  const logRequests = successCount + errorCount;
  const requests = Math.max(logRequests, analyticsEntry?.requests || 0);
  const successRate =
    logRequests > 0 ? Math.round((successCount / logRequests) * 1000) / 10 : null;

  const sortedLat = [...latencies].sort((a, b) => a - b);
  const avgLatencyMs =
    latencies.length > 0
      ? latencies.reduce((sum, v) => sum + v, 0) / latencies.length
      : null;
  const p95LatencyMs = percentile(sortedLat, 95);
  const minLatencyMs = sortedLat.length > 0 ? sortedLat[0] : null;
  const maxLatencyMs = sortedLat.length > 0 ? sortedLat[sortedLat.length - 1] : null;

  const logTokens = inputTokens + outputTokens;
  const totalTokens = Math.max(logTokens, analyticsEntry?.tokens || 0);
  const estimatedCostUsd =
    typeof analyticsEntry?.cost === 'number' ? analyticsEntry.cost : null;

  return {
    agentName,
    requests,
    successCount,
    errorCount,
    successRate,
    avgLatencyMs,
    p95LatencyMs,
    minLatencyMs,
    maxLatencyMs,
    inputTokens,
    outputTokens,
    totalTokens,
    estimatedCostUsd,
    recentLatencies: latencies.slice(-16),
    recentLogs: [...matchedLogs].reverse().slice(0, 5),
  };
}
