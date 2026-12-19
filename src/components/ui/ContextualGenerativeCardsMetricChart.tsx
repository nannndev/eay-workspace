import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  BarChart3,
} from 'lucide-react';
import { parseNumericVal, safeParseJson } from '../../lib/ui/contextualGenerativeCardsParse';

// ── 2. Native Metric & Benchmark Chart Card ──────────────────────────────────

interface MetricItem {
  label: string;
  value: number | string;
  numericValue?: number;
  unit?: string;
  delta?: string;
  note?: string;
  highlight?: boolean;
}

interface MetricsPayload {
  title?: string;
  subtitle?: string;
  unit?: string;
  items: MetricItem[];
}


export const MetricChartCard: React.FC<{
  code: string;
  hint?: string;
}> = ({ code, hint }) => {
  const data = useMemo(() => safeParseJson<MetricsPayload>(code), [code]);
  const [sortDesc, setSortDesc] = useState(false);

  if (!data || !Array.isArray(data.items) || data.items.length === 0) {
    return null;
  }

  const parsedItems = data.items.map((item) => ({
    ...item,
    num: parseNumericVal(item.value, item.numericValue),
  }));

  const numericItems = parsedItems.filter((i) => i.num !== null && i.num >= 0);
  const showBars = numericItems.length >= 2;
  const maxVal = showBars
    ? Math.max(...numericItems.map((i) => i.num || 0), 1)
    : 1;

  const displayed = sortDesc
    ? [...parsedItems].sort((a, b) => (b.num ?? -Infinity) - (a.num ?? -Infinity))
    : parsedItems;

  return (
    <div
      data-testid="genui-metrics-card"
      className="my-3 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
    >
      <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
            <BarChart3 className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
            <span className="truncate">{data.title || hint || 'Key Metrics & Benchmarks'}</span>
          </div>
          {data.subtitle && (
            <p className="text-[11.5px] text-[var(--text-muted)] m-0 mt-0.5">{data.subtitle}</p>
          )}
        </div>
        {showBars && (
          <button
            type="button"
            onClick={() => setSortDesc((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowUpDown className="w-3 h-3" />
            <span>{sortDesc ? 'Original order' : 'Sort high → low'}</span>
          </button>
        )}
      </div>

      {showBars ? (
        <div className="p-3.5 space-y-3">
          {displayed.map((item, idx) => {
            const pct = item.num !== null ? Math.max(3, Math.min(100, (item.num / maxVal) * 100)) : 0;
            return (
              <div key={idx} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-[var(--text-primary)] truncate">
                    {item.label}
                  </span>
                  <div className="flex items-baseline gap-2 font-mono tabular-nums shrink-0">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {item.value}
                      {item.unit || data.unit ? ` ${item.unit || data.unit}` : ''}
                    </span>
                    {item.delta && (
                      <span className="text-[11px] text-[var(--text-muted)]">{item.delta}</span>
                    )}
                  </div>
                </div>
                {item.num !== null && (
                  <div className="h-2 rounded-full bg-[var(--bg-canvas)] overflow-hidden">
                    <div
                      style={{ width: `${pct}%` }}
                      className={`h-full rounded-full transition-[width] duration-300 ${
                        item.highlight ? 'bg-[var(--accent)]' : 'bg-[var(--accent)]/65'
                      }`}
                    />
                  </div>
                )}
                {item.note && (
                  <div className="text-[11px] text-[var(--text-muted)]">{item.note}</div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)]">
          {displayed.map((item, idx) => (
            <div key={idx} className="p-3.5 space-y-1">
              <div className="text-[11px] text-[var(--text-muted)] truncate">{item.label}</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                {item.value}
                {item.unit || data.unit ? (
                  <span className="text-xs font-normal text-[var(--text-muted)] ml-1">
                    {item.unit || data.unit}
                  </span>
                ) : null}
              </div>
              {(item.delta || item.note) && (
                <div className="text-[11px] text-[var(--text-secondary)]">
                  {item.delta || item.note}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
