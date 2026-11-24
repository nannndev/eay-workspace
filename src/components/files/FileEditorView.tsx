import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, GitCompare, Loader2, RefreshCw } from 'lucide-react';
import { CanvasArtifact, CanvasArtifactKind } from '../../types/gateway';
import { ProjectChangeRecord, ProjectFileEntry } from '../../lib/gateway';
import { detectLanguage } from '../../lib/files/codeHighlighter';
import { computeLineDiff, formatUnifiedDiff, getDiffStats } from '../../lib/files/diffEngine';
import { OpenEditorFile, renderFileIcon } from '../../lib/files/fileIcons';
import { FileViewMode } from '../../hooks/files/useProjectWorkspaceFiles';
import { DiffViewer } from './DiffViewer';
import { FileBreadcrumbBar } from './FileBreadcrumbBar';
import { FileRichPreview } from './FileRichPreview';
import { CSVPreview, isSupportedCsvFile } from './CSVPreview';
import { ImagePreview, isSupportedImageFile } from './ImagePreview';
import { MarkdownPreview, isSupportedMarkdownFile } from './MarkdownPreview';
import { FileEditorToolbar, SaveNotice } from './FileEditorToolbar';
import { EditorCursorPosition, FileCodeViewer } from './FileCodeViewer';

interface FileEditorViewProps {
  activeFile: OpenEditorFile;
  viewMode: FileViewMode;
  onViewModeChange: (mode: FileViewMode) => void;
  changes: ProjectChangeRecord[];
  projectName?: string;
  dirs?: Record<string, ProjectFileEntry[]>;
  onEnsureDirLoaded?: (dirPath: string) => void;
  onSelectFile: (path: string, preferDiff?: boolean) => void;
  onReloadFile: (path: string) => void;
  onUpdateDraft: (path: string, nextContent: string) => void;
  onRevertDraft: (path: string) => void;
  onSaveFile?: (
    path: string,
    content: string
  ) => Promise<{ saved: boolean; unsupported?: boolean; error?: string }>;
  isSplitPane?: boolean;
  onSplitWithChat?: () => void;
  onExpandFromSplit?: () => void;
  onCloseSplit?: () => void;
  onOpenInCanvas?: (artifact: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
  onSendToChat?: (payload: { prompt: string; title?: string }) => void;
}

function formatBytes(bytes?: number): string {
  if (bytes === undefined) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function previewKindToCanvasKind(previewKind: string): CanvasArtifactKind {
  switch (previewKind) {
    case 'markdown':
      return 'markdown';
    case 'html':
      return 'html';
    case 'svg':
      return 'svg';
    case 'csv':
      return 'csv';
    case 'image':
      return 'image';
    case 'json':
      return 'json';
    case 'pdf':
      return 'pdf';
    default:
      return 'code';
  }
}

/**
 * Full-height inline IDE file viewer/editor rendered directly inside a Workspace tab
 * (no blocking modal backdrop). Supports syntax-highlighted code, unified/split Diffs,
 * and rich visual previews (Images, SVG, interactive CSV tables, HTML, Markdown, JSON, PDF).
 */
export const FileEditorView: React.FC<FileEditorViewProps> = ({
  activeFile,
  viewMode,
  onViewModeChange,
  changes,
  projectName,
  dirs,
  onEnsureDirLoaded,
  onSelectFile,
  onReloadFile,
  onUpdateDraft,
  onRevertDraft,
  onSaveFile,
  isSplitPane = false,
  onSplitWithChat,
  onExpandFromSplit,
  onCloseSplit,
  onOpenInCanvas,
  onSendToChat,
}) => {
  const [cursorPos, setCursorPos] = useState<EditorCursorPosition>({ line: 1, col: 1 });
  const [wrap, setWrap] = useState(false);
  const [showChangesRail, setShowChangesRail] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [selectedLines, setSelectedLines] = useState<{ start: number; end: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<SaveNotice | null>(null);

  const findInputRef = useRef<HTMLInputElement>(null);
  const codeScrollRef = useRef<HTMLDivElement>(null);

  const langInfo = useMemo(() => detectLanguage(activeFile.path), [activeFile.path]);
  const isImageTab = useMemo(
    () => isSupportedImageFile(activeFile.path, activeFile.mimeType),
    [activeFile.path, activeFile.mimeType]
  );
  const isCsvTab = useMemo(
    () => isSupportedCsvFile(activeFile.path, activeFile.mimeType),
    [activeFile.path, activeFile.mimeType]
  );
  const isMarkdownTab = useMemo(
    () => isSupportedMarkdownFile(activeFile.path, activeFile.mimeType),
    [activeFile.path, activeFile.mimeType]
  );
  const isBinary = Boolean(activeFile.isBinary);
  const canPreview = isImageTab || isCsvTab || isMarkdownTab || langInfo.previewKind !== 'none';

  useEffect(() => {
    setSelectedLines(null);
    setSaveNotice(null);
    setCursorPos({ line: 1, col: 1 });
  }, [activeFile.path]);

  useEffect(() => {
    if (isBinary && viewMode !== 'preview') {
      onViewModeChange('preview');
    } else if (!canPreview && viewMode === 'preview') {
      onViewModeChange('code');
    }
  }, [isBinary, canPreview, viewMode, onViewModeChange]);

  const isDirty = !isBinary && activeFile.draftContent !== activeFile.diskContent;
  const hasRealDiff = !isBinary && activeFile.draftContent !== activeFile.baselineContent;
  const hasAnyDiff = !isBinary && (hasRealDiff || Boolean(activeFile.patch));

  const diffStats = useMemo(() => {
    if (!hasRealDiff) return null;
    return getDiffStats(computeLineDiff(activeFile.baselineContent, activeFile.draftContent));
  }, [hasRealDiff, activeFile.baselineContent, activeFile.draftContent]);

  const lineChangeMap = useMemo(() => {
    const map = new Map<number, 'add' | 'mod'>();
    if (!hasRealDiff) return map;
    const diff = computeLineDiff(activeFile.baselineContent, activeFile.draftContent);
    for (let i = 0; i < diff.length; i++) {
      const cur = diff[i];
      if (cur.type === 'add' && cur.newLine !== null) {
        const prev = diff[i - 1];
        map.set(cur.newLine, prev && prev.type === 'del' ? 'mod' : 'add');
      }
    }
    return map;
  }, [hasRealDiff, activeFile.baselineContent, activeFile.draftContent]);

  const lines = useMemo(
    () => (isBinary ? [] : activeFile.draftContent.replace(/\r\n/g, '\n').split('\n')),
    [isBinary, activeFile.draftContent]
  );

  const matchLines = useMemo(() => {
    const q = findQuery.trim().toLowerCase();
    if (!q || isBinary) return [];
    const hits: number[] = [];
    lines.forEach((line, idx) => {
      if (line.toLowerCase().includes(q)) hits.push(idx + 1);
    });
    return hits;
  }, [findQuery, lines, isBinary]);

  useEffect(() => {
    setActiveMatchIdx(0);
  }, [findQuery, activeFile.path]);

  useEffect(() => {
    if (matchLines.length === 0) return;
    const targetLine = matchLines[activeMatchIdx % matchLines.length];
    const el = codeScrollRef.current?.querySelector(`[data-line="${targetLine}"]`);
    if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [activeMatchIdx, matchLines]);

  const handleSave = async () => {
    if (!onSaveFile || isBinary) return;
    setSaving(true);
    setSaveNotice(null);
    const res = await onSaveFile(activeFile.path, activeFile.draftContent);
    setSaving(false);
    if (res.saved) {
      setSaveNotice({ kind: 'ok', text: 'Saved to disk' });
      window.setTimeout(() => setSaveNotice(null), 2200);
    } else if (res.unsupported) {
      setSaveNotice({
        kind: 'warn',
        text: 'Read-only on this source — draft kept in tab & Diff view.',
      });
    } else {
      setSaveNotice({ kind: 'err', text: res.error || 'Save failed' });
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f' && viewMode === 'code' && !isBinary) {
        e.preventDefault();
        setFindOpen(true);
        requestAnimationFrame(() => findInputRef.current?.focus());
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's' && viewMode === 'code' && !isBinary) {
        e.preventDefault();
        void handleSave();
      } else if (e.altKey && e.key.toLowerCase() === 'z' && viewMode === 'code') {
        e.preventDefault();
        setWrap((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, isBinary, activeFile.path, activeFile.draftContent]);

  const handleLineClick = (lineNo: number, shiftKey: boolean) => {
    if (shiftKey && selectedLines) {
      setSelectedLines({
        start: Math.min(selectedLines.start, lineNo),
        end: Math.max(selectedLines.end, lineNo),
      });
    } else if (selectedLines && selectedLines.start === lineNo && selectedLines.end === lineNo) {
      setSelectedLines(null);
    } else {
      setSelectedLines({ start: lineNo, end: lineNo });
    }
  };

  const handleCopy = () => {
    const text = selectedLines
      ? lines.slice(selectedLines.start - 1, selectedLines.end).join('\n')
      : activeFile.draftContent;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const handleSendToCanvas = () => {
    if (!onOpenInCanvas) return;
    const kind = previewKindToCanvasKind(langInfo.previewKind);
    onOpenInCanvas({
      title: activeFile.path.split('/').pop() || activeFile.path,
      language: langInfo.id,
      kind,
      content: activeFile.draftContent,
      dataUrl: activeFile.dataUrl,
      mimeType: activeFile.mimeType,
    });
  };

  const handleAskAi = () => {
    if (!onSendToChat) return;
    if (viewMode === 'diff' && hasAnyDiff) {
      const unified = hasRealDiff
        ? formatUnifiedDiff(activeFile.path, activeFile.baselineContent, activeFile.draftContent)
        : activeFile.patch || '';
      onSendToChat({
        title: activeFile.path,
        prompt: `Review the changes in \`${activeFile.path}\`:\n\n\`\`\`diff\n${unified.slice(0, 12000)}\n\`\`\`\n\nExplain what changed and flag any issues or improvements.`,
      });
      return;
    }

    if (isBinary) {
      onSendToChat({
        title: activeFile.path,
        prompt: `Let's inspect the asset \`${activeFile.path}\` (${langInfo.label}${activeFile.size ? `, ${formatBytes(activeFile.size)}` : ''}). How should we optimize or integrate it?`,
      });
      return;
    }

    if (selectedLines) {
      const snippet = lines.slice(selectedLines.start - 1, selectedLines.end).join('\n');
      onSendToChat({
        title: `${activeFile.path}:${selectedLines.start}-${selectedLines.end}`,
        prompt: `Inspect \`${activeFile.path}\` (lines ${selectedLines.start}–${selectedLines.end}):\n\n\`\`\`${langInfo.id}\n${snippet}\n\`\`\`\n\nExplain or help improve this code.`,
      });
      return;
    }

    onSendToChat({
      title: activeFile.path,
      prompt: `Inspect \`${activeFile.path}\`:\n\n\`\`\`${langInfo.id}\n${activeFile.draftContent.slice(0, 10000)}\n\`\`\`\n\nSummarize its purpose and suggest improvements.`,
    });
  };

  const fileName = activeFile.path.split('/').pop() || activeFile.path;

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0 bg-[var(--bg-canvas)]">
      {!isSplitPane && (
        <FileBreadcrumbBar
          filePath={activeFile.path}
          projectName={projectName}
          dirs={dirs}
          isDirty={isDirty}
          onSelectFile={onSelectFile}
          onEnsureDirLoaded={onEnsureDirLoaded}
        />
      )}

      <FileEditorToolbar
        filePath={activeFile.path}
        fileName={fileName}
        langLabel={langInfo.label}
        isSplitPane={isSplitPane}
        changesCount={changes.length}
        showChangesRail={showChangesRail}
        onToggleChangesRail={() => setShowChangesRail((v) => !v)}
        viewMode={viewMode}
        onSelectViewMode={onViewModeChange}
        canPreview={canPreview}
        isBinary={isBinary}
        hasAnyDiff={hasAnyDiff}
        diffStats={diffStats}
        isDirty={isDirty}
        onRevertDraft={() => onRevertDraft(activeFile.path)}
        canSave={Boolean(onSaveFile)}
        saving={saving}
        onSave={() => void handleSave()}
        findOpen={findOpen}
        onToggleFind={() => {
          setFindOpen((v) => !v);
          requestAnimationFrame(() => findInputRef.current?.focus());
        }}
        wrap={wrap}
        onToggleWrap={() => setWrap((v) => !v)}
        loading={Boolean(activeFile.loading)}
        onReload={() => onReloadFile(activeFile.path)}
        copied={copied}
        hasSelection={Boolean(selectedLines)}
        onCopy={handleCopy}
        canSplitWithChat={Boolean(onSplitWithChat)}
        onSplitWithChat={onSplitWithChat}
        onExpandFromSplit={onExpandFromSplit}
        onCloseSplit={onCloseSplit}
        canOpenInCanvas={Boolean(onOpenInCanvas)}
        onOpenInCanvas={handleSendToCanvas}
        canAskAi={Boolean(onSendToChat)}
        onAskAi={handleAskAi}
        saveNotice={saveNotice}
        onDismissSaveNotice={() => setSaveNotice(null)}
        findInputRef={findInputRef}
        findQuery={findQuery}
        onChangeFindQuery={setFindQuery}
        matchLinesCount={matchLines.length}
        activeMatchIdx={activeMatchIdx}
        onStepMatch={(delta) =>
          setActiveMatchIdx((i) => (i + delta + matchLines.length) % matchLines.length)
        }
        onCloseFind={() => {
          setFindOpen(false);
          setFindQuery('');
        }}
      />

      {/* Main Content Area (optional Changes rail + viewer/editor) */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {showChangesRail && changes.length > 0 && (
          <div className="w-56 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col min-h-0">
            <div className="px-3 py-2 border-b border-[var(--border-subtle)] flex items-center justify-between text-[11px] font-medium text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <GitCompare className="w-3.5 h-3.5" />
                Changed Files
              </span>
              <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                {changes.length}
              </span>
            </div>
            <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
              {changes.map((chg) => {
                const isSelected = chg.path === activeFile.path;
                const name = chg.path.split('/').pop() || chg.path;
                return (
                  <button
                    key={chg.path}
                    type="button"
                    onClick={() => onSelectFile(chg.path, true)}
                    className={`w-full flex items-center gap-1.5 px-2 py-1.5 rounded-[var(--radius-sm)] text-left text-[11.5px] transition-colors ${
                      isSelected
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                    title={chg.path}
                  >
                    {renderFileIcon(chg.path, 'w-3.5 h-3.5 shrink-0')}
                    <span className="truncate flex-1">{name}</span>
                    <span
                      className={`font-mono text-[10px] font-semibold shrink-0 ${
                        chg.status === 'A'
                          ? 'text-emerald-500'
                          : chg.status === 'D'
                          ? 'text-red-400'
                          : 'text-amber-500'
                      }`}
                    >
                      {chg.status}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden bg-[var(--bg-code)]">
          {activeFile.loading ? (
            <div className="flex-1 flex items-center justify-center gap-2 text-xs font-mono text-[var(--text-muted)]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading {activeFile.path}…</span>
            </div>
          ) : activeFile.error && !activeFile.dataUrl && !activeFile.draftContent ? (
            isImageTab ? (
              <ImagePreview
                path={activeFile.path}
                content={activeFile.draftContent}
                dataUrl={activeFile.dataUrl}
                mimeType={activeFile.mimeType}
                size={activeFile.size}
                error={activeFile.error}
                onOpenCode={!isBinary ? () => onViewModeChange('code') : undefined}
              />
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-3 bg-[var(--bg-code)]">
                <div className="w-11 h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center text-red-400">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <div className="max-w-md space-y-1">
                  <div className="text-[13px] font-medium text-[var(--text-primary)]">
                    Unable to open {activeFile.path}
                  </div>
                  <p className="text-[11.5px] font-mono text-[var(--text-muted)] leading-relaxed m-0">
                    {activeFile.error}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onReloadFile(activeFile.path)}
                  className="h-7 px-3 rounded-lg text-[11.5px] font-medium border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Reload
                </button>
              </div>
            )
          ) : viewMode === 'preview' && isImageTab ? (
            <ImagePreview
              path={activeFile.path}
              content={activeFile.draftContent}
              dataUrl={activeFile.dataUrl}
              mimeType={activeFile.mimeType}
              size={activeFile.size}
              error={activeFile.error}
              onOpenCode={!isBinary ? () => onViewModeChange('code') : undefined}
            />
          ) : viewMode === 'preview' && isCsvTab ? (
            <CSVPreview path={activeFile.path} content={activeFile.draftContent} />
          ) : viewMode === 'preview' && isMarkdownTab ? (
            <MarkdownPreview path={activeFile.path} content={activeFile.draftContent} />
          ) : viewMode === 'preview' && canPreview ? (
            <FileRichPreview
              path={activeFile.path}
              content={activeFile.draftContent}
              dataUrl={activeFile.dataUrl}
              mimeType={activeFile.mimeType}
              previewKind={langInfo.previewKind}
              size={activeFile.size}
              error={activeFile.error}
              onOpenCode={!isBinary ? () => onViewModeChange('code') : undefined}
            />
          ) : viewMode === 'diff' && hasAnyDiff ? (
            <DiffViewer
              filePath={activeFile.path}
              language={langInfo.id}
              before={activeFile.baselineContent}
              after={activeFile.draftContent}
              patch={!hasRealDiff ? activeFile.patch : undefined}
            />
          ) : (
            <FileCodeViewer
              draftContent={activeFile.draftContent}
              lines={lines}
              langId={langInfo.id}
              wrap={wrap}
              lineChangeMap={lineChangeMap}
              selectedLines={selectedLines}
              findQuery={findQuery}
              matchLines={matchLines}
              activeMatchIdx={activeMatchIdx}
              codeScrollRef={codeScrollRef}
              ariaLabel={`Edit ${fileName}`}
              onUpdateDraft={(next) => onUpdateDraft(activeFile.path, next)}
              onLineClick={handleLineClick}
              onCursorChange={setCursorPos}
            />
          )}
        </div>
      </div>

      {/* Quiet IDE Status Bar */}
      <div className="shrink-0 h-7 px-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-3 text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
        <div className="flex items-center gap-2 truncate">
          {!isBinary && <span>{lines.length.toLocaleString()} lines</span>}
          {activeFile.size !== undefined && (
            <>
              {!isBinary && <span>·</span>}
              <span>{formatBytes(activeFile.size)}</span>
            </>
          )}
          {activeFile.truncated && (
            <>
              <span>·</span>
              <span className="text-amber-500">Truncated preview</span>
            </>
          )}
          {selectedLines && (
            <>
              <span>·</span>
              <span className="text-[var(--text-secondary)]">
                Selected L{selectedLines.start}
                {selectedLines.end > selectedLines.start ? `–L${selectedLines.end}` : ''}
              </span>
            </>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {!isBinary && viewMode === 'code' && (
            <>
              <span>
                Ln {cursorPos.line}, Col {cursorPos.col}
              </span>
              <span>·</span>
            </>
          )}
          <span>{langInfo.label}</span>
          <span>·</span>
          <span>{isBinary ? activeFile.mimeType || 'Binary' : 'UTF-8'}</span>
        </div>
      </div>
    </div>
  );
};
