import React from 'react';
import {
  Bookmark,
  Check,
  ChevronDown,
  Code2,
  Columns2,
  Copy,
  Download,
  Eye,
  FileDiff,
  History,
  Printer,
  RotateCcw,
  SendHorizontal,
  Trash2,
  WrapText,
} from 'lucide-react';
import { CanvasArtifact, CanvasArtifactKind } from '../../../types/gateway';
import { detectLanguage } from '../../../lib/files/codeHighlighter';
import { DiffStats } from '../../../lib/files/diffEngine';
import { renderFileIcon } from '../../../lib/files/fileIcons';
import {
  ArtifactVersionSnapshot,
  CanvasViewMode,
  formatShortTime,
  previewKindToCanvasKind,
} from '../../../lib/workspace/canvasPanelUtils';
import { CustomSelect } from '../../ui/CustomSelect';

interface CanvasPanelFileToolbarProps {
  active: CanvasArtifact;
  onUpdateArtifact: (id: string, patch: Partial<CanvasArtifact>) => void;
  isBinaryArtifact: boolean;
  historyMenuRef: React.RefObject<HTMLDivElement | null>;
  historyOpen: boolean;
  setHistoryOpen: React.Dispatch<React.SetStateAction<boolean>>;
  currentVersionNumber: number;
  handleSaveManualSnapshot: () => void;
  activeVersions: ArtifactVersionSnapshot[];
  setCompareVersionIdx: React.Dispatch<React.SetStateAction<number>>;
  setViewMode: React.Dispatch<React.SetStateAction<CanvasViewMode>>;
  handleRestoreVersion: (snap: ArtifactVersionSnapshot) => void;
  canLivePreview: boolean;
  canSplitView: boolean;
  viewMode: CanvasViewMode;
  hasChanges: boolean;
  diffStats: DiffStats | null;
  localEditFlagRef: React.MutableRefObject<boolean>;
  baselineContent: string;
  compareVersionIdx: number;
  wrap: boolean;
  setWrap: React.Dispatch<React.SetStateAction<boolean>>;
  onSendArtifactToPrompt: (artifact: CanvasArtifact) => void;
  handleCopy: () => void;
  copied: boolean;
  handleExportPdf: () => void;
  handleDownload: () => void;
  onDeleteArtifact: (id: string) => void;
}

