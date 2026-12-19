import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Filter,
  Globe,
  GitBranch,
  Minus,
  PanelRightOpen,
  Scale,
  Search,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trophy,
} from 'lucide-react';
import { CanvasArtifact } from '../../types/gateway';
import { formatUrlHost, markdownTableToCsv } from '../../lib/workspace/text/markdownEntities';

// ── Language classifiers for native structured Generative UI blocks ──────────

export type StructuredGenUiKind =
  | 'comparison'
  | 'metrics'
  | 'timeline'
  | 'decision'
  | 'sources'
  | 'followups';

export function detectStructuredGenUiKind(lang: string): StructuredGenUiKind | null {
  const n = lang.trim().toLowerCase();
  if (n === 'comparison' || n === 'matrix' || n === 'compare') return 'comparison';
  if (n === 'metrics' || n === 'kpi' || n === 'benchmark' || n === 'stats') return 'metrics';
  if (n === 'timeline' || n === 'roadmap' || n === 'milestones') return 'timeline';
  if (n === 'decision' || n === 'tradeoffs' || n === 'tradeoff' || n === 'pros-cons') return 'decision';
  if (n === 'sources' || n === 'citations' || n === 'references') return 'sources';
  if (n === 'next-steps' || n === 'followups' || n === 'actions' || n === 'suggestions') return 'followups';
  return null;
}

function safeParseJson<T>(code: string): T | null {
  try {
    return JSON.parse(code.trim()) as T;
  } catch {
    return null;
  }
}

// ── 1. Comparison Matrix Card ────────────────────────────────────────────────

interface ComparisonPayload {
  title?: string;
  subtitle?: string;
  recommendation?: string;
  columns?: string[];
  options?: string[];
  rows: Array<{
    criterion?: string;
    feature?: string;
    label?: string;
    values: string[] | Record<string, string>;
    winner?: string;
  }>;
  summary?: string;
}

