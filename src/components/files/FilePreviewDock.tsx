import React, { useMemo } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FileText,
  Maximize2,
  X,
} from 'lucide-react';
import {
  TokenType,
  detectLanguage,
  isCodeLanguage,
  tokenizeCodeLines,
} from '../../lib/files/codeHighlighter';
import { OpenEditorFile, renderFileIcon } from '../../lib/files/fileIcons';
import { FileRichPreview } from './FileRichPreview';

const INLINE_PREVIEW_MAX_LINES = 100;

const PREVIEW_TOKEN_CLASSES: Record<TokenType, string> = {
  plain: 'text-[var(--text-primary)]',
  keyword: 'text-[var(--syn-keyword)]',
  string: 'text-[var(--syn-string)]',
  comment: 'text-[var(--syn-comment)] italic',
  number: 'text-[var(--syn-number)]',
  type: 'text-[var(--syn-type)]',
  function: 'text-[var(--syn-function)]',
  property: 'text-[var(--syn-property)]',
  tag: 'text-[var(--syn-tag)]',
  attr: 'text-[var(--syn-attr)]',
  operator: 'text-[var(--syn-operator)]',
};

/** Read-only, syntax-highlighted & rich media peek at the active file, under the Explorer tree. */
export const FilePreviewDock: React.FC<{
  activePreviewFile: OpenEditorFile;
  /** Controlled so the explorer can re-expand the dock when it opens another file. */
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  onOpenEditor: () => void;
  onClose?: () => void;
}> = ({
  activePreviewFile,
  expanded: inlinePreviewExpanded,
  onExpandedChange: setInlinePreviewExpanded,
  onOpenEditor,
  onClose,
}) => {
  const previewLangInfo = useMemo(
    () => detectLanguage(activePreviewFile?.path || ''),
    [activePreviewFile?.path]
  );

  const previewIsCode = isCodeLanguage(previewLangInfo.id);
  const isRichCompactKind =
    previewLangInfo.previewKind === 'image' ||
    previewLangInfo.previewKind === 'svg' ||
    previewLangInfo.previewKind === 'csv';

  const previewData = useMemo(() => {
    if (
      !activePreviewFile ||
      activePreviewFile.loading ||
      activePreviewFile.error ||
      activePreviewFile.isBinary ||
      isRichCompactKind
    ) {
      return {
        totalLines: 0,
        visibleLines: [] as string[],
        tokenized: [] as ReturnType<typeof tokenizeCodeLines>,
      };
    }
    const allLines = activePreviewFile.draftContent.replace(/\r\n/g, '\n').split('\n');
    const visibleLines = allLines.slice(0, INLINE_PREVIEW_MAX_LINES);
    const tokenized = previewIsCode ? tokenizeCodeLines(visibleLines, previewLangInfo.id) : [];
    return { totalLines: allLines.length, visibleLines, tokenized };
  }, [activePreviewFile, previewIsCode, previewLangInfo.id, isRichCompactKind]);

  return (
    <div className="shrink-0 mt-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] overflow-hidden flex flex-col">
      <div className="flex items-center justify-between gap-1.5 px-2 py-1.5 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={() => setInlinePreviewExpanded(!inlinePreviewExpanded)}
          aria-expanded={inlinePreviewExpanded}
          className="flex items-center gap-1.5 min-w-0 flex-1 text-left"
          title={activePreviewFile.path}
        >
          {inlinePreviewExpanded ? (
            <ChevronDown className="w-3 h-3 shrink-0 text-[var(--text-muted)]" />
          ) : (
            <ChevronRight className="w-3 h-3 shrink-0 text-[var(--text-muted)]" />
          )}
          {renderFileIcon(activePreviewFile.path, 'w-3.5 h-3.5 shrink-0')}
          <span className="text-[11px] font-medium text-[var(--text-primary)] truncate">
            {activePreviewFile.path.split('/').pop() || activePreviewFile.path}
          </span>
        </button>
        <div className="flex items-center gap-1 shrink-0">
          <span className="text-[9.5px] font-mono text-[var(--text-muted)] px-1">
            {previewLangInfo.label}
          </span>
          <button
            type="button"
            onClick={onOpenEditor}
            title="Open in workspace tab"
            aria-label="Open in full editor"
            className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
          >
            <Maximize2 className="w-3 h-3" />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Close quick peek"
              aria-label="Close quick peek"
              className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {inlinePreviewExpanded && (
        <div className="max-h-52 overflow-auto bg-[var(--bg-code)] font-mono text-[10.5px] leading-[1.55]">
          {activePreviewFile.loading ? (
            <div className="px-2.5 py-4 text-center text-[11px] text-[var(--text-muted)]">
              Loading preview...
            </div>
          ) : activePreviewFile.error && !activePreviewFile.dataUrl ? (
            <div className="px-2.5 py-3 text-[11px] text-red-400">
              {activePreviewFile.error}
            </div>
          ) : isRichCompactKind ? (
            <div className="h-44">
              <FileRichPreview
                path={activePreviewFile.path}
                content={activePreviewFile.draftContent}
                dataUrl={activePreviewFile.dataUrl}
                mimeType={activePreviewFile.mimeType}
                previewKind={previewLangInfo.previewKind}
                size={activePreviewFile.size}
                error={activePreviewFile.error}
                compact
              />
            </div>
          ) : previewLangInfo.previewKind === 'pdf' ? (
            <div className="px-3 py-4 flex flex-col items-center justify-center gap-2 text-center font-sans">
              <FileText className="w-5 h-5 text-red-400" />
              <span className="text-[11px] text-[var(--text-secondary)]">
                PDF document ready
              </span>
              <button
                type="button"
                onClick={onOpenEditor}
                className="h-6 px-2.5 rounded text-[10.5px] font-medium border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              >
                Open in Workspace Tab
              </button>
            </div>
          ) : (
            <div className="min-w-max py-1.5">
              {previewData.visibleLines.map((line, idx) => {
                const lineTokens = previewIsCode ? previewData.tokenized[idx] : undefined;
                return (
                  <div
                    key={idx}
                    className="flex items-start hover:bg-[var(--editor-line-highlight)] px-1"
                  >
                    <span className="w-7 shrink-0 pr-2 text-right text-[10px] text-[var(--text-muted)] select-none tabular-nums">
                      {idx + 1}
                    </span>
                    <code className="whitespace-pre pr-3 text-[var(--text-primary)]">
                      {previewIsCode && lineTokens && lineTokens.length > 0
                        ? lineTokens.map((tok, tokIdx) => (
                            <span
                              key={tokIdx}
                              className={PREVIEW_TOKEN_CLASSES[tok.type]}
                            >
                              {tok.value}
                            </span>
                          ))
                        : line || '\u00A0'}
                    </code>
                  </div>
                );
              })}
              {previewData.totalLines > INLINE_PREVIEW_MAX_LINES && (
                <button
                  type="button"
                  onClick={onOpenEditor}
                  className="w-full mt-1 px-2.5 py-1.5 text-left text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)] border-t border-[var(--border-subtle)] transition-colors"
                >
                  Showing {INLINE_PREVIEW_MAX_LINES} of {previewData.totalLines} lines · Open full editor
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
