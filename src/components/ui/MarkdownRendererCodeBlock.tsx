import React, { useMemo, useState } from 'react';
import { Check, Copy, FileCheck2, PanelRightOpen, Play } from 'lucide-react';
import { CanvasArtifact, CanvasArtifactKind } from '../../types/gateway';
import {
  detectCodeBlockLanguage,
  renderSyntaxTokens,
  tokenizeCodeLines,
} from '../../lib/files/codeHighlighter';
import { renderFileIcon } from '../../lib/files/fileIcons';

export const CodeBlockView = React.memo(function CodeBlockView({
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
