import React, { useRef } from 'react';
import { renderHighlightedLine } from '../../lib/files/codeHighlighter';

interface FileCodeViewerProps {
  editing: boolean;
  draftContent: string;
  lines: string[];
  langId: string;
  wrap: boolean;
  lineChangeMap: Map<number, 'add' | 'mod'>;
  selectedLines: { start: number; end: number } | null;
  findQuery: string;
  matchLines: number[];
  activeMatchIdx: number;
  codeScrollRef: React.RefObject<HTMLDivElement | null>;
  onUpdateDraft: (nextContent: string) => void;
  onLineClick: (lineNo: number, shiftKey: boolean) => void;
}

export const FileCodeViewer: React.FC<FileCodeViewerProps> = ({
  editing,
  draftContent,
  lines,
  langId,
  wrap,
  lineChangeMap,
  selectedLines,
  findQuery,
  matchLines,
  activeMatchIdx,
  codeScrollRef,
  onUpdateDraft,
  onLineClick,
}) => {
  const editGutterRef = useRef<HTMLDivElement>(null);

  if (editing) {
    return (
      <div className="flex-1 flex min-h-0 overflow-hidden font-mono text-[12.5px] leading-[1.65]">
        <div
          ref={editGutterRef}
          aria-hidden="true"
          className="w-12 shrink-0 py-3 pr-2.5 text-right text-[11px] text-[var(--text-muted)] select-none tabular-nums border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 overflow-hidden"
        >
          {lines.map((_, idx) => (
            <div key={idx} className="leading-[1.65]">
              {idx + 1}
            </div>
          ))}
        </div>
        <textarea
          value={draftContent}
          onChange={(e) => onUpdateDraft(e.target.value)}
          onScroll={(e) => {
            if (editGutterRef.current) {
              editGutterRef.current.scrollTop = e.currentTarget.scrollTop;
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Tab') {
              e.preventDefault();
              const el = e.currentTarget;
              const start = el.selectionStart;
              const end = el.selectionEnd;
              const next = draftContent.slice(0, start) + '  ' + draftContent.slice(end);
              onUpdateDraft(next);
              requestAnimationFrame(() => {
                el.selectionStart = el.selectionEnd = start + 2;
              });
            }
          }}
          spellCheck={langId === 'markdown'}
          className="flex-1 h-full resize-none py-3 px-4 bg-transparent text-[var(--text-primary)] outline-none leading-[1.65] whitespace-pre overflow-auto"
        />
      </div>
    );
  }

  return (
    <div
      ref={codeScrollRef}
      className="flex-1 min-h-0 overflow-auto py-2.5 font-mono text-[12.5px] leading-[1.65]"
    >
      <div className={wrap ? 'w-full' : 'min-w-max w-full'}>
        {lines.map((line, idx) => {
          const lineNo = idx + 1;
          const changeKind = lineChangeMap.get(lineNo);
          const isSelected =
            selectedLines !== null &&
            lineNo >= selectedLines.start &&
            lineNo <= selectedLines.end;
          const isMatch =
            matchLines.length > 0 && matchLines[activeMatchIdx % matchLines.length] === lineNo;
          const isAnyMatch = findQuery.trim().length > 0 && matchLines.includes(lineNo);

          return (
            <div
              key={idx}
              data-line={lineNo}
              className={`flex items-stretch transition-colors ${
                isMatch
                  ? 'bg-amber-500/20'
                  : isSelected
                  ? 'bg-[var(--accent-soft)]'
                  : isAnyMatch
                  ? 'bg-amber-500/10'
                  : 'hover:bg-[var(--editor-line-highlight)]'
              }`}
            >
              <button
                type="button"
                onClick={(e) => onLineClick(lineNo, e.shiftKey)}
                className="relative w-12 shrink-0 pr-3 pl-2 text-right text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] select-none tabular-nums border-r border-[var(--border-subtle)]/60 cursor-pointer"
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
              <span
                className={`flex-1 pl-4 pr-5 text-[var(--text-primary)] ${
                  wrap ? 'whitespace-pre-wrap break-all' : 'whitespace-pre'
                }`}
              >
                {renderHighlightedLine(line, langId)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
