import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Eye,
  FileDiff,
  GitCompare,
  Loader2,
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
import { CanvasArtifact, CanvasArtifactKind } from '../types/gateway';
import { ProjectChangeRecord, ProjectFileEntry } from '../lib/gatewayClient';
import { detectLanguage, renderHighlightedLine } from '../lib/codeHighlighter';
import { computeLineDiff, formatUnifiedDiff, getDiffStats } from '../lib/diffEngine';
import { OpenEditorFile, renderFileIcon } from '../lib/fileIcons';
import { FileViewMode } from '../hooks/useProjectWorkspaceFiles';
import { DiffViewer } from './DiffViewer';
import { FileBreadcrumbBar } from './FileBreadcrumbBar';
import { FileRichPreview } from './FileRichPreview';
import { CSVPreview, isSupportedCsvFile } from './CSVPreview';
import { ImagePreview, isSupportedImageFile } from './ImagePreview';
import { MarkdownPreview, isSupportedMarkdownFile } from './MarkdownPreview';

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
  onOpenInCanvas,
  onSendToChat,
}) => {
  const [editing, setEditing] = useState(false);
  const [wrap, setWrap] = useState(false);
  const [showChangesRail, setShowChangesRail] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [selectedLines, setSelectedLines] = useState<{ start: number; end: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<{ kind: 'ok' | 'warn' | 'err'; text: string } | null>(
    null
  );

  const findInputRef = useRef<HTMLInputElement>(null);
  const codeScrollRef = useRef<HTMLDivElement>(null);
  const editGutterRef = useRef<HTMLDivElement>(null);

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

  // Reset transient UI state when switching file tab
  useEffect(() => {
    setSelectedLines(null);
    setSaveNotice(null);
    setEditing(false);
  }, [activeFile.path]);

  // Ensure binary files always stay in preview mode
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

  // Keyboard shortcuts while inside file tab
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f' && viewMode === 'code' && !isBinary) {
        e.preventDefault();
        setFindOpen(true);
        requestAnimationFrame(() => findInputRef.current?.focus());
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's' && editing && !isBinary) {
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
  }, [viewMode, editing, isBinary, activeFile.path, activeFile.draftContent]);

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
      {/* Dedicated Breadcrumb Navigation Bar */}
      <FileBreadcrumbBar
        filePath={activeFile.path}
        projectName={projectName}
        dirs={dirs}
        isDirty={isDirty}
        onSelectFile={onSelectFile}
        onEnsureDirLoaded={onEnsureDirLoaded}
      />

      {/* File Action Sub-Toolbar */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3.5 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        {/* Left: optional Changes rail toggle + active file summary */}
        <div className="flex items-center gap-2 min-w-0">
          {changes.length > 0 && (
            <button
              type="button"
              onClick={() => setShowChangesRail((v) => !v)}
              title="Toggle changed files rail"
              className={`h-7 px-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] inline-flex items-center gap-1.5 text-[11px] transition-colors shrink-0 ${
                showChangesRail
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <PanelLeft className="w-3.5 h-3.5" />
              <span className="font-mono tabular-nums">{changes.length}</span>
            </button>
          )}

          <div className="flex items-center gap-1.5 min-w-0 text-[11.5px] text-[var(--text-secondary)]">
            <span className="font-medium text-[var(--text-primary)] truncate">{fileName}</span>
            <span className="text-[10.5px] font-mono text-[var(--text-muted)] shrink-0">
              {langInfo.label}
            </span>
          </div>
        </div>

        {/* Right: Mode Switcher + File Actions */}
        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          {/* Segmented Mode Switch: Preview | Code | Changes */}
          <div className="inline-flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
            {canPreview && (
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  onViewModeChange('preview');
                }}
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
                onClick={() => onViewModeChange('code')}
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
                onClick={() => {
                  setEditing(false);
                  onViewModeChange('diff');
                }}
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
                onClick={() => setEditing((v) => !v)}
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
                    onClick={() => onRevertDraft(activeFile.path)}
                    title="Revert unsaved edits"
                    className="h-7 w-7 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-amber-500 hover:bg-[var(--bg-hover)] inline-flex items-center justify-center"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  {onSaveFile && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave()}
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
                    onClick={() => {
                      setFindOpen((v) => !v);
                      requestAnimationFrame(() => findInputRef.current?.focus());
                    }}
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
                    onClick={() => setWrap((v) => !v)}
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
            onClick={() => onReloadFile(activeFile.path)}
            title="Reload file"
            className="h-7 w-7 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] inline-flex items-center justify-center"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${activeFile.loading ? 'animate-spin' : ''}`} />
          </button>

          {!isBinary && (
            <button
              type="button"
              onClick={handleCopy}
              title={selectedLines ? 'Copy selected lines' : 'Copy file contents'}
              className="h-7 w-7 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] inline-flex items-center justify-center"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          )}

          {onOpenInCanvas && (
            <button
              type="button"
              onClick={handleSendToCanvas}
              title="Open this file in side-by-side Canvas"
              className="h-7 px-2.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Sparkles className="w-3 h-3" />
              <span>Canvas</span>
            </button>
          )}

          {onSendToChat && (
            <button
              type="button"
              onClick={handleAskAi}
              title="Ask AI about this file"
              className="h-7 px-2.5 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] text-[11px] font-medium inline-flex items-center gap-1 hover:opacity-90 whitespace-nowrap"
            >
              <SendHorizontal className="w-3 h-3" />
              <span>Ask AI</span>
            </button>
          )}
        </div>
      </div>

      {/* Save notice / Find bar */}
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
          <button type="button" onClick={() => setSaveNotice(null)}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {findOpen && viewMode === 'code' && !isBinary && (
        <div className="shrink-0 px-3.5 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center gap-2 text-xs">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
          <input
            ref={findInputRef}
            value={findQuery}
            onChange={(e) => setFindQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && matchLines.length > 0) {
                e.preventDefault();
                setActiveMatchIdx((i) => (e.shiftKey ? (i - 1 + matchLines.length) % matchLines.length : (i + 1) % matchLines.length));
              } else if (e.key === 'Escape') {
                setFindOpen(false);
                setFindQuery('');
              }
            }}
            placeholder="Find in file…"
            className="flex-1 max-w-xs bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none font-mono text-[11.5px]"
          />
          <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
            {matchLines.length > 0
              ? `${(activeMatchIdx % matchLines.length) + 1} / ${matchLines.length}`
              : findQuery
              ? '0 matches'
              : ''}
          </span>
          <button
            type="button"
            disabled={matchLines.length === 0}
            onClick={() =>
              setActiveMatchIdx((i) => (i - 1 + matchLines.length) % matchLines.length)
            }
            className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30"
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={matchLines.length === 0}
            onClick={() => setActiveMatchIdx((i) => (i + 1) % matchLines.length)}
            className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setFindOpen(false);
              setFindQuery('');
            }}
            className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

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
            <CSVPreview
              path={activeFile.path}
              content={activeFile.draftContent}
            />
          ) : viewMode === 'preview' && isMarkdownTab ? (
            <MarkdownPreview
              path={activeFile.path}
              content={activeFile.draftContent}
            />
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
          ) : editing ? (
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
                value={activeFile.draftContent}
                onChange={(e) => onUpdateDraft(activeFile.path, e.target.value)}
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
                    const next =
                      activeFile.draftContent.slice(0, start) +
                      '  ' +
                      activeFile.draftContent.slice(end);
                    onUpdateDraft(activeFile.path, next);
                    requestAnimationFrame(() => {
                      el.selectionStart = el.selectionEnd = start + 2;
                    });
                  }
                }}
                spellCheck={langInfo.id === 'markdown'}
                className="flex-1 h-full resize-none py-3 px-4 bg-transparent text-[var(--text-primary)] outline-none leading-[1.65] whitespace-pre overflow-auto"
              />
            </div>
          ) : (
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
                    matchLines.length > 0 &&
                    matchLines[activeMatchIdx % matchLines.length] === lineNo;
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
                        onClick={(e) => handleLineClick(lineNo, e.shiftKey)}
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
                        {renderHighlightedLine(line, langInfo.id)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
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
          <span>{langInfo.label}</span>
          <span>·</span>
          <span>{isBinary ? activeFile.mimeType || 'Binary' : 'UTF-8'}</span>
        </div>
      </div>
    </div>
  );
};
