import React, { useId, useState } from 'react';
import * as d3 from 'd3';
import type { UsageBucket } from '../../../lib/gateway/usageBuckets';
import { formatCost, formatTokens } from '../../../lib/gateway/format/gatewayAgentStatsFormat';

export type UsageMetric = 'total' | 'input' | 'output' | 'requests' | 'cost';

export const USAGE_METRIC_LABELS: Record<UsageMetric, string> = {
  total: 'Total tokens',
  input: 'Input tokens',
  output: 'Output tokens',
  requests: 'Requests',
  cost: 'Est. cost',
};

const shortDate = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const bucketLabel = (b: UsageBucket) =>
  b.from === b.to ? shortDate(b.to) : `${shortDate(b.from)} – ${shortDate(b.to)}`;
const valueOf = (b: UsageBucket, metric: UsageMetric) => (metric === 'total' ? b.input + b.output : b[metric]);

/** Axis values are round: `2.50M` reads as `2.5M`, `$800.00` as `$800`. */
const axisLabel = (text: string) => text.replace(/(\.\d*?)0+(?=[KMB])/, '$1').replace(/\.0*(?=[KMB]|$)/, '');

interface UsagePanelChartProps {
  buckets: UsageBucket[];
  metric: UsageMetric;
}

/** One metric over time. The pointer or the arrow keys pick a day (or week) and show all its numbers. */
export const UsagePanelChart: React.FC<UsagePanelChartProps> = ({ buckets, metric }) => {
  const [picked, setPicked] = useState<number | null>(null);
  const gradientId = useId();
  const format = metric === 'cost' ? formatCost : formatTokens;
  const values = buckets.map((b) => valueOf(b, metric));
  const y = d3.scaleLinear().domain([0, Math.max(...values) || 1]).nice(4).range([100, 0]);
  const ticks = y.ticks(4).filter((t) => metric === 'cost' || Number.isInteger(t));
  const last = buckets.length - 1;
  // Percent of the plot, so the drawing stretches with the page. A single day sits in the middle.
  const x = (i: number) => (last === 0 ? 50 : (i / last) * 100);
  const area = d3.area<number>().x((_, i) => x(i)).y0(100).y1((v) => y(v)).curve(d3.curveMonotoneX);
  const labelEvery = Math.ceil(buckets.length / 7);
  const title = `${USAGE_METRIC_LABELS[metric]} per ${buckets.some((b) => b.from !== b.to) ? 'week' : 'day'}`;
  // A shorter range can load while a later day is still picked.
  const index = picked === null ? null : Math.min(picked, last);
  const dot = index ?? (last === 0 ? 0 : null);

  const pickAt = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setPicked(Math.max(0, Math.min(last, Math.round(((e.clientX - box.left) / box.width) * last))));
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    setPicked(Math.max(0, Math.min(last, (index ?? last) + step)));
  };

  return (
    <div>
      <div className="mb-5 text-xs text-[var(--text-muted)]" aria-hidden="true">{title}</div>
      <ul aria-label={title} className="sr-only">
        {buckets.map((b, i) => (
          <li key={b.to}>{`${bucketLabel(b)}: ${format(values[i])}`}</li>
        ))}
      </ul>
      <div className="flex gap-4 pb-6 text-[10.5px] tabular-nums text-[var(--text-muted)]">
        <div className="relative h-56 w-10 shrink-0" aria-hidden="true">
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${y(t)}%` }}>
              {axisLabel(format(t))}
            </span>
          ))}
        </div>
        <div
          role="group"
          tabIndex={0}
          aria-label={`${title}. Use the left and right arrow keys to read each point.`}
          onPointerMove={pickAt}
          onPointerLeave={() => setPicked(null)}
          onKeyDown={onKeyDown}
          onBlur={() => setPicked(null)}
          className="relative h-56 flex-1 min-w-0 rounded-[var(--radius-sm)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--border-strong)]"
        >
          {ticks.map((t) => (
            <div
              key={t}
              className={`absolute inset-x-0 border-t border-[var(--border-subtle)] ${t === 0 ? '' : 'opacity-60'}`}
              style={{ top: `${y(t)}%` }}
            />
          ))}
          <svg
            aria-hidden="true"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full overflow-visible"
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.2} />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <path d={area(values) ?? ''} fill={`url(#${gradientId})`} />
            <path
              d={area.lineY1()(values) ?? ''}
              fill="none"
              stroke="var(--accent)"
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {index !== null && (
            <div className="absolute inset-y-0 w-px bg-[var(--border-strong)]" style={{ left: `${x(index)}%` }} />
          )}
          {dot !== null && (
            <div
              className="absolute w-2.5 h-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--accent)] ring-2 ring-[var(--bg-surface)]"
              style={{ left: `${x(dot)}%`, top: `${y(values[dot])}%` }}
            />
          )}
          {buckets.map((b, i) =>
            (last - i) % labelEvery === 0 ? (
              <span
                key={b.to}
                aria-hidden="true"
                className="absolute top-full pt-2 -translate-x-1/2 whitespace-nowrap"
                style={{ left: `${x(i)}%` }}
              >
                {shortDate(b.to)}
              </span>
            ) : null
          )}
          {index !== null && (
            <div
              role="status"
              className="absolute top-0 z-10 w-48 pointer-events-none p-3 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[11px] space-y-1.5 shadow-lg"
              style={
                x(index) > 50
                  ? { right: `calc(${100 - x(index)}% + 12px)` }
                  : { left: `calc(${x(index)}% + 12px)` }
              }
            >
              <div className="text-[var(--text-secondary)]">{bucketLabel(buckets[index])}</div>
              {(Object.keys(USAGE_METRIC_LABELS) as UsageMetric[]).map((m) => (
                <div
                  key={m}
                  className={`flex justify-between gap-2 ${m === metric ? 'font-semibold text-[var(--text-primary)]' : ''}`}
                >
                  <span>{USAGE_METRIC_LABELS[m]}</span>
                  <span className="font-mono">
                    {(m === 'cost' ? formatCost : formatTokens)(valueOf(buckets[index], m))}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
