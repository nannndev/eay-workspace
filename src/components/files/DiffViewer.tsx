import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Columns2,
  Copy,
  Rows2,
  UnfoldVertical,
  WrapText,
} from 'lucide-react';
import {
  DiffLine,
  InlineSegment,
  buildCollapsedBlocks,
  buildSplitRows,
  computeLineDiff,
  formatUnifiedDiff,
  getDiffStats,
  parseUnifiedDiff,
} from '../../lib/files/diffEngine';
import { detectLanguage, renderHighlightedLine } from '../../lib/files/codeHighlighter';

interface DiffViewerProps {
  filePath: string;
  language?: string;
  before?: string;
  after?: string;
  patch?: string;
  defaultMode?: 'unified' | 'split';
  compact?: boolean;
}

function renderDiffLineContent(line: DiffLine, lang: string): React.ReactNode {
  if (line.segments && line.segments.length > 0 && (line.type === 'add' || line.type === 'del')) {
    const wordBg =
      line.type === 'add' ? 'var(--diff-add-word-bg)' : 'var(--diff-del-word-bg)';
    return line.segments.map((seg: InlineSegment, idx: number) =>
      seg.changed ? (
        <span
          key={idx}
          style={{ backgroundColor: wordBg, borderRadius: '2px' }}
          className="text-[var(--text-primary)]"
        >
          {seg.text}
        </span>
      ) : (
        <React.Fragment key={idx}>{renderHighlightedLine(seg.text, lang)}</React.Fragment>
      )
    );
  }
  return renderHighlightedLine(line.text, lang);
}

