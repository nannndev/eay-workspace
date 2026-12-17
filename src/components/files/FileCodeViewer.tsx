import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { renderSyntaxTokens, tokenizeCodeLines } from '../../lib/files/codeHighlighter';

/** Above this size, skip live syntax highlight and gate editing (full re-tokenize freezes the UI). */
export const LARGE_FILE_EDIT_CHARS = 400_000;

export interface EditorCursorPosition {
  line: number;
  col: number;
}

interface FileCodeViewerProps {
  draftContent: string;
  lines: string[];
  langId: string;
  wrap: boolean;
  lineChangeMap: Map<number, 'add' | 'mod'>;
  selectedLines?: { start: number; end: number } | null;
  findQuery?: string;
  matchLines?: number[];
  activeMatchIdx?: number;
  codeScrollRef?: React.RefObject<HTMLDivElement | null>;
  readOnly?: boolean;
  ariaLabel?: string;
  onUpdateDraft: (nextContent: string) => void;
  onLineClick?: (lineNo: number, shiftKey: boolean) => void;
  onCursorChange?: (pos: EditorCursorPosition) => void;
}

function getCursorPosition(text: string, offset: number): EditorCursorPosition {
  const safeOffset = Math.max(0, Math.min(offset, text.length));
  const before = text.slice(0, safeOffset);
  const lastNewline = before.lastIndexOf('\n');
  let line = 1;
  for (let i = 0; i < before.length; i++) {
    if (before.charCodeAt(i) === 10) line++;
  }
  const col = lastNewline === -1 ? safeOffset + 1 : safeOffset - lastNewline;
  return { line, col };
}

