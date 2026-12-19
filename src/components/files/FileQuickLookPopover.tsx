import React, { useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { Columns2, FileText, Maximize2, X } from 'lucide-react';
import {
  detectLanguage,
  isCodeLanguage,
  renderSyntaxTokens,
  tokenizeCodeLines,
} from '../../lib/files/codeHighlighter';
import { renderFileIcon } from '../../lib/files/fileIcons';
import { FileQuickLookData } from '../../hooks/files/useProjectWorkspaceFiles';
import { ProjectChangeRecord } from '../../lib/gateway';
import { FileRichPreview } from './FileRichPreview';
import { getGitStatusVisual } from './explorer/gitStatusVisuals';

const QUICK_LOOK_MAX_LINES = 60;
const POPOVER_WIDTH = 420;
const POPOVER_MAX_HEIGHT = 360;

interface FileQuickLookPopoverProps {
  path: string | null;
  anchorRect: { top: number; left: number; right: number; height: number } | null;
  data: FileQuickLookData | null;
  loading: boolean;
  isDirty?: boolean;
  changeRecord?: ProjectChangeRecord;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onOpenFile: (path: string) => void;
  onOpenInSplit?: (path: string) => void;
  onDismiss: () => void;
}

function formatBytes(bytes?: number): string {
  if (bytes === undefined || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Floating Quick-Look preview card rendered via portal beside the hovered file row
 * in ProjectFilesTree. Displays live syntax-highlighted code or compact rich previews
 * without opening a workspace tab.
 */
export const FileQuickLookPopover: React.FC<FileQuickLookPopoverProps> = ({
  path,
  anchorRect,
  data,
  loading,
  isDirty = false,
  changeRecord,
  onMouseEnter,
  onMouseLeave,
  onOpenFile,
  onOpenInSplit,
  onDismiss,
}) => {
  const langInfo = useMemo(() => detectLanguage(path || ''), [path]);
  const isCode = isCodeLanguage(langInfo.id);
  const isRichCompactKind =
    langInfo.previewKind === 'image' ||
    langInfo.previewKind === 'svg' ||
    langInfo.previewKind === 'csv';

  const codePreview = useMemo(() => {
    if (!data || loading || data.error || data.isBinary || isRichCompactKind) {
      return {
        totalLines: 0,
        visibleLines: [] as string[],
        tokenized: [] as ReturnType<typeof tokenizeCodeLines>,
      };
    }
    const allLines = data.content.replace(/\r\n/g, '\n').split('\n');
    const visibleLines = allLines.slice(0, QUICK_LOOK_MAX_LINES);
    const tokenized = isCode ? tokenizeCodeLines(visibleLines, langInfo.id) : [];
    return { totalLines: allLines.length, visibleLines, tokenized };
  }, [data, loading, isRichCompactKind, isCode, langInfo.id]);

  if (typeof document === 'undefined' || !path || !anchorRect) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const effectiveWidth = Math.min(POPOVER_WIDTH, vw - 24);

  let left = 12;
  let top = 12;
  let opensLeft = true;

  const spaceOnLeft = anchorRect.left - 12;
  if (spaceOnLeft >= effectiveWidth) {
    left = anchorRect.left - effectiveWidth - 10;
    opensLeft = true;
  } else if (vw - anchorRect.right - 12 >= effectiveWidth) {
    left = anchorRect.right + 10;
    opensLeft = false;
  } else {
    left = Math.max(12, Math.min(vw - effectiveWidth - 12, anchorRect.left - effectiveWidth - 10));
    opensLeft = true;
  }

  const desiredTop = anchorRect.top - 16;
  top = Math.max(12, Math.min(vh - POPOVER_MAX_HEIGHT - 12, desiredTop));

  const fileName = path.split('/').pop() || path;
  const dirLabel = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
  const statusVisual = changeRecord ? getGitStatusVisual(changeRecord.status) : null;
  const sizeLabel = formatBytes(data?.size);

  return createPortal(
    <motion.div
      key={path}
      role="dialog"
      aria-label={`Quick look preview for ${fileName}`}
      data-quick-look-path={path}
      initial={{ opacity: 0, x: opensLeft ? 6 : -6, scale: 0.985 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
          style={{
            position: 'fixed',
            top,
            left,
            width: effectiveWidth,
            maxHeight: POPOVER_MAX_HEIGHT,
          }}
          className="z-50 flex flex-col rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)]/96 backdrop-blur-md shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="flex items-center gap-2 min-w-0">
              {renderFileIcon(path, 'w-3.5 h-3.5 shrink-0')}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-[11.5px] font-medium text-[var(--text-primary)] truncate">
                    {fileName}
                  </span>
                  {isDirty && (
                    <span
                      title="Unsaved draft edits"
                      className="text-[10px] font-mono text-amber-500 shrink-0"
                    >
                      ●
                    </span>
                  )}
                  {statusVisual && (
                    <span
                      className={`text-[10px] font-mono font-semibold shrink-0 ${statusVisual.badgeClass}`}
                      title={statusVisual.label}
                    >
                      {statusVisual.code}
                    </span>
                  )}
                </div>
                {dirLabel && (
                  <div className="text-[10px] font-mono text-[var(--text-muted)] truncate">
                    {dirLabel}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <span className="text-[10px] font-mono text-[var(--text-muted)] px-1">
                {langInfo.label}
              </span>
              {onOpenInSplit && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenInSplit(path);
                    onDismiss();
                  }}
                  title="Open beside Chat"
                  aria-label={`Open ${fileName} beside Chat`}
                  className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                >
                  <Columns2 className="w-3 h-3" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onOpenFile(path);
                  onDismiss();
                }}
                title="Open in Workspace Tab"
                aria-label={`Open ${fileName} in Workspace Tab`}
                className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <Maximize2 className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={onDismiss}
                title="Dismiss Quick Look (Esc)"
                aria-label="Dismiss Quick Look"
                className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Preview Content Body */}
          <div className="flex-1 min-h-[110px] overflow-auto bg-[var(--bg-code)] font-mono text-[11px] leading-[1.6]">
            {loading ? (
              <div className="p-3.5 space-y-2" aria-busy="true">
                <div className="h-3 w-3/4 rounded bg-[var(--bg-hover)] animate-pulse" />
                <div className="h-3 w-5/6 rounded bg-[var(--bg-hover)] animate-pulse" />
                <div className="h-3 w-2/3 rounded bg-[var(--bg-hover)] animate-pulse" />
                <div className="h-3 w-4/5 rounded bg-[var(--bg-hover)] animate-pulse" />
              </div>
            ) : !data ? (
              <div className="px-3.5 py-5 text-center text-[11px] text-[var(--text-muted)] font-sans">
                Preview unavailable for this file.
              </div>
            ) : data.error && !data.dataUrl ? (
              <div className="px-3.5 py-4 text-[11px] text-red-400 font-sans">
                {data.error}
              </div>
            ) : isRichCompactKind ? (
              <div className="h-56">
                <FileRichPreview
                  path={path}
                  content={data.content}
                  dataUrl={data.dataUrl}
                  mimeType={data.mimeType}
                  previewKind={langInfo.previewKind}
                  size={data.size}
                  error={data.error}
                  compact
                />
              </div>
            ) : langInfo.previewKind === 'pdf' || data.isBinary ? (
              <div className="px-4 py-6 flex flex-col items-center justify-center gap-2 text-center font-sans">
                <FileText className="w-5 h-5 text-[var(--text-muted)]" />
                <div className="text-xs font-medium text-[var(--text-primary)]">
                  {langInfo.previewKind === 'pdf' ? 'PDF Document' : 'Binary Asset'}
                </div>
                <div className="text-[11px] font-mono text-[var(--text-muted)]">
                  {[data.mimeType, sizeLabel].filter(Boolean).join(' · ') || 'Ready to open'}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onOpenFile(path);
                    onDismiss();
                  }}
                  className="mt-1 px-2.5 py-1 rounded-[var(--radius-sm)] text-[11px] font-medium border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
                >
                  Open in Workspace Tab
                </button>
              </div>
            ) : data.content.length === 0 ? (
              <div className="px-3.5 py-6 text-center text-[11px] text-[var(--text-muted)] font-sans italic">
                Empty file
              </div>
            ) : (
              <div className="min-w-max py-2">
                {codePreview.visibleLines.map((line, idx) => (
                  <div
                    key={idx}
                    className="flex items-start px-1.5 hover:bg-[var(--editor-line-highlight)]"
                  >
                    <span className="w-8 shrink-0 pr-2.5 text-right text-[10px] text-[var(--text-muted)] select-none tabular-nums">
                      {idx + 1}
                    </span>
                    <code className="whitespace-pre pr-4 text-[var(--text-primary)]">
                      {isCode
                        ? renderSyntaxTokens(codePreview.tokenized[idx] ?? [])
                        : line || '\u00A0'}
                    </code>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Quiet Footer */}
          <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-1.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[10px] font-mono text-[var(--text-muted)] tabular-nums">
            <span className="truncate">
              {loading
                ? 'Loading quick look…'
                : codePreview.totalLines > QUICK_LOOK_MAX_LINES
                ? `First ${QUICK_LOOK_MAX_LINES} of ${codePreview.totalLines} lines${data?.truncated ? '+' : ''}`
                : codePreview.totalLines > 0
                ? `${codePreview.totalLines} ${codePreview.totalLines === 1 ? 'line' : 'lines'}${sizeLabel ? ` · ${sizeLabel}` : ''}`
                : sizeLabel || 'Quick Look'}
            </span>
            <span className="shrink-0">Click file to open · Esc</span>
          </div>
    </motion.div>,
    document.body
  );
};
