import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Code2,
  Copy,
  Eye,
  FileCode2,
  FileDiff,
  FileJson,
  FileText,
  GitCompare,
  Maximize2,
  Minimize2,
  PanelLeft,
  PanelRightOpen,
  Pencil,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  SendHorizontal,
  WrapText,
  X,
} from 'lucide-react';
import { ProjectChangeRecord } from '../lib/gatewayClient';
import {
  detectLanguage,
  renderHighlightedLine,
  renderSyntaxTokens,
  tokenizeCodeLines,
} from '../lib/codeHighlighter';
import { computeLineDiff, formatUnifiedDiff, getDiffStats } from '../lib/diffEngine';
import { DiffViewer } from './DiffViewer';
import { MarkdownRenderer } from './MarkdownRenderer';
import { CanvasArtifact } from '../types/gateway';

export interface OpenEditorFile {
  path: string;
  /** Baseline content from first load (or git HEAD original) for diffing */
  baselineContent: string;
  /** Latest content read from disk */
  diskContent: string;
  /** Current buffer in editor (may diverge from diskContent when user edits) */
  draftContent: string;
  size?: number;
  truncated?: boolean;
  loading?: boolean;
  error?: string;
  /** Optional unified patch from git / agent when full before/after isn't available */
  patch?: string;
  changeSource?: 'git' | 'agent' | 'local' | 'disk';
  agentName?: string;
}

