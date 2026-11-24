import React from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Columns2,
  Copy,
  Eye,
  FileDiff,
  Loader2,
  Maximize2,
  PanelLeft,
  Pencil,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  SendHorizontal,
  Sparkles,
  WrapText,
  X,
} from 'lucide-react';
import { FileViewMode } from '../../hooks/files/useProjectWorkspaceFiles';
import { renderFileIcon } from '../../lib/files/fileIcons';

export interface SaveNotice {
  kind: 'ok' | 'warn' | 'err';
  text: string;
}

interface FileEditorToolbarProps {
  filePath: string;
  fileName: string;
  langLabel: string;
  isSplitPane?: boolean;
  changesCount: number;
  showChangesRail: boolean;
  onToggleChangesRail: () => void;
  viewMode: FileViewMode;
  onSelectViewMode: (mode: FileViewMode) => void;
  canPreview: boolean;
  isBinary: boolean;
  hasAnyDiff: boolean;
  diffStats: { added: number; removed: number } | null;
  editing: boolean;
  onToggleEditing: () => void;
  isDirty: boolean;
  onRevertDraft: () => void;
  canSave: boolean;
  saving: boolean;
  onSave: () => void;
  findOpen: boolean;
  onToggleFind: () => void;
  wrap: boolean;
  onToggleWrap: () => void;
  loading: boolean;
  onReload: () => void;
  copied: boolean;
  hasSelection: boolean;
  onCopy: () => void;
  canSplitWithChat?: boolean;
  onSplitWithChat?: () => void;
  onExpandFromSplit?: () => void;
  onCloseSplit?: () => void;
  canOpenInCanvas: boolean;
  onOpenInCanvas: () => void;
  canAskAi: boolean;
  onAskAi: () => void;
  saveNotice: SaveNotice | null;
  onDismissSaveNotice: () => void;
  findInputRef: React.RefObject<HTMLInputElement | null>;
  findQuery: string;
  onChangeFindQuery: (q: string) => void;
  matchLinesCount: number;
  activeMatchIdx: number;
  onStepMatch: (delta: number) => void;
  onCloseFind: () => void;
}

