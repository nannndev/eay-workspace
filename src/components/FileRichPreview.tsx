import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Code2,
  Copy,
  Download,
  FileSpreadsheet,
  Image as ImageIcon,
  Maximize2,
  Search,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { FilePreviewKind, renderHighlightedLine } from '../lib/codeHighlighter';
import { csvToJson, csvToMarkdownTable, parseCsv } from '../lib/csvParser';
import { getFileMimeType } from '../lib/fileIcons';
import { MarkdownRenderer } from './MarkdownRenderer';

export interface FileRichPreviewProps {
  path: string;
  content: string;
  dataUrl?: string;
  mimeType?: string;
  previewKind: FilePreviewKind;
  size?: number;
  error?: string;
  compact?: boolean;
  onOpenCode?: () => void;
}

type BackdropMode = 'checker' | 'dark' | 'light';
type ZoomMode = 'fit' | number;

function formatBytes(bytes?: number): string {
  if (bytes === undefined || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function buildSvgDataUrl(svgSource: string): string | null {
  const trimmed = svgSource.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('data:image/svg+xml')) return trimmed;
  // Ensure xmlns is present so browsers render standalone SVG inside <img>
  let normalized = trimmed;
  if (/<svg\b/i.test(normalized) && !/\bxmlns\s*=/i.test(normalized)) {
    normalized = normalized.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(normalized)}`;
}

function extractSvgViewBox(svgSource: string): string | null {
  const vb = svgSource.match(/viewBox\s*=\s*["']([^"']+)["']/i);
  if (vb) return vb[1].trim();
  const w = svgSource.match(/\bwidth\s*=\s*["']([^"']+)["']/i);
  const h = svgSource.match(/\bheight\s*=\s*["']([^"']+)["']/i);
  if (w && h) return `${w[1]} × ${h[1]}`;
  return null;
}

function triggerDownload(filename: string, href: string, isTextContent = false, mime = 'text/plain') {
  const a = document.createElement('a');
  let objectUrl: string | null = null;
  if (isTextContent) {
    const blob = new Blob([href], { type: mime });
    objectUrl = URL.createObjectURL(blob);
    a.href = objectUrl;
  } else {
    a.href = href;
  }
  a.download = filename.split('/').pop() || 'download';
  a.click();
  if (objectUrl) {
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
}

const CHECKER_STYLE: React.CSSProperties = {
  backgroundColor: 'var(--bg-elevated)',
  backgroundImage:
    'linear-gradient(45deg, rgba(128,128,128,0.14) 25%, transparent 25%), linear-gradient(-45deg, rgba(128,128,128,0.14) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(128,128,128,0.14) 75%), linear-gradient(-45deg, transparent 75%, rgba(128,128,128,0.14) 75%)',
  backgroundSize: '18px 18px',
  backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0',
};

const ImageAndSvgViewer: React.FC<{
  path: string;
  src: string | null;
  isSvg: boolean;
  rawSvg?: string;
  size?: number;
  error?: string;
  compact?: boolean;
  onOpenCode?: () => void;
}> = ({ path, src, isSvg, rawSvg, size, error, compact, onOpenCode }) => {
  const [backdrop, setBackdrop] = useState<BackdropMode>('checker');
  const [zoom, setZoom] = useState<ZoomMode>('fit');
  const [naturalDims, setNaturalDims] = useState<{ w: number; h: number } | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  const svgViewBox = useMemo(() => (isSvg && rawSvg ? extractSvgViewBox(rawSvg) : null), [isSvg, rawSvg]);

  const stageStyle: React.CSSProperties =
    backdrop === 'checker'
      ? CHECKER_STYLE
      : backdrop === 'dark'
      ? { backgroundColor: '#0E1117' }
      : { backgroundColor: '#F8FAFC' };

  const numericZoom = zoom === 'fit' ? 100 : zoom;
  const stepZoom = (delta: number) => {
    const next = Math.min(400, Math.max(25, numericZoom + delta));
    setZoom(next);
  };

  if (!src || loadFailed) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-3 bg-[var(--bg-app)]">
        <div className="w-11 h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center text-[var(--text-muted)]">
          <ImageIcon className="w-5 h-5" />
        </div>
        <div className="max-w-md space-y-1">
          <div className="text-[13px] font-medium text-[var(--text-primary)]">
            {isSvg ? 'Unable to render SVG preview' : 'Preview unavailable for this media file'}
          </div>
          <p className="text-[11.5px] text-[var(--text-muted)] leading-relaxed">
            {error ||
              (isSvg
                ? 'The SVG markup appears empty or malformed. Switch to Code view to inspect the XML source.'
                : 'Binary image payload was not provided by the remote gateway. Use Open Local Folder in Files to inspect local images directly.')}
          </p>
        </div>
        {isSvg && onOpenCode && (
          <button
            type="button"
            onClick={onOpenCode}
            className="h-7 px-3 rounded-lg text-[11.5px] font-medium border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] inline-flex items-center gap-1.5"
          >
            <Code2 className="w-3.5 h-3.5" />
            Inspect SVG source
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col min-h-0 bg-[var(--bg-app)]">
      {!compact && (
        <div className="shrink-0 h-9 px-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 overflow-x-auto">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] font-mono tabular-nums whitespace-nowrap">
            {naturalDims ? (
              <span className="text-[var(--text-secondary)]">
                {naturalDims.w} × {naturalDims.h} px
              </span>
            ) : svgViewBox ? (
              <span className="text-[var(--text-secondary)]">viewBox {svgViewBox}</span>
            ) : null}
            {(naturalDims || svgViewBox) && size !== undefined && <span>·</span>}
            {size !== undefined && <span>{formatBytes(size)}</span>}
            <span>·</span>
            <span>{isSvg ? 'SVG Vector' : path.split('.').pop()?.toUpperCase() || 'IMAGE'}</span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Backdrop selector */}
            <div className="inline-flex items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-app)] p-0.5 text-[10.5px]">
              {(['checker', 'dark', 'light'] as BackdropMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setBackdrop(mode)}
                  className={`h-5 px-2 rounded capitalize transition-colors whitespace-nowrap ${
                    backdrop === mode
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            {/* Zoom controls */}
            <div className="inline-flex items-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-app)] p-0.5 text-[10.5px]">
              <button
                type="button"
                onClick={() => stepZoom(-25)}
                title="Zoom out"
                className="h-5 w-5 flex items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <ZoomOut className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setZoom('fit')}
                className={`h-5 px-1.5 rounded font-mono tabular-nums whitespace-nowrap ${
                  zoom === 'fit'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {zoom === 'fit' ? 'Fit' : `${zoom}%`}
              </button>
              <button
                type="button"
                onClick={() => stepZoom(25)}
                title="Zoom in"
                className="h-5 w-5 flex items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <ZoomIn className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(100)}
                title="Actual size (100%)"
                className={`h-5 px-1.5 rounded font-mono tabular-nums ${
                  zoom === 100
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                1:1
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                isSvg && rawSvg
                  ? triggerDownload(path, rawSvg, true, 'image/svg+xml')
                  : triggerDownload(path, src, false)
              }
              title="Download file"
              className="h-6 px-2 rounded-md border border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Download className="w-3 h-3" />
              Download
            </button>
          </div>
        </div>
      )}

      <div
        className={`flex-1 min-h-0 overflow-auto flex items-center justify-center ${
          compact ? 'p-3' : 'p-6'
        }`}
        style={stageStyle}
      >
        <img
          src={src}
          alt={path.split('/').pop() || 'Preview'}
          onLoad={(e) => {
            setLoadFailed(false);
            const img = e.currentTarget;
            if (img.naturalWidth > 0 && img.naturalHeight > 0) {
              setNaturalDims({ w: img.naturalWidth, h: img.naturalHeight });
            }
          }}
          onError={() => setLoadFailed(true)}
          className={
            zoom === 'fit'
              ? 'max-w-full max-h-full object-contain rounded shadow-sm select-none'
              : 'object-contain rounded shadow-sm select-none transition-transform duration-150'
          }
          style={
            zoom === 'fit'
              ? isSvg
                ? { minWidth: compact ? '64px' : '180px', minHeight: compact ? '64px' : '180px' }
                : undefined
              : {
                  width: naturalDims ? `${Math.round((naturalDims.w * zoom) / 100)}px` : `${zoom}%`,
                  maxWidth: 'none',
                }
          }
        />
      </div>
    </div>
  );
};

