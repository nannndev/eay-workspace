import React from 'react';
import { Gauge, RefreshCw } from 'lucide-react';
import { GatewayAccountUsage } from '../../../types/gateway';
import { ProviderIcon } from '../ProviderIcon';
import { emailPrivacyClass } from '../../../lib/ui/privacy';
import { formatResetCountdown } from '../../../lib/gateway/format/usageProjectsPanelFormat';
import { formatTokens } from '../../../lib/gateway/format/gatewayAgentStatsFormat';

interface UsagePanelAccountQuotasProps {
  accountUsage: GatewayAccountUsage[];
  isConnected: boolean;
  refreshing: boolean;
  setRefreshing: (value: boolean) => void;
  onRefresh: () => Promise<void>;
}

/** Subscription account usage cards with live quota bars and a 7-day sparkline. */
export const UsagePanelAccountQuotas: React.FC<UsagePanelAccountQuotasProps> = ({
  accountUsage,
  isConnected,
  refreshing,
  setRefreshing,
  onRefresh,
}) => {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-[var(--text-primary)] m-0 flex items-center gap-2">
          <Gauge className="w-4 h-4 text-[var(--accent)]" />
          <span>Account Quotas &amp; Usage ({accountUsage.length})</span>
        </h2>
        <button
          type="button"
          disabled={refreshing || !isConnected}
          onClick={async () => {
            setRefreshing(true);
            try {
              await onRefresh();
            } finally {
              setRefreshing(false);
            }
          }}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
        >
          <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {accountUsage.map((acc) => {
          const accKey = acc.account_id || acc.id || `${acc.provider}-${acc.email}`;
          const daysArr = acc.days || [];
          const maxDay = Math.max(1, ...daysArr);
          const weekTotal = daysArr.reduce((s, v) => s + v, 0);
          return (
            <div
              key={accKey}
              className="p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ProviderIcon value={acc.provider || ''} size={16} />
                  <div className="min-w-0">
                    <div className={`text-xs font-semibold font-mono text-[var(--text-primary)] truncate ${emailPrivacyClass(acc.label || acc.email)}`}>
                      {acc.label || acc.email || accKey}
                    </div>
                    <div className="text-[10.5px] font-mono text-[var(--text-muted)]">
                      {acc.provider} · {acc.plan || 'standard'}
                      {acc.enabled === false ? ' · paused' : ''}
                    </div>
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums shrink-0">
                  <div className="text-[11px] text-[var(--text-primary)]">
                    {formatTokens(acc.today_tokens ?? 0)} tokens today
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {formatTokens(weekTotal)} in 7 days
                  </div>
                </div>
              </div>

              {acc.quotas && acc.quotas.length > 0 ? (
                <div className="space-y-2">
                  {acc.quotas.map((q, qi) => {
                    const pct = q.remaining_percentage ?? 100;
                    const barColor =
                      pct <= 15
                        ? 'bg-red-500'
                        : pct <= 35
                        ? 'bg-amber-500'
                        : 'bg-[var(--accent)]';
                    const resetText = formatResetCountdown(q.reset_at);
                    return (
                      <div key={qi} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono tabular-nums">
                          <span className="text-[var(--text-secondary)] capitalize">
                            {q.name}
                          </span>
                          <span className="text-[var(--text-muted)]">
                            {q.unlimited
                              ? 'Unlimited'
                              : `${Math.round(pct)}% left${resetText ? ` · ${resetText}` : ''}`}
                          </span>
                        </div>
                        {!q.unlimited && q.remaining_percentage !== undefined && (
                          <div className="h-1.5 rounded-full bg-[var(--bg-canvas)] overflow-hidden">
                            <div
                              className={`h-full transition-all ${barColor}`}
                              style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : acc.quota_message ? (
                <div className="text-[11px] font-mono text-[var(--text-muted)]">
                  {acc.quota_message}
                </div>
              ) : null}

              {daysArr.length > 0 && (
                <div className="flex items-end gap-1 h-7 pt-1">
                  {daysArr.map((v, di) => (
                    <div
                      key={di}
                      title={`Day ${di + 1}: ${v.toLocaleString('en-US')} tokens`}
                      className="flex-1 rounded-t bg-[var(--accent)]/60 min-h-[2px]"
                      style={{
                        height: `${v > 0 ? Math.max(15, Math.round((v / maxDay) * 100)) : 8}%`,
                        opacity: v > 0 ? 0.9 : 0.25,
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
