import React from 'react';
import { formatCost, formatTokens } from '../../../lib/gateway/format/gatewayAgentStatsFormat';

export interface UsageBreakdownRow {
  id: string;
  label: string;
  /** Left out when the gateway does not report it (models). */
  requests?: number;
  tokens: number;
  cost: number;
}

/** Number columns shared by every breakdown row and its header, so the figures line up. */
export const UsageBreakdownNumbers: React.FC<{ row: Omit<UsageBreakdownRow, 'id' | 'label'> }> = ({ row }) => (
  <>
    {row.requests !== undefined && (
      <span className="w-14 text-right shrink-0">{row.requests.toLocaleString('en-US')}</span>
    )}
    <span className="w-16 text-right shrink-0" title={`${row.tokens.toLocaleString('en-US')} tokens`}>
      {formatTokens(row.tokens)}
    </span>
    <span className="w-20 text-right shrink-0">{formatCost(row.cost)}</span>
  </>
);

export const UsageBreakdownHeader: React.FC<{ title: string; requests?: boolean }> = ({ title, requests = true }) => (
  <div className="flex items-baseline gap-2 px-2 text-[10.5px] text-[var(--text-muted)]">
    <h3 className="flex-1 min-w-0 m-0 text-xs font-semibold text-[var(--text-primary)]">{title}</h3>
    {requests && <span className="w-14 text-right shrink-0">Requests</span>}
    <span className="w-16 text-right shrink-0">Tokens</span>
    <span className="w-20 text-right shrink-0">Est. cost</span>
  </div>
);

export const usageCardClass =
  'p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2.5 min-w-0';

interface UsagePanelBreakdownProps {
  title: string;
  rows: UsageBreakdownRow[];
  empty: string;
  requests?: boolean;
}

/** Who or what used the tokens, busiest first. The bar behind a row compares it with the busiest one. */
export const UsagePanelBreakdown: React.FC<UsagePanelBreakdownProps> = ({ title, rows, empty, requests }) => {
  const max = Math.max(1, ...rows.map((r) => r.tokens));
  return (
    <div className={usageCardClass}>
      <UsageBreakdownHeader title={title} requests={requests} />
      {rows.length === 0 ? (
        <div className="px-2 text-xs text-[var(--text-muted)]">{empty}</div>
      ) : (
        <div className="max-h-64 overflow-y-auto space-y-0.5">
          {rows.map((row) => (
            <div key={row.id} className="relative px-2 py-1 text-xs font-mono tabular-nums">
              {/* Under 1% the bar is only a stray line. */}
              <div
                className="absolute inset-y-0 left-0 rounded-[var(--radius-sm)] bg-[var(--accent-soft)]"
                style={{ width: row.tokens / max < 0.01 ? 0 : `${(row.tokens / max) * 100}%` }}
              />
              <div className="relative flex items-center gap-2 text-[var(--text-secondary)]">
                <span className="flex-1 min-w-0 truncate text-[var(--text-primary)]" title={row.label}>
                  {row.label}
                </span>
                <UsageBreakdownNumbers row={row} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
