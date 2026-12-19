import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Filter,
  PanelRightOpen,
  Scale,
  Search,
  Trophy,
} from 'lucide-react';
import { CanvasArtifact } from '../../types/gateway';
import { markdownTableToCsv } from '../../lib/workspace/text/markdownEntities';
import { safeParseJson } from '../../lib/ui/contextualGenerativeCardsParse';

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