export const ComparisonMatrixCard: React.FC<{
  code: string;
  hint?: string;
  onOpenArtifact?: (artifact: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
  onQuickReply?: (text: string) => void;
}> = ({ code, hint, onOpenArtifact, onQuickReply }) => {
  const data = useMemo(() => safeParseJson<ComparisonPayload>(code), [code]);
  const [query, setQuery] = useState('');
  const [highlightedCol, setHighlightedCol] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  if (!data || !Array.isArray(data.rows) || data.rows.length === 0) {
    return null;
  }

  const columns =
    data.columns && data.columns.length > 0
      ? data.columns
      : data.options && data.options.length > 0
        ? data.options
        : Array.isArray(data.rows[0]?.values)
          ? data.rows[0].values.map((_, idx) => `Option ${idx + 1}`)
          : Object.keys(data.rows[0]?.values || {});

  if (columns.length === 0) return null;

  const title = data.title || hint || 'Comparison Matrix';
  const normalizedRows = data.rows.map((row) => {
    const criterion = row.criterion || row.feature || row.label || 'Criterion';
    const rowValues = row.values;
    const cells = Array.isArray(rowValues)
      ? columns.map((_, idx) => String(rowValues[idx] ?? '—'))
      : columns.map((col) => String((rowValues as Record<string, string>)?.[col] ?? '—'));
    return { criterion, cells, winner: row.winner };
  });

  const q = query.trim().toLowerCase();
  const filteredRows = q
    ? normalizedRows.filter(
        (r) =>
          r.criterion.toLowerCase().includes(q) ||
          r.cells.some((c) => c.toLowerCase().includes(q))
      )
    : normalizedRows;

  const handleExportCsv = () => {
    const csv = markdownTableToCsv(
      ['Criterion', ...columns],
      normalizedRows.map((r) => [r.criterion, ...r.cells])
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'comparison'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleOpenInCanvas = () => {
    if (!onOpenArtifact) return;
    const csv = markdownTableToCsv(
      ['Criterion', ...columns],
      normalizedRows.map((r) => [r.criterion, ...r.cells])
    );
    onOpenArtifact({
      title: `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'comparison'}.csv`,
      language: 'csv',
      kind: 'csv',
      content: csv,
    });
  };

  const handleCopyMarkdown = () => {
    const header = `| Criterion | ${columns.join(' | ')} |`;
    const sep = `| --- | ${columns.map(() => '---').join(' | ')} |`;
    const body = normalizedRows.map((r) => `| ${r.criterion} | ${r.cells.join(' | ')} |`).join('\n');
    navigator.clipboard?.writeText(`${header}\n${sep}\n${body}`).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div
      data-testid="genui-comparison-card"
      className="my-3 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
    >
      <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
            <Scale className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
            <span className="truncate">{title}</span>
            <span className="text-[11px] font-normal text-[var(--text-muted)] shrink-0">
              · {columns.length} options · {normalizedRows.length} criteria
            </span>
          </div>
          {data.subtitle && (
            <p className="text-[11.5px] text-[var(--text-muted)] m-0 mt-0.5">{data.subtitle}</p>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {normalizedRows.length >= 4 && (
            <div className="relative flex items-center">
              <Search className="w-3 h-3 text-[var(--text-muted)] absolute left-2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter rows…"
                aria-label="Filter comparison rows"
                className="w-28 sm:w-36 pl-6 pr-2 py-1 text-[11px] rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
              />
            </div>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            title="Download CSV"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3 h-3" />
            <span>CSV</span>
          </button>
          {onOpenArtifact && (
            <button
              type="button"
              onClick={handleOpenInCanvas}
              title="Open table in Canvas"
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <PanelRightOpen className="w-3 h-3" />
              <span>Canvas</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopyMarkdown}
            title="Copy Markdown table"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer whitespace-nowrap"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>

      {/* Column focus selector */}
      <div className="px-3.5 py-1.5 border-b border-[var(--border-subtle)]/70 bg-[var(--bg-canvas)]/40 flex items-center gap-1.5 overflow-x-auto text-[11px]">
        <Filter className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
        <span className="text-[var(--text-muted)] shrink-0">Focus:</span>
        <button
          type="button"
          onClick={() => setHighlightedCol(null)}
          className={`px-2 py-0.5 rounded-[var(--radius-sm)] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            highlightedCol === null
              ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          All
        </button>
        {columns.map((col) => {
          const isRec =
            data.recommendation &&
            data.recommendation.toLowerCase().includes(col.toLowerCase());
          return (
            <button
              key={col}
              type="button"
              onClick={() => setHighlightedCol((prev) => (prev === col ? null : col))}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                highlightedCol === col
                  ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              {isRec && <Trophy className="w-2.5 h-2.5 text-amber-400 shrink-0" />}
              <span>{col}</span>
            </button>
          );
        })}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50">
              <th className="px-3.5 py-2 font-semibold text-[var(--text-secondary)] whitespace-nowrap">
                Criterion
              </th>
              {columns.map((col) => {
                const isFocused = highlightedCol === col;
                const isRec =
                  data.recommendation &&
                  data.recommendation.toLowerCase().includes(col.toLowerCase());
                return (
                  <th
                    key={col}
                    className={`px-3.5 py-2 font-semibold whitespace-nowrap transition-colors ${
                      isFocused
                        ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'text-[var(--text-primary)]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <span>{col}</span>
                      {isRec && (
                        <span className="text-[10px] font-normal text-amber-400">· Recommended</span>
                      )}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {filteredRows.map((row, ri) => (
              <tr
                key={ri}
                className="border-b last:border-b-0 border-[var(--border-subtle)]/70 hover:bg-[var(--bg-hover)]/35 transition-colors"
              >
                <td className="px-3.5 py-2.5 font-medium text-[var(--text-secondary)] align-top whitespace-nowrap">
                  {row.criterion}
                </td>
                {row.cells.map((cell, ci) => {
                  const colName = columns[ci];
                  const isFocused = highlightedCol === colName;
                  const isWinner =
                    row.winner && row.winner.toLowerCase() === colName.toLowerCase();
                  return (
                    <td
                      key={ci}
                      className={`px-3.5 py-2.5 align-top tabular-nums transition-colors ${
                        isFocused
                          ? 'bg-[var(--accent-soft)]/50 text-[var(--text-primary)]'
                          : isWinner
                            ? 'text-[var(--text-primary)] font-medium'
                            : 'text-[var(--text-primary)]/90'
                      }`}
                    >
                      <span className="inline-flex items-start gap-1.5">
                        {isWinner && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        )}
                        <span>{cell}</span>
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {(data.recommendation || data.summary || onQuickReply) && (
        <div className="px-3.5 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/40 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="text-[var(--text-secondary)] min-w-0 flex-1">
            {data.recommendation && (
              <span>
                <strong className="text-[var(--text-primary)] font-medium">Recommendation:</strong>{' '}
                {data.recommendation}
              </span>
            )}
            {!data.recommendation && data.summary && <span>{data.summary}</span>}
          </div>
          {onQuickReply && (
            <div className="flex items-center gap-1.5 shrink-0">
              {columns.slice(0, 3).map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() =>
                    onQuickReply(
                      `Go deeper on ${col} from the comparison above: architecture, gotchas, and concrete next steps.`
                    )
                  }
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Deep dive {col}</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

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

function parseNumericVal(val: number | string, explicit?: number): number | null {
  if (typeof explicit === 'number' && Number.isFinite(explicit)) return explicit;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  const match = String(val).replace(/,/g, '').match(/-?\d+(\.\d+)?/);
  return match ? Number(match[0]) : null;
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

// ── 3. Timeline / Roadmap Card ───────────────────────────────────────────────

interface TimelinePayload {
  title?: string;
  subtitle?: string;
  steps: Array<{
    phase?: string;
    title: string;
    timeframe?: string;
    status?: 'done' | 'active' | 'planned' | string;
    description?: string;
    deliverables?: string[];
  }>;
}

export const TimelineCard: React.FC<{
  code: string;
  hint?: string;
  onQuickReply?: (text: string) => void;
}> = ({ code, hint, onQuickReply }) => {
  const data = useMemo(() => safeParseJson<TimelinePayload>(code), [code]);
  if (!data || !Array.isArray(data.steps) || data.steps.length === 0) return null;

  return (
    <div
      data-testid="genui-timeline-card"
      className="my-3 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
    >
      <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
            <Clock className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
            <span className="truncate">{data.title || hint || 'Execution Roadmap'}</span>
            <span className="text-[11px] font-normal text-[var(--text-muted)]">
              · {data.steps.length} phases
            </span>
          </div>
          {data.subtitle && (
            <p className="text-[11.5px] text-[var(--text-muted)] m-0 mt-0.5">{data.subtitle}</p>
          )}
        </div>
      </div>

      <div className="divide-y divide-[var(--border-subtle)]/70">
        {data.steps.map((step, idx) => {
          const status = (step.status || '').toLowerCase();
          return (
            <div
              key={idx}
              className="px-4 py-3 flex items-start justify-between gap-3 hover:bg-[var(--bg-hover)]/30 transition-colors"
            >
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <span className="mt-0.5 w-5 h-5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[10.5px] font-mono tabular-nums text-[var(--text-secondary)] flex items-center justify-center shrink-0">
                  {status === 'done' ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : (
                    idx + 1
                  )}
                </span>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                      {step.phase ? `${step.phase}: ${step.title}` : step.title}
                    </span>
                    {step.timeframe && (
                      <span className="text-[11px] font-mono text-[var(--text-muted)]">
                        {step.timeframe}
                      </span>
                    )}
                    {status && (
                      <span
                        className={`text-[11px] font-mono ${
                          status === 'done'
                            ? 'text-emerald-400'
                            : status === 'active'
                              ? 'text-[var(--accent)]'
                              : 'text-[var(--text-muted)]'
                        }`}
                      >
                        · {status}
                      </span>
                    )}
                  </div>
                  {step.description && (
                    <p className="text-xs text-[var(--text-secondary)] m-0 leading-relaxed">
                      {step.description}
                    </p>
                  )}
                  {Array.isArray(step.deliverables) && step.deliverables.length > 0 && (
                    <ul className="m-0 pt-0.5 pl-4 list-disc space-y-0.5 text-[11.5px] text-[var(--text-muted)]">
                      {step.deliverables.map((d, di) => (
                        <li key={di}>{d}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
              {onQuickReply && (
                <button
                  type="button"
                  onClick={() =>
                    onQuickReply(
                      `Break down "${step.title}" into concrete implementation tasks and risks.`
                    )
                  }
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>Expand</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ── 4. Decision & Trade-offs Card ────────────────────────────────────────────

interface DecisionPayload {
  title?: string;
  context?: string;
  options: Array<{
    name: string;
    summary?: string;
    pros?: string[];
    cons?: string[];
    effort?: string;
    recommended?: boolean;
  }>;
}

export const DecisionTradeoffCard: React.FC<{
  code: string;
  hint?: string;
  onQuickReply?: (text: string) => void;
}> = ({ code, hint, onQuickReply }) => {
  const data = useMemo(() => safeParseJson<DecisionPayload>(code), [code]);
  if (!data || !Array.isArray(data.options) || data.options.length === 0) return null;

  return (
    <div
      data-testid="genui-decision-card"
      className="my-3 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
    >
      <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
          <GitBranch className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
          <span className="truncate">{data.title || hint || 'Decision & Trade-offs'}</span>
        </div>
        {data.context && (
          <p className="text-[11.5px] text-[var(--text-muted)] m-0 mt-0.5">{data.context}</p>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[var(--border-subtle)]">
        {data.options.map((opt, idx) => (
          <div key={idx} className="p-3.5 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                  {opt.name}
                </span>
                <span className="text-[11px] font-mono text-[var(--text-muted)] shrink-0">
                  {opt.recommended ? 'Recommended' : opt.effort || ''}
                </span>
              </div>
              {opt.summary && (
                <p className="text-xs text-[var(--text-secondary)] m-0 leading-relaxed">
                  {opt.summary}
                </p>
              )}
              {Array.isArray(opt.pros) && opt.pros.length > 0 && (
                <div className="space-y-1">
                  <div className="flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                    <ThumbsUp className="w-3 h-3" />
                    <span>Strengths</span>
                  </div>
                  <ul className="m-0 pl-4 list-disc space-y-0.5 text-xs text-[var(--text-secondary)]">
                    {opt.pros.map((p, pi) => (
                      <li key={pi}>{p}</li>
                    ))}
                  </ul>
                </div>
              )}
              {Array.isArray(opt.cons) && opt.cons.length > 0 && (
                <div className="space-y-1">
                  <div className="flex items-center gap-1 text-[11px] font-medium text-amber-400">
                    <ThumbsDown className="w-3 h-3" />
                    <span>Trade-offs</span>
                  </div>
                  <ul className="m-0 pl-4 list-disc space-y-0.5 text-xs text-[var(--text-secondary)]">
                    {opt.cons.map((c, ci) => (
                      <li key={ci}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {onQuickReply && (
              <button
                type="button"
                onClick={() =>
                  onQuickReply(
                    `Let's go with "${opt.name}". Outline the concrete implementation plan and first steps.`
                  )
                }
                className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-medium transition-colors cursor-pointer ${
                  opt.recommended
                    ? 'bg-[var(--accent)] text-[var(--accent-fg,#fff)] hover:opacity-90'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <span>Choose {opt.name}</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

// ── 5. Structured Research Sources Card ──────────────────────────────────────

interface SourcesPayload {
  title?: string;
  items: Array<{
    title: string;
    url: string;
    snippet?: string;
    date?: string;
  }>;
}

export const StructuredSourcesCard: React.FC<{
  code: string;
  hint?: string;
  onPreviewUrl?: (url: string) => void;
}> = ({ code, hint, onPreviewUrl }) => {
  const data = useMemo(() => safeParseJson<SourcesPayload>(code), [code]);
  const list = data?.items || (Array.isArray(data) ? (data as SourcesPayload['items']) : []);
  if (!Array.isArray(list) || list.length === 0) return null;

  return (
    <div
      data-testid="genui-sources-card"
      className="my-3 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
    >
      <div className="px-3.5 py-2 border-b border-[var(--border-subtle)] flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
        <Globe className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
        <span>{data?.title || hint || 'Sources & References'}</span>
        <span className="text-[11px] font-normal text-[var(--text-muted)] tabular-nums">
          · {list.length}
        </span>
      </div>
      <div className="divide-y divide-[var(--border-subtle)]/70">
        {list.map((src, idx) => {
          const host = formatUrlHost(src.url);
          return (
            <div
              key={`${src.url}-${idx}`}
              className="px-3.5 py-2.5 flex items-start justify-between gap-3 hover:bg-[var(--bg-hover)]/35 transition-colors"
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <a
                  href={src.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-medium text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors inline-flex items-center gap-1.5 no-underline"
                >
                  <span className="font-mono text-[10.5px] text-[var(--text-muted)] tabular-nums">
                    [{idx + 1}]
                  </span>
                  <span className="truncate">{src.title || host}</span>
                  <ExternalLink className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
                </a>
                <div className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                  {host}
                  {src.date ? ` · ${src.date}` : ''}
                </div>
                {src.snippet && (
                  <p className="text-[11.5px] text-[var(--text-secondary)] m-0 line-clamp-2">
                    {src.snippet}
                  </p>
                )}
              </div>
              {onPreviewUrl && (
                <button
                  type="button"
                  onClick={() => onPreviewUrl(src.url)}
                  title="Preview URL in Canvas"
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <PanelRightOpen className="w-3 h-3" />
                  <span>Preview</span>
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ── 6. Contextual Next-Steps / Follow-ups Bar ────────────────────────────────

export const FollowupChipsCard: React.FC<{
  code: string;
  onQuickReply?: (text: string) => void;
}> = ({ code, onQuickReply }) => {
  const items = useMemo(() => {
    const parsed = safeParseJson<unknown>(code);
    if (Array.isArray(parsed)) {
      return parsed
        .map((item) => {
          if (typeof item === 'string') return { label: item, prompt: item };
          if (item && typeof item === 'object') {
            const obj = item as { label?: string; title?: string; prompt?: string };
            const label = obj.label || obj.title || obj.prompt || '';
            const prompt = obj.prompt || obj.label || obj.title || '';
            return label ? { label, prompt } : null;
          }
          return null;
        })
        .filter((x): x is { label: string; prompt: string } => Boolean(x))
        .slice(0, 6);
    }
    if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { items?: unknown[] }).items)) {
      return ((parsed as { items: unknown[] }).items)
        .map((item) => {
          if (typeof item === 'string') return { label: item, prompt: item };
          if (item && typeof item === 'object') {
            const obj = item as { label?: string; title?: string; prompt?: string };
            const label = obj.label || obj.title || obj.prompt || '';
            const prompt = obj.prompt || obj.label || obj.title || '';
            return label ? { label, prompt } : null;
          }
          return null;
        })
        .filter((x): x is { label: string; prompt: string } => Boolean(x))
        .slice(0, 6);
    }
    return [];
  }, [code]);

  if (!onQuickReply || items.length === 0) return null;

  return (
    <div data-testid="genui-followups-card" className="my-2.5 pt-1 space-y-1.5">
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
        <Sparkles className="w-3 h-3 text-[var(--accent)]" />
        <span>Suggested follow-ups</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {items.map((item, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => onQuickReply(item.prompt)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer text-left"
          >
            <span>{item.label}</span>
            <ArrowRight className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
          </button>
        ))}
      </div>
    </div>
  );
};

// ── Dispatcher for structured native Generative UI blocks ────────────────────

export const StructuredGenerativeBlock: React.FC<{
  kind: StructuredGenUiKind;
  code: string;
  hint?: string;
  onOpenArtifact?: (artifact: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
  onQuickReply?: (text: string) => void;
  onPreviewUrl?: (url: string) => void;
}> = ({ kind, code, hint, onOpenArtifact, onQuickReply, onPreviewUrl }) => {
  switch (kind) {
    case 'comparison':
      return (
        <ComparisonMatrixCard
          code={code}
          hint={hint}
          onOpenArtifact={onOpenArtifact}
          onQuickReply={onQuickReply}
        />
      );
    case 'metrics':
      return <MetricChartCard code={code} hint={hint} />;
    case 'timeline':
      return <TimelineCard code={code} hint={hint} onQuickReply={onQuickReply} />;
    case 'decision':
      return <DecisionTradeoffCard code={code} hint={hint} onQuickReply={onQuickReply} />;
    case 'sources':
      return <StructuredSourcesCard code={code} hint={hint} onPreviewUrl={onPreviewUrl} />;
    case 'followups':
      return <FollowupChipsCard code={code} onQuickReply={onQuickReply} />;
    default:
      return null;
  }
};

// ── Quiet inline divider icon export guard ───────────────────────────────────
export { Minus };