/** Canvas file toolbar: filename, type, version history, view switcher and file actions. */
export const CanvasPanelFileToolbar: React.FC<CanvasPanelFileToolbarProps> = ({
  active,
  onUpdateArtifact,
  isBinaryArtifact,
  historyMenuRef,
  historyOpen,
  setHistoryOpen,
  currentVersionNumber,
  handleSaveManualSnapshot,
  activeVersions,
  setCompareVersionIdx,
  setViewMode,
  handleRestoreVersion,
  canLivePreview,
  canSplitView,
  viewMode,
  hasChanges,
  diffStats,
  localEditFlagRef,
  baselineContent,
  compareVersionIdx,
  wrap,
  setWrap,
  onSendArtifactToPrompt,
  handleCopy,
  copied,
  handleExportPdf,
  handleDownload,
  onDeleteArtifact,
}) => (
  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
    <div className="flex items-center gap-1.5 min-w-0">
      {renderFileIcon(active.title, 'w-4 h-4 shrink-0')}
      <input
        type="text"
        value={active.title}
        onChange={(e) => {
          const nextTitle = e.target.value;
          const detected = detectLanguage(nextTitle);
          const patch: Partial<CanvasArtifact> = { title: nextTitle };
          if (detected.previewKind !== 'none') {
            patch.kind = previewKindToCanvasKind(detected.previewKind);
          }
          if (detected.id !== 'text') {
            patch.language = detected.id;
          }
          onUpdateArtifact(active.id, patch);
        }}
        aria-label="Artifact filename"
        className="w-32 sm:w-36 px-2 py-1 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
      />
      <CustomSelect
        size="sm"
        value={active.kind}
        onChange={(val) => {
          const kind = val as CanvasArtifactKind;
          onUpdateArtifact(active.id, {
            kind,
            language:
              kind === 'html' || kind === 'svg'
                ? 'html'
                : kind === 'markdown'
                  ? 'markdown'
                  : kind === 'json'
                    ? 'json'
                    : active.language,
          });
        }}
        ariaLabel="Artifact type"
        options={[
          { value: 'code', label: 'Code' },
          { value: 'html', label: 'HTML' },
          { value: 'markdown', label: 'Markdown' },
          { value: 'svg', label: 'SVG' },
          { value: 'csv', label: 'CSV' },
          { value: 'json', label: 'JSON' },
          { value: 'image', label: 'Image' },
          { value: 'pdf', label: 'PDF' },
        ]}
      />

      {/* Version History switcher */}
      {!isBinaryArtifact && (
        <div ref={historyMenuRef} className="relative">
          <button
            type="button"
            onClick={() => setHistoryOpen((v) => !v)}
            title="Version history & snapshots"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono tabular-nums rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <History className="w-3 h-3" />
            <span>v{currentVersionNumber}</span>
            <ChevronDown className="w-3 h-3 opacity-60" />
          </button>
          {historyOpen && (
            <div className="absolute left-0 top-full mt-1 w-64 rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl z-40 overflow-hidden">
              <div className="px-3 py-2 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[var(--text-primary)]">
                  Version History
                </span>
                <button
                  type="button"
                  onClick={handleSaveManualSnapshot}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] text-[10.5px] font-medium bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg,#fff)] transition-colors cursor-pointer"
                >
                  <Bookmark className="w-2.5 h-2.5" />
                  <span>Save v{currentVersionNumber + 1}</span>
                </button>
              </div>
              <div className="max-h-56 overflow-y-auto divide-y divide-[var(--border-subtle)]/60">
                {[...activeVersions].reverse().map((snap, revIdx) => {
                  const realIdx = activeVersions.length - 1 - revIdx;
                  const isCurrentContent = snap.content === active.content;
                  const lineCount = snap.content.split('\n').length;
                  return (
                    <div
                      key={`${snap.version}-${snap.savedAt}`}
                      className="px-3 py-2 flex items-center justify-between gap-2 text-[11px] hover:bg-[var(--bg-hover)]/40"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-mono text-[var(--text-primary)]">
                          <span className="font-semibold">v{snap.version}</span>
                          <span className="text-[var(--text-muted)] font-sans">
                            {snap.label}
                          </span>
                          {isCurrentContent && (
                            <span className="text-[10px] text-emerald-400">· active</span>
                          )}
                        </div>
                        <div className="text-[10px] font-mono text-[var(--text-muted)] tabular-nums">
                          {formatShortTime(snap.savedAt)} · {lineCount}L
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {!isCurrentContent && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setCompareVersionIdx(realIdx);
                                setViewMode('diff');
                                setHistoryOpen(false);
                              }}
                              className="px-1.5 py-0.5 rounded text-[10.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                            >
                              Diff
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRestoreVersion(snap)}
                              className="px-1.5 py-0.5 rounded text-[10.5px] text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
                            >
                              Restore
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>

    <div className="flex items-center gap-1 shrink-0 flex-wrap">
      {/* View Switcher: Preview | Split | Code | Diff */}
      <div className="flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
        {canLivePreview && (
          <button
            type="button"
            onClick={() => setViewMode('preview')}
            className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[var(--radius-sm)] transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === 'preview'
                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Eye className="w-3 h-3" />
            <span>Preview</span>
          </button>
        )}
        {canSplitView && (
          <button
            type="button"
            onClick={() => setViewMode('split')}
            title="Side-by-side Code + Live Preview"
            className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[var(--radius-sm)] transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === 'split'
                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Columns2 className="w-3 h-3" />
            <span>Split</span>
          </button>
        )}
        {!isBinaryArtifact && (
          <button
            type="button"
            onClick={() => setViewMode('code')}
            className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[var(--radius-sm)] transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === 'code'
                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Code2 className="w-3 h-3" />
            <span>Code</span>
          </button>
        )}
        {hasChanges && !isBinaryArtifact && (
          <button
            type="button"
            onClick={() => setViewMode('diff')}
            className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[var(--radius-sm)] transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === 'diff'
                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <FileDiff className="w-3 h-3" />
            <span className="font-mono text-[10px] tabular-nums">
              <span style={{ color: 'var(--diff-add-text)' }}>+{diffStats?.added}</span>{' '}
              <span style={{ color: 'var(--diff-del-text)' }}>-{diffStats?.removed}</span>
            </span>
          </button>
        )}
      </div>

      {hasChanges && !isBinaryArtifact && (
        <button
          type="button"
          onClick={() => {
            localEditFlagRef.current = true;
            onUpdateArtifact(active.id, { content: baselineContent });
          }}
          title={`Revert to v${activeVersions[compareVersionIdx]?.version || 1}`}
          className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-amber-400 hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      )}

      {(viewMode === 'code' || viewMode === 'split') && !isBinaryArtifact && (
        <button
          type="button"
          onClick={() => setWrap((v) => !v)}
          title="Toggle word wrap"
          className={`p-1.5 rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
            wrap
              ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          <WrapText className="w-3.5 h-3.5" />
        </button>
      )}

      <button
        type="button"
        onClick={() => onSendArtifactToPrompt(active)}
        title="Attach this canvas file to your next message"
        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap cursor-pointer"
      >
        <SendHorizontal className="w-3 h-3" />
        <span>Ask AI</span>
      </button>

      {!isBinaryArtifact && (
        <button
          type="button"
          onClick={handleCopy}
          title="Copy content"
          className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
        >
          {copied ? (
            <Check className="w-3.5 h-3.5 text-emerald-400" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
        </button>
      )}
      {!isBinaryArtifact && (
        <button
          type="button"
          onClick={handleExportPdf}
          title="Export / Print as PDF"
          className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5" />
        </button>
      )}
      <button
        type="button"
        onClick={handleDownload}
        title="Download file"
        className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => onDeleteArtifact(active.id)}
        title="Delete file"
        className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-red-400 hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  </div>
);