export const DiffViewer: React.FC<DiffViewerProps> = ({
  filePath,
  language,
  before,
  after,
  patch,
  defaultMode = 'unified',
  compact = false,
}) => {
  const [mode, setMode] = useState<'unified' | 'split'>(defaultMode);
  const [showFull, setShowFull] = useState(false);
  const [wrap, setWrap] = useState(false);
  const [expandedRanges, setExpandedRanges] = useState<Set<string>>(() => new Set());
  const [copiedPatch, setCopiedPatch] = useState(false);
  const [hunkCursor, setHunkCursor] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  const langId = useMemo(
    () => (language ? detectLanguage(language).id : detectLanguage(filePath).id),
    [filePath, language]
  );

  const diffLines = useMemo<DiffLine[]>(() => {
    if (patch && (before === undefined || after === undefined)) {
      return parseUnifiedDiff(patch);
    }
    if (before !== undefined && after !== undefined) {
      return computeLineDiff(before, after);
    }
    if (patch) {
      return parseUnifiedDiff(patch);
    }
    return [];
  }, [before, after, patch]);

  const stats = useMemo(() => getDiffStats(diffLines), [diffLines]);

  const blocks = useMemo(() => {
    if (showFull) {
      return [
        {
          type: 'lines' as const,
          lines: diffLines,
          startIdx: 0,
          endIdx: Math.max(0, diffLines.length - 1),
          count: diffLines.length,
        },
      ];
    }
    return buildCollapsedBlocks(diffLines, 3, expandedRanges);
  }, [diffLines, showFull, expandedRanges]);

  // Identify hunk start positions for prev/next jump navigation
  const changeAnchors = useMemo(() => {
    const anchors: number[] = [];
    let inChange = false;
    diffLines.forEach((l, idx) => {
      const isChange = l.type === 'add' || l.type === 'del';
      if (isChange && !inChange) {
        anchors.push(idx);
        inChange = true;
      } else if (!isChange) {
        inChange = false;
      }
    });
    return anchors;
  }, [diffLines]);

  const jumpToChange = (delta: number) => {
    if (changeAnchors.length === 0 || !scrollRef.current) return;
    const nextIdx = (hunkCursor + delta + changeAnchors.length) % changeAnchors.length;
    setHunkCursor(nextIdx);
    const target = scrollRef.current.querySelector<HTMLElement>(
      `[data-diff-anchor="${nextIdx}"]`
    );
    target?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };

  const handleCopyPatch = () => {
    const text =
      patch ||
      (before !== undefined && after !== undefined
        ? formatUnifiedDiff(filePath, before, after)
        : '');
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedPatch(true);
    window.setTimeout(() => setCopiedPatch(false), 1600);
  };

  const expandRange = (rangeKey: string) => {
    setExpandedRanges((prev) => {
      const next = new Set(prev);
      next.add(rangeKey);
      return next;
    });
  };

  const canExpandFull = before !== undefined && after !== undefined;

  if (!stats.changed) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[var(--bg-code)]">
        <p className="text-xs font-medium text-[var(--text-primary)] m-0">No line changes</p>
        <p className="mt-1 text-[11px] text-[var(--text-muted)] m-0 max-w-xs">
          This file matches its baseline snapshot with zero additions or deletions.
        </p>
      </div>
    );
  }

  let anchorCounter = 0;
  let prevWasChange = false;

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[var(--bg-code)]">
      {/* Diff Sub-Toolbar */}
      <div
        className={`shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] ${
          compact ? 'px-3 py-1.5' : 'px-4 py-2'
        }`}
      >
        <div className="flex items-center gap-2.5 text-xs font-mono tabular-nums">
          <span style={{ color: 'var(--diff-add-text)' }} className="font-semibold">
            +{stats.added}
          </span>
          <span style={{ color: 'var(--diff-del-text)' }} className="font-semibold">
            -{stats.removed}
          </span>
          <span className="text-[var(--text-muted)]">·</span>
          <span className="text-[11px] text-[var(--text-muted)]">
            {changeAnchors.length} {changeAnchors.length === 1 ? 'change' : 'changes'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Unified / Split Switch */}
          <div className="inline-flex items-center p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setMode('unified')}
              title="Unified diff view"
              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-[calc(var(--radius-sm)-2px)] transition-colors whitespace-nowrap ${
                mode === 'unified'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Rows2 className="w-3 h-3" />
              <span>Unified</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('split')}
              title="Side-by-side split diff view"
              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-[calc(var(--radius-sm)-2px)] transition-colors whitespace-nowrap ${
                mode === 'split'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Columns2 className="w-3 h-3" />
              <span>Split</span>
            </button>
          </div>

          {canExpandFull && (
            <button
              type="button"
              onClick={() => setShowFull((v) => !v)}
              title={showFull ? 'Collapse unchanged lines' : 'Show full file with diff'}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border transition-colors whitespace-nowrap ${
                showFull
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <UnfoldVertical className="w-3 h-3" />
              <span>{showFull ? 'Full' : 'Hunks'}</span>
            </button>
          )}

          {changeAnchors.length > 1 && (
            <div className="inline-flex items-center border border-[var(--border-subtle)] rounded-[var(--radius-sm)] overflow-hidden">
              <button
                type="button"
                onClick={() => jumpToChange(-1)}
                title="Previous change"
                aria-label="Previous change"
                className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => jumpToChange(1)}
                title="Next change"
                aria-label="Next change"
                className="p-1 border-l border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setWrap((v) => !v)}
            title="Toggle word wrap"
            aria-label="Toggle word wrap"
            className={`p-1 rounded-[var(--radius-sm)] border transition-colors ${
              wrap
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <WrapText className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handleCopyPatch}
            title="Copy unified diff patch"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap"
          >
            {copiedPatch ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            <span>{copiedPatch ? 'Copied' : 'Patch'}</span>
          </button>
        </div>
      </div>

      {/* Diff Body */}
      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-auto font-mono text-[12px] leading-[1.6]"
      >
        {mode === 'unified' ? (
          <div className={wrap ? 'w-full' : 'min-w-max w-full'}>
            {blocks.map((block) => {
              if (block.type === 'collapsed') {
                const rangeKey = `${block.startIdx}-${block.endIdx}`;
                return (
                  <button
                    key={rangeKey}
                    type="button"
                    onClick={() => expandRange(rangeKey)}
                    style={{
                      backgroundColor: 'var(--diff-hunk-bg)',
                      color: 'var(--diff-hunk-text)',
                    }}
                    className="w-full flex items-center gap-2 px-4 py-1 text-[11px] font-mono border-y border-[var(--border-subtle)]/70 hover:opacity-90 transition-opacity text-left"
                  >
                    <UnfoldVertical className="w-3 h-3 shrink-0" />
                    <span>Expand {block.count} unchanged lines</span>
                  </button>
                );
              }

              return (block.lines || []).map((line, li) => {
                if (line.type === 'hunk') {
                  prevWasChange = false;
                  return (
                    <div
                      key={`${block.startIdx}_${li}`}
                      style={{
                        backgroundColor: 'var(--diff-hunk-bg)',
                        color: 'var(--diff-hunk-text)',
                      }}
                      className="px-4 py-1 text-[11px] border-y border-[var(--border-subtle)]/60 select-none"
                    >
                      {line.text}
                    </div>
                  );
                }

                const isChange = line.type === 'add' || line.type === 'del';
                let anchorAttr: number | undefined;
                if (isChange && !prevWasChange) {
                  anchorAttr = anchorCounter++;
                  prevWasChange = true;
                } else if (!isChange) {
                  prevWasChange = false;
                }

                const rowBg =
                  line.type === 'add'
                    ? 'var(--diff-add-bg)'
                    : line.type === 'del'
                    ? 'var(--diff-del-bg)'
                    : undefined;
                const gutterBg =
                  line.type === 'add'
                    ? 'var(--diff-add-gutter)'
                    : line.type === 'del'
                    ? 'var(--diff-del-gutter)'
                    : undefined;
                const signColor =
                  line.type === 'add'
                    ? 'var(--diff-add-text)'
                    : line.type === 'del'
                    ? 'var(--diff-del-text)'
                    : 'var(--text-muted)';

                return (
                  <div
                    key={`${block.startIdx}_${li}`}
                    data-diff-anchor={anchorAttr}
                    style={{ backgroundColor: rowBg }}
                    className="flex items-stretch hover:bg-[var(--editor-line-highlight)]"
                  >
                    <span
                      style={{ backgroundColor: gutterBg }}
                      className="w-11 shrink-0 px-2 text-right text-[11px] text-[var(--text-muted)] select-none tabular-nums border-r border-[var(--border-subtle)]/50"
                    >
                      {line.oldLine ?? ''}
                    </span>
                    <span
                      style={{ backgroundColor: gutterBg }}
                      className="w-11 shrink-0 px-2 text-right text-[11px] text-[var(--text-muted)] select-none tabular-nums border-r border-[var(--border-subtle)]/50"
                    >
                      {line.newLine ?? ''}
                    </span>
                    <span
                      style={{ color: signColor }}
                      className="w-6 shrink-0 text-center font-semibold select-none"
                    >
                      {line.type === 'add' ? '+' : line.type === 'del' ? '-' : ' '}
                    </span>
                    <span
                      className={`flex-1 pr-4 text-[var(--text-primary)] ${
                        wrap ? 'whitespace-pre-wrap break-all' : 'whitespace-pre'
                      }`}
                    >
                      {renderDiffLineContent(line, langId)}
                    </span>
                  </div>
                );
              });
            })}
          </div>
        ) : (
          /* Split Side-by-Side Diff */
          <div className="w-full min-w-[720px]">
            {blocks.map((block) => {
              if (block.type === 'collapsed') {
                const rangeKey = `${block.startIdx}-${block.endIdx}`;
                return (
                  <button
                    key={rangeKey}
                    type="button"
                    onClick={() => expandRange(rangeKey)}
                    style={{
                      backgroundColor: 'var(--diff-hunk-bg)',
                      color: 'var(--diff-hunk-text)',
                    }}
                    className="w-full flex items-center gap-2 px-4 py-1 text-[11px] font-mono border-y border-[var(--border-subtle)]/70 hover:opacity-90 transition-opacity text-left"
                  >
                    <UnfoldVertical className="w-3 h-3 shrink-0" />
                    <span>Expand {block.count} unchanged lines</span>
                  </button>
                );
              }

              const rows = buildSplitRows(block.lines || []);
              return rows.map((row, ri) => {
                if (row.isHunkHeader) {
                  prevWasChange = false;
                  return (
                    <div
                      key={`${block.startIdx}_s_${ri}`}
                      style={{
                        backgroundColor: 'var(--diff-hunk-bg)',
                        color: 'var(--diff-hunk-text)',
                      }}
                      className="px-4 py-1 text-[11px] border-y border-[var(--border-subtle)]/60 select-none"
                    >
                      {row.hunkText}
                    </div>
                  );
                }

                const isChange =
                  row.left?.type === 'del' || row.right?.type === 'add';
                let anchorAttr: number | undefined;
                if (isChange && !prevWasChange) {
                  anchorAttr = anchorCounter++;
                  prevWasChange = true;
                } else if (!isChange) {
                  prevWasChange = false;
                }

                return (
                  <div
                    key={`${block.startIdx}_s_${ri}`}
                    data-diff-anchor={anchorAttr}
                    className="grid grid-cols-2 border-b border-transparent"
                  >
                    {/* Left (Before) */}
                    <div
                      style={{
                        backgroundColor:
                          row.left?.type === 'del'
                            ? 'var(--diff-del-bg)'
                            : !row.left
                            ? 'var(--bg-surface)'
                            : undefined,
                      }}
                      className="flex items-stretch min-w-0 border-r border-[var(--border-subtle)]"
                    >
                      <span
                        style={{
                          backgroundColor:
                            row.left?.type === 'del' ? 'var(--diff-del-gutter)' : undefined,
                        }}
                        className="w-10 shrink-0 px-1.5 text-right text-[11px] text-[var(--text-muted)] select-none tabular-nums border-r border-[var(--border-subtle)]/50"
                      >
                        {row.left?.oldLine ?? ''}
                      </span>
                      <span
                        style={{
                          color:
                            row.left?.type === 'del'
                              ? 'var(--diff-del-text)'
                              : 'var(--text-muted)',
                        }}
                        className="w-5 shrink-0 text-center font-semibold select-none"
                      >
                        {row.left?.type === 'del' ? '-' : ' '}
                      </span>
                      <span
                        className={`flex-1 min-w-0 pr-3 text-[var(--text-primary)] overflow-x-hidden ${
                          wrap ? 'whitespace-pre-wrap break-all' : 'whitespace-pre overflow-x-auto'
                        }`}
                      >
                        {row.left ? renderDiffLineContent(row.left, langId) : '\u00A0'}
                      </span>
                    </div>

                    {/* Right (After) */}
                    <div
                      style={{
                        backgroundColor:
                          row.right?.type === 'add'
                            ? 'var(--diff-add-bg)'
                            : !row.right
                            ? 'var(--bg-surface)'
                            : undefined,
                      }}
                      className="flex items-stretch min-w-0"
                    >
                      <span
                        style={{
                          backgroundColor:
                            row.right?.type === 'add' ? 'var(--diff-add-gutter)' : undefined,
                        }}
                        className="w-10 shrink-0 px-1.5 text-right text-[11px] text-[var(--text-muted)] select-none tabular-nums border-r border-[var(--border-subtle)]/50"
                      >
                        {row.right?.newLine ?? ''}
                      </span>
                      <span
                        style={{
                          color:
                            row.right?.type === 'add'
                              ? 'var(--diff-add-text)'
                              : 'var(--text-muted)',
                        }}
                        className="w-5 shrink-0 text-center font-semibold select-none"
                      >
                        {row.right?.type === 'add' ? '+' : ' '}
                      </span>
                      <span
                        className={`flex-1 min-w-0 pr-3 text-[var(--text-primary)] overflow-x-hidden ${
                          wrap ? 'whitespace-pre-wrap break-all' : 'whitespace-pre overflow-x-auto'
                        }`}
                      >
                        {row.right ? renderDiffLineContent(row.right, langId) : '\u00A0'}
                      </span>
                    </div>
                  </div>
                );
              });
            })}
          </div>
        )}
      </div>
    </div>
  );
};
