import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { GatewayProjectUsage } from '../../types/gateway';
import type { CortexComparisonSide } from '../../lib/gateway/cortex';

interface ProjectUsageTabProps {
  /** Keys the show/hide preference for the Cortex comparison. */
  projectId?: string;
  days: number;
  onChangeDays: (days: number) => void;
  usage?: GatewayProjectUsage | null;
  loading: boolean;
}

const PERIODS = [7, 30, 90] as const;

function formatNumber(n: number | undefined | null): string {
  if (!n || !Number.isFinite(n)) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return Math.round(n).toLocaleString();
}

function formatCost(cost: number | undefined | null): string {
  if (!cost || !Number.isFinite(cost)) return '$0.00';
  if (cost < 0.01) return `$${cost.toFixed(4)}`;
  return `$${cost.toFixed(2)}`;
}

const comparisonPrefKey = (projectId: string) => `eay.usage.cortexComparison.${projectId}`;

function readComparisonPref(projectId?: string): boolean {
  if (!projectId) return true;
  try {
    return window.localStorage.getItem(comparisonPrefKey(projectId)) !== 'hidden';
  } catch {
    return true;
  }
}

/** Cortex on vs off: average input tokens, file reads and turns per task, cache share. */
const CortexComparison: React.FC<{ usage?: GatewayProjectUsage | null }> = ({ usage }) => {
  const cmp = usage?.cortex_comparison;
  if (!cmp) {
    return (
      <p className="text-[12px] text-[var(--text-muted)]">
        This gateway does not report Cortex usage yet. Update eay-core to compare sessions with and without Cortex.
      </p>
    );
  }
  if (!cmp.has_baseline || !cmp.on.requests) {
    return (
      <p className="text-[12px] text-[var(--text-muted)]">
        Not enough data yet. The comparison needs sessions with Cortex on and some with it off: switch the Cortex chip
        off in the composer for a few tasks to record a baseline.
      </p>
    );
  }
  const rows: Array<{ label: string; field: keyof CortexComparisonSide; pct?: number | null; fmt: (n?: number) => string }> = [
    { label: 'Avg input tokens / request', field: 'avg_input_tokens', pct: cmp.savings_pct.input_tokens, fmt: (n) => formatNumber(n) },
    { label: 'Avg file reads / task', field: 'avg_file_reads', pct: cmp.savings_pct.file_reads, fmt: (n) => (n ?? 0).toFixed(1) },
    { label: 'Avg turns / task', field: 'avg_turns', pct: cmp.savings_pct.turns, fmt: (n) => (n ?? 0).toFixed(1) },
    { label: 'Cache share', field: 'cache_share', fmt: (n) => `${Math.round((n ?? 0) * 100)}%` },
    { label: 'Requests', field: 'requests', fmt: (n) => formatNumber(n) },
  ];
  return (
    <table className="w-full text-[12px]">
      <thead>
        <tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
          <th className="py-1.5 font-medium">Metric</th>
          <th className="py-1.5 font-medium text-right">Cortex on</th>
          <th className="py-1.5 font-medium text-right">Cortex off</th>
          <th className="py-1.5 font-medium text-right">Saved</th>
        </tr>
      </thead>
      <tbody className="font-mono tabular-nums">
        {rows.map((r) => (
          <tr key={r.label} className="border-t border-[var(--border-subtle)]">
            <td className="py-1.5 font-sans text-[var(--text-secondary)]">{r.label}</td>
            <td className="py-1.5 text-right text-[var(--text-primary)]">{r.fmt(cmp.on[r.field])}</td>
            <td className="py-1.5 text-right text-[var(--text-secondary)]">{r.fmt(cmp.off[r.field])}</td>
            <td
              className={`py-1.5 text-right ${
                r.pct == null ? 'text-[var(--text-muted)]' : r.pct >= 0 ? 'text-[var(--status-ok)]' : 'text-[var(--status-err)]'
              }`}
            >
              {r.pct == null ? '—' : `${r.pct > 0 ? '−' : '+'}${Math.abs(r.pct)}%`}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};

export const ProjectUsageTab: React.FC<ProjectUsageTabProps> = ({
  projectId,
  days,
  onChangeDays,
  usage,
  loading,
}) => {
  const totals = usage?.totals;
  const totalTokens =
    totals?.tokens ?? (totals?.input_tokens || 0) + (totals?.output_tokens || 0);
  const estCost = totals?.estimated_cost ?? totals?.cost ?? 0;
  const models = (usage?.models || []).filter((m) => Boolean(m.model || m.name));
  const agents = (usage?.agents || []).filter((a) => Boolean(a.agent || a.name));
  const teams = (usage?.teams || []).filter((t) => Boolean(t.name || t.id));

  const maxModelTokens = Math.max(1, ...models.map((m) => m.tokens || 0));
  const [showComparison, setShowComparison] = useState(() => readComparisonPref(projectId));
  const toggleComparison = () => {
    const next = !showComparison;
    setShowComparison(next);
    if (!projectId) return;
    try {
      window.localStorage.setItem(comparisonPrefKey(projectId), next ? 'shown' : 'hidden');
    } catch {
      // Preference only; the view still works without storage.
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Project Usage &amp; Cost</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Aggregated gateway telemetry for requests tagged with this project.
          </p>
        </div>
        <div className="inline-flex rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
          {PERIODS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onChangeDays(p)}
              className={`px-2.5 py-1 text-xs font-mono tabular-nums rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                days === p
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {p}d
            </button>
          ))}
        </div>
      </div>

      {loading && !usage ? (
        <div className="py-12 flex items-center justify-center gap-2 text-xs font-mono text-[var(--text-muted)]">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading usage metrics…
        </div>
      ) : (
        <>
          {/* Summary KPI strip */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5">
              <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                Requests
              </div>
              <div className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                {formatNumber(totals?.requests)}
              </div>
              {totals?.errors ? (
                <div className="mt-0.5 text-[11px] font-mono tabular-nums text-[var(--status-err)]">
                  {totals.errors} errors
                </div>
              ) : null}
            </div>

            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5">
              <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                Total Tokens
              </div>
              <div className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                {formatNumber(totalTokens)}
              </div>
              <div className="mt-0.5 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                in {formatNumber(totals?.input_tokens)} · out {formatNumber(totals?.output_tokens)}
              </div>
            </div>

            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5">
              <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                Cached Tokens
              </div>
              <div className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                {formatNumber(totals?.cached_tokens)}
              </div>
              <div className="mt-0.5 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                {totalTokens > 0
                  ? `${Math.round(((totals?.cached_tokens || 0) / totalTokens) * 100)}% cache share`
                  : '0% cache share'}
              </div>
            </div>

            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5">
              <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                Estimated Cost
              </div>
              <div className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                {formatCost(estCost)}
              </div>
              <div className="mt-0.5 text-[11px] font-mono text-[var(--text-muted)]">
                Last {days} days
              </div>
            </div>
          </section>

          {/* Project Cortex savings */}
          <section className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-subtle)]">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">With vs without Cortex</h3>
              <button
                type="button"
                role="switch"
                aria-checked={showComparison}
                aria-label="Show Cortex comparison"
                onClick={toggleComparison}
                className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {showComparison ? 'Hide' : 'Show'}
              </button>
            </div>
            {showComparison && (
              <div className="px-4 py-3">
                <CortexComparison usage={usage} />
              </div>
            )}
          </section>

          {/* Breakdown by Model */}
          <section className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border-subtle)]">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">By Model</h3>
            </div>
            {models.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-[var(--text-muted)]">
                No model usage recorded for this project in the last {days} days.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Model</th>
                      <th className="px-4 py-2.5 font-medium">Provider</th>
                      <th className="px-4 py-2.5 font-medium text-right">Requests</th>
                      <th className="px-4 py-2.5 font-medium text-right">Tokens</th>
                      <th className="px-4 py-2.5 font-medium text-right">Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {models.map((row, idx) => {
                      const modelName = row.model || row.name || 'unknown';
                      const providerName = row.provider || '—';
                      const pct = Math.min(100, Math.round(((row.tokens || 0) / maxModelTokens) * 100));
                      return (
                        <tr key={`${providerName}:${modelName}:${idx}`} className="hover:bg-[var(--bg-hover)]/50">
                          <td className="px-4 py-2.5">
                            <div className="font-mono text-[var(--text-primary)]">{modelName}</div>
                            <div className="mt-1 h-1 w-32 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                              <div
                                className="h-full bg-[var(--accent)]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[var(--text-muted)]">
                            {providerName}
                          </td>
                          <td className="px-4 py-2.5 font-mono tabular-nums text-right text-[var(--text-secondary)]">
                            {formatNumber(row.requests)}
                          </td>
                          <td className="px-4 py-2.5 font-mono tabular-nums text-right text-[var(--text-secondary)]">
                            {formatNumber(row.tokens)}
                          </td>
                          <td className="px-4 py-2.5 font-mono tabular-nums text-right text-[var(--text-primary)]">
                            {formatCost(row.cost)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Agents & Teams */}
          {(agents.length > 0 || teams.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <section className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
                <div className="px-4 py-3 border-b border-[var(--border-subtle)]">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">By Agent</h3>
                </div>
                {agents.length === 0 ? (
                  <div className="px-4 py-6 text-center text-xs text-[var(--text-muted)]">
                    No agent runs in this window.
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {agents.map((a, idx) => {
                      const agentName = a.agent || a.name || 'agent';
                      return (
                        <div key={`${agentName}:${idx}`} className="px-4 py-2.5 flex items-center justify-between text-xs">
                          <span className="font-mono text-[var(--text-primary)] truncate">{agentName}</span>
                          <span className="font-mono tabular-nums text-[var(--text-muted)]">
                            {formatNumber(a.requests)} req · {formatNumber(a.tokens)} tok · {formatCost(a.cost)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
                <div className="px-4 py-3 border-b border-[var(--border-subtle)]">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">By Team</h3>
                </div>
                {teams.length === 0 ? (
                  <div className="px-4 py-6 text-center text-xs text-[var(--text-muted)]">
                    No team runs in this window.
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {teams.map((t, idx) => (
                      <div key={`${t.id || t.name}:${idx}`} className="px-4 py-2.5 flex items-center justify-between text-xs">
                        <span className="font-medium text-[var(--text-primary)] truncate">{t.name || t.id}</span>
                        <span className="font-mono tabular-nums text-[var(--text-muted)]">
                          {formatNumber(t.requests)} req · {formatNumber(t.tokens)} tok · {formatCost(t.cost)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
};
