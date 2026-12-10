import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  Globe,
  PanelRightOpen,
  Play,
  Search,
  Terminal,
} from 'lucide-react';
import { CanvasArtifact, CanvasArtifactKind } from '../../types/gateway';
import {
  detectCodeBlockLanguage,
  renderSyntaxTokens,
  tokenizeCodeLines,
} from '../../lib/files/codeHighlighter';
import { renderFileIcon } from '../../lib/files/fileIcons';
import {
  ExtractedSourceLink,
  extractSourceLinks,
  formatUrlHost,
  isInlineShellCommand,
  isLocalhostUrl,
  markdownTableToCsv,
  parseFilePathRef,
} from '../../lib/workspace/markdownEntities';
import {
  extractAuthActions,
  InlineMediaCard,
  InlineWidgetCard,
  isGenerativeWidgetLang,
  isMediaBlockLang,
  McpAuthActionCards,
} from './GenerativeUiCards';
import {
  detectStructuredGenUiKind,
  StructuredGenerativeBlock,
} from './ContextualGenerativeCards';
import {
  extractMarkdownQuestions,
  InteractiveQuestionCard,
  parseQuestionsBlock,
} from './InteractiveQuestionCard';

interface MarkdownRendererProps {
  content: string;
  gatewayUrl?: string;
  compact?: boolean;
  /** True while this message is actively receiving streamed tokens. */
  isStreaming?: boolean;
  onOpenArtifact?: (artifact: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
  onQuickReply?: (text: string) => void;
  onApplyToFile?: (payload: { pathHint: string; code: string; lang: string }) => void;
  onOpenFile?: (path: string, preferDiff?: boolean) => void;
  onPreviewUrl?: (url: string) => void;
}

type Block =
  | { type: 'code'; lang: string; hint: string; code: string }
  | { type: 'heading'; level: number; text: string }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'list'; ordered: boolean; items: string[] }
  | { type: 'blockquote'; lines: string[] }
  | { type: 'hr' }
  | { type: 'paragraph'; text: string };

interface InlineRenderContext {
  onOpenFile?: (path: string, preferDiff?: boolean) => void;
  onPreviewUrl?: (url: string) => void;
  sourcesMap: Map<number, ExtractedSourceLink>;
}

function parseMarkdownBlocks(src: string): Block[] {
  const lines = src.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    const fenceMatch = line.match(/^```([a-zA-Z0-9_-]*)(?:\s+(.*))?$/);
    if (fenceMatch) {
      const lang = (fenceMatch[1] || 'text').toLowerCase();
      const hint = (fenceMatch[2] || '').trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length && lines[i].startsWith('```')) i++;
      blocks.push({ type: 'code', lang, hint, code: codeLines.join('\n') });
      continue;
    }

    if (!line.trim()) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    // Headings
    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      blocks.push({ type: 'heading', level: headingMatch[1].length, text: headingMatch[2] });
      i++;
      continue;
    }

    // Tables
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|[\s|:-]+\s*$/.test(lines[i + 1])
    ) {
      const parseRow = (row: string) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
      const headers = parseRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
        rows.push(parseRow(lines[i]));
        i++;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Blockquote
    if (line.trimStart().startsWith('>')) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].trimStart().startsWith('>')) {
        qLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i++;
      }
      blocks.push({ type: 'blockquote', lines: qLines });
      continue;
    }

    // Unordered / Ordered list
    const ulMatch = line.match(/^\s*[-*+]\s+(.+)$/);
    const olMatch = line.match(/^\s*\d+\.\s+(.+)$/);
    if (ulMatch || olMatch) {
      const ordered = Boolean(olMatch);
      const items: string[] = [];
      while (i < lines.length) {
        const m = ordered
          ? lines[i].match(/^\s*\d+\.\s+(.+)$/)
          : lines[i].match(/^\s*[-*+]\s+(.+)$/);
        if (!m) break;
        items.push(m[1]);
        i++;
      }
      blocks.push({ type: 'list', ordered, items });
      continue;
    }

    // Paragraph
    const pLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].startsWith('```') &&
      !lines[i].match(/^(#{1,4})\s+/) &&
      !lines[i].match(/^\s*[-*+]\s+/) &&
      !lines[i].match(/^\s*\d+\.\s+/) &&
      !lines[i].trimStart().startsWith('>')
    ) {
      pLines.push(lines[i]);
      i++;
    }
    blocks.push({ type: 'paragraph', text: pLines.join('\n') });
  }

  return blocks;
}

