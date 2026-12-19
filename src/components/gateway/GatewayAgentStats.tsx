import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  ChevronDown,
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
import {
  computeAgentMetrics,
  isUsageSuccess,
  normalizeAgentKey,
  percentile,
} from '../../lib/agents/agentMetrics';
import { formatCost, formatLatency, formatTokens } from '../../lib/gateway/format/gatewayAgentStatsFormat';
import { LatencySparkline } from './GatewayAgentStatsSparkline';
import { GatewayAgentStatsOverview } from './GatewayAgentStatsOverview';

export { computeAgentMetrics, type ComputedAgentMetrics } from '../../lib/agents/agentMetrics';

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
    return (
      <GatewayAgentStatsOverview
        agents={agents}
        fleetMetrics={fleetMetrics}
        gatewayHealth={gatewayHealth}
        liveGatewayLatencyMs={liveGatewayLatencyMs}
        gatewayPingSamples={gatewayPingSamples}
        lastHeartbeatTs={lastHeartbeatTs}
        onPingGateway={onPingGateway}
        overviewExpanded={overviewExpanded}
        setOverviewExpanded={setOverviewExpanded}
      />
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
