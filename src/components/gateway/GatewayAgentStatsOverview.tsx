import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Activity, BarChart3, CheckCircle2, ChevronDown, Clock, Coins } from 'lucide-react';
import { GatewayAgent, GatewayHealth } from '../../types/gateway';
import type { ComputedAgentMetrics } from '../../lib/agents/agentMetrics';
import { formatCost, formatLatency, formatTokens } from '../../lib/gateway/format/gatewayAgentStatsFormat';
import { LatencyHeartbeat } from './LatencyHeartbeat';

/** Fleet-wide aggregates computed by GatewayAgentStats for the overview variant. */
export interface GatewayAgentFleetMetrics {
  perAgent: ComputedAgentMetrics[];
  totalRequests: number;
  successRate: number | null;
  avgLatencyMs: number | null;
  p95LatencyMs: number | null;
  totalTokens: number;
  totalCost: number | null;
  maxTokens: number;
}

interface GatewayAgentStatsOverviewProps {
  agents: GatewayAgent[];
  fleetMetrics: GatewayAgentFleetMetrics;
  gatewayHealth?: GatewayHealth;
  liveGatewayLatencyMs: number | null;
  gatewayPingSamples: number[];
  lastHeartbeatTs?: number;
  onPingGateway?: () => Promise<void> | void;
  overviewExpanded: boolean | null;
  setOverviewExpanded: (open: boolean) => void;
}

/** Fleet overview variant of GatewayAgentStats: gateway heartbeat, KPI strip and per-agent token share. */
export const GatewayAgentStatsOverview: React.FC<GatewayAgentStatsOverviewProps> = ({
  agents,
  fleetMetrics,
  gatewayHealth,
  liveGatewayLatencyMs,
  gatewayPingSamples,
  lastHeartbeatTs,
  onPingGateway,
  overviewExpanded,
  setOverviewExpanded,
}) => {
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
};