/** Interactive inline chip for workspace file paths or copyable CLI commands. */
const InlineSmartCodeToken: React.FC<{
  rawText: string;
  onOpenFile?: (path: string, preferDiff?: boolean) => void;
}> = ({ rawText, onOpenFile }) => {
  const [copied, setCopied] = useState(false);

  const fileRef = useMemo(() => parseFilePathRef(rawText), [rawText]);
  const isCommand = useMemo(() => !fileRef && isInlineShellCommand(rawText), [fileRef, rawText]);

  if (fileRef) {
    const label = fileRef.line
      ? `${fileRef.path}:${fileRef.line}${fileRef.col ? `:${fileRef.col}` : ''}`
      : fileRef.path;
    return (
      <button
        type="button"
        onClick={() => {
          if (onOpenFile) {
            onOpenFile(fileRef.path, false);
          } else {
            navigator.clipboard?.writeText(fileRef.path).catch(() => {});
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1400);
          }
        }}
        title={onOpenFile ? `Open ${fileRef.path} in Files` : `Copy path ${fileRef.path}`}
        className="inline-flex items-center gap-1 align-baseline font-mono text-[0.85em] px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent)]/70 hover:text-[var(--accent)] text-[var(--syn-property)] transition-colors cursor-pointer"
      >
        {renderFileIcon(fileRef.path, 'w-3 h-3 shrink-0 inline')}
        <span>{label}</span>
        {copied && <Check className="w-2.5 h-2.5 text-emerald-400 shrink-0" />}
      </button>
    );
  }

  if (isCommand) {
    return (
      <button
        type="button"
        onClick={() => {
          navigator.clipboard?.writeText(rawText).catch(() => {});
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1400);
        }}
        title="Click to copy command"
        className="inline-flex items-center gap-1 align-baseline font-mono text-[0.85em] px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent)]/70 text-[var(--text-primary)] transition-colors cursor-pointer"
      >
        {copied ? (
          <Check className="w-3 h-3 text-emerald-400 shrink-0" />
        ) : (
          <Terminal className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
        )}
        <span>{rawText}</span>
      </button>
    );
  }

  return (
    <code className="font-mono text-[0.86em] px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--syn-property)]">
      {rawText}
    </code>
  );
};

