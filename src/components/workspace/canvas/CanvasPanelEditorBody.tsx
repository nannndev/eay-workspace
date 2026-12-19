import React from 'react';
import { Monitor, RefreshCw, Smartphone, Tablet } from 'lucide-react';
import { CanvasArtifact, WorkspaceMode } from '../../../types/gateway';
import { DiffViewer } from '../../files/DiffViewer';
import { EditorCursorPosition, FileCodeViewer } from '../../files/FileCodeViewer';
import { FileRichPreview, HtmlPreviewRuntimeError } from '../../files/FileRichPreview';
import { FilePreviewKind, LanguageInfo } from '../../../lib/files/codeHighlighter';
import { CanvasViewMode, CanvasViewport } from '../../../lib/workspace/canvasPanelUtils';

interface CanvasPanelEditorBodyProps {
  mode: WorkspaceMode;
  active: CanvasArtifact;
  showHtmlViewportBar: boolean;
  artifactViewport: CanvasViewport;
  setArtifactViewport: React.Dispatch<React.SetStateAction<CanvasViewport>>;
  artifactReloadKey: number;
  setArtifactReloadKey: React.Dispatch<React.SetStateAction<number>>;
  viewMode: CanvasViewMode;
  setViewMode: React.Dispatch<React.SetStateAction<CanvasViewMode>>;
  canSplitView: boolean;
  canLivePreview: boolean;
  hasChanges: boolean;
  isBinaryArtifact: boolean;
  lines: string[];
  langInfo: LanguageInfo;
  wrap: boolean;
  lineChangeMap: Map<number, 'add' | 'mod'>;
  selectedLines: { start: number; end: number } | null;
  localEditFlagRef: React.MutableRefObject<boolean>;
  onUpdateArtifact: (id: string, patch: Partial<CanvasArtifact>) => void;
  handleLineClick: (lineNo: number, shiftKey: boolean) => void;
  setCursorPos: React.Dispatch<React.SetStateAction<EditorCursorPosition>>;
  effectivePreviewKind: FilePreviewKind;
  handleOpenUrlInLivePreview: (url: string) => void;
  handleRuntimeError: (err: HtmlPreviewRuntimeError) => void;
  baselineContent: string;
}

/** Canvas HTML viewport strip plus the editor / split / diff / rich preview body. */
export const CanvasPanelEditorBody: React.FC<CanvasPanelEditorBodyProps> = ({
  mode,
  active,
  showHtmlViewportBar,
  artifactViewport,
  setArtifactViewport,
  artifactReloadKey,
  setArtifactReloadKey,
  viewMode,
  setViewMode,
  canSplitView,
  canLivePreview,
  hasChanges,
  isBinaryArtifact,
  lines,
  langInfo,
  wrap,
  lineChangeMap,
  selectedLines,
  localEditFlagRef,
  onUpdateArtifact,
  handleLineClick,
  setCursorPos,
  effectivePreviewKind,
  handleOpenUrlInLivePreview,
  handleRuntimeError,
  baselineContent,
}) => (
  <>
    {/* Compact HTML Preview Viewport & Reload strip */}
    {showHtmlViewportBar && (
      <div className="shrink-0 h-8 px-3 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
        <span className="font-mono truncate">Live HTML Preview</span>
        <div className="flex items-center gap-1 shrink-0">
          <div className="flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
            {(
              [
                { id: 'desktop', icon: Monitor, title: 'Desktop' },
                { id: 'tablet', icon: Tablet, title: 'Tablet (768px)' },
                { id: 'mobile', icon: Smartphone, title: 'Mobile (390px)' },
              ] as const
            ).map(({ id, icon: Icon, title }) => (
              <button
                key={id}
                type="button"
                title={title}
                onClick={() => setArtifactViewport(id)}
                className={`p-1 rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                  artifactViewport === id
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="w-3 h-3" />
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setArtifactReloadKey((k) => k + 1)}
            title="Reload HTML preview"
            className="p-1 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
          </button>
        </div>
      </div>
    )}

    {/* Editor / Split / Diff / Rich Preview body */}
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[var(--bg-code)]">
      {viewMode === 'split' && canSplitView ? (
        <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-[var(--border-subtle)] overflow-hidden">
          <div className="min-w-0 min-h-0 flex flex-col overflow-hidden">
            <FileCodeViewer
              draftContent={active.content}
              lines={lines}
              langId={langInfo.id}
              wrap={wrap}
              lineChangeMap={lineChangeMap}
              selectedLines={selectedLines}
              ariaLabel={`Edit ${active.title}`}
              onUpdateDraft={(next) => {
                localEditFlagRef.current = true;
                onUpdateArtifact(active.id, { content: next });
              }}
              onLineClick={handleLineClick}
              onCursorChange={setCursorPos}
            />
          </div>
          <div className="min-w-0 min-h-0 flex flex-col overflow-hidden">
            <FileRichPreview
              path={active.title}
              content={active.content}
              dataUrl={active.dataUrl}
              mimeType={active.mimeType}
              previewKind={effectivePreviewKind}
              compact
              htmlViewport={artifactViewport}
              reloadKey={artifactReloadKey}
              onPreviewUrl={handleOpenUrlInLivePreview}
              onRuntimeError={handleRuntimeError}
            />
          </div>
        </div>
      ) : viewMode === 'preview' && canLivePreview ? (
        <FileRichPreview
          path={active.title}
          content={active.content}
          dataUrl={active.dataUrl}
          mimeType={active.mimeType}
          previewKind={effectivePreviewKind}
          defaultShowOutline={mode === 'research'}
          htmlViewport={artifactViewport}
          reloadKey={artifactReloadKey}
          onOpenCode={!isBinaryArtifact ? () => setViewMode('code') : undefined}
          onPreviewUrl={handleOpenUrlInLivePreview}
          onRuntimeError={handleRuntimeError}
        />
      ) : viewMode === 'diff' && hasChanges ? (
        <DiffViewer
          filePath={active.title}
          language={langInfo.id}
          before={baselineContent}
          after={active.content}
          compact
        />
      ) : (
        <FileCodeViewer
          draftContent={active.content}
          lines={lines}
          langId={langInfo.id}
          wrap={wrap}
          lineChangeMap={lineChangeMap}
          selectedLines={selectedLines}
          ariaLabel={`Edit ${active.title}`}
          onUpdateDraft={(next) => {
            localEditFlagRef.current = true;
            onUpdateArtifact(active.id, { content: next });
          }}
          onLineClick={handleLineClick}
          onCursorChange={setCursorPos}
        />
      )}
    </div>
  </>
);
