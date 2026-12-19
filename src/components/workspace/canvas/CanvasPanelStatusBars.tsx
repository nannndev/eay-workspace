import React from 'react';
import { AlertTriangle, SendHorizontal, Sparkles, X } from 'lucide-react';
import { CanvasArtifact } from '../../../types/gateway';
import { EditorCursorPosition } from '../../files/FileCodeViewer';
import { HtmlPreviewRuntimeError } from '../../files/FileRichPreview';
import { LanguageInfo } from '../../../lib/files/codeHighlighter';
import { CanvasViewMode } from '../../../lib/workspace/canvasPanelUtils';

interface CanvasPanelStatusBarsProps {
  active: CanvasArtifact;
  runtimeErrors: HtmlPreviewRuntimeError[];
  setRuntimeErrors: React.Dispatch<React.SetStateAction<HtmlPreviewRuntimeError[]>>;
  handleFixRuntimeErrorInChat: () => void;
  selectedLines: { start: number; end: number } | null;
  setSelectedLines: React.Dispatch<React.SetStateAction<{ start: number; end: number } | null>>;
  isBinaryArtifact: boolean;
  selectionPrompt: string;
  setSelectionPrompt: React.Dispatch<React.SetStateAction<string>>;
  handleSendSelectionToChat: () => void;
  currentVersionNumber: number;
  lines: string[];
  hasChanges: boolean;
  viewMode: CanvasViewMode;
  cursorPos: EditorCursorPosition;
  langInfo: LanguageInfo;
}

/** Canvas bottom bars: runtime error console, line-selection Ask AI bar and footer metadata. */
export const CanvasPanelStatusBars: React.FC<CanvasPanelStatusBarsProps> = ({
  active,
  runtimeErrors,
  setRuntimeErrors,
  handleFixRuntimeErrorInChat,
  selectedLines,
  setSelectedLines,
  isBinaryArtifact,
  selectionPrompt,
  setSelectionPrompt,
  handleSendSelectionToChat,
  currentVersionNumber,
  lines,
  hasChanges,
  viewMode,
  cursorPos,
  langInfo,
}) => (
  <>
    {/* Captured HTML Preview Runtime Error Console with 1-click Fix in Chat */}
    {runtimeErrors.length > 0 && (
      <div
        data-testid="canvas-runtime-error-bar"
        className="shrink-0 px-3 py-2 border-t border-red-500/35 bg-red-500/10 flex flex-col gap-1.5 text-xs"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-red-300 font-medium min-w-0">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              Preview runtime error ({runtimeErrors.length})
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleFixRuntimeErrorInChat}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg,#fff)] text-[11px] font-medium hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3 h-3" />
              <span>Fix Error in Chat</span>
            </button>
            <button
              type="button"
              onClick={() => setRuntimeErrors([])}
              aria-label="Clear preview errors"
              className="p-1 rounded text-red-300/80 hover:text-red-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        <div className="max-h-20 overflow-y-auto space-y-0.5 font-mono text-[11px] text-red-200/90">
          {runtimeErrors.map((err, i) => (
            <div key={`${err.timestamp}-${i}`} className="truncate">
              {err.line ? `L${err.line}${err.col ? `:${err.col}` : ''} · ` : ''}
              {err.message}
            </div>
          ))}
        </div>
      </div>
    )}

    {/* Highlight & Ask AI bar when gutter lines are selected */}
    {selectedLines && !isBinaryArtifact && (
      <form
        data-testid="canvas-selection-ask-bar"
        onSubmit={(e) => {
          e.preventDefault();
          handleSendSelectionToChat();
        }}
        className="shrink-0 px-3 py-2 border-t border-[var(--accent)]/40 bg-[var(--bg-surface)] flex items-center gap-2"
      >
        <span className="text-[11px] font-mono text-[var(--accent)] shrink-0 tabular-nums">
          L{selectedLines.start}
          {selectedLines.end !== selectedLines.start ? `–${selectedLines.end}` : ''}
        </span>
        <input
          type="text"
          value={selectionPrompt}
          onChange={(e) => setSelectionPrompt(e.target.value)}
          placeholder="Ask AI to edit, refactor, or explain selected lines…"
          className="flex-1 min-w-0 px-2.5 py-1 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg,#fff)] hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer shrink-0"
        >
          <SendHorizontal className="w-3 h-3" />
          <span>Ask AI</span>
        </button>
        <button
          type="button"
          onClick={() => setSelectedLines(null)}
          aria-label="Clear line selection"
          className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </form>
    )}

    {/* Quiet footer metadata */}
    <div className="shrink-0 h-7 px-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
      <span className="truncate">
        Canvas · v{currentVersionNumber}
        {isBinaryArtifact
          ? ` · ${active.mimeType || 'Binary asset'}`
          : ` · ${lines.length}L · ${active.content.length} chars${hasChanges ? ' · edited' : ''}`}
        {!isBinaryArtifact && (viewMode === 'code' || viewMode === 'split')
          ? ' · click gutter lines to Ask AI'
          : ''}
      </span>
      <span className="shrink-0 flex items-center gap-2">
        {!isBinaryArtifact && (viewMode === 'code' || viewMode === 'split') && (
          <>
            <span>
              Ln {cursorPos.line}, Col {cursorPos.col}
            </span>
            <span>·</span>
          </>
        )}
        <span>{langInfo.label}</span>
      </span>
    </div>
  </>
);