export const FileCodeViewer: React.FC<FileCodeViewerProps> = ({
  draftContent,
  lines,
  langId,
  wrap,
  lineChangeMap,
  selectedLines = null,
  findQuery = '',
  matchLines = [],
  activeMatchIdx = 0,
  codeScrollRef,
  readOnly = false,
  ariaLabel = 'Code editor',
  onUpdateDraft,
  onLineClick,
  onCursorChange,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const pendingSelectionRef = useRef<{ start: number; end: number } | null>(null);
  const [focused, setFocused] = useState(false);
  const [cursorLine, setCursorLine] = useState<number>(1);
  const [forceLargeEdit, setForceLargeEdit] = useState(false);

  const normalizedContent = useMemo(
    () => draftContent.replace(/\r\n/g, '\n'),
    [draftContent]
  );
  const isLargeFile = normalizedContent.length > LARGE_FILE_EDIT_CHARS;
  // Many lines are windowed so the textarea stays editable without mounting every row.
  // shortcut: a huge file that is only a handful of very long lines still uses the edit gate.
  const windowed = lines.length > 300;
  const editLocked = isLargeFile && !windowed && !readOnly && !forceLargeEdit;
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportH, setViewportH] = useState(0);
  const startLine = windowed ? Math.max(0, Math.floor(scrollTop / 21) - 40) : 0;
  const endLine = windowed
    ? Math.min(lines.length, startLine + Math.ceil((viewportH || 21 * 48) / 21) + 80)
    : lines.length;

  useLayoutEffect(() => {
    const pending = pendingSelectionRef.current;
    const el = textareaRef.current;
    if (pending && el) {
      el.selectionStart = pending.start;
      el.selectionEnd = pending.end;
      pendingSelectionRef.current = null;
    }
  }, [normalizedContent]);

  const tokenizedLines = useMemo(
    () => (editLocked ? [] : tokenizeCodeLines(lines.slice(startLine, endLine), langId)),
    [lines, langId, startLine, endLine, editLocked]
  );

  const matchLineSet = useMemo(() => new Set(matchLines), [matchLines]);
  const activeMatchLine =
    matchLines.length > 0 ? matchLines[activeMatchIdx % matchLines.length] : -1;
  const trimmedQuery = findQuery.trim();

  const syncCursor = (el: HTMLTextAreaElement, textOverride?: string) => {
    const source = textOverride ?? el.value;
    const pos = getCursorPosition(source, el.selectionStart ?? 0);
    setCursorLine(pos.line);
    onCursorChange?.(pos);
  };

  const applyEdit = (
    _el: HTMLTextAreaElement,
    nextText: string,
    nextStart: number,
    nextEnd: number = nextStart
  ) => {
    pendingSelectionRef.current = { start: nextStart, end: nextEnd };
    onUpdateDraft(nextText);
    const pos = getCursorPosition(nextText, nextStart);
    setCursorLine(pos.line);
    onCursorChange?.(pos);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (readOnly) return;
    const el = e.currentTarget;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const value = normalizedContent;

    if (e.key === 'Tab') {
      e.preventDefault();

      if (e.shiftKey) {
        // Outdent current line or all lines touched by selection
        const lineStart = value.lastIndexOf('\n', start - 1) + 1;
        const lineEndIdx = value.indexOf('\n', end);
        const blockEnd = lineEndIdx === -1 ? value.length : lineEndIdx;
        const block = value.slice(lineStart, blockEnd);
        const blockLines = block.split('\n');

        let removedFromFirst = 0;
        let totalRemoved = 0;
        const outdented = blockLines
          .map((line, i) => {
            if (line.startsWith('  ')) {
              if (i === 0) removedFromFirst = 2;
              totalRemoved += 2;
              return line.slice(2);
            }
            if (line.startsWith('\t') || line.startsWith(' ')) {
              if (i === 0) removedFromFirst = 1;
              totalRemoved += 1;
              return line.slice(1);
            }
            return line;
          })
          .join('\n');

        if (totalRemoved === 0) return;
        const next = value.slice(0, lineStart) + outdented + value.slice(blockEnd);
        const nextStart = Math.max(lineStart, start - removedFromFirst);
        const nextEnd = Math.max(nextStart, end - totalRemoved);
        applyEdit(el, next, nextStart, nextEnd);
        return;
      }

      if (start !== end && value.slice(start, end).includes('\n')) {
        // Indent every selected line
        const lineStart = value.lastIndexOf('\n', start - 1) + 1;
        const block = value.slice(lineStart, end);
        const blockLines = block.split('\n');
        const indented = blockLines.map((l) => `  ${l}`).join('\n');
        const next = value.slice(0, lineStart) + indented + value.slice(end);
        const nextStart = start + 2;
        const nextEnd = end + blockLines.length * 2;
        applyEdit(el, next, nextStart, nextEnd);
        return;
      }

      const next = value.slice(0, start) + '  ' + value.slice(end);
      applyEdit(el, next, start + 2);
      return;
    }

    if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const lineBeforeCursor = value.slice(lineStart, start);
      const indentMatch = lineBeforeCursor.match(/^[ \t]*/);
      let indent = indentMatch ? indentMatch[0] : '';
      const trimmedBefore = lineBeforeCursor.trimEnd();
      if (
        trimmedBefore.endsWith('{') ||
        trimmedBefore.endsWith('[') ||
        trimmedBefore.endsWith('(') ||
        trimmedBefore.endsWith(':')
      ) {
        indent += '  ';
      }
      const insertion = `\n${indent}`;
      const next = value.slice(0, start) + insertion + value.slice(end);
      applyEdit(el, next, start + insertion.length);
    }
  };

  return (
    <div
      ref={(node) => {
        scrollRef.current = node;
        if (codeScrollRef) {
          (codeScrollRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
        }
      }}
      onScroll={(e) => {
        const el = e.currentTarget;
        setScrollTop(el.scrollTop);
        if (el.clientHeight !== viewportH) setViewportH(el.clientHeight);
      }}
      className="flex-1 min-h-0 overflow-auto font-mono text-[12.5px] leading-[21px] bg-[var(--bg-code)]"
    >
      <div
        className={`relative my-2.5 min-h-[calc(100%-1.25rem)] ${
          wrap ? 'w-full' : 'min-w-max w-full'
        }`}
      >
        {/* Live Syntax-Highlighted Layer + Interactive Gutter */}
        <div aria-hidden="true" className="w-full">
          {windowed && startLine > 0 && <div style={{ height: startLine * 21 }} />}
          {lines.slice(startLine, endLine).map((line, sliceIdx) => {
            const idx = startLine + sliceIdx;
            const lineNo = idx + 1;
            const changeKind = lineChangeMap.get(lineNo);
            const isSelected =
              selectedLines !== null &&
              lineNo >= selectedLines.start &&
              lineNo <= selectedLines.end;
            const isActiveMatch = activeMatchLine === lineNo;
            const isAnyMatch = trimmedQuery.length > 0 && matchLineSet.has(lineNo);
            const isCursorLine = focused && cursorLine === lineNo;

            return (
              <div
                key={idx}
                data-line={lineNo}
                className={`flex items-stretch ${
                  isActiveMatch
                    ? 'bg-amber-500/20'
                    : isSelected
                    ? 'bg-[var(--accent-soft)]'
                    : isAnyMatch
                    ? 'bg-amber-500/10'
                    : isCursorLine
                    ? 'bg-[var(--editor-line-highlight)]'
                    : ''
                }`}
              >
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    onLineClick?.(lineNo, e.shiftKey);
                  }}
                  className={`sticky left-0 z-20 relative w-12 shrink-0 pr-3 pl-2 text-right text-[11px] leading-[21px] select-none tabular-nums border-r border-[var(--border-subtle)]/60 bg-[var(--bg-code)] transition-colors ${
                    onLineClick ? 'cursor-pointer hover:text-[var(--text-primary)]' : 'cursor-default'
                  } ${
                    isCursorLine || isSelected
                      ? 'text-[var(--text-primary)] font-medium'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {changeKind && (
                    <span
                      aria-hidden="true"
                      style={{
                        backgroundColor:
                          changeKind === 'add' ? 'var(--diff-add-text)' : '#f59e0b',
                      }}
                      className="absolute right-0 top-0 bottom-0 w-[2px]"
                    />
                  )}
                  {lineNo}
                </button>
                <div
                  className={`flex-1 min-w-0 pl-4 pr-5 text-[var(--text-primary)] leading-[21px] pointer-events-none select-none ${
                    wrap ? 'whitespace-pre-wrap break-all' : 'whitespace-pre'
                  }`}
                  style={{ tabSize: 2, fontVariantLigatures: 'none' }}
                >
                  {line
                    ? editLocked
                      ? line
                      : renderSyntaxTokens(
                          tokenizedLines[sliceIdx] ?? [],
                          trimmedQuery,
                          false,
                          isActiveMatch
                        )
                    : '\u00A0'}
                </div>
              </div>
            );
          })}
          {windowed && endLine < lines.length && (
            <div style={{ height: (lines.length - endLine) * 21 }} />
          )}
        </div>

        {/* Directly-Editable Transparent Textarea Overlay */}
        <textarea
          ref={textareaRef}
          aria-label={ariaLabel}
          value={normalizedContent}
          readOnly={readOnly || editLocked}
          wrap={wrap ? 'soft' : 'off'}
          spellCheck={langId === 'markdown'}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          onFocus={(e) => {
            setFocused(true);
            syncCursor(e.currentTarget);
          }}
          onBlur={() => setFocused(false)}
          onChange={(e) => {
            onUpdateDraft(e.target.value);
            syncCursor(e.currentTarget, e.target.value);
          }}
          onSelect={(e) => syncCursor(e.currentTarget)}
          onClick={(e) => syncCursor(e.currentTarget)}
          onKeyUp={(e) => syncCursor(e.currentTarget)}
          onKeyDown={handleKeyDown}
          className={`absolute top-0 left-12 w-[calc(100%-3rem)] h-full z-10 m-0 border-0 py-0 pl-4 pr-5 resize-none overflow-hidden bg-transparent text-transparent caret-[var(--text-primary)] selection:bg-[var(--accent-soft)] outline-none font-mono text-[12.5px] leading-[21px] ${
            wrap ? 'whitespace-pre-wrap break-all' : 'whitespace-pre'
          }`}
          style={{ tabSize: 2, fontVariantLigatures: 'none' }}
        />

        {editLocked && (
          <div className="absolute inset-x-12 top-3 z-20 flex justify-center pointer-events-none">
            <div className="pointer-events-auto max-w-md px-3 py-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-lg flex items-start gap-2 text-[11px] text-[var(--text-secondary)]">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <p className="m-0 leading-relaxed">
                  Large file ({Math.round(normalizedContent.length / 1024)} KB). Preview is plain
                  text; live edit may freeze the UI.
                </p>
                <button
                  type="button"
                  onClick={() => setForceLargeEdit(true)}
                  className="px-2 py-1 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] font-medium cursor-pointer"
                >
                  Edit anyway
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
