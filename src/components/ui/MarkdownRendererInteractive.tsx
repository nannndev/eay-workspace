import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  PanelRightOpen,
  Search,
} from 'lucide-react';
import { CanvasArtifact } from '../../types/gateway';
import {
  ExtractedSourceLink,
  markdownTableToCsv,
} from '../../lib/workspace/text/markdownEntities';
import type { InlineRenderContext } from '../../lib/ui/markdownRendererBlocks';
import { renderInline } from './MarkdownRendererInline';

/** Interactive Markdown list supporting clickable GFM task checkboxes (- [ ] / - [x]). */
export const InteractiveMarkdownList: React.FC<{
  ordered: boolean;
  items: string[];
  ctx: InlineRenderContext;
}> = ({ ordered, items, ctx }) => {
  const hasTasks = !ordered && items.some((it) => /^\[[ xX]\]\s+/.test(it));
  const [toggled, setToggled] = useState<Record<number, boolean>>({});

  if (ordered) {
    return (
      <ol className="list-decimal pl-5 space-y-1.5 text-[var(--text-primary)]">
        {items.map((item, li) => (
          <li key={li}>{renderInline(item, ctx)}</li>
        ))}
      </ol>
    );
  }

  if (!hasTasks) {
    return (
      <ul className="list-disc pl-5 space-y-1.5 text-[var(--text-primary)]">
        {items.map((item, li) => (
          <li key={li}>{renderInline(item, ctx)}</li>
        ))}
      </ul>
    );
  }

  return (
    <ul className="list-none pl-1 space-y-1.5 text-[var(--text-primary)]">
      {items.map((item, li) => {
        const m = item.match(/^\[([ xX])\]\s+(.*)$/);
        if (!m) {
          return (
            <li key={li} className="pl-5 list-disc">
              {renderInline(item, ctx)}
            </li>
          );
        }
        const initialChecked = m[1].toLowerCase() === 'x';
        const checked = toggled[li] !== undefined ? toggled[li] : initialChecked;
        return (
          <li key={li} className="flex items-start gap-2">
            <input
              type="checkbox"
              checked={checked}
              onChange={() => setToggled((prev) => ({ ...prev, [li]: !checked }))}
              className="mt-1 h-3.5 w-3.5 rounded border-[var(--border-strong)] accent-[var(--accent)] cursor-pointer shrink-0"
            />
            <span className={checked ? 'line-through text-[var(--text-muted)]' : ''}>
              {renderInline(m[2], ctx)}
            </span>
          </li>
        );
      })}
    </ul>
  );
};

