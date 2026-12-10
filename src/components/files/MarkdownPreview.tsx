import React, { useMemo, useState } from 'react';
import ReactMarkdown, { Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { BookOpen, Check, Copy, ListTree } from 'lucide-react';
import {
  detectCodeBlockLanguage,
  renderSyntaxTokens,
  tokenizeCodeLines,
} from '../../lib/files/codeHighlighter';
import { renderFileIcon } from '../../lib/files/fileIcons';

export { isSupportedMarkdownFile } from '../../lib/files/filePreviewTypes';

interface HeadingEntry {
  level: number;
  text: string;
  id: string;
}

function slugifyHeading(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-') || 'section'
  );
}

function extractHeadings(markdown: string): HeadingEntry[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const entries: HeadingEntry[] = [];
  const counts = new Map<string, number>();
  let inFence = false;

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const m = line.match(/^(#{1,4})\s+(.+?)\s*#*$/);
    if (!m) continue;
    const text = m[2].replace(/[`*_~[\]]/g, '').trim();
    if (!text) continue;
    const base = slugifyHeading(text);
    const n = counts.get(base) || 0;
    counts.set(base, n + 1);
    entries.push({
      level: m[1].length,
      text,
      id: n === 0 ? base : `${base}-${n}`,
    });
  }
  return entries;
}

function flattenText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(flattenText).join('');
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return flattenText(node.props.children);
  }
  return '';
}

function sanitizeHref(href?: string): string | undefined {
  if (!href) return undefined;
  const trimmed = href.trim();
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('/')
  ) {
    return trimmed;
  }
  return undefined;
}

const HighlightedCodeBlock: React.FC<{
  lang: string;
  code: string;
}> = ({ lang, code }) => {
  const [copied, setCopied] = useState(false);

  const cleanCode = code.replace(/\n$/, '');
  const langInfo = useMemo(
    () => detectCodeBlockLanguage(lang || 'text', cleanCode),
    [lang, cleanCode]
  );
  const isDiff = langInfo.id === 'diff';
  const lines = useMemo(() => cleanCode.split('\n'), [cleanCode]);
  const tokenized = useMemo(
    () => (isDiff ? [] : tokenizeCodeLines(lines, langInfo.id)),
    [lines, langInfo.id, isDiff]
  );
  const showLineNumbers = lines.length >= 3 && !isDiff && langInfo.id !== 'diagram';
  const fakeFileName = `snippet.${lang || (langInfo.id !== 'text' ? langInfo.id : 'txt')}`;

  const handleCopy = () => {
    navigator.clipboard?.writeText(cleanCode).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div
      data-testid="md-code-block"
      data-language={langInfo.id}
      className="my-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-code)] overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="flex items-center gap-1.5 text-[11px] font-mono text-[var(--text-muted)] min-w-0">
          {renderFileIcon(fakeFileName, 'w-3.5 h-3.5 shrink-0')}
          <span className="font-medium text-[var(--text-secondary)] truncate">
            {langInfo.label}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{lines.length}L</span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap"
        >
          {copied ? (
            <Check className="w-3 h-3 text-emerald-500" />
          ) : (
            <Copy className="w-3 h-3" />
          )}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>

      <div className="py-2.5 overflow-x-auto font-mono text-[12.5px] leading-[1.6] text-[var(--text-primary)]">
        <div className="min-w-max w-full">
          {lines.map((line, idx) => {
            const diffStyle: React.CSSProperties | undefined = isDiff
              ? line.startsWith('+') && !line.startsWith('+++')
                ? { backgroundColor: 'var(--diff-add-bg)', color: 'var(--diff-add-text)' }
                : line.startsWith('-') && !line.startsWith('---')
                ? { backgroundColor: 'var(--diff-del-bg)', color: 'var(--diff-del-text)' }
                : line.startsWith('@@')
                ? { backgroundColor: 'var(--diff-hunk-bg)', color: 'var(--diff-hunk-text)' }
                : undefined
              : undefined;

            return (
              <div
                key={idx}
                style={diffStyle}
                className="flex items-stretch px-3 hover:bg-[var(--editor-line-highlight)]"
              >
                {showLineNumbers && (
                  <span className="w-8 shrink-0 pr-3 text-right text-[11px] text-[var(--text-muted)] select-none tabular-nums">
                    {idx + 1}
                  </span>
                )}
                <code className="whitespace-pre flex-1">
                  {isDiff
                    ? line || '\u00A0'
                    : renderSyntaxTokens(tokenized[idx] || [{ type: 'plain', value: line }])}
                </code>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export interface MarkdownPreviewProps {
  path: string;
  content: string;
  compact?: boolean;
  defaultShowOutline?: boolean;
  onPreviewUrl?: (url: string) => void;
}

/**
 * GitHub-Flavored Markdown file viewer powered by react-markdown + remark-gfm,
 * with syntax-highlighted fenced code blocks, GFM tables, task lists, and outline navigation.
 */
export const MarkdownPreview: React.FC<MarkdownPreviewProps> = ({
  path,
  content,
  compact = false,
  defaultShowOutline = false,
  onPreviewUrl,
}) => {
  const [showOutline, setShowOutline] = useState(defaultShowOutline);
  const [copiedRaw, setCopiedRaw] = useState(false);

  const headings = useMemo(() => extractHeadings(content), [content]);

  const stats = useMemo(() => {
    const trimmed = content.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    const readMin = Math.max(1, Math.round(words / 220));
    return { words, readMin };
  }, [content]);

  const components = useMemo<Components>(() => {
    const usedIds = new Map<string, number>();
    const nextHeadingId = (children: React.ReactNode) => {
      const text = flattenText(children);
      const base = slugifyHeading(text);
      const count = usedIds.get(base) || 0;
      usedIds.set(base, count + 1);
      return count === 0 ? base : `${base}-${count}`;
    };

    return {
      h1: ({ children }) => (
        <h1
          id={nextHeadingId(children)}
          className="text-[1.75rem] font-semibold tracking-tight text-[var(--text-primary)] pb-2 mt-2 mb-4 border-b border-[var(--border-subtle)] leading-tight"
        >
          {children}
        </h1>
      ),
      h2: ({ children }) => (
        <h2
          id={nextHeadingId(children)}
          className="text-[1.35rem] font-semibold tracking-tight text-[var(--text-primary)] pb-1.5 mt-7 mb-3 border-b border-[var(--border-subtle)]/80 leading-snug"
        >
          {children}
        </h2>
      ),
      h3: ({ children }) => (
        <h3
          id={nextHeadingId(children)}
          className="text-[1.1rem] font-semibold text-[var(--text-primary)] mt-6 mb-2.5 leading-snug"
        >
          {children}
        </h3>
      ),
      h4: ({ children }) => (
        <h4
          id={nextHeadingId(children)}
          className="text-[0.95rem] font-semibold text-[var(--text-primary)] mt-5 mb-2"
        >
          {children}
        </h4>
      ),
      p: ({ children }) => (
        <p className="my-3 text-[14px] leading-[1.72] text-[var(--text-primary)]/95">
          {children}
        </p>
      ),
      a: ({ href, children }) => {
        const safeHref = sanitizeHref(href);
        const isExternal = safeHref?.startsWith('http://') || safeHref?.startsWith('https://');
        return (
          <span className="inline-flex items-baseline gap-1">
            <a
              href={safeHref}
              target={isExternal ? '_blank' : undefined}
              rel={isExternal ? 'noopener noreferrer' : undefined}
              className="text-[var(--accent)] underline decoration-[var(--accent)]/40 underline-offset-2 hover:decoration-[var(--accent)] transition-colors"
            >
              {children}
            </a>
            {isExternal && safeHref && onPreviewUrl && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  onPreviewUrl(safeHref);
                }}
                title="Preview URL in Canvas"
                className="text-[10px] font-mono text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors cursor-pointer"
              >
                [preview]
              </button>
            )}
          </span>
        );
      },
      ul: ({ children, className }) => {
        const isTaskList = className?.includes('contains-task-list');
        return (
          <ul
            className={`my-3 space-y-1.5 text-[14px] leading-[1.68] text-[var(--text-primary)]/95 ${
              isTaskList ? 'list-none pl-1' : 'list-disc pl-6'
            }`}
          >
            {children}
          </ul>
        );
      },
      ol: ({ children }) => (
        <ol className="my-3 pl-6 list-decimal space-y-1.5 text-[14px] leading-[1.68] text-[var(--text-primary)]/95">
          {children}
        </ol>
      ),
      li: ({ children, className }) => {
        const isTask = className?.includes('task-list-item');
        return (
          <li className={isTask ? 'flex items-start gap-2 list-none' : 'pl-0.5'}>
            {children}
          </li>
        );
      },
      input: ({ type, checked }) => {
        if (type === 'checkbox') {
          return (
            <input
              type="checkbox"
              checked={Boolean(checked)}
              readOnly
              disabled
              className="mt-1 h-3.5 w-3.5 rounded border-[var(--border-strong)] accent-[var(--accent)] shrink-0"
            />
          );
        }
        return null;
      },
      blockquote: ({ children }) => (
        <blockquote className="my-4 pl-4 pr-3 py-1 border-l-[3px] border-[var(--accent)]/60 bg-[var(--bg-surface)]/60 rounded-r-[var(--radius-sm)] text-[var(--text-secondary)] italic">
          {children}
        </blockquote>
      ),
      hr: () => <hr className="my-6 border-0 border-t border-[var(--border-subtle)]" />,
      del: ({ children }) => (
        <del className="line-through text-[var(--text-muted)]">{children}</del>
      ),
      strong: ({ children }) => (
        <strong className="font-semibold text-[var(--text-primary)]">{children}</strong>
      ),
      table: ({ children }) => (
        <div className="my-4 overflow-x-auto rounded-[var(--radius-base)] border border-[var(--border-subtle)]">
          <table className="w-full border-collapse text-left text-[13px]">{children}</table>
        </div>
      ),
      thead: ({ children }) => (
        <thead className="bg-[var(--bg-surface)] border-b border-[var(--border-subtle)]">
          {children}
        </thead>
      ),
      tbody: ({ children }) => (
        <tbody className="divide-y divide-[var(--border-subtle)]/70">{children}</tbody>
      ),
      tr: ({ children }) => (
        <tr className="hover:bg-[var(--bg-elevated)]/40 transition-colors">{children}</tr>
      ),
      th: ({ children }) => (
        <th className="px-3.5 py-2 font-semibold text-[var(--text-primary)] border-r border-[var(--border-subtle)]/70 last:border-r-0">
          {children}
        </th>
      ),
      td: ({ children }) => (
        <td className="px-3.5 py-2 text-[var(--text-secondary)] border-r border-[var(--border-subtle)]/50 last:border-r-0">
          {children}
        </td>
      ),
      img: ({ src, alt }) => (
        <img
          src={src}
          alt={alt || ''}
          className="my-4 max-w-full rounded-[var(--radius-base)] border border-[var(--border-subtle)]"
        />
      ),
      pre: ({ children }) => {
        const child = React.Children.toArray(children)[0];
        if (
          React.isValidElement<{ className?: string; children?: React.ReactNode }>(child)
        ) {
          const match = /language-([\w+-]+)/i.exec(child.props.className || '');
          const lang = match?.[1] || '';
          const rawCode = flattenText(child.props.children);
          return <HighlightedCodeBlock lang={lang} code={rawCode} />;
        }
        return (
          <pre className="my-4 p-3.5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-code)] overflow-x-auto font-mono text-[12.5px]">
            {children}
          </pre>
        );
      },
      code: ({ className, children }) => {
        const isBlock = Boolean(className && /language-/.test(className));
        if (isBlock) {
          const lang = className?.replace(/.*language-([\w+-]+).*/i, '$1') || '';
          return <HighlightedCodeBlock lang={lang} code={flattenText(children)} />;
        }
        return (
          <code className="px-1.5 py-0.5 rounded-[4px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-mono text-[0.86em] text-[var(--syn-string)]">
            {children}
          </code>
        );
      },
    };
  }, [onPreviewUrl]);

  if (!content.trim()) {
    return (
      <div
        data-testid="markdown-preview-empty"
        className="h-full flex flex-col items-center justify-center p-6 text-center gap-2 text-[var(--text-muted)] bg-[var(--bg-app)]"
      >
        <BookOpen className="w-6 h-6 opacity-60" />
        <div className="text-[12.5px]">Empty Markdown document</div>
      </div>
    );
  }

  return (
    <div
      data-testid="markdown-preview"
      className="h-full flex flex-col min-h-0 bg-[var(--bg-app)]"
    >
      {!compact && (
        <div className="shrink-0 h-9 px-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 text-[11px] font-mono text-[var(--text-muted)]">
          <div className="flex items-center gap-2 tabular-nums whitespace-nowrap">
            <span className="text-[var(--text-secondary)]">GitHub Flavored Markdown</span>
            <span>·</span>
            <span>{stats.words.toLocaleString()} words</span>
            <span>·</span>
            <span>~{stats.readMin} min read</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {headings.length >= 2 && (
              <button
                type="button"
                onClick={() => setShowOutline((v) => !v)}
                className={`h-6 px-2 rounded-md border border-[var(--border-subtle)] text-[11px] font-sans inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                  showOutline
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                <ListTree className="w-3 h-3" />
                <span>Outline ({headings.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(content).catch(() => {});
                setCopiedRaw(true);
                window.setTimeout(() => setCopiedRaw(false), 1600);
              }}
              className="h-6 px-2 rounded-md border border-[var(--border-subtle)] text-[11px] font-sans text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] inline-flex items-center gap-1 whitespace-nowrap"
            >
              {copiedRaw ? (
                <Check className="w-3 h-3 text-emerald-500" />
              ) : (
                <Copy className="w-3 h-3" />
              )}
              <span>{copiedRaw ? 'Copied' : 'Copy MD'}</span>
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 flex min-h-0 overflow-hidden">
        {!compact && showOutline && headings.length >= 2 && (
          <nav
            aria-label="Document outline"
            className="w-52 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]/60 overflow-y-auto p-3 space-y-1"
          >
            <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] pb-1">
              On this page
            </div>
            {headings.map((h) => (
              <a
                key={h.id}
                href={`#${h.id}`}
                style={{ paddingLeft: `${(h.level - 1) * 10}px` }}
                className="block py-1 text-[11.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] truncate transition-colors"
                title={h.text}
              >
                {h.text}
              </a>
            ))}
          </nav>
        )}

        <article
          aria-label={path.split('/').pop() || 'Markdown preview'}
          className={`flex-1 min-w-0 overflow-y-auto ${compact ? 'p-3' : 'px-6 py-6 sm:px-10'}`}
        >
          <div className={compact ? '' : 'max-w-3xl mx-auto'}>
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
              {content}
            </ReactMarkdown>
          </div>
        </article>
      </div>
    </div>
  );
};
