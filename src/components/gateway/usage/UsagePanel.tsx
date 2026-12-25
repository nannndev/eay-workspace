import React, { useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { useGateway } from '../../../hooks/gateway/useGatewayConnection';
import { useAccountUsage, useAnalytics, useStats, useUsageLogs } from '../../../hooks/gateway/gatewayQueries';
import { formatCost, formatTokens } from '../../../lib/gateway/format/gatewayAgentStatsFormat';
import { USAGE_RANGES, UsageRange, bucketUsageDays, sumUsageDays } from '../../../lib/gateway/usageBuckets';
import { UsagePanelAccountQuotas } from './UsagePanelAccountQuotas';
import { UsagePanelApps } from './UsagePanelApps';
import { UsagePanelBreakdown } from './UsagePanelBreakdown';
import { USAGE_METRIC_LABELS, UsageMetric, UsagePanelChart } from './UsagePanelChart';
import { UsagePanelLog } from './UsagePanelLog';

interface UsagePanelProps {
  onNotice: (msg: string) => void;
}

/** Token, request and cost analytics. The range and the app apply to every figure down to the breakdowns. */
export const UsagePanel: React.FC<UsagePanelProps> = ({ onNotice }) => {
  const { isConnected, refresh } = useGateway();
  const [range, setRange] = useState<UsageRange>(7);
  const [selectedApp, setSelectedApp] = useState<string | null>(null);
  const [metric, setMetric] = useState<UsageMetric>('total');
  const [refreshing, setRefreshing] = useState(false);
  const { data: analytics, isPlaceholderData, error } = useAnalytics(range, selectedApp);
  const { data: stats } = useStats();
  const { data: accountUsage = [] } = useAccountUsage();
  const { data: usageLogs } = useUsageLogs();

  // Older cores send no `apps`: no filter is offered, and a leftover selection is ignored.
  const apps = analytics?.apps;
  const app = apps ? selectedApp : null;
  const shownLogs = app === null ? usageLogs : usageLogs?.filter((row) => (row.app ?? '') === app);

  const days = analytics?.days ?? [];
  const totals = sumUsageDays(days);
  const values: Record<UsageMetric, number> = { ...totals, total: totals.input + totals.output };
  const notes: Record<UsageMetric, string | undefined> = {
    total: values.total.toLocaleString('en-US'),
    input: totals.input > 0 ? `${Math.round((totals.cached / totals.input) * 100)}% from cache` : undefined,
    output:
      totals.requests > 0 ? `${formatTokens(totals.output / totals.requests)} per request` : undefined,
    // The gateway counts errors for all time and all apps only.
    requests: stats && app === null ? `${stats.errors.toLocaleString('en-US')} errors all time` : undefined,
    cost: 'Estimate, not a bill',
  };
  const loading = isConnected && !error && (!analytics || isPlaceholderData);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-h-7">
          <h2 className="m-0 text-sm font-semibold text-[var(--text-primary)]">Usage</h2>
          {app !== null && (
            <button
              type="button"
              onClick={() => setSelectedApp(null)}
              aria-label="Clear app filter"
              className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-mono rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {app || 'Unknown app'}
              <X className="w-3 h-3" />
            </button>
          )}
          {loading && (
            <span role="status" className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
              <Loader2 className="w-3 h-3 animate-spin" />
              {range === null ? 'Adding up all history…' : 'Loading…'}
            </span>
          )}
        </div>
        <div
          role="group"
          aria-label="Usage range"
          className="inline-flex rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5"
        >
          {USAGE_RANGES.map((r) => (
            <button
              key={r ?? 'all'}
              type="button"
              aria-pressed={range === r}
              onClick={() => setRange(r)}
              className={`px-2.5 py-1 text-xs font-mono tabular-nums rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                range === r
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {r === null ? 'All' : `${r}d`}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div role="alert" className="text-xs text-[var(--status-err)]">
          Could not load usage: {error.message}
        </div>
      )}
      {!analytics && !isConnected && (
        <div className="text-xs text-[var(--text-muted)]">Connect to the gateway to see usage.</div>
      )}

      {/* Holds the place of the chart, so the page does not jump when it arrives. */}
      {!analytics && loading && (
        <div className="h-[26rem] rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] animate-pulse" />
      )}

      {analytics && (
        <div className={`space-y-4 transition-opacity ${isPlaceholderData ? 'opacity-50' : ''}`} aria-busy={isPlaceholderData}>
          <div className="@container rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <div role="group" aria-label="Chart metric" className="grid grid-cols-2 @md:grid-cols-3 @3xl:grid-cols-5 border-b border-[var(--border-subtle)]">
              {(Object.keys(USAGE_METRIC_LABELS) as UsageMetric[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={metric === m}
                  onClick={() => setMetric(m)}
                  className={`min-w-0 px-4 py-3.5 text-left border-b-2 transition-colors cursor-pointer ${
                    metric === m
                      ? 'border-[var(--accent)] bg-[var(--bg-elevated)]'
                      : 'border-transparent hover:bg-[var(--bg-hover)]/40'
                  }`}
                >
                  <div className="text-xs text-[var(--text-muted)]">{USAGE_METRIC_LABELS[m]}</div>
                  <div
                    className="mt-1 text-xl font-semibold font-mono tabular-nums text-[var(--text-primary)]"
                    title={m === 'cost' ? undefined : values[m].toLocaleString('en-US')}
                  >
                    {m === 'cost'
                      ? formatCost(values.cost)
                      : m === 'requests'
                      ? values.requests.toLocaleString('en-US')
                      : formatTokens(values[m])}
                  </div>
                  <div className="mt-1 h-4 text-[10.5px] font-mono tabular-nums text-[var(--text-muted)] truncate">
                    {notes[m]}
                  </div>
                </button>
              ))}
            </div>
            <div className="p-5">
              {days.length === 0 ? (
                <div className="h-48 flex items-center justify-center text-xs text-[var(--text-muted)]">
                  No usage in this range.
                </div>
              ) : (
                <UsagePanelChart buckets={bucketUsageDays(days, range)} metric={metric} />
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <UsagePanelBreakdown
              title="By model"
              requests={false}
              empty="No model calls in this range."
              rows={(analytics.models ?? []).map((m) => ({ ...m, id: `${m.provider}/${m.model}`, label: `${m.provider}/${m.model}` }))}
            />
            {apps && (apps.length > 0 || app !== null) && (
              <UsagePanelApps apps={apps} app={app} onChangeApp={setSelectedApp} />
            )}
            <UsagePanelBreakdown
              title="By agent"
              empty="No agent calls in this range."
              rows={(analytics.agents ?? []).map((a) => ({ ...a, id: a.agent, label: a.agent }))}
            />
            <UsagePanelBreakdown
              title="By team"
              empty="No team runs in this range."
              rows={(analytics.teams ?? []).map((t) => ({ ...t, label: t.name }))}
            />
          </div>
        </div>
      )}

      {shownLogs && <UsagePanelLog rows={shownLogs} onNotice={onNotice} />}

      {accountUsage.length > 0 && (
        <UsagePanelAccountQuotas
          accountUsage={accountUsage}
          isConnected={isConnected}
          refreshing={refreshing}
          setRefreshing={setRefreshing}
          onRefresh={refresh}
        />
      )}
    </div>
  );
};
