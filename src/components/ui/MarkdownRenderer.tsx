import React, { useMemo, useState } from 'react';
import { Check, Copy, FileCheck2, PanelRightOpen, Play } from 'lucide-react';
import { CanvasArtifact, CanvasArtifactKind } from '../../types/gateway';
import {
  detectCodeBlockLanguage,
  renderSyntaxTokens,
  tokenizeCodeLines,
} from '../../lib/files/codeHighlighter';
import { renderFileIcon } from '../../lib/files/fileIcons';
import {
  extractAuthActions,
  InlineMediaCard,
  InlineWidgetCard,
  isGenerativeWidgetLang,
  isMediaBlockLang,
  McpAuthActionCards,
} from './GenerativeUiCards';
import {
  extractMarkdownQuestions,
  InteractiveQuestionCard,
  parseQuestionsBlock,
} from './InteractiveQuestionCard';

interface MarkdownRendererProps {
  content: string;
  gatewayUrl?: string;
  compact?: boolean;
  onOpenArtifact?: (artifact: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
  onQuickReply?: (text: string) => void;
  onApplyToFile?: (payload: { pathHint: string; code: string; lang: string }) => void;
}

type Block =
  | { type: 'code'; lang: string; hint: string; code: string }
  | { type: 'heading'; level: number; text: string }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'list'; ordered: boolean; items: string[] }
  | { type: 'blockquote'; lines: string[] }
  | { type: 'hr' }
  | { type: 'paragraph'; text: string };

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