export const FileEditorToolbar: React.FC<FileEditorToolbarProps> = ({
  filePath,
  fileName,
  langLabel,
  isSplitPane = false,
  changesCount,
  showChangesRail,
  onToggleChangesRail,
  viewMode,
  onSelectViewMode,
  canPreview,
  isBinary,
  hasAnyDiff,
  diffStats,
  editing,
  onToggleEditing,
  isDirty,
  onRevertDraft,
  canSave,
  saving,
  onSave,
  findOpen,
  onToggleFind,
  wrap,
  onToggleWrap,
  loading,
  onReload,
  copied,
  hasSelection,
  onCopy,
  canSplitWithChat = false,
  onSplitWithChat,
  onExpandFromSplit,
  onCloseSplit,
  canOpenInCanvas,
  onOpenInCanvas,
  canAskAi,
  onAskAi,
  saveNotice,
  onDismissSaveNotice,
  findInputRef,
  findQuery,
  onChangeFindQuery,
  matchLinesCount,
  activeMatchIdx,
  onStepMatch,
  onCloseFind,
}) => (
  <>
    {/* File Action Sub-Toolbar */}
    <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <div className="flex items-center gap-2 min-w-0">
        {!isSplitPane && changesCount > 0 && (
          <button
            type="button"
            onClick={onToggleChangesRail}
            title="Toggle changed files rail"
            className={`h-7 px-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] inline-flex items-center gap-1.5 text-[11px] transition-colors shrink-0 ${
              showChangesRail
                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <PanelLeft className="w-3.5 h-3.5" />
            <span className="font-mono tabular-nums">{changesCount}</span>
          </button>
        )}

        {isSplitPane ? (
          <div
            className="flex items-center gap-1.5 min-w-0 text-[11.5px] text-[var(--text-secondary)]"
            title={filePath}
          >
            {renderFileIcon(filePath, 'w-3.5 h-3.5 shrink-0')}
            <span className="font-medium text-[var(--text-primary)] truncate max-w-[170px]">
              {fileName}
            </span>
            {isDirty && (
              <span title="Unsaved changes" className="text-[10px] text-amber-500 shrink-0">
                ●
              </span>
            )}
            <span className="text-[10.5px] font-mono text-[var(--text-muted)] shrink-0">
              {langLabel}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 min-w-0 text-[11px] font-mono text-[var(--text-muted)]">
            <span className="shrink-0">{langLabel}</span>
            {isDirty && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-500 shrink-0">Unsaved</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Right: Mode Switcher + File Actions */}
      <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
        <div className="inline-flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
          {canPreview && (
            <button
              type="button"
              onClick={() => onSelectViewMode('preview')}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[calc(var(--radius-sm)-2px)] transition-colors whitespace-nowrap ${
                viewMode === 'preview'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Eye className="w-3 h-3" />
              <span>Preview</span>
            </button>
          )}
          {!isBinary && (
            <button
              type="button"
              onClick={() => onSelectViewMode('code')}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[calc(var(--radius-sm)-2px)] transition-colors whitespace-nowrap ${
                viewMode === 'code'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Code2 className="w-3 h-3" />
              <span>Code</span>
            </button>
          )}
          {!isBinary && hasAnyDiff && (
            <button
              type="button"
              onClick={() => onSelectViewMode('diff')}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[calc(var(--radius-sm)-2px)] transition-colors whitespace-nowrap ${
                viewMode === 'diff'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <FileDiff className="w-3 h-3" />
              <span>Changes</span>
              {diffStats && (
                <span className="font-mono text-[10px] tabular-nums ml-0.5">
                  <span style={{ color: 'var(--diff-add-text)' }}>+{diffStats.added}</span>{' '}
                  <span style={{ color: 'var(--diff-del-text)' }}>-{diffStats.removed}</span>
                </span>
              )}
            </button>
          )}
        </div>

        {/* Code-specific edit/search/wrap controls */}
        {viewMode === 'code' && !isBinary && (
          <>
            <button
              type="button"
              onClick={onToggleEditing}
              className={`h-7 px-2 rounded-[var(--radius-sm)] border text-[11px] inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                editing
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                  : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <Pencil className="w-3 h-3" />
              <span>{editing ? 'Done' : 'Edit'}</span>
            </button>

            {isDirty && (
              <>
                <button
                  type="button"
                  onClick={onRevertDraft}
                  title="Revert unsaved edits"
                  className="h-7 w-7 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-amber-500 hover:bg-[var(--bg-hover)] inline-flex items-center justify-center"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                {canSave && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={onSave}
                    className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] text-[11px] font-medium inline-flex items-center gap-1 hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
                  >
                    {saving ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Save className="w-3 h-3" />
                    )}
                    <span>Save</span>
                  </button>
                )}
              </>
            )}

            {!editing && (
              <>
                <button
                  type="button"
                  onClick={onToggleFind}
                  title="Find in file (Ctrl+F)"
                  className={`h-7 w-7 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] inline-flex items-center justify-center transition-colors ${
                    findOpen
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onToggleWrap}
                  title="Toggle word wrap (Alt+Z)"
                  className={`h-7 w-7 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] inline-flex items-center justify-center transition-colors ${
                    wrap
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <WrapText className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </>
        )}

        <button
          type="button"
          onClick={onReload}
          title="Reload file"
          className="h-7 w-7 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] inline-flex items-center justify-center"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>

        {!isBinary && (
          <button
            type="button"
            onClick={onCopy}
            title={hasSelection ? 'Copy selected lines' : 'Copy file contents'}
            className="h-7 w-7 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] inline-flex items-center justify-center"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>
        )}

        {!isSplitPane && canSplitWithChat && onSplitWithChat && (
          <button
            type="button"
            onClick={onSplitWithChat}
            title="Dock this project file beside Chat (live sync with disk)"
            className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Columns2 className="w-3 h-3" />
            <span>Split</span>
          </button>
        )}

        {!canSplitWithChat && !isSplitPane && canOpenInCanvas && (
          <button
            type="button"
            onClick={onOpenInCanvas}
            title="Duplicate into Canvas scratchpad"
            className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Sparkles className="w-3 h-3" />
            <span>Canvas</span>
          </button>
        )}

        {canAskAi && (
          <button
            type="button"
            onClick={onAskAi}
            title="Ask AI about this file"
            className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] text-[11px] font-medium inline-flex items-center gap-1 hover:opacity-90 whitespace-nowrap"
          >
            <SendHorizontal className="w-3 h-3" />
            <span>Ask AI</span>
          </button>
        )}

        {isSplitPane && onExpandFromSplit && (
          <button
            type="button"
            onClick={onExpandFromSplit}
            title="Expand to full workspace tab"
            aria-label="Expand to full workspace tab"
            className="h-7 w-7 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] inline-flex items-center justify-center"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        )}

        {isSplitPane && onCloseSplit && (
          <button
            type="button"
            onClick={onCloseSplit}
            title="Close split pane"
            aria-label="Close split pane"
            className="h-7 w-7 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] inline-flex items-center justify-center"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>

    {/* Save Notice Banner */}
    {saveNotice && (
      <div
        className={`shrink-0 px-3.5 py-1.5 border-b border-[var(--border-subtle)] text-[11.5px] flex items-center justify-between gap-2 ${
          saveNotice.kind === 'ok'
            ? 'bg-emerald-500/10 text-emerald-500'
            : saveNotice.kind === 'warn'
            ? 'bg-amber-500/10 text-amber-500'
            : 'bg-red-500/10 text-red-400'
        }`}
      >
        <span className="flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          {saveNotice.text}
        </span>
        <button type="button" onClick={onDismissSaveNotice}>
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    )}

    {/* Find in File Bar */}
    {findOpen && viewMode === 'code' && !isBinary && (
      <div className="shrink-0 px-3.5 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center gap-2 text-xs">
        <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
        <input
          ref={findInputRef}
          value={findQuery}
          onChange={(e) => onChangeFindQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && matchLinesCount > 0) {
              e.preventDefault();
              onStepMatch(e.shiftKey ? -1 : 1);
            } else if (e.key === 'Escape') {
              onCloseFind();
            }
          }}
          placeholder="Find in file…"
          className="flex-1 max-w-xs bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none font-mono text-[11.5px]"
        />
        <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
          {matchLinesCount > 0
            ? `${(activeMatchIdx % matchLinesCount) + 1} / ${matchLinesCount}`
            : findQuery
            ? '0 matches'
            : ''}
        </span>
        <button
          type="button"
          disabled={matchLinesCount === 0}
          onClick={() => onStepMatch(-1)}
          className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30"
        >
          <ChevronUp className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={matchLinesCount === 0}
          onClick={() => onStepMatch(1)}
          className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30"
        >
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onCloseFind}
          className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    )}
  </>
);
