import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  Clock,
  Coins,
  Cpu,
  AlertTriangle,
} from 'lucide-react';
import {
  GatewayAgent,
  GatewayAnalytics,
  GatewayEvent,
  GatewayHealth,
  GatewayLatencySample,
  GatewaySubagentRun,
  GatewayUsageRow,
} from '../../types/gateway';
import { LatencyHeartbeat } from './LatencyHeartbeat';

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

export interface GatewayAgentStatsProps {
  /** Single agent name for per-agent card view, or omit for fleet overview */
  agentName?: string;
  /** Optional full agent roster for fleet comparison mode */
  agents?: GatewayAgent[];
  usageLogs: GatewayUsageRow[];
  analytics: GatewayAnalytics | null;
  subagentTree?: GatewaySubagentRun[];
  /** Real-time gateway health & latency telemetry */
  gatewayHealth?: GatewayHealth;
  latencyHistory?: GatewayLatencySample[];
  events?: GatewayEvent[];
  lastHeartbeatTs?: number;
  onPingGateway?: () => Promise<void> | void;
  variant?: 'card' | 'overview';
}

function normalizeAgentKey(raw?: string | null): string {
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

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(Math.round(n));
}

function formatLatency(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '—';
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`;
  return `${Math.round(ms)}ms`;
}

function formatCost(usd: number | null): string {
  if (usd === null || !Number.isFinite(usd)) return '—';
  if (usd === 0) return '$0.00';
  if (usd < 0.01) return `$${usd.toFixed(4)}`;
  return `$${usd.toFixed(2)}`;
}

function percentile(sortedAsc: number[], p: number): number | null {
  if (sortedAsc.length === 0) return null;
  const idx = Math.min(
    sortedAsc.length - 1,
    Math.max(0, Math.ceil((p / 100) * sortedAsc.length) - 1)
  );
  return sortedAsc[idx];
}

function isUsageSuccess(row: GatewayUsageRow): boolean {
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

const LatencySparkline: React.FC<{ values: number[] }> = ({ values }) => {
  if (values.length < 2) {
    return (
      <div className="h-6 w-20 flex items-center">
        <div className="h-[1px] w-full bg-[var(--border-subtle)]" />
      </div>
    );
  }

  const width = 84;
  const height = 24;
  const pad = 2;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = Math.max(1, max - min);

  const points = values.map((v, idx) => {
    const x = pad + (idx / (values.length - 1)) * (width - pad * 2);
    const y = height - pad - ((v - min) / range) * (height - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const last = points[points.length - 1].split(',');

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="shrink-0 overflow-visible"
      aria-label="Recent latency trend"
    >
      <polyline
        fill="none"
        stroke="var(--accent)"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points.join(' ')}
        opacity="0.85"
      />
      <circle cx={last[0]} cy={last[1]} r="2" fill="var(--accent)" />
    </svg>
  );
};

export const GatewayAgentStats: React.FC<GatewayAgentStatsProps> = ({
  agentName,
  agents = [],
  usageLogs,
  analytics,
  subagentTree = [],
  gatewayHealth,
  latencyHistory = [],
  events = [],
  lastHeartbeatTs,
  onPingGateway,
  variant = agentName ? 'card' : 'overview',
}) => {
  const [expanded, setExpanded] = useState(false);
  const [overviewExpanded, setOverviewExpanded] = useState<boolean | null>(null);

  const singleMetrics = useMemo(() => {
    if (!agentName) return null;
    return computeAgentMetrics(agentName, usageLogs, analytics, subagentTree);
  }, [agentName, usageLogs, analytics, subagentTree]);

  // Live SSE event latencies matching this agent (most recent first in `events`)
  const agentRealtimeLatency = useMemo(() => {
    if (!agentName) return { latestMs: null as number | null, samples: [] as number[], latestTs: 0 };
    const key = normalizeAgentKey(agentName);
    const matchedEvents = events
      .filter(
        (ev) =>
          normalizeAgentKey(ev.agent) === key &&
          typeof ev.meta?.duration_ms === 'number' &&
          ev.meta.duration_ms > 0
      )
      .slice(0, 12)
      .reverse();

    const eventDurations = matchedEvents.map((ev) => ev.meta!.duration_ms as number);
    const combined = [...(singleMetrics?.recentLatencies || []), ...eventDurations].slice(-16);
    const latestMs =
      eventDurations.length > 0
        ? eventDurations[eventDurations.length - 1]
        : singleMetrics && singleMetrics.recentLatencies.length > 0
        ? singleMetrics.recentLatencies[singleMetrics.recentLatencies.length - 1]
        : singleMetrics?.avgLatencyMs ?? null;
    const latestTs =
      matchedEvents.length > 0
        ? matchedEvents[matchedEvents.length - 1].ts || lastHeartbeatTs || 0
        : lastHeartbeatTs || 0;

    return { latestMs, samples: combined, latestTs };
  }, [agentName, events, singleMetrics, lastHeartbeatTs]);

  const gatewayPingSamples = useMemo(
    () =>
      latencyHistory
        .filter((s) => s.source === 'health' && typeof s.latencyMs === 'number' && s.latencyMs >= 0)
        .map((s) => s.latencyMs as number),
    [latencyHistory]
  );

  const liveGatewayLatencyMs =
    typeof gatewayHealth?.latencyMs === 'number'
      ? gatewayHealth.latencyMs
      : gatewayPingSamples.length > 0
      ? gatewayPingSamples[gatewayPingSamples.length - 1]
      : null;

  const fleetMetrics = useMemo(() => {
    if (variant !== 'overview') return null;
    const names = Array.from(
      new Set([
        ...agents.map((a) => a.name),
        ...usageLogs
          .map((l) => (l.agent ? l.agent.replace(/^agent[/:]/i, '') : ''))
          .filter(Boolean),
        ...(analytics?.agents || [])
          .map((a) => a.agent.replace(/^agent[/:]/i, ''))
          .filter(Boolean),
      ])
    );

    const perAgent = names
      .map((name) => computeAgentMetrics(name, usageLogs, analytics, subagentTree))
      .sort((a, b) => b.totalTokens - a.totalTokens || b.requests - a.requests);

    const totalRequests = perAgent.reduce((sum, m) => sum + m.requests, 0);
    const totalSuccess = perAgent.reduce((sum, m) => sum + m.successCount, 0);
    const totalError = perAgent.reduce((sum, m) => sum + m.errorCount, 0);
    const totalEvaluated = totalSuccess + totalError;
    const successRate =
      totalEvaluated > 0 ? Math.round((totalSuccess / totalEvaluated) * 1000) / 10 : null;

    const allLatencies = perAgent.flatMap((m) => m.recentLatencies);
    const sortedLat = [...allLatencies].sort((a, b) => a - b);
    const avgLatencyMs =
      allLatencies.length > 0
        ? allLatencies.reduce((s, v) => s + v, 0) / allLatencies.length
        : null;
    const p95LatencyMs = percentile(sortedLat, 95);

    const totalTokens = perAgent.reduce((sum, m) => sum + m.totalTokens, 0);
    const totalCost = perAgent.reduce((sum, m) => sum + (m.estimatedCostUsd || 0), 0);
    const hasCost = perAgent.some((m) => m.estimatedCostUsd !== null);

    return {
      perAgent,
      totalRequests,
      successRate,
      avgLatencyMs,
      p95LatencyMs,
      totalTokens,
      totalCost: hasCost ? totalCost : null,
      maxTokens: Math.max(1, ...perAgent.map((m) => m.totalTokens)),
    };
  }, [variant, agents, usageLogs, analytics, subagentTree]);

  // ── FLEET OVERVIEW VARIANT ─────────────────────────────────────
  if (variant === 'overview' && fleetMetrics) {
    const activeAgents = fleetMetrics.perAgent.filter(
      (m) => m.requests > 0 || m.totalTokens > 0
    );

    const gwStatus = gatewayHealth?.status || (liveGatewayLatencyMs !== null ? 'ok' : 'standby');
    const isOverviewOpen =
      overviewExpanded !== null ? overviewExpanded : fleetMetrics.totalRequests > 0;

    return (
      <section className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BarChart3 className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)] m-0">
              Agent Telemetry
            </h2>
            <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
              {activeAgents.length}/{Math.max(agents.length, fleetMetrics.perAgent.length)} active ·{' '}
              {fleetMetrics.totalRequests.toLocaleString()} reqs
              {fleetMetrics.totalTokens > 0 ? ` · ${formatTokens(fleetMetrics.totalTokens)} tok` : ''}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <LatencyHeartbeat
              variant="inline"
              scale="gateway"
              label="Gateway"
              latencyMs={liveGatewayLatencyMs}
              samples={gatewayPingSamples}
              status={gwStatus}
              pulseTimestamp={lastHeartbeatTs}
              onPing={onPingGateway}
            />
            <button
              type="button"
              onClick={() => setOverviewExpanded(!isOverviewOpen)}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <span>{isOverviewOpen ? 'Hide' : 'Details'}</span>
              <ChevronDown
                className={`w-3 h-3 transition-transform ${isOverviewOpen ? 'rotate-180' : ''}`}
              />
            </button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {isOverviewOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="overflow-hidden space-y-3 pt-1"
            >
              {/* 4-column KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                    <span>Agent Requests</span>
                    <Activity className="w-3.5 h-3.5" />
                  </div>
                  <div className="text-lg font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                    {fleetMetrics.totalRequests.toLocaleString()}
                  </div>
                </div>

                <div className="p-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                    <span>Success Rate</span>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  </div>
                  <div
                    className={`text-lg font-semibold font-mono tabular-nums ${
                      fleetMetrics.successRate === null
                        ? 'text-[var(--text-muted)]'
                        : fleetMetrics.successRate >= 95
                        ? 'text-emerald-400'
                        : fleetMetrics.successRate >= 80
                        ? 'text-amber-400'
                        : 'text-red-400'
                    }`}
                  >
                    {fleetMetrics.successRate !== null
                      ? `${fleetMetrics.successRate.toFixed(1)}%`
                      : '—'}
                  </div>
                </div>

                <div className="p-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                    <span>Avg / P95 Latency</span>
                    <Clock className="w-3.5 h-3.5" />
                  </div>
                  <div className="text-lg font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                    {formatLatency(fleetMetrics.avgLatencyMs)}
                    {fleetMetrics.p95LatencyMs !== null && (
                      <span className="text-xs font-normal text-[var(--text-muted)] ml-1.5">
                        p95 {formatLatency(fleetMetrics.p95LatencyMs)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="p-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                    <span>Token Volume</span>
                    <Coins className="w-3.5 h-3.5" />
                  </div>
                  <div className="text-lg font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                    {formatTokens(fleetMetrics.totalTokens)}
                    {fleetMetrics.totalCost !== null && (
                      <span className="text-xs font-normal text-[var(--text-muted)] ml-1.5">
                        {formatCost(fleetMetrics.totalCost)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Comparative Token & Latency Distribution across active agents */}
              {activeAgents.length > 0 && (
                <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Token Share & Latency by Agent
                  </div>
                  <div className="space-y-2">
                    {activeAgents.slice(0, 6).map((item) => {
                      const pct = Math.max(
                        4,
                        Math.round((item.totalTokens / fleetMetrics.maxTokens) * 100)
                      );
                      return (
                        <div
                          key={item.agentName}
                          className="grid grid-cols-12 items-center gap-3 text-xs"
                        >
                          <div className="col-span-4 sm:col-span-3 font-mono text-[var(--text-primary)] truncate">
                            agent/{item.agentName}
                          </div>
                          <div className="col-span-4 sm:col-span-5 h-1.5 rounded-full bg-[var(--bg-canvas)] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="col-span-4 font-mono text-[11px] text-[var(--text-muted)] tabular-nums text-right truncate">
                            {formatTokens(item.totalTokens)} · {formatLatency(item.avgLatencyMs)}
                            {item.successRate !== null ? ` · ${item.successRate.toFixed(0)}%` : ''}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    );
  }

  // ── PER-AGENT CARD VARIANT ─────────────────────────────────────
  if (!singleMetrics) return null;

  const hasTelemetry = singleMetrics.requests > 0 || singleMetrics.totalTokens > 0;
  const inputPct =
    singleMetrics.inputTokens + singleMetrics.outputTokens > 0
      ? Math.round(
          (singleMetrics.inputTokens /
            (singleMetrics.inputTokens + singleMetrics.outputTokens)) *
            100
        )
      : 50;

  const rateColorClass =
    singleMetrics.successRate === null
      ? 'text-[var(--text-muted)]'
      : singleMetrics.successRate >= 95
      ? 'text-emerald-400'
      : singleMetrics.successRate >= 80
      ? 'text-amber-400'
      : 'text-red-400';

  const rateBarColor =
    singleMetrics.successRate === null
      ? 'var(--border-strong)'
      : singleMetrics.successRate >= 95
      ? '#34D399'
      : singleMetrics.successRate >= 80
      ? '#FBBF24'
      : '#F87171';

  return (
    <div className="pt-3 mt-1 border-t border-[var(--border-subtle)] space-y-2.5">
      {!hasTelemetry ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <Activity className="w-3 h-3 shrink-0" />
            <span>No recorded runs yet · start a session to track latency, success &amp; tokens</span>
          </span>
          <LatencyHeartbeat
            variant="compact"
            scale="agent"
            latencyMs={agentRealtimeLatency.latestMs}
            samples={agentRealtimeLatency.samples}
            status={agentRealtimeLatency.latestMs !== null ? 'ok' : 'standby'}
            pulseTimestamp={agentRealtimeLatency.latestTs}
          />
        </div>
      ) : (
        <>
          {/* Compact 3-Metric Visualization Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {/* 1. Success Rate */}
            <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-1.5">
              <div className="flex items-center justify-between gap-1 text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                <span>Success Rate</span>
                <span className="font-mono tabular-nums lowercase">
                  {singleMetrics.requests} {singleMetrics.requests === 1 ? 'run' : 'runs'}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className={`text-sm font-semibold font-mono tabular-nums ${rateColorClass}`}>
                  {singleMetrics.successRate !== null
                    ? `${singleMetrics.successRate.toFixed(1)}%`
                    : '—'}
                </span>
                {singleMetrics.errorCount > 0 && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono text-red-400 tabular-nums">
                    <AlertTriangle className="w-2.5 h-2.5" />
                    {singleMetrics.errorCount} err
                  </span>
                )}
              </div>
              <div className="h-1 w-full rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${singleMetrics.successRate ?? 0}%`,
                    backgroundColor: rateBarColor,
                  }}
                />
              </div>
            </div>

            {/* 2. Latency + Real-Time Heartbeat & Sparkline */}
            <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-1.5">
              <div className="flex items-center justify-between gap-1 text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                <span>Latency</span>
                {singleMetrics.p95LatencyMs !== null && (
                  <span className="font-mono tabular-nums lowercase">
                    p95 {formatLatency(singleMetrics.p95LatencyMs)}
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                  {formatLatency(singleMetrics.avgLatencyMs)}
                </span>
                <LatencySparkline values={singleMetrics.recentLatencies} />
              </div>
              <div className="pt-1 border-t border-[var(--border-subtle)]/70 flex items-center justify-between gap-2">
                <span className="text-[10px] text-[var(--text-muted)]">Pulse</span>
                <LatencyHeartbeat
                  variant="compact"
                  scale="agent"
                  latencyMs={agentRealtimeLatency.latestMs}
                  samples={agentRealtimeLatency.samples}
                  status={agentRealtimeLatency.latestMs !== null ? 'ok' : 'standby'}
                  pulseTimestamp={agentRealtimeLatency.latestTs}
                />
              </div>
            </div>

            {/* 3. Token Usage + In/Out Ratio Bar */}
            <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-1.5">
              <div className="flex items-center justify-between gap-1 text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                <span>Tokens</span>
                {singleMetrics.estimatedCostUsd !== null && (
                  <span className="font-mono tabular-nums">
                    {formatCost(singleMetrics.estimatedCostUsd)}
                  </span>
                )}
              </div>
              <div className="flex items-baseline justify-between gap-1">
                <span className="text-sm font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                  {formatTokens(singleMetrics.totalTokens)}
                </span>
                {singleMetrics.inputTokens + singleMetrics.outputTokens > 0 && (
                  <span className="text-[10px] font-mono text-[var(--text-muted)] tabular-nums">
                    {formatTokens(singleMetrics.inputTokens)} in /{' '}
                    {formatTokens(singleMetrics.outputTokens)} out
                  </span>
                )}
              </div>
              <div className="h-1 w-full rounded-full bg-[var(--bg-elevated)] overflow-hidden flex">
                <div
                  className="h-full bg-[var(--text-muted)]/60 transition-all duration-300"
                  style={{ width: `${inputPct}%` }}
                  title={`Input tokens: ${singleMetrics.inputTokens.toLocaleString()}`}
                />
                <div
                  className="h-full bg-[var(--accent)] transition-all duration-300"
                  style={{ width: `${100 - inputPct}%` }}
                  title={`Output tokens: ${singleMetrics.outputTokens.toLocaleString()}`}
                />
              </div>
            </div>
          </div>

          {/* Expandable Detailed Breakdown */}
          {singleMetrics.recentLogs.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
              >
                <Cpu className="w-3 h-3" />
                <span>
                  {expanded ? 'Hide recent calls' : `Recent calls (${singleMetrics.recentLogs.length})`}
                </span>
                <ChevronDown
                  className={`w-3 h-3 transition-transform duration-200 ${
                    expanded ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <AnimatePresence initial={false}>
                {expanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="overflow-hidden"
                  >
                    <div className="mt-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] divide-y divide-[var(--border-subtle)]">
                      {singleMetrics.minLatencyMs !== null &&
                        singleMetrics.maxLatencyMs !== null && (
                          <div className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                            <span>
                              min {formatLatency(singleMetrics.minLatencyMs)} · avg{' '}
                              {formatLatency(singleMetrics.avgLatencyMs)} · p95{' '}
                              {formatLatency(singleMetrics.p95LatencyMs)} · max{' '}
                              {formatLatency(singleMetrics.maxLatencyMs)}
                            </span>
                            <span>
                              {singleMetrics.successCount} ok / {singleMetrics.errorCount} err
                            </span>
                          </div>
                        )}
                      {singleMetrics.recentLogs.map((log) => {
                        const ok = isUsageSuccess(log);
                        return (
                          <div
                            key={log.id}
                            className="px-3 py-1.5 flex items-center justify-between gap-3 text-[11px] font-mono tabular-nums"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                  ok ? 'bg-emerald-400' : 'bg-red-400'
                                }`}
                              />
                              <span className="text-[var(--text-primary)] break-all" title={log.model}>
                                {log.model}
                              </span>
                            </div>
                            <div className="flex items-center gap-3 text-[var(--text-muted)] shrink-0">
                              <span>
                                {formatTokens((log.input_tokens || 0) + (log.output_tokens || 0))} tok
                              </span>
                              <span>{formatLatency(log.duration_ms)}</span>
                              <span className={ok ? 'text-emerald-400' : 'text-red-400'}>
                                {log.status_code || (ok ? 'OK' : 'ERR')}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </>
      )}
    </div>
  );
};