function renderInline(text: string, depth = 0): React.ReactNode[] {
  if (depth > 4) return [text];
  const tokens: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\)|\*[^*]+\*|https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g;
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
          {renderInline(raw.slice(2, -2), depth + 1)}
        </strong>
      );
    } else if (raw.startsWith('`') && raw.endsWith('`') && raw.length > 2) {
      tokens.push(
        <code
          key={key++}
          className="font-mono text-[0.86em] px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--syn-property)]"
        >
          {raw.slice(1, -1)}
        </code>
      );
    } else if (raw.startsWith('[')) {
      const linkMatch = raw.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
      if (linkMatch) {
        tokens.push(
          <a
            key={key++}
            href={linkMatch[2]}
            target="_blank"
            rel="noreferrer"
            className="underline decoration-[var(--border-strong)] underline-offset-4 text-[var(--accent)] hover:opacity-80 transition-opacity cursor-pointer"
          >
            {renderInline(linkMatch[1], depth + 1)}
          </a>
        );
      }
    } else if (raw.startsWith('http://') || raw.startsWith('https://')) {
      tokens.push(
        <a
          key={key++}
          href={raw}
          target="_blank"
          rel="noreferrer"
          className="underline decoration-[var(--border-strong)] underline-offset-4 text-[var(--accent)] hover:opacity-80 transition-opacity break-all cursor-pointer"
        >
          {raw}
        </a>
      );
    } else if (raw.startsWith('*') && raw.endsWith('*') && raw.length > 2) {
      tokens.push(
        <em key={key++} className="italic">
          {renderInline(raw.slice(1, -1), depth + 1)}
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

function CodeBlockView({
  lang,
  hint,
  code,
  onOpenArtifact,
  onApplyToFile,
}: {
  lang: string;
  hint: string;
  code: string;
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

  const langInfo = useMemo(
    () => detectCodeBlockLanguage(lang || hint || 'text', code),
    [lang, hint, code]
  );
  const isDiffBlock = langInfo.id === 'diff';
  const codeLines = useMemo(() => code.replace(/\r\n/g, '\n').split('\n'), [code]);
  const tokenizedLines = useMemo(
    () => (isDiffBlock ? [] : tokenizeCodeLines(codeLines, langInfo.id)),
    [codeLines, langInfo.id, isDiffBlock]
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
              title={hint ? `Apply code to ${hint} (opens diff)` : 'Apply code to active open file (opens diff)'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-[var(--radius-sm)] text-[var(--accent)] hover:bg-[var(--accent)]/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {applied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <FileCheck2 className="w-3.5 h-3.5" />}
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
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap shrink-0"
            >
              {canPreview ? <Play className="w-3.5 h-3.5" /> : <PanelRightOpen className="w-3.5 h-3.5" />}
              <span>{canPreview ? 'Preview' : 'Canvas'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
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
                  {isDiffBlock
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
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  content,
  gatewayUrl,
  compact = false,
  onOpenArtifact,
  onQuickReply,
  onApplyToFile,
}) => {
  const blocks = useMemo(() => parseMarkdownBlocks(content), [content]);
  const authActions = useMemo(() => extractAuthActions(content), [content]);
  const autoQuestions = useMemo(
    () => (onQuickReply ? extractMarkdownQuestions(content) : []),
    [content, onQuickReply]
  );

  return (
    <div
      className={`min-w-0 text-[var(--text-primary)] break-words ${
        compact ? 'space-y-2.5 text-[13.5px] leading-[1.6]' : 'space-y-3 text-[15px] leading-[1.65]'
      }`}
    >
      {blocks.map((block, idx) => {
        switch (block.type) {
          case 'code': {
            const lowerLang = (block.lang || '').toLowerCase();
            if (lowerLang === 'questions' || lowerLang === 'followup') {
              const parsedQs = parseQuestionsBlock(block.code);
              if (parsedQs && onQuickReply) {
                return (
                  <InteractiveQuestionCard
                    key={idx}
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
                  key={idx}
                  code={block.code}
                  gatewayUrl={gatewayUrl}
                  onOpenArtifact={onOpenArtifact}
                />
              );
            }
            if (isGenerativeWidgetLang(block.lang)) {
              return (
                <InlineWidgetCard
                  key={idx}
                  hint={block.hint}
                  code={block.code}
                  onOpenArtifact={onOpenArtifact}
                />
              );
            }
            return (
              <CodeBlockView
                key={idx}
                lang={block.lang}
                hint={block.hint}
                code={block.code}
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
            return (
              <div key={idx} className={cls}>
                {renderInline(block.text)}
              </div>
            );
          }
          case 'hr':
            return <hr key={idx} className="border-0 border-t border-[var(--border-subtle)] my-4" />;
          case 'blockquote':
            return (
              <blockquote
                key={idx}
                className="px-4 py-2.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] text-sm"
              >
                {block.lines.map((line, li) => (
                  <p key={li} className="m-0">
                    {renderInline(line)}
                  </p>
                ))}
              </blockquote>
            );
          case 'list':
            return block.ordered ? (
              <ol key={idx} className="list-decimal pl-5 space-y-1.5 text-[var(--text-primary)]">
                {block.items.map((item, li) => (
                  <li key={li}>{renderInline(item)}</li>
                ))}
              </ol>
            ) : (
              <ul key={idx} className="list-disc pl-5 space-y-1.5 text-[var(--text-primary)]">
                {block.items.map((item, li) => (
                  <li key={li}>{renderInline(item)}</li>
                ))}
              </ul>
            );
          case 'table':
            return (
              <div
                key={idx}
                className="my-3 max-w-full overflow-x-auto rounded-[var(--radius-base)] border border-[var(--border-subtle)]"
              >
                <table className={`w-full text-left border-collapse ${compact ? 'text-xs' : 'text-sm'}`}>
                  <thead>
                    <tr className="bg-[var(--bg-surface)] border-b border-[var(--border-subtle)]">
                      {block.headers.map((h, hi) => (
                        <th
                          key={hi}
                          className={`${
                            compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3.5 py-2.5 text-xs'
                          } font-semibold text-[var(--text-secondary)] whitespace-nowrap`}
                        >
                          {renderInline(h)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, ri) => (
                      <tr
                        key={ri}
                        className="border-b last:border-b-0 border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]/40"
                      >
                        {row.map((cell, ci) => (
                          <td key={ci} className="px-3.5 py-2 text-[var(--text-primary)] tabular-nums">
                            {renderInline(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case 'paragraph':
          default:
            return (
              <p key={idx} className="m-0 whitespace-pre-wrap">
                {renderInline(block.text)}
              </p>
            );
        }
      })}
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
};