/** Interactive Markdown table with column sorting, search filter, CSV export, and Open in Canvas. */
export const InteractiveMarkdownTable: React.FC<{
  headers: string[];
  rows: string[][];
  compact: boolean;
  ctx: InlineRenderContext;
  onOpenArtifact?: (artifact: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
}> = ({ headers, rows, compact, ctx, onOpenArtifact }) => {
  const [sortCol, setSortCol] = useState<number | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [filterQuery, setFilterQuery] = useState('');
  const [copied, setCopied] = useState(false);

  const toggleSort = (colIdx: number) => {
    if (sortCol !== colIdx) {
      setSortCol(colIdx);
      setSortDir('asc');
    } else if (sortDir === 'asc') {
      setSortDir('desc');
    } else {
      setSortCol(null);
    }
  };

  const displayedRows = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    const filtered = q
      ? rows.filter((row) => row.some((c) => c.toLowerCase().includes(q)))
      : rows;
    if (sortCol === null) return filtered;
    return [...filtered].sort((a, b) => {
      const av = (a[sortCol] ?? '').replace(/[*`$,%]/g, '').trim();
      const bv = (b[sortCol] ?? '').replace(/[*`$,%]/g, '').trim();
      const an = Number(av);
      const bn = Number(bv);
      const cmp =
        av !== '' && bv !== '' && Number.isFinite(an) && Number.isFinite(bn)
          ? an - bn
          : av.localeCompare(bv, undefined, { numeric: true, sensitivity: 'base' });
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [rows, filterQuery, sortCol, sortDir]);

  const handleExportCsv = () => {
    const csv = markdownTableToCsv(headers, rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'table-export.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyTable = () => {
    const csv = markdownTableToCsv(headers, rows);
    navigator.clipboard?.writeText(csv).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className="my-3 max-w-full rounded-[var(--radius-base)] border border-[var(--border-subtle)] overflow-hidden bg-[var(--bg-surface)]/40">
      <div className="px-3 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
        <span className="font-mono tabular-nums">
          {displayedRows.length}
          {displayedRows.length !== rows.length ? ` / ${rows.length}` : ''} rows · {headers.length} cols
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          {rows.length >= 4 && (
            <div className="relative flex items-center">
              <Search className="w-3 h-3 text-[var(--text-muted)] absolute left-2 pointer-events-none" />
              <input
                type="text"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder="Filter…"
                aria-label="Filter table rows"
                className="w-24 sm:w-32 pl-6 pr-2 py-0.5 text-[11px] rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
              />
            </div>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            title="Download as CSV"
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            <Download className="w-3 h-3" />
            <span>CSV</span>
          </button>
          {onOpenArtifact && (
            <button
              type="button"
              onClick={() =>
                onOpenArtifact({
                  title: 'table-data.csv',
                  language: 'csv',
                  kind: 'csv',
                  content: markdownTableToCsv(headers, rows),
                })
              }
              title="Open table in Canvas"
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
            >
              <PanelRightOpen className="w-3 h-3" />
              <span>Canvas</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopyTable}
            title="Copy CSV"
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className={`w-full text-left border-collapse ${compact ? 'text-xs' : 'text-sm'}`}>
          <thead>
            <tr className="bg-[var(--bg-surface)]/80 border-b border-[var(--border-subtle)]">
              {headers.map((h, hi) => (
                <th
                  key={hi}
                  className={`${
                    compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3.5 py-2 text-xs'
                  } font-semibold text-[var(--text-secondary)] whitespace-nowrap`}
                >
                  <button
                    type="button"
                    onClick={() => toggleSort(hi)}
                    className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                    title="Sort column"
                  >
                    <span>{renderInline(h, ctx)}</span>
                    <ArrowUpDown
                      className={`w-3 h-3 shrink-0 ${
                        sortCol === hi ? 'text-[var(--accent)]' : 'opacity-40'
                      }`}
                    />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {displayedRows.map((row, ri) => (
              <tr
                key={ri}
                className="border-b last:border-b-0 border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]/40"
              >
                {row.map((cell, ci) => (
                  <td key={ci} className="px-3.5 py-2 text-[var(--text-primary)] tabular-nums">
                    {renderInline(cell, ctx)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/** Compact extracted web sources footer bar for assistant responses with clickable URLs. */
export const ExtractedSourcesStrip: React.FC<{
  sources: ExtractedSourceLink[];
  onPreviewUrl?: (url: string) => void;
}> = ({ sources, onPreviewUrl }) => {
  if (sources.length < 2) return null;

  return (
    <div
      data-testid="extracted-sources-strip"
      className="pt-2 border-t border-[var(--border-subtle)]/70 space-y-1.5"
    >
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
        <Globe className="w-3 h-3 text-[var(--accent)]" />
        <span>Sources</span>
        <span className="font-mono tabular-nums">· {sources.length}</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {sources.map((src) => (
          <div
            key={src.url}
            className="inline-flex items-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] transition-colors overflow-hidden max-w-[260px]"
          >
            <a
              href={src.url}
              target="_blank"
              rel="noreferrer"
              title={src.url}
              className="inline-flex items-center gap-1.5 px-2 py-1 text-[11.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] no-underline min-w-0"
            >
              <span className="font-mono text-[10px] text-[var(--accent)] shrink-0 tabular-nums">
                [{src.index}]
              </span>
              <span className="truncate">{src.title}</span>
              <ExternalLink className="w-2.5 h-2.5 text-[var(--text-muted)] shrink-0" />
            </a>
            {onPreviewUrl && (
              <button
                type="button"
                onClick={() => onPreviewUrl(src.url)}
                title={`Preview ${src.host} in Canvas`}
                aria-label={`Preview ${src.title} in Canvas`}
                className="px-1.5 py-1 border-l border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer shrink-0"
              >
                <PanelRightOpen className="w-3 h-3" />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