/** Interactive URL token with external open + optional 1-click Canvas Live Preview button. */
const InlineSmartUrl: React.FC<{
  href: string;
  children: React.ReactNode;
  onPreviewUrl?: (url: string) => void;
}> = ({ href, children, onPreviewUrl }) => {
  const local = isLocalhostUrl(href);
  return (
    <span className="inline-flex items-baseline gap-1 max-w-full">
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="underline decoration-[var(--border-strong)] underline-offset-4 text-[var(--accent)] hover:opacity-80 transition-opacity break-all cursor-pointer"
      >
        {children}
      </a>
      {onPreviewUrl && (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onPreviewUrl(href);
          }}
          title={local ? `Open ${href} in Canvas Live Preview` : `Preview ${formatUrlHost(href)} in Canvas`}
          aria-label={`Preview ${href} in Canvas`}
          className={`inline-flex items-center gap-0.5 align-middle px-1 py-0.5 rounded-[4px] text-[10px] font-mono leading-none transition-colors cursor-pointer shrink-0 ${
            local
              ? 'bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg,#fff)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          <Globe className="w-2.5 h-2.5 shrink-0" />
          {local && <span>Preview</span>}
        </button>
      )}
    </span>
  );
};

function renderInline(
  text: string,
  ctx: InlineRenderContext,
  depth = 0
): React.ReactNode[] {
  if (depth > 4) return [text];
  const tokens: React.ReactNode[] = [];
  const regex =
    /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\)|\[\d{1,2}\]|\*[^*]+\*|https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"]|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const raw = match[0];
    if (raw.startsWith('**') && raw.endsWith('**') && raw.length > 4) {
      tokens.push(
        <strong key={key++} className="font-semibold text-[var(--text-primary)]">
          {renderInline(raw.slice(2, -2), ctx, depth + 1)}
        </strong>
      );
    } else if (raw.startsWith('`') && raw.endsWith('`') && raw.length > 2) {
      tokens.push(
        <InlineSmartCodeToken
          key={key++}
          rawText={raw.slice(1, -1)}
          onOpenFile={ctx.onOpenFile}
        />
      );
    } else if (raw.startsWith('[') && raw.includes('](')) {
      const linkMatch = raw.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
      if (linkMatch) {
        const href = linkMatch[2];
        const isWeb = /^https?:\/\//i.test(href);
        if (isWeb) {
          tokens.push(
            <InlineSmartUrl key={key++} href={href} onPreviewUrl={ctx.onPreviewUrl}>
              {renderInline(linkMatch[1], ctx, depth + 1)}
            </InlineSmartUrl>
          );
        } else {
          const maybeFile = parseFilePathRef(href);
          if (maybeFile && ctx.onOpenFile) {
            tokens.push(
              <button
                key={key++}
                type="button"
                onClick={() => ctx.onOpenFile?.(maybeFile.path, false)}
                className="underline decoration-[var(--border-strong)] underline-offset-4 text-[var(--accent)] hover:opacity-80 transition-opacity cursor-pointer"
              >
                {renderInline(linkMatch[1], ctx, depth + 1)}
              </button>
            );
          } else {
            tokens.push(
              <a
                key={key++}
                href={href}
                target="_blank"
                rel="noreferrer"
                className="underline decoration-[var(--border-strong)] underline-offset-4 text-[var(--accent)] hover:opacity-80 transition-opacity cursor-pointer"
              >
                {renderInline(linkMatch[1], ctx, depth + 1)}
              </a>
            );
          }
        }
      }
    } else if (/^\[\d{1,2}\]$/.test(raw)) {
      const idx = Number(raw.slice(1, -1));
      const src = ctx.sourcesMap.get(idx);
      if (src) {
        tokens.push(
          <a
            key={key++}
            href={src.url}
            target="_blank"
            rel="noreferrer"
            title={`${src.title} (${src.host})`}
            className="inline-flex items-center justify-center align-super text-[10px] font-mono font-semibold text-[var(--accent)] hover:underline px-0.5 no-underline cursor-pointer"
          >
            {raw}
          </a>
        );
      } else {
        tokens.push(raw);
      }
    } else if (raw.startsWith('http://') || raw.startsWith('https://')) {
      tokens.push(
        <InlineSmartUrl key={key++} href={raw} onPreviewUrl={ctx.onPreviewUrl}>
          {raw}
        </InlineSmartUrl>
      );
    } else if (/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(raw)) {
      tokens.push(
        <a
          key={key++}
          href={`mailto:${raw}`}
          className="underline decoration-[var(--border-strong)] underline-offset-4 text-[var(--accent)] hover:opacity-80 transition-opacity cursor-pointer"
        >
          {raw}
        </a>
      );
    } else if (raw.startsWith('*') && raw.endsWith('*') && raw.length > 2) {
      tokens.push(
        <em key={key++} className="italic">
          {renderInline(raw.slice(1, -1), ctx, depth + 1)}
        </em>
      );
    }
    lastIndex = match.index + raw.length;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

/** Interactive Markdown list supporting clickable GFM task checkboxes (- [ ] / - [x]). */
const InteractiveMarkdownList: React.FC<{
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
const InteractiveMarkdownTable: React.FC<{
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
const ExtractedSourcesStrip: React.FC<{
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

const CodeBlockView = React.memo(function CodeBlockView({
  lang,
  hint,
  code,
  isStreamingBlock = false,
  onOpenArtifact,
  onApplyToFile,
}: {
  lang: string;
  hint: string;
  code: string;
  isStreamingBlock?: boolean;
  onOpenArtifact?: (artifact: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
  onApplyToFile?: (payload: { pathHint: string; code: string; lang: string }) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [applied, setApplied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const normalizedLang = lang.toLowerCase();
  const canPreview =
    normalizedLang === 'html' ||
    normalizedLang === 'svg' ||
    normalizedLang === 'csv' ||
    normalizedLang === 'tsv';
  const defaultTitle =
    hint ||
    (normalizedLang === 'html'
      ? 'index.html'
      : normalizedLang === 'svg'
        ? 'graphic.svg'
        : normalizedLang === 'csv'
          ? 'data.csv'
          : normalizedLang === 'tsv'
            ? 'data.tsv'
            : normalizedLang === 'json' || normalizedLang === 'jsonc'
              ? 'data.json'
              : normalizedLang === 'tsx'
                ? 'Component.tsx'
                : normalizedLang === 'ts'
                  ? 'module.ts'
                  : normalizedLang === 'md' || normalizedLang === 'markdown'
                    ? 'notes.md'
                    : `snippet.${normalizedLang || 'txt'}`);

  const artifactKind: CanvasArtifactKind =
    normalizedLang === 'svg'
      ? 'svg'
      : normalizedLang === 'csv' || normalizedLang === 'tsv'
        ? 'csv'
        : normalizedLang === 'html'
          ? 'html'
          : normalizedLang === 'json' || normalizedLang === 'jsonc'
            ? 'json'
            : normalizedLang === 'md' || normalizedLang === 'markdown'
              ? 'markdown'
              : 'code';

  const codeLines = useMemo(() => code.replace(/\r\n/g, '\n').split('\n'), [code]);
  // Defer full multi-pass syntax tokenization on huge actively-streaming code dumps (> 160 lines)
  const deferHeavyHighlight = isStreamingBlock && codeLines.length > 160;
  const langInfo = useMemo(
    () =>
      detectCodeBlockLanguage(
        lang || hint || 'text',
        deferHeavyHighlight ? code.slice(0, 1200) : code
      ),
    [lang, hint, code, deferHeavyHighlight]
  );
  const isDiffBlock = langInfo.id === 'diff';
  const tokenizedLines = useMemo(
    () => (isDiffBlock || deferHeavyHighlight ? [] : tokenizeCodeLines(codeLines, langInfo.id)),
    [codeLines, langInfo.id, isDiffBlock, deferHeavyHighlight]
  );
  const showLineNumbers = codeLines.length >= 3 && !isDiffBlock && langInfo.id !== 'diagram';

  return (
    <div className="code-block-frame my-3 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-code)] overflow-hidden">
      <div className="code-block-header flex items-center justify-between gap-3 px-3.5 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="flex items-center gap-2 min-w-0 text-xs font-mono text-[var(--text-muted)]">
          {renderFileIcon(defaultTitle, 'w-3.5 h-3.5 shrink-0')}
          <span className="truncate font-medium text-[var(--text-primary)]">
            {hint || langInfo.label}
          </span>
          {hint && lang && (
            <>
              <span aria-hidden="true">·</span>
              <span>{langInfo.label}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{codeLines.length}L</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {onApplyToFile && !isDiffBlock && code.trim().length > 0 && (
            <button
              type="button"
              onClick={() => {
                onApplyToFile({ pathHint: hint, code, lang });
                setApplied(true);
                window.setTimeout(() => setApplied(false), 1800);
              }}
              title={
                hint
                  ? `Apply code to ${hint} (opens diff)`
                  : 'Apply code to active open file (opens diff)'
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-[var(--radius-sm)] text-[var(--accent)] hover:bg-[var(--accent)]/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {applied ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <FileCheck2 className="w-3.5 h-3.5" />
              )}
              <span>{applied ? 'Applied' : 'Apply'}</span>
            </button>
          )}
          {onOpenArtifact && (
            <button
              type="button"
              onClick={() =>
                onOpenArtifact({
                  title: defaultTitle,
                  language: lang || langInfo.id || 'text',
                  content: code,
                  kind: artifactKind,
                })
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {canPreview ? (
                <Play className="w-3.5 h-3.5" />
              ) : (
                <PanelRightOpen className="w-3.5 h-3.5" />
              )}
              <span>{canPreview ? 'Preview' : 'Canvas'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>
      <div className="py-2.5 overflow-x-auto text-[12.5px] leading-[1.6] font-mono text-[var(--text-primary)]">
        <div className="min-w-max w-full">
          {codeLines.map((line, idx) => {
            const diffRowBg = isDiffBlock
              ? line.startsWith('+') && !line.startsWith('+++')
                ? 'var(--diff-add-bg)'
                : line.startsWith('-') && !line.startsWith('---')
                  ? 'var(--diff-del-bg)'
                  : line.startsWith('@@')
                    ? 'var(--diff-hunk-bg)'
                    : undefined
              : undefined;
            const diffTextColor = isDiffBlock
              ? line.startsWith('+') && !line.startsWith('+++')
                ? 'var(--diff-add-text)'
                : line.startsWith('-') && !line.startsWith('---')
                  ? 'var(--diff-del-text)'
                  : line.startsWith('@@')
                    ? 'var(--diff-hunk-text)'
                    : undefined
              : undefined;

            return (
              <div
                key={idx}
                style={{ backgroundColor: diffRowBg, color: diffTextColor }}
                className="flex items-stretch px-3.5 hover:bg-[var(--editor-line-highlight)]"
              >
                {showLineNumbers && (
                  <span className="w-8 shrink-0 pr-3 text-right text-[11px] text-[var(--text-muted)] select-none tabular-nums">
                    {idx + 1}
                  </span>
                )}
                <span className="whitespace-pre flex-1">
                  {isDiffBlock || deferHeavyHighlight
                    ? line || '\u00A0'
                    : renderSyntaxTokens(tokenizedLines[idx] || [])}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});

function areBlocksEqual(a: Block, b: Block): boolean {
  if (a.type !== b.type) return false;
  switch (a.type) {
    case 'hr':
      return true;
    case 'paragraph':
      return b.type === 'paragraph' && a.text === b.text;
    case 'heading':
      return b.type === 'heading' && a.level === b.level && a.text === b.text;
    case 'code':
      return b.type === 'code' && a.lang === b.lang && a.hint === b.hint && a.code === b.code;
    case 'blockquote':
      return (
        b.type === 'blockquote' &&
        a.lines.length === b.lines.length &&
        a.lines.every((l, i) => l === b.lines[i])
      );
    case 'list':
      return (
        b.type === 'list' &&
        a.ordered === b.ordered &&
        a.items.length === b.items.length &&
        a.items.every((it, i) => it === b.items[i])
      );
    case 'table':
      return (
        b.type === 'table' &&
        a.headers.length === b.headers.length &&
        a.rows.length === b.rows.length &&
        a.headers.every((h, i) => h === b.headers[i]) &&
        a.rows.every(
          (row, ri) =>
            row.length === b.rows[ri].length && row.every((c, ci) => c === b.rows[ri][ci])
        )
      );
  }
}

interface MarkdownBlockItemProps {
  block: Block;
  compact: boolean;
  gatewayUrl?: string;
  isStreamingBlock: boolean;
  inlineCtx: InlineRenderContext;
  onOpenArtifact?: (artifact: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
  onQuickReply?: (text: string) => void;
  onApplyToFile?: (payload: { pathHint: string; code: string; lang: string }) => void;
}

const MarkdownBlockItem = React.memo<MarkdownBlockItemProps>(
  function MarkdownBlockItem({
    block,
    compact,
    gatewayUrl,
    isStreamingBlock,
    inlineCtx,
    onOpenArtifact,
    onQuickReply,
    onApplyToFile,
  }) {
    switch (block.type) {
      case 'code': {
        const lowerLang = (block.lang || '').toLowerCase();
        if (lowerLang === 'questions' || lowerLang === 'followup') {
          const parsedQs = parseQuestionsBlock(block.code);
          if (parsedQs && onQuickReply) {
            return (
              <InteractiveQuestionCard
                title="Follow-up Questions"
                badge="Quick Answer"
                questions={parsedQs}
                submitLabel="Submit Answers"
                onSubmit={(_answers, formatted) => onQuickReply(formatted)}
              />
            );
          }
        }
        if (isMediaBlockLang(block.lang)) {
          return (
            <InlineMediaCard
              code={block.code}
              gatewayUrl={gatewayUrl}
              onOpenArtifact={onOpenArtifact}
            />
          );
        }
        const structuredKind = !isStreamingBlock ? detectStructuredGenUiKind(block.lang) : null;
        if (structuredKind) {
          const rendered = (
            <StructuredGenerativeBlock
              kind={structuredKind}
              code={block.code}
              hint={block.hint}
              onOpenArtifact={onOpenArtifact}
              onQuickReply={onQuickReply}
              onPreviewUrl={inlineCtx.onPreviewUrl}
            />
          );
          // Validate JSON so malformed blocks gracefully fall back to code view
          try {
            JSON.parse(block.code.trim());
            return rendered;
          } catch {
            // Fall through to CodeBlockView
          }
        }
        if (isGenerativeWidgetLang(block.lang)) {
          return (
            <InlineWidgetCard
              hint={block.hint}
              code={block.code}
              onOpenArtifact={onOpenArtifact}
            />
          );
        }
        return (
          <CodeBlockView
            lang={block.lang}
            hint={block.hint}
            code={block.code}
            isStreamingBlock={isStreamingBlock}
            onOpenArtifact={onOpenArtifact}
            onApplyToFile={onApplyToFile}
          />
        );
      }
      case 'heading': {
        const cls = compact
          ? block.level === 1
            ? 'text-base font-semibold tracking-tight pt-1.5'
            : block.level === 2
              ? 'text-[14.5px] font-semibold tracking-tight pt-1'
              : 'text-[13.5px] font-semibold pt-0.5'
          : block.level === 1
            ? 'text-xl font-semibold tracking-tight pt-2'
            : block.level === 2
              ? 'text-lg font-semibold tracking-tight pt-1.5'
              : 'text-base font-semibold pt-1';
        return <div className={cls}>{renderInline(block.text, inlineCtx)}</div>;
      }
      case 'hr':
        return <hr className="border-0 border-t border-[var(--border-subtle)] my-4" />;
      case 'blockquote':
        return (
          <blockquote className="px-4 py-2.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] text-sm">
            {block.lines.map((line, li) => (
              <p key={li} className="m-0">
                {renderInline(line, inlineCtx)}
              </p>
            ))}
          </blockquote>
        );
      case 'list':
        return (
          <InteractiveMarkdownList
            ordered={block.ordered}
            items={block.items}
            ctx={inlineCtx}
          />
        );
      case 'table':
        return (
          <InteractiveMarkdownTable
            headers={block.headers}
            rows={block.rows}
            compact={compact}
            ctx={inlineCtx}
            onOpenArtifact={onOpenArtifact}
          />
        );
      case 'paragraph':
      default:
        return <p className="m-0 whitespace-pre-wrap">{renderInline(block.text, inlineCtx)}</p>;
    }
  },
  (prev, next) =>
    prev.compact === next.compact &&
    prev.gatewayUrl === next.gatewayUrl &&
    prev.isStreamingBlock === next.isStreamingBlock &&
    prev.inlineCtx.sourcesMap.size === next.inlineCtx.sourcesMap.size &&
    Boolean(prev.inlineCtx.onOpenFile) === Boolean(next.inlineCtx.onOpenFile) &&
    Boolean(prev.inlineCtx.onPreviewUrl) === Boolean(next.inlineCtx.onPreviewUrl) &&
    Boolean(prev.onOpenArtifact) === Boolean(next.onOpenArtifact) &&
    Boolean(prev.onQuickReply) === Boolean(next.onQuickReply) &&
    Boolean(prev.onApplyToFile) === Boolean(next.onApplyToFile) &&
    areBlocksEqual(prev.block, next.block)
);

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = React.memo(
  ({
    content,
    gatewayUrl,
    compact = false,
    isStreaming = false,
    onOpenArtifact,
    onQuickReply,
    onApplyToFile,
    onOpenFile,
    onPreviewUrl,
  }) => {
    const blocks = useMemo(() => parseMarkdownBlocks(content), [content]);
    const authActions = useMemo(
      () => (isStreaming ? [] : extractAuthActions(content)),
      [content, isStreaming]
    );
    const autoQuestions = useMemo(
      () => (!isStreaming && onQuickReply ? extractMarkdownQuestions(content) : []),
      [content, isStreaming, onQuickReply]
    );
    const extractedSources = useMemo(
      () => (isStreaming ? [] : extractSourceLinks(content)),
      [content, isStreaming]
    );
    const hasExplicitSourcesBlock = useMemo(
      () =>
        blocks.some(
          (b) => b.type === 'code' && detectStructuredGenUiKind(b.lang) === 'sources'
        ),
      [blocks]
    );

    const inlineCtx = useMemo<InlineRenderContext>(() => {
      const map = new Map<number, ExtractedSourceLink>();
      for (const s of extractedSources) {
        map.set(s.index, s);
      }
      return {
        onOpenFile,
        onPreviewUrl,
        sourcesMap: map,
      };
    }, [extractedSources, onOpenFile, onPreviewUrl]);

    return (
      <div
        className={`min-w-0 text-[var(--text-primary)] break-words ${
          compact
            ? 'space-y-2.5 text-[13.5px] leading-[1.6]'
            : 'space-y-3 text-[15px] leading-[1.65]'
        }`}
      >
        {blocks.map((block, idx) => (
          <MarkdownBlockItem
            key={idx}
            block={block}
            compact={compact}
            gatewayUrl={gatewayUrl}
            isStreamingBlock={isStreaming && idx === blocks.length - 1}
            inlineCtx={inlineCtx}
            onOpenArtifact={onOpenArtifact}
            onQuickReply={onQuickReply}
            onApplyToFile={onApplyToFile}
          />
        ))}
        {!hasExplicitSourcesBlock && extractedSources.length >= 2 && (
          <ExtractedSourcesStrip sources={extractedSources} onPreviewUrl={onPreviewUrl} />
        )}
        {authActions.length > 0 && (
          <McpAuthActionCards actions={authActions} onQuickReply={onQuickReply} />
        )}
        {autoQuestions.length > 0 && onQuickReply && (
          <InteractiveQuestionCard
            title="Quick Answer Form"
            subtitle="Answer inline without copy-pasting into chat"
            badge="Auto-detected"
            questions={autoQuestions}
            submitLabel="Submit Answers"
            onSubmit={(_answers, formatted) => onQuickReply(formatted)}
          />
        )}
      </div>
    );
  }
);
