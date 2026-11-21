import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  FileSpreadsheet,
  Search,
} from 'lucide-react';
import { csvToJson, csvToMarkdownTable, parseCsv } from '../lib/csvParser';

export function isSupportedCsvFile(path: string, mimeType?: string): boolean {
  const cleanPath = (path || '').trim().toLowerCase().split('?')[0].split('#')[0];
  const base = cleanPath.split('/').pop() || cleanPath;
  const dotIdx = base.lastIndexOf('.');
  if (dotIdx > 0) {
    const ext = base.slice(dotIdx + 1);
    if (ext === 'csv' || ext === 'tsv') return true;
  }
  if (mimeType) {
    const cleanMime = mimeType.trim().toLowerCase().split(';')[0];
    if (cleanMime === 'text/csv' || cleanMime === 'text/tab-separated-values') {
      return true;
    }
  }
  return false;
}

export interface CSVPreviewProps {
  path: string;
  content: string;
  compact?: boolean;
  defaultPageSize?: number;
}

const PAGE_SIZE_OPTIONS = [25, 50, 100, 250] as const;

/**
 * Specialized CSV / TSV viewer component that renders tabular data as a
 * sortable, searchable, paginated CSS Grid data table.
 */
export const CSVPreview: React.FC<CSVPreviewProps> = ({
  path,
  content,
  compact = false,
  defaultPageSize,
}) => {
  const [query, setQuery] = useState('');
  const [sortCol, setSortCol] = useState<number | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [pageSize, setPageSize] = useState<number>(defaultPageSize ?? (compact ? 10 : 50));
  const [page, setPage] = useState(1);
  const [copiedMode, setCopiedMode] = useState<'md' | 'json' | null>(null);

  const parsed = useMemo(() => parseCsv(content, undefined, path), [content, path]);

  // Reset pagination & transient filters when switching files
  useEffect(() => {
    setPage(1);
    setSortCol(null);
    setSortDir('asc');
    setQuery('');
  }, [path]);

  // Reset to page 1 when filter, sort, or page size changes
  useEffect(() => {
    setPage(1);
  }, [query, sortCol, sortDir, pageSize]);

  const filteredAndSorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = parsed.rows.map((cells, originalIdx) => ({ cells, originalIdx }));
    if (q) {
      list = list.filter((row) =>
        row.cells.some((cell) => cell.toLowerCase().includes(q))
      );
    }
    if (sortCol !== null) {
      const col = sortCol;
      list = [...list].sort((a, b) => {
        const av = a.cells[col] ?? '';
        const bv = b.cells[col] ?? '';
        const an = Number(av);
        const bn = Number(bv);
        let cmp = 0;
        if (av !== '' && bv !== '' && !Number.isNaN(an) && !Number.isNaN(bn)) {
          cmp = an - bn;
        } else {
          cmp = av.localeCompare(bv, undefined, { numeric: true, sensitivity: 'base' });
        }
        return sortDir === 'asc' ? cmp : -cmp;
      });
    }
    return list;
  }, [parsed.rows, query, sortCol, sortDir]);

  const totalFiltered = filteredAndSorted.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const displayedRows = filteredAndSorted.slice(startIndex, startIndex + pageSize);

  const toggleSort = (colIdx: number) => {
    if (sortCol !== colIdx) {
      setSortCol(colIdx);
      setSortDir('asc');
    } else if (sortDir === 'asc') {
      setSortDir('desc');
    } else {
      setSortCol(null);
      setSortDir('asc');
    }
  };

  const handleCopy = (mode: 'md' | 'json') => {
    const text = mode === 'md' ? csvToMarkdownTable(parsed) : csvToJson(parsed);
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedMode(mode);
    window.setTimeout(() => setCopiedMode(null), 1600);
  };

  if (parsed.headers.length === 0) {
    return (
      <div
        data-testid="csv-preview-empty"
        className="h-full flex flex-col items-center justify-center p-6 text-center gap-2 text-[var(--text-muted)] bg-[var(--bg-app)]"
      >
        <FileSpreadsheet className="w-6 h-6 opacity-60" />
        <div className="text-[12.5px]">Empty CSV / TSV file</div>
      </div>
    );
  }

  const delimLabel =
    parsed.delimiter === '\t' ? 'TSV (tab)' : parsed.delimiter === ';' ? 'CSV (;)' : 'CSV (,)';

  const indexColWidth = compact ? '36px' : '48px';
  const minDataColWidth = compact ? '104px' : '148px';
  const gridTemplateColumns = `${indexColWidth} repeat(${parsed.headers.length}, minmax(${minDataColWidth}, 1fr))`;

  const rangeStart = totalFiltered === 0 ? 0 : startIndex + 1;
  const rangeEnd = Math.min(startIndex + pageSize, totalFiltered);

  return (
    <div
      data-testid="csv-preview"
      className="h-full flex flex-col min-h-0 bg-[var(--bg-app)]"
    >
      {/* Top Toolbar: Search + Stats + Copy */}
      {!compact && (
        <div className="shrink-0 h-10 px-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 overflow-x-auto">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2 pointer-events-none" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter rows…"
                aria-label="Filter CSV rows"
                className="h-7 w-44 sm:w-56 pl-7 pr-2 rounded-md text-[11.5px] bg-[var(--bg-app)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)] whitespace-nowrap">
              {query.trim()
                ? `${totalFiltered.toLocaleString()} / ${parsed.totalRows.toLocaleString()} rows`
                : `${parsed.totalRows.toLocaleString()} rows`}
              {' · '}
              {parsed.totalCols} cols · {delimLabel}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handleCopy('md')}
              className="h-6 px-2 rounded-md border border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] inline-flex items-center gap-1 whitespace-nowrap"
            >
              {copiedMode === 'md' ? (
                <Check className="w-3 h-3 text-emerald-500" />
              ) : (
                <Copy className="w-3 h-3" />
              )}
              {copiedMode === 'md' ? 'Copied MD' : 'Copy MD'}
            </button>
            <button
              type="button"
              onClick={() => handleCopy('json')}
              className="h-6 px-2 rounded-md border border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] inline-flex items-center gap-1 whitespace-nowrap"
            >
              {copiedMode === 'json' ? (
                <Check className="w-3 h-3 text-emerald-500" />
              ) : (
                <Copy className="w-3 h-3" />
              )}
              {copiedMode === 'json' ? 'Copied JSON' : 'Copy JSON'}
            </button>
          </div>
        </div>
      )}

      {/* CSS Grid Data Table */}
      <div className="flex-1 min-h-0 overflow-auto">
        <div
          role="grid"
          aria-label={path.split('/').pop() || 'CSV Data Table'}
          aria-rowcount={totalFiltered + 1}
          aria-colcount={parsed.headers.length + 1}
          className="min-w-max w-full font-mono text-[11.5px]"
        >
          {/* Sticky Grid Header Row */}
          <div
            role="row"
            className="sticky top-0 z-10 grid bg-[var(--bg-surface)] border-b border-[var(--border-subtle)]"
            style={{ gridTemplateColumns }}
          >
            <div
              role="columnheader"
              className="px-2.5 py-2 text-right text-[10px] font-medium text-[var(--text-muted)] border-r border-[var(--border-subtle)] select-none tabular-nums"
            >
              #
            </div>
            {parsed.headers.map((header, idx) => {
              const isSorted = sortCol === idx;
              const ariaSort: 'ascending' | 'descending' | 'none' = isSorted
                ? sortDir === 'asc'
                  ? 'ascending'
                  : 'descending'
                : 'none';
              return (
                <div
                  key={`${header}-${idx}`}
                  role="columnheader"
                  aria-sort={ariaSort}
                  className="px-3 py-1.5 font-semibold text-[var(--text-primary)] border-r border-[var(--border-subtle)] last:border-r-0 min-w-0 flex items-center"
                >
                  {compact ? (
                    <span className="truncate block" title={header}>
                      {header}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => toggleSort(idx)}
                      className="w-full inline-flex items-center justify-between gap-1.5 text-left hover:text-[var(--accent)] transition-colors cursor-pointer min-w-0"
                      title={`Sort by ${header}`}
                    >
                      <span className="truncate">{header}</span>
                      {isSorted ? (
                        sortDir === 'asc' ? (
                          <ArrowUp className="w-3 h-3 text-[var(--accent)] shrink-0" />
                        ) : (
                          <ArrowDown className="w-3 h-3 text-[var(--accent)] shrink-0" />
                        )
                      ) : (
                        <ArrowUpDown className="w-3 h-3 opacity-35 shrink-0" />
                      )}
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Grid Body Rows */}
          {displayedRows.length === 0 ? (
            <div className="px-4 py-8 text-center text-[12px] font-sans text-[var(--text-muted)]">
              No rows match &ldquo;{query}&rdquo;
            </div>
          ) : (
            displayedRows.map(({ cells, originalIdx }) => (
              <div
                key={originalIdx}
                role="row"
                className="grid border-b border-[var(--border-subtle)]/70 hover:bg-[var(--bg-elevated)]/60 transition-colors"
                style={{ gridTemplateColumns }}
              >
                <div
                  role="gridcell"
                  className="px-2.5 py-1.5 text-right text-[10.5px] text-[var(--text-muted)] border-r border-[var(--border-subtle)]/70 select-none tabular-nums bg-[var(--bg-surface)]/40"
                >
                  {originalIdx + 1}
                </div>
                {cells.map((cell, cIdx) => {
                  const isNumeric = cell !== '' && !Number.isNaN(Number(cell));
                  return (
                    <div
                      key={cIdx}
                      role="gridcell"
                      title={cell}
                      className={`px-3 py-1.5 border-r border-[var(--border-subtle)]/50 last:border-r-0 truncate min-w-0 ${
                        isNumeric
                          ? 'text-[var(--syn-number)] tabular-nums text-right'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {cell}
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Pagination Bar */}
      {!compact ? (
        <div className="shrink-0 h-9 px-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-3 text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span>
              {totalFiltered === 0
                ? '0 rows'
                : `Rows ${rangeStart.toLocaleString()}–${rangeEnd.toLocaleString()} of ${totalFiltered.toLocaleString()}`}
            </span>
            <span aria-hidden="true">·</span>
            <label className="inline-flex items-center gap-1.5">
              <span>Per page</span>
              <select
                aria-label="Rows per page"
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="h-6 px-1.5 rounded bg-[var(--bg-app)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              >
                {PAGE_SIZE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
                {!PAGE_SIZE_OPTIONS.includes(pageSize as (typeof PAGE_SIZE_OPTIONS)[number]) && (
                  <option value={pageSize}>{pageSize}</option>
                )}
              </select>
            </label>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage(1)}
              aria-label="First page"
              title="First page"
              className="h-6 w-6 rounded border border-[var(--border-subtle)] inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-35 disabled:pointer-events-none"
            >
              <ChevronsLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Previous page"
              title="Previous page"
              className="h-6 w-6 rounded border border-[var(--border-subtle)] inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-35 disabled:pointer-events-none"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span
              data-testid="csv-page-indicator"
              className="px-2 text-[var(--text-secondary)] whitespace-nowrap"
            >
              Page {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Next page"
              title="Next page"
              className="h-6 w-6 rounded border border-[var(--border-subtle)] inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-35 disabled:pointer-events-none"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage(totalPages)}
              aria-label="Last page"
              title="Last page"
              className="h-6 w-6 rounded border border-[var(--border-subtle)] inline-flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-35 disabled:pointer-events-none"
            >
              <ChevronsRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : (
        totalFiltered > displayedRows.length && (
          <div className="shrink-0 px-2.5 py-1.5 text-center border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 text-[10.5px] font-sans text-[var(--text-muted)]">
            Showing {displayedRows.length} of {totalFiltered.toLocaleString()} rows · Open tab for full pagination
          </div>
        )
      )}
    </div>
  );
};