interface FileEditorModalProps {
  isOpen: boolean;
  projectName: string;
  openFiles: OpenEditorFile[];
  activePath: string | null;
  changes: ProjectChangeRecord[];
  initialTabMode?: 'code' | 'diff' | 'preview';
  onSelectTab: (path: string) => void;
  onCloseTab: (path: string) => void;
  onCloseModal: () => void;
  onOpenFilePath: (path: string, preferDiff?: boolean) => void;
  onReloadFile: (path: string) => Promise<void>;
  onUpdateDraft: (path: string, nextContent: string) => void;
  onRevertDraft: (path: string) => void;
  onSaveFile: (path: string, content: string) => Promise<{ saved: boolean; unsupported?: boolean; error?: string }>;
  onOpenInCanvas?: (artifact: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
  onSendToChat?: (payload: { prompt: string; title?: string }) => void;
}

export function getFileExtBadgeColor(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase() || '';
  if (ext === 'ts' || ext === 'tsx') return 'text-[var(--icon-file-ts)]';
  if (ext === 'js' || ext === 'jsx' || ext === 'mjs') return 'text-[var(--icon-file-js)]';
  if (ext === 'rs') return 'text-[var(--icon-file-rs)]';
  if (ext === 'py') return 'text-[var(--icon-file-py)]';
  if (ext === 'go') return 'text-[var(--icon-file-go)]';
  if (ext === 'json' || ext === 'toml' || ext === 'yaml' || ext === 'yml') return 'text-[var(--icon-file-json)]';
  if (ext === 'css' || ext === 'scss' || ext === 'html' || ext === 'svg') return 'text-[var(--icon-file-style)]';
  if (ext === 'md' || ext === 'markdown') return 'text-[var(--icon-file-md)]';
  return 'text-[var(--text-muted)]';
}

export function renderFileIcon(path: string, className = 'w-3.5 h-3.5 shrink-0'): React.ReactNode {
  const ext = path.split('.').pop()?.toLowerCase() || '';
  const color = getFileExtBadgeColor(path);
  if (ext === 'json' || ext === 'jsonc') {
    return <FileJson className={`${className} ${color}`} />;
  }
  if (
    ['ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs', 'rs', 'py', 'go', 'css', 'scss', 'html', 'svg', 'sql', 'sh'].includes(
      ext
    )
  ) {
    return <FileCode2 className={`${className} ${color}`} />;
  }
  return <FileText className={`${className} ${color}`} />;
}

function formatByteSize(bytes?: number, fallbackLen = 0): string {
  const n = typeof bytes === 'number' ? bytes : fallbackLen;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export const FileEditorModal: React.FC<FileEditorModalProps> = ({
  isOpen,
  projectName,
  openFiles,
  activePath,
  changes,
  initialTabMode = 'code',
  onSelectTab,
  onCloseTab,
  onCloseModal,
  onOpenFilePath,
  onReloadFile,
  onUpdateDraft,
  onRevertDraft,
  onSaveFile,
  onOpenInCanvas,
  onSendToChat,
}) => {
  const [viewMode, setViewMode] = useState<'code' | 'diff' | 'preview'>(initialTabMode);
  const [editing, setEditing] = useState(false);
  const [wrap, setWrap] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const [showRail, setShowRail] = useState(true);
  const [railTab, setRailTab] = useState<'changes' | 'open'>('changes');
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [selectionRange, setSelectionRange] = useState<{ start: number; end: number } | null>(null);
  const [copiedState, setCopiedState] = useState<string | null>(null);
  const [reloading, setReloading] = useState(false);
  const [saveNotice, setSaveNotice] = useState<{ tone: 'ok' | 'warn' | 'err'; text: string } | null>(
    null
  );
  const [saving, setSaving] = useState(false);

  const findInputRef = useRef<HTMLInputElement>(null);
  const codeScrollRef = useRef<HTMLDivElement>(null);
  const editTextareaRef = useRef<HTMLTextAreaElement>(null);
  const editGutterRef = useRef<HTMLDivElement>(null);

  const activeFile = useMemo(
    () => openFiles.find((f) => f.path === activePath) || openFiles[0] || null,
    [openFiles, activePath]
  );

  const activeChangeRecord = useMemo(
    () => (activeFile ? changes.find((c) => c.path === activeFile.path) || null : null),
    [activeFile, changes]
  );

  // Sync requested initial view mode when opening from Changes tab or Files tab
  useEffect(() => {
    if (isOpen) {
      setViewMode(initialTabMode);
      setSelectionRange(null);
      setSaveNotice(null);
    }
  }, [isOpen, initialTabMode, activePath]);

  // Reset edit mode if switching files
  useEffect(() => {
    setEditing(false);
    setSelectionRange(null);
    setSaveNotice(null);
  }, [activePath]);

  const langInfo = useMemo(
    () => detectLanguage(activeFile?.path || ''),
    [activeFile?.path]
  );

  const isDirty = activeFile ? activeFile.draftContent !== activeFile.diskContent : false;
  const hasBaselineDiff = activeFile
    ? activeFile.baselineContent !== activeFile.draftContent
    : false;
  const effectivePatch = activeFile?.patch || activeChangeRecord?.diff;
  const effectiveBefore = activeChangeRecord?.original ?? activeFile?.baselineContent;
  const effectiveAfter = activeFile?.draftContent ?? activeChangeRecord?.modified;
  const hasDiff = Boolean(
    hasBaselineDiff ||
      effectivePatch ||
      (effectiveBefore !== undefined &&
        effectiveAfter !== undefined &&
        effectiveBefore !== effectiveAfter)
  );

  const lines = useMemo(
    () => (activeFile ? activeFile.draftContent.replace(/\r\n/g, '\n').split('\n') : []),
    [activeFile]
  );

  const tokenizedLines = useMemo(
    () => tokenizeCodeLines(lines, langInfo.id),
    [lines, langInfo.id]
  );

  // Compute gutter change indicators for Code view
  const lineChangeMap = useMemo(() => {
    const map = new Map<number, 'add' | 'mod'>();
    if (!activeFile || effectiveBefore === undefined || effectiveAfter === undefined) return map;
    if (effectiveBefore === effectiveAfter) return map;
    const diff = computeLineDiff(effectiveBefore, effectiveAfter);
    for (let i = 0; i < diff.length; i++) {
      const cur = diff[i];
      if (cur.type === 'add' && cur.newLine !== null) {
        const prev = diff[i - 1];
        map.set(cur.newLine, prev && prev.type === 'del' ? 'mod' : 'add');
      }
    }
    return map;
  }, [activeFile, effectiveBefore, effectiveAfter]);

  const diffStats = useMemo(() => {
    if (!activeFile) return null;
    if (effectiveBefore !== undefined && effectiveAfter !== undefined && effectiveBefore !== effectiveAfter) {
      return getDiffStats(computeLineDiff(effectiveBefore, effectiveAfter));
    }
    if (activeChangeRecord && (activeChangeRecord.added || activeChangeRecord.removed)) {
      return {
        added: activeChangeRecord.added || 0,
        removed: activeChangeRecord.removed || 0,
        changed: true,
      };
    }
    return null;
  }, [activeFile, effectiveBefore, effectiveAfter, activeChangeRecord]);

  // Search matches across lines
  const matchLineIndices = useMemo(() => {
    const q = findQuery;
    if (!q) return [];
    const needle = caseSensitive ? q : q.toLowerCase();
    const matched: number[] = [];
    lines.forEach((line, idx) => {
      const hay = caseSensitive ? line : line.toLowerCase();
      if (hay.includes(needle)) matched.push(idx);
    });
    return matched;
  }, [lines, findQuery, caseSensitive]);

  useEffect(() => {
    setActiveMatchIdx(0);
  }, [findQuery, caseSensitive, activePath]);

  // Scroll to active search match
  useEffect(() => {
    if (!findOpen || matchLineIndices.length === 0 || !codeScrollRef.current) return;
    const targetLine = matchLineIndices[activeMatchIdx % matchLineIndices.length];
    const el = codeScrollRef.current.querySelector<HTMLElement>(
      `[data-editor-line="${targetLine + 1}"]`
    );
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [findOpen, matchLineIndices, activeMatchIdx]);

  const handleSave = useCallback(async () => {
    if (!activeFile || !isDirty || saving) return;
    setSaving(true);
    setSaveNotice(null);
    const res = await onSaveFile(activeFile.path, activeFile.draftContent);
    setSaving(false);
    if (res.saved) {
      setSaveNotice({ tone: 'ok', text: 'Saved to disk' });
    } else if (res.unsupported) {
      setSaveNotice({
        tone: 'warn',
        text: 'Gateway file endpoint is read-only — draft kept locally for Diff / Copy Patch / Ask AI',
      });
    } else {
      setSaveNotice({ tone: 'err', text: res.error || 'Could not save file' });
    }
  }, [activeFile, isDirty, saving, onSaveFile]);

  // Keyboard shortcuts inside editor modal
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (findOpen) {
          e.preventDefault();
          setFindOpen(false);
        } else {
          e.preventDefault();
          onCloseModal();
        }
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setViewMode('code');
        setEditing(false);
        setFindOpen(true);
        requestAnimationFrame(() => findInputRef.current?.focus());
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        if (editing && isDirty) {
          e.preventDefault();
          handleSave();
        }
      } else if (e.altKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        setWrap((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, findOpen, editing, isDirty, handleSave, onCloseModal]);

  // Format JSON cleanly for Preview tab (must remain above early return to satisfy Rules of Hooks)
  const prettyJson = useMemo(() => {
    if (!activeFile || langInfo.previewKind !== 'json') return null;
    try {
      const parsed = JSON.parse(activeFile.draftContent);
      return { formatted: JSON.stringify(parsed, null, 2), error: null };
    } catch (err) {
      return {
        formatted: activeFile.draftContent,
        error: err instanceof Error ? err.message : 'Invalid JSON',
      };
    }
  }, [langInfo.previewKind, activeFile]);

  if (!isOpen || !activeFile) return null;

  const handleLineClick = (lineNo: number, shiftKey: boolean) => {
    if (shiftKey && selectionRange) {
      setSelectionRange({
        start: Math.min(selectionRange.start, lineNo),
        end: Math.max(selectionRange.start, lineNo),
      });
    } else if (selectionRange && selectionRange.start === lineNo && selectionRange.end === lineNo) {
      setSelectionRange(null);
    } else {
      setSelectionRange({ start: lineNo, end: lineNo });
    }
  };

  const getSelectedText = () => {
    if (!selectionRange) return activeFile.draftContent;
    return lines.slice(selectionRange.start - 1, selectionRange.end).join('\n');
  };

  const triggerCopy = (label: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedState(label);
    window.setTimeout(() => setCopiedState(null), 1500);
  };

  const handleAskAi = () => {
    if (!onSendToChat) return;
    if (viewMode === 'diff' && hasDiff) {
      const patchText =
        effectivePatch ||
        (effectiveBefore !== undefined && effectiveAfter !== undefined
          ? formatUnifiedDiff(activeFile.path, effectiveBefore, effectiveAfter)
          : '');
      onSendToChat({
        title: activeFile.path,
        prompt: `Review the changes in \`${activeFile.path}\`:\n\n\`\`\`diff\n${patchText}\n\`\`\`\n\nExplain what changed and flag any issues or improvements.`,
      });
      onCloseModal();
      return;
    }

    if (selectionRange) {
      const snippet = getSelectedText();
      const rangeLabel =
        selectionRange.start === selectionRange.end
          ? `L${selectionRange.start}`
          : `L${selectionRange.start}-L${selectionRange.end}`;
      onSendToChat({
        title: `${activeFile.path}:${rangeLabel}`,
        prompt: `Looking at \`${activeFile.path}\` (${rangeLabel}):\n\n\`\`\`${langInfo.id}\n${snippet}\n\`\`\`\n\n`,
      });
      onCloseModal();
      return;
    }

    onSendToChat({
      title: activeFile.path,
      prompt: `Here is \`${activeFile.path}\`:\n\n\`\`\`${langInfo.id}\n${activeFile.draftContent.slice(0, 12000)}\n\`\`\`\n\n`,
    });
    onCloseModal();
  };

  const handleSendToCanvas = () => {
    if (!onOpenInCanvas) return;
    const filename = activeFile.path.split('/').pop() || activeFile.path;
    const kind: CanvasArtifact['kind'] =
      langInfo.previewKind === 'html'
        ? 'html'
        : langInfo.previewKind === 'markdown'
        ? 'markdown'
        : 'code';
    onOpenInCanvas({
      title: filename,
      language: langInfo.id,
      content: activeFile.draftContent,
      kind,
    });
    onCloseModal();
  };

  const handleReload = async () => {
    setReloading(true);
    setSaveNotice(null);
    await onReloadFile(activeFile.path).finally(() => setReloading(false));
  };

  const segments = activeFile.path.split('/').filter(Boolean);
  const activeMatchLine =
    matchLineIndices.length > 0
      ? matchLineIndices[activeMatchIdx % matchLineIndices.length] + 1
      : -1;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[3px] animate-modal-backdrop ${
        maximized ? 'p-0' : 'p-3 sm:p-5'
      }`}
      onClick={onCloseModal}
    >
      <div
        role="dialog"
        aria-label={`Editor: ${activeFile.path}`}
        onClick={(e) => e.stopPropagation()}
        className={`flex flex-col border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] overflow-hidden animate-modal-panel ${
          maximized
            ? 'w-screen h-screen rounded-none border-0'
            : 'w-[94vw] max-w-6xl h-[88vh] rounded-[var(--radius-lg)]'
        }`}
      >
        {/* Top Editor Tab Strip */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-2 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
          <div className="flex items-center gap-1 min-w-0 flex-1 overflow-x-auto">
            <button
              type="button"
              onClick={() => setShowRail((v) => !v)}
              title={showRail ? 'Hide editor sidebar' : 'Show editor sidebar'}
              className={`p-1.5 rounded-[var(--radius-sm)] transition-colors shrink-0 ${
                showRail
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <PanelLeft className="w-3.5 h-3.5" />
            </button>

            <span className="h-4 w-px bg-[var(--border-subtle)] mx-0.5 shrink-0" />

            {openFiles.map((tab) => {
              const isSelected = tab.path === activeFile.path;
              const tabDirty = tab.draftContent !== tab.diskContent;
              const tabChange = changes.find((c) => c.path === tab.path);
              const name = tab.path.split('/').pop() || tab.path;
              return (
                <div
                  key={tab.path}
                  className={`group flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 text-xs rounded-[var(--radius-sm)] border transition-colors shrink-0 max-w-[200px] ${
                    isSelected
                      ? 'bg-[var(--bg-surface)] border-[var(--border-strong)] text-[var(--text-primary)] font-medium'
                      : 'bg-transparent border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectTab(tab.path)}
                    title={tab.path}
                    className="flex items-center gap-1.5 min-w-0 flex-1 text-left"
                  >
                    {renderFileIcon(tab.path, 'w-3.5 h-3.5 shrink-0')}
                    <span className="truncate">{name}</span>
                    {tabDirty ? (
                      <span
                        title="Unsaved local edits"
                        className="text-[10px] font-mono text-amber-400 shrink-0"
                      >
                        ●
                      </span>
                    ) : tabChange ? (
                      <span
                        className={`text-[10px] font-mono font-semibold shrink-0 ${
                          tabChange.status === 'A'
                            ? 'text-emerald-400'
                            : tabChange.status === 'D'
                            ? 'text-red-400'
                            : 'text-amber-400'
                        }`}
                      >
                        {tabChange.status}
                      </span>
                    ) : null}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseTab(tab.path);
                    }}
                    aria-label={`Close ${name}`}
                    className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] opacity-60 group-hover:opacity-100 shrink-0"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setMaximized((v) => !v)}
              title={maximized ? 'Restore window' : 'Maximize editor'}
              aria-label={maximized ? 'Restore window' : 'Maximize editor'}
              className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              {maximized ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={onCloseModal}
              title="Close editor (Esc)"
              aria-label="Close editor"
              className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Editor Body: Optional Left Mini-Rail + Active Pane */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {showRail && (
            <aside className="hidden md:flex w-56 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] min-h-0">
              <div className="flex items-center gap-1 p-1.5 border-b border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => setRailTab('changes')}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] transition-colors whitespace-nowrap ${
                    railTab === 'changes'
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <GitCompare className="w-3 h-3" />
                  <span>Changes</span>
                  {changes.length > 0 && (
                    <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                      {changes.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setRailTab('open')}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] transition-colors whitespace-nowrap ${
                    railTab === 'open'
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <FileCode2 className="w-3 h-3" />
                  <span>Open</span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                    {openFiles.length}
                  </span>
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
                {railTab === 'changes' ? (
                  changes.length === 0 ? (
                    <div className="px-2.5 py-6 text-center text-[11px] text-[var(--text-muted)] leading-relaxed">
                      No changed files yet. Edit a file or let an agent modify project files to inspect diffs here.
                    </div>
                  ) : (
                    changes.map((chg) => {
                      const isSel = chg.path === activeFile.path;
                      const fileName = chg.path.split('/').pop() || chg.path;
                      const dirName = chg.path.includes('/')
                        ? chg.path.slice(0, chg.path.lastIndexOf('/'))
                        : '';
                      return (
                        <button
                          key={chg.path}
                          type="button"
                          onClick={() => {
                            onOpenFilePath(chg.path, true);
                            setViewMode('diff');
                          }}
                          title={chg.path}
                          className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-[var(--radius-sm)] text-left transition-colors ${
                            isSel
                              ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              {renderFileIcon(chg.path, 'w-3 h-3 shrink-0')}
                              <span className="text-[11px] font-medium truncate">{fileName}</span>
                            </div>
                            {dirName && (
                              <div className="text-[10px] font-mono text-[var(--text-muted)] truncate pl-4">
                                {dirName}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10px] tabular-nums">
                            {typeof chg.added === 'number' && chg.added > 0 && (
                              <span style={{ color: 'var(--diff-add-text)' }}>+{chg.added}</span>
                            )}
                            {typeof chg.removed === 'number' && chg.removed > 0 && (
                              <span style={{ color: 'var(--diff-del-text)' }}>-{chg.removed}</span>
                            )}
                            <span
                              className={`font-semibold ${
                                chg.status === 'A'
                                  ? 'text-emerald-400'
                                  : chg.status === 'D'
                                  ? 'text-red-400'
                                  : 'text-amber-400'
                              }`}
                            >
                              {chg.status}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )
                ) : (
                  openFiles.map((f) => {
                    const isSel = f.path === activeFile.path;
                    const name = f.path.split('/').pop() || f.path;
                    const dirty = f.draftContent !== f.diskContent;
                    return (
                      <button
                        key={f.path}
                        type="button"
                        onClick={() => onSelectTab(f.path)}
                        title={f.path}
                        className={`w-full flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-[var(--radius-sm)] text-left text-[11px] transition-colors ${
                          isSel
                            ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 min-w-0 truncate">
                          {renderFileIcon(f.path, 'w-3 h-3 shrink-0')}
                          <span className="truncate">{name}</span>
                        </span>
                        {dirty && <span className="text-[10px] text-amber-400 shrink-0">●</span>}
                      </button>
                    );
                  })
                )}
              </div>
            </aside>
          )}

          {/* Active Editor Pane */}
          <div className="flex-1 flex flex-col min-w-0 min-h-0">
            {/* Breadcrumb & Primary Toolbar */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              {/* Breadcrumbs */}
              <div className="flex items-center gap-1 min-w-0 text-xs font-mono text-[var(--text-muted)] overflow-hidden">
                <span className="truncate max-w-[110px]">{projectName}</span>
                {segments.map((seg, idx) => (
                  <React.Fragment key={`${seg}_${idx}`}>
                    <ChevronRight className="w-3 h-3 shrink-0 opacity-60" />
                    <span
                      className={
                        idx === segments.length - 1
                          ? 'text-[var(--text-primary)] font-medium truncate'
                          : 'truncate max-w-[120px]'
                      }
                    >
                      {seg}
                    </span>
                  </React.Fragment>
                ))}
              </div>

              {/* Editor Mode Switch & Actions */}
              <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                {/* Code / Diff / Preview Segmented Control */}
                <div className="inline-flex items-center p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => setViewMode('code')}
                    className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[calc(var(--radius-sm)-2px)] transition-colors whitespace-nowrap ${
                      viewMode === 'code'
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Code2 className="w-3 h-3" />
                    <span>Code</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(false);
                      setViewMode('diff');
                    }}
                    disabled={!hasDiff}
                    title={hasDiff ? 'View line-by-line changes' : 'No changes in this file yet'}
                    className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[calc(var(--radius-sm)-2px)] transition-colors whitespace-nowrap disabled:opacity-40 ${
                      viewMode === 'diff'
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <FileDiff className="w-3 h-3" />
                    <span>Changes</span>
                    {diffStats?.changed && (
                      <span className="font-mono text-[10px] tabular-nums ml-0.5">
                        <span style={{ color: 'var(--diff-add-text)' }}>+{diffStats.added}</span>
                        {' '}
                        <span style={{ color: 'var(--diff-del-text)' }}>-{diffStats.removed}</span>
                      </span>
                    )}
                  </button>
                  {langInfo.previewKind !== 'none' && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(false);
                        setViewMode('preview');
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[calc(var(--radius-sm)-2px)] transition-colors whitespace-nowrap ${
                        viewMode === 'preview'
                          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Eye className="w-3 h-3" />
                      <span>Preview</span>
                    </button>
                  )}
                </div>

                {/* Edit / Save / Revert controls */}
                {viewMode === 'code' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setEditing((v) => !v)}
                      title={editing ? 'Switch to highlighted read view' : 'Edit file in place'}
                      className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border transition-colors whitespace-nowrap ${
                        editing
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <Pencil className="w-3 h-3" />
                      <span>{editing ? 'Editing' : 'Edit'}</span>
                    </button>

                    {isDirty && (
                      <>
                        <button
                          type="button"
                          onClick={handleSave}
                          disabled={saving}
                          title="Save edits to disk (Ctrl+S)"
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50 transition-opacity whitespace-nowrap"
                        >
                          <Save className="w-3 h-3" />
                          <span>{saving ? 'Saving...' : 'Save'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onRevertDraft(activeFile.path);
                            setSaveNotice(null);
                          }}
                          title="Revert local edits back to disk version"
                          className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-amber-400 hover:bg-[var(--bg-hover)] transition-colors"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </>
                )}

                {/* Find, Wrap, Reload */}
                {viewMode === 'code' && !editing && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setFindOpen((v) => !v);
                        requestAnimationFrame(() => findInputRef.current?.focus());
                      }}
                      title="Find in file (Ctrl+F)"
                      aria-label="Find in file"
                      className={`p-1.5 rounded-[var(--radius-sm)] transition-colors ${
                        findOpen
                          ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <Search className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setWrap((v) => !v)}
                      title="Toggle word wrap (Alt+Z)"
                      aria-label="Toggle word wrap"
                      className={`p-1.5 rounded-[var(--radius-sm)] transition-colors ${
                        wrap
                          ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <WrapText className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={handleReload}
                  disabled={reloading}
                  title="Reload from disk & check changes"
                  aria-label="Reload file from disk"
                  className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors disabled:opacity-40"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${reloading ? 'animate-spin' : ''}`} />
                </button>

                <button
                  type="button"
                  onClick={() => triggerCopy('file', activeFile.draftContent)}
                  title="Copy file content"
                  aria-label="Copy file content"
                  className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                >
                  {copiedState === 'file' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>

                {onOpenInCanvas && (
                  <button
                    type="button"
                    onClick={handleSendToCanvas}
                    title="Open file in Workspace Canvas"
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap"
                  >
                    <PanelRightOpen className="w-3 h-3" />
                    <span className="hidden sm:inline">Canvas</span>
                  </button>
                )}

                {onSendToChat && (
                  <button
                    type="button"
                    onClick={handleAskAi}
                    title={
                      viewMode === 'diff'
                        ? 'Send diff to chat composer'
                        : selectionRange
                        ? 'Ask AI about selected lines'
                        : 'Send file to chat composer'
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-primary)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap"
                  >
                    <SendHorizontal className="w-3 h-3" />
                    <span>{viewMode === 'diff' ? 'Review Diff' : 'Ask AI'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Save / Notice Strip */}
            {saveNotice && (
              <div
                className={`shrink-0 flex items-center justify-between gap-2 px-4 py-1.5 text-[11px] border-b border-[var(--border-subtle)] ${
                  saveNotice.tone === 'ok'
                    ? 'bg-emerald-500/10 text-emerald-400'
                    : saveNotice.tone === 'warn'
                    ? 'bg-amber-500/10 text-amber-300'
                    : 'bg-red-500/10 text-red-300'
                }`}
              >
                <span>{saveNotice.text}</span>
                <button
                  type="button"
                  onClick={() => setSaveNotice(null)}
                  className="p-0.5 hover:opacity-80"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}

            {/* Find-in-File Bar */}
            {findOpen && viewMode === 'code' && !editing && (
              <div className="shrink-0 flex items-center gap-2 px-3.5 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                <input
                  ref={findInputRef}
                  type="text"
                  value={findQuery}
                  onChange={(e) => setFindQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && matchLineIndices.length > 0) {
                      e.preventDefault();
                      setActiveMatchIdx((idx) =>
                        e.shiftKey
                          ? (idx - 1 + matchLineIndices.length) % matchLineIndices.length
                          : (idx + 1) % matchLineIndices.length
                      );
                    }
                  }}
                  placeholder="Find in file..."
                  className="flex-1 min-w-0 bg-transparent text-xs font-mono text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setCaseSensitive((v) => !v)}
                  title="Match case"
                  className={`px-1.5 py-0.5 text-[11px] font-mono rounded-[var(--radius-sm)] border transition-colors ${
                    caseSensitive
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Aa
                </button>
                <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums min-w-[52px] text-right">
                  {findQuery
                    ? matchLineIndices.length > 0
                      ? `${(activeMatchIdx % matchLineIndices.length) + 1} / ${matchLineIndices.length}`
                      : '0 / 0'
                    : ''}
                </span>
                <div className="inline-flex items-center border border-[var(--border-subtle)] rounded-[var(--radius-sm)] overflow-hidden">
                  <button
                    type="button"
                    disabled={matchLineIndices.length === 0}
                    onClick={() =>
                      setActiveMatchIdx(
                        (idx) => (idx - 1 + matchLineIndices.length) % matchLineIndices.length
                      )
                    }
                    aria-label="Previous match"
                    className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={matchLineIndices.length === 0}
                    onClick={() =>
                      setActiveMatchIdx((idx) => (idx + 1) % matchLineIndices.length)
                    }
                    aria-label="Next match"
                    className="p-1 border-l border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFindOpen(false);
                    setFindQuery('');
                  }}
                  aria-label="Close find bar"
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Selected Lines Contextual Strip */}
            {selectionRange && viewMode === 'code' && !editing && (
              <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--accent-soft)] text-xs">
                <span className="font-mono text-[11px] text-[var(--text-primary)] tabular-nums">
                  {selectionRange.start === selectionRange.end
                    ? `Line ${selectionRange.start} selected`
                    : `Lines ${selectionRange.start}–${selectionRange.end} selected (${
                        selectionRange.end - selectionRange.start + 1
                      } lines)`}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => triggerCopy('selection', getSelectedText())}
                    className="text-[11px] font-medium text-[var(--text-primary)] hover:underline"
                  >
                    {copiedState === 'selection' ? 'Copied selection' : 'Copy lines'}
                  </button>
                  {onSendToChat && (
                    <>
                      <span className="text-[var(--text-muted)]">·</span>
                      <button
                        type="button"
                        onClick={handleAskAi}
                        className="text-[11px] font-medium text-[var(--text-primary)] hover:underline"
                      >
                        Ask AI about lines
                      </button>
                    </>
                  )}
                  <span className="text-[var(--text-muted)]">·</span>
                  <button
                    type="button"
                    onClick={() => setSelectionRange(null)}
                    className="text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}

            {/* Main Viewport Body */}
            {activeFile.loading ? (
              <div className="flex-1 flex items-center justify-center bg-[var(--bg-code)] text-xs font-mono text-[var(--text-muted)]">
                Loading {activeFile.path}...
              </div>
            ) : activeFile.error ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 bg-[var(--bg-code)] text-center">
                <p className="text-xs font-medium text-red-400 m-0">{activeFile.error}</p>
                <button
                  type="button"
                  onClick={handleReload}
                  className="mt-3 px-3 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  Retry
                </button>
              </div>
            ) : viewMode === 'diff' && hasDiff ? (
              <DiffViewer
                filePath={activeFile.path}
                language={langInfo.id}
                before={effectiveBefore}
                after={effectiveAfter}
                patch={effectivePatch}
              />
            ) : viewMode === 'preview' && langInfo.previewKind === 'markdown' ? (
              <div className="flex-1 overflow-y-auto p-6 bg-[var(--bg-canvas)]">
                <div className="max-w-3xl mx-auto">
                  <MarkdownRenderer content={activeFile.draftContent} />
                </div>
              </div>
            ) : viewMode === 'preview' && langInfo.previewKind === 'html' ? (
              <iframe
                title={activeFile.path}
                sandbox="allow-scripts"
                srcDoc={activeFile.draftContent}
                className="flex-1 w-full h-full border-0 bg-white"
              />
            ) : viewMode === 'preview' && langInfo.previewKind === 'json' && prettyJson ? (
              <div className="flex-1 overflow-auto bg-[var(--bg-code)] p-4 font-mono text-[12px] leading-[1.6]">
                {prettyJson.error && (
                  <div className="mb-3 px-3 py-1.5 rounded-[var(--radius-sm)] bg-red-500/10 border border-red-500/30 text-red-400 text-[11px]">
                    JSON syntax error: {prettyJson.error}
                  </div>
                )}
                {prettyJson.formatted.split('\n').map((line, i) => (
                  <div key={i} className="flex items-start">
                    <span className="w-11 shrink-0 pr-3 text-right text-[11px] text-[var(--text-muted)] select-none tabular-nums">
                      {i + 1}
                    </span>
                    <span className="whitespace-pre text-[var(--text-primary)]">
                      {renderHighlightedLine(line, 'json')}
                    </span>
                  </div>
                ))}
              </div>
            ) : editing ? (
              /* Synchronized Line-Numbered Code Editor */
              <div className="flex-1 flex min-h-0 overflow-hidden bg-[var(--bg-code)] font-mono text-[12.5px] leading-[1.65]">
                <div
                  ref={editGutterRef}
                  aria-hidden="true"
                  className="w-13 shrink-0 py-3 pr-3 text-right text-[11px] text-[var(--text-muted)] select-none tabular-nums border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 overflow-hidden"
                >
                  {lines.map((_, idx) => (
                    <div key={idx} className="leading-[1.65]">
                      {idx + 1}
                    </div>
                  ))}
                </div>
                <textarea
                  ref={editTextareaRef}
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
                  spellCheck={false}
                  className="flex-1 h-full resize-none py-3 px-4 bg-transparent text-[var(--text-primary)] outline-none leading-[1.65] whitespace-pre overflow-auto"
                />
              </div>
            ) : (
              /* Syntax-Highlighted Read-Only IDE Code View */
              <div
                ref={codeScrollRef}
                className="flex-1 min-h-0 overflow-auto bg-[var(--bg-code)] font-mono text-[12.5px] leading-[1.65] py-2"
              >
                <div className={wrap ? 'w-full' : 'min-w-max w-full'}>
                  {lines.map((line, idx) => {
                    const lineNo = idx + 1;
                    const isSelected =
                      selectionRange !== null &&
                      lineNo >= selectionRange.start &&
                      lineNo <= selectionRange.end;
                    const changeKind = lineChangeMap.get(lineNo);
                    const isActiveSearch = lineNo === activeMatchLine;

                    return (
                      <div
                        key={idx}
                        data-editor-line={lineNo}
                        style={{
                          backgroundColor: isSelected
                            ? 'var(--accent-soft)'
                            : isActiveSearch
                            ? 'var(--editor-line-highlight)'
                            : undefined,
                        }}
                        className="group flex items-stretch hover:bg-[var(--editor-line-highlight)]"
                      >
                        {/* Clickable Line Number Gutter + Git Change Bar */}
                        <button
                          type="button"
                          onClick={(e) => handleLineClick(lineNo, e.shiftKey)}
                          title="Click to select line, Shift+Click for range"
                          className="relative w-13 shrink-0 pr-3 pl-2 text-right text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] select-none tabular-nums border-r border-[var(--border-subtle)]/60 cursor-pointer"
                        >
                          {changeKind && (
                            <span
                              aria-hidden="true"
                              style={{
                                backgroundColor:
                                  changeKind === 'add'
                                    ? 'var(--diff-add-text)'
                                    : '#f59e0b',
                              }}
                              className="absolute right-0 top-0 bottom-0 w-[2px]"
                            />
                          )}
                          {lineNo}
                        </button>
                        <div
                          className={`flex-1 pl-4 pr-6 text-[var(--text-primary)] ${
                            wrap ? 'whitespace-pre-wrap break-all' : 'whitespace-pre'
                          }`}
                        >
                          {renderSyntaxTokens(
                            tokenizedLines[idx] || [],
                            findOpen ? findQuery : '',
                            caseSensitive,
                            isActiveSearch
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {activeFile.truncated && (
                    <div className="px-4 py-2 text-[11px] text-amber-400 border-t border-[var(--border-subtle)] mt-2">
                      File preview truncated at 256 KB by gateway.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Quiet IDE Bottom Status Bar */}
            <div className="shrink-0 flex items-center justify-between gap-4 px-3.5 py-1.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
              <div className="flex items-center gap-2 min-w-0 truncate">
                <span>{lines.length} lines</span>
                <span aria-hidden="true">·</span>
                <span>{formatByteSize(activeFile.size, activeFile.draftContent.length)}</span>
                <span aria-hidden="true">·</span>
                <span>UTF-8</span>
                {isDirty && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-400">Modified locally</span>
                  </>
                )}
                {!isDirty && activeFile.agentName && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Edited by {activeFile.agentName}</span>
                  </>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span>{langInfo.label}</span>
                <span aria-hidden="true">·</span>
                <span>{editing ? 'Edit' : viewMode === 'diff' ? 'Diff' : viewMode === 'preview' ? 'Preview' : 'Read'}</span>
                <span aria-hidden="true">·</span>
                <span>Wrap {wrap ? 'On' : 'Off'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