const CsvTablePreview: React.FC<{
  path: string;
  content: string;
  compact?: boolean;
}> = ({ path, content, compact }) => {
  const [query, setQuery] = useState('');
  const [sortCol, setSortCol] = useState<number | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [visibleLimit, setVisibleLimit] = useState(compact ? 12 : 200);
  const [copiedMode, setCopiedMode] = useState<'md' | 'json' | null>(null);

  const parsed = useMemo(() => parseCsv(content, undefined, path), [content, path]);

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
      <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-2 text-[var(--text-muted)]">
        <FileSpreadsheet className="w-6 h-6 opacity-60" />
        <div className="text-[12.5px]">Empty CSV / TSV file</div>
      </div>
    );
  }

  const displayedRows = filteredAndSorted.slice(0, visibleLimit);
  const remainingCount = filteredAndSorted.length - displayedRows.length;
  const delimLabel =
    parsed.delimiter === '\t' ? 'TSV (tab)' : parsed.delimiter === ';' ? 'CSV (;)' : 'CSV (,)';

  return (
    <div className="h-full flex flex-col min-h-0 bg-[var(--bg-app)]">
      {!compact && (
        <div className="shrink-0 h-10 px-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 overflow-x-auto">
          <div className="flex items-center gap-2 min-w-0">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2 pointer-events-none" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter rows…"
                className="h-7 w-44 sm:w-56 pl-7 pr-2 rounded-md text-[11.5px] bg-[var(--bg-app)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)] whitespace-nowrap">
              {query.trim()
                ? `${filteredAndSorted.length.toLocaleString()} / ${parsed.totalRows.toLocaleString()} rows`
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

      <div className="flex-1 min-h-0 overflow-auto">
        <table className="w-full border-collapse text-left font-mono text-[11.5px]">
          <thead className="sticky top-0 z-10 bg-[var(--bg-surface)]">
            <tr className="border-b border-[var(--border-subtle)]">
              <th className="w-10 px-2.5 py-1.5 text-right text-[10px] font-medium text-[var(--text-muted)] border-r border-[var(--border-subtle)] select-none tabular-nums">
                #
              </th>
              {parsed.headers.map((header, idx) => {
                const isSorted = sortCol === idx;
                return (
                  <th
                    key={`${header}-${idx}`}
                    className="px-3 py-1.5 font-semibold text-[var(--text-primary)] border-r border-[var(--border-subtle)] last:border-r-0 whitespace-nowrap"
                  >
                    {compact ? (
                      <span className="truncate block max-w-[140px]">{header}</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => toggleSort(idx)}
                        className="inline-flex items-center gap-1 hover:text-[var(--accent)] transition-colors"
                      >
                        <span className="max-w-[220px] truncate">{header}</span>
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
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {displayedRows.map(({ cells, originalIdx }) => (
              <tr
                key={originalIdx}
                className="border-b border-[var(--border-subtle)]/70 hover:bg-[var(--bg-elevated)]/60 transition-colors"
              >
                <td className="px-2.5 py-1 text-right text-[10.5px] text-[var(--text-muted)] border-r border-[var(--border-subtle)]/70 select-none tabular-nums bg-[var(--bg-surface)]/40">
                  {originalIdx + 1}
                </td>
                {cells.map((cell, cIdx) => {
                  const isNumeric = cell !== '' && !Number.isNaN(Number(cell));
                  return (
                    <td
                      key={cIdx}
                      title={cell}
                      className={`px-3 py-1 border-r border-[var(--border-subtle)]/50 last:border-r-0 max-w-[280px] truncate ${
                        isNumeric
                          ? 'text-[var(--syn-number)] tabular-nums'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {cell}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>

        {remainingCount > 0 && (
          <div className="p-3 text-center border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/50">
            {compact ? (
              <span className="text-[11px] text-[var(--text-muted)]">
                +{remainingCount.toLocaleString()} more rows — open full tab to inspect & filter
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setVisibleLimit((n) => n + 300)}
                className="h-7 px-3 rounded-lg text-[11.5px] font-medium border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              >
                Show more rows ({remainingCount.toLocaleString()} remaining)
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export const FileRichPreview: React.FC<FileRichPreviewProps> = ({
  path,
  content,
  dataUrl,
  mimeType,
  previewKind,
  size,
  error,
  compact = false,
  onOpenCode,
}) => {
  const formattedJson = useMemo(() => {
    if (previewKind !== 'json') return { ok: true, text: content, err: null as string | null };
    try {
      const parsed = JSON.parse(content);
      return { ok: true, text: JSON.stringify(parsed, null, 2), err: null as string | null };
    } catch (e) {
      return {
        ok: false,
        text: content,
        err: e instanceof Error ? e.message : 'Invalid JSON syntax',
      };
    }
  }, [previewKind, content]);

  const svgSrc = useMemo(() => {
    if (previewKind !== 'svg') return null;
    if (dataUrl && dataUrl.startsWith('data:image/svg+xml')) return dataUrl;
    return buildSvgDataUrl(content);
  }, [previewKind, dataUrl, content]);

  if (previewKind === 'image') {
    const resolvedSrc =
      dataUrl ||
      (content.trim().startsWith('data:image/') ||
      content.trim().startsWith('http://') ||
      content.trim().startsWith('https://') ||
      content.trim().startsWith('/')
        ? content.trim()
        : null);
    return (
      <ImageAndSvgViewer
        path={path}
        src={resolvedSrc}
        isSvg={false}
        size={size}
        error={error}
        compact={compact}
      />
    );
  }

  if (previewKind === 'svg') {
    return (
      <ImageAndSvgViewer
        path={path}
        src={svgSrc}
        isSvg
        rawSvg={content}
        size={size ?? content.length}
        error={error}
        compact={compact}
        onOpenCode={onOpenCode}
      />
    );
  }

  if (previewKind === 'csv') {
    return <CsvTablePreview path={path} content={content} compact={compact} />;
  }

  if (previewKind === 'markdown') {
    return (
      <div className={`h-full overflow-y-auto bg-[var(--bg-app)] ${compact ? 'p-3' : 'p-6'}`}>
        <div className="max-w-3xl mx-auto">
          <MarkdownRenderer content={content} />
        </div>
      </div>
    );
  }

  if (previewKind === 'html') {
    return (
      <div className="h-full w-full bg-white flex flex-col">
        <iframe
          title={`Preview ${path}`}
          sandbox="allow-scripts"
          srcDoc={content}
          className="w-full flex-1 border-0 bg-white"
        />
      </div>
    );
  }

  if (previewKind === 'pdf') {
    const pdfSrc = dataUrl || (content.trim().startsWith('data:application/pdf') ? content.trim() : null);
    if (!pdfSrc) {
      return (
        <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-2 bg-[var(--bg-app)]">
          <Maximize2 className="w-5 h-5 text-[var(--text-muted)]" />
          <div className="text-[13px] font-medium text-[var(--text-primary)]">PDF Preview Unavailable</div>
          <p className="text-[11.5px] text-[var(--text-muted)] max-w-md">
            {error || 'Open a local project folder to view binary PDF files directly in this tab.'}
          </p>
        </div>
      );
    }
    return (
      <div className="h-full flex flex-col bg-[var(--bg-app)]">
        {!compact && (
          <div className="shrink-0 h-9 px-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span className="font-mono">
              PDF Document {size !== undefined ? `· ${formatBytes(size)}` : ''}
            </span>
            <button
              type="button"
              onClick={() => triggerDownload(path, pdfSrc, false, mimeType || getFileMimeType(path))}
              className="h-6 px-2 rounded-md border border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] inline-flex items-center gap-1"
            >
              <Download className="w-3 h-3" />
              Download PDF
            </button>
          </div>
        )}
        <iframe title={`PDF ${path}`} src={pdfSrc} className="w-full flex-1 border-0 bg-white" />
      </div>
    );
  }

  if (previewKind === 'json') {
    return (
      <div className={`h-full overflow-auto bg-[var(--bg-app)] ${compact ? 'p-3' : 'p-4'}`}>
        {!formattedJson.ok && (
          <div className="mb-3 px-3 py-2 rounded-lg border border-amber-500/30 bg-amber-500/10 text-[11.5px] text-amber-500 flex items-center gap-2">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>JSON parse error: {formattedJson.err}</span>
          </div>
        )}
        <pre className="text-[12.5px] font-mono leading-[1.6] whitespace-pre">
          {formattedJson.text.split('\n').map((line, i) => (
            <div key={i}>{renderHighlightedLine(line, 'json')}</div>
          ))}
        </pre>
      </div>
    );
  }

  return null;
};
