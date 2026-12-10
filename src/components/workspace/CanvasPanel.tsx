import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Check,
  ChevronDown,
  Code2,
  Columns2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileDiff,
  FilePlus2,
  FileText,
  Globe,
  History,
  Monitor,
  Printer,
  RefreshCw,
  RotateCcw,
  SendHorizontal,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  Upload,
  WrapText,
  X,
} from 'lucide-react';
import { CanvasArtifact, CanvasArtifactKind, WorkspaceMode } from '../../types/gateway';
import { DiffViewer } from '../files/DiffViewer';
import { EditorCursorPosition, FileCodeViewer } from '../files/FileCodeViewer';
import { FileRichPreview, HtmlPreviewRuntimeError } from '../files/FileRichPreview';
import { FilePreviewKind, detectLanguage } from '../../lib/files/codeHighlighter';
import { computeLineDiff, getDiffStats } from '../../lib/files/diffEngine';
import { getFileMimeType, isBinaryPreviewFile, renderFileIcon } from '../../lib/files/fileIcons';
import { CustomSelect } from '../ui/CustomSelect';
import { useContextMenu } from '../ui/ContextMenuProvider';

interface ArtifactVersionSnapshot {
  version: number;
  content: string;
  savedAt: number;
  label: string;
}

interface CanvasPanelProps {
  mode: WorkspaceMode;
  artifacts: CanvasArtifact[];
  activeArtifactId: string | null;
  pendingLiveUrl?: { id: number; url: string } | null;
  onConsumePendingLiveUrl?: () => void;
  onSelectArtifact: (id: string) => void;
  onCreateArtifact: (artifact: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
  onUpdateArtifact: (id: string, patch: Partial<CanvasArtifact>) => void;
  onDeleteArtifact: (id: string) => void;
  onSendArtifactToPrompt: (artifact: CanvasArtifact) => void;
  onSendPromptToChat?: (prompt: string) => void;
  onClose: () => void;
}

const LIVE_URL_STORAGE_KEY = 'eay_canvas_live_url_v1';
const QUICK_LOCAL_PORTS = [3000, 5173, 8080, 4321];

function normalizeLiveUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'http://localhost:5173';
  if (/^:\d+/.test(trimmed)) return `http://localhost${trimmed}`;
  if (/^\d+$/.test(trimmed)) return `http://localhost:${trimmed}`;
  if (!/^https?:\/\//i.test(trimmed)) return `http://${trimmed}`;
  return trimmed;
}

function resolveCanvasPreviewKind(artifact: CanvasArtifact | null): FilePreviewKind {
  if (!artifact) return 'none';
  if (
    artifact.kind === 'html' ||
    artifact.kind === 'markdown' ||
    artifact.kind === 'svg' ||
    artifact.kind === 'csv' ||
    artifact.kind === 'image' ||
    artifact.kind === 'json' ||
    artifact.kind === 'pdf'
  ) {
    return artifact.kind;
  }
  const byTitle = detectLanguage(artifact.title);
  if (byTitle.previewKind !== 'none') return byTitle.previewKind;
  return detectLanguage(artifact.language || '').previewKind;
}

function previewKindToCanvasKind(pk: FilePreviewKind): CanvasArtifactKind {
  return pk === 'none' ? 'code' : pk;
}

function formatShortTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const CanvasPanel: React.FC<CanvasPanelProps> = ({
  mode,
  artifacts,
  activeArtifactId,
  pendingLiveUrl,
  onConsumePendingLiveUrl,
  onSelectArtifact,
  onCreateArtifact,
  onUpdateArtifact,
  onDeleteArtifact,
  onSendArtifactToPrompt,
  onSendPromptToChat,
  onClose,
}) => {
  const [viewMode, setViewMode] = useState<'code' | 'split' | 'diff' | 'preview'>('code');
  const [wrap, setWrap] = useState(false);
  const [copied, setCopied] = useState(false);
  const [cursorPos, setCursorPos] = useState<EditorCursorPosition>({ line: 1, col: 1 });
  const [liveUrlMode, setLiveUrlMode] = useState(false);
  const [liveUrlInput, setLiveUrlInput] = useState(() => {
    try {
      return localStorage.getItem(LIVE_URL_STORAGE_KEY) || 'http://localhost:5173';
    } catch {
      return 'http://localhost:5173';
    }
  });
  const [committedUrl, setCommittedUrl] = useState(() => normalizeLiveUrl(liveUrlInput));
  const [iframeReloadKey, setIframeReloadKey] = useState(0);
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [artifactViewport, setArtifactViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [artifactReloadKey, setArtifactReloadKey] = useState(0);
  const [issueNote, setIssueNote] = useState('');

  // Highlight & Ask AI state (line range selection in Code/Split mode)
  const [selectedLines, setSelectedLines] = useState<{ start: number; end: number } | null>(null);
  const [selectionPrompt, setSelectionPrompt] = useState('');

  // Runtime errors captured from sandboxed HTML preview
  const [runtimeErrors, setRuntimeErrors] = useState<HtmlPreviewRuntimeError[]>([]);

  // Per-artifact Version History (v1, v2, v3...)
  const versionsRef = useRef<Map<string, ArtifactVersionSnapshot[]>>(new Map());
  const [versionsTick, setVersionsTick] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [compareVersionIdx, setCompareVersionIdx] = useState<number>(0);
  const historyMenuRef = useRef<HTMLDivElement>(null);

  const uploadInputRef = useRef<HTMLInputElement>(null);
  const { openContextMenu } = useContextMenu();

  const applyLiveUrl = useCallback((raw: string) => {
    const normalized = normalizeLiveUrl(raw);
    setLiveUrlInput(normalized);
    setCommittedUrl(normalized);
    setIframeReloadKey((k) => k + 1);
    try {
      localStorage.setItem(LIVE_URL_STORAGE_KEY, normalized);
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Bridge external "Preview URL in Canvas" clicks from Markdown / Sources
  useEffect(() => {
    if (!pendingLiveUrl) return;
    setLiveUrlMode(true);
    applyLiveUrl(pendingLiveUrl.url);
    onConsumePendingLiveUrl?.();
  }, [pendingLiveUrl, applyLiveUrl, onConsumePendingLiveUrl]);

  const handleOpenUrlInLivePreview = useCallback(
    (url: string) => {
      setLiveUrlMode(true);
      applyLiveUrl(url);
    },
    [applyLiveUrl]
  );

  // Close version dropdown on outside click
  useEffect(() => {
    if (!historyOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (historyMenuRef.current && !historyMenuRef.current.contains(e.target as Node)) {
        setHistoryOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [historyOpen]);

  const sendPrompt = useCallback(
    (prompt: string) => {
      if (onSendPromptToChat) {
        onSendPromptToChat(prompt);
      } else {
        onSendArtifactToPrompt({
          id: 'canvas-note',
          title: 'canvas-prompt.md',
          language: 'markdown',
          kind: 'markdown',
          content: prompt,
          updatedAt: Date.now(),
        });
      }
    },
    [onSendPromptToChat, onSendArtifactToPrompt]
  );

  const handleSendLiveIssue = () => {
    const note = issueNote.trim();
    const prompt = note
      ? `[Live Preview @ ${committedUrl} (${viewport})]\n${note}`
      : `Inspect the live app running at ${committedUrl} (${viewport} viewport) and help me refine the UI.`;
    sendPrompt(prompt);
    setIssueNote('');
  };

  const lastAutoSwitchedIdRef = useRef<string | null>(null);
  const active = artifacts.find((a) => a.id === activeArtifactId) || artifacts[0] || null;

  // Record initial v1 snapshot and auto-capture external AI iterations per artifact
  const lastExternalTimestampRef = useRef<Map<string, number>>(new Map());
  const localEditFlagRef = useRef<boolean>(false);

  useEffect(() => {
    let changed = false;
    for (const art of artifacts) {
      if (isBinaryPreviewFile(art.title)) continue;
      const existing = versionsRef.current.get(art.id);
      if (!existing) {
        versionsRef.current.set(art.id, [
          {
            version: 1,
            content: art.content,
            savedAt: art.updatedAt || Date.now(),
            label: 'Initial',
          },
        ]);
        lastExternalTimestampRef.current.set(art.id, art.updatedAt || Date.now());
        changed = true;
      } else {
        const lastTs = lastExternalTimestampRef.current.get(art.id) || 0;
        const latest = existing[existing.length - 1];
        // If artifact was updated externally (e.g. AI generated a new revision) with different content
        if (
          !localEditFlagRef.current &&
          art.updatedAt > lastTs &&
          latest &&
          latest.content !== art.content
        ) {
          existing.push({
            version: existing.length + 1,
            content: art.content,
            savedAt: art.updatedAt,
            label: 'AI update',
          });
          if (existing.length > 20) existing.shift();
          lastExternalTimestampRef.current.set(art.id, art.updatedAt);
          changed = true;
        }
      }
    }
    localEditFlagRef.current = false;
    if (changed) setVersionsTick((t) => t + 1);
  }, [artifacts]);

  const activeVersions = useMemo(() => {
    void versionsTick;
    if (!active) return [] as ArtifactVersionSnapshot[];
    return versionsRef.current.get(active.id) || [];
  }, [active, versionsTick]);

  // Reset transient state when switching active artifact
  useEffect(() => {
    setSelectedLines(null);
    setSelectionPrompt('');
    setRuntimeErrors([]);
    setHistoryOpen(false);
    setCompareVersionIdx(0);
  }, [active?.id]);

  // Clear runtime errors whenever HTML content changes
  useEffect(() => {
    setRuntimeErrors([]);
  }, [active?.content, artifactReloadKey]);

  const effectivePreviewKind = useMemo(() => resolveCanvasPreviewKind(active), [active]);
  const isBinaryArtifact = Boolean(
    active &&
      (effectivePreviewKind === 'image' ||
        effectivePreviewKind === 'pdf' ||
        isBinaryPreviewFile(active.title))
  );

  const baselineContent = useMemo(() => {
    if (!active) return '';
    const snap = activeVersions[Math.min(compareVersionIdx, Math.max(0, activeVersions.length - 1))];
    return snap ? snap.content : active.content;
  }, [active, activeVersions, compareVersionIdx]);

  const diffStats = useMemo(() => {
    if (!active || isBinaryArtifact || baselineContent === active.content) return null;
    return getDiffStats(computeLineDiff(baselineContent, active.content));
  }, [active, isBinaryArtifact, baselineContent]);

  const hasChanges = Boolean(diffStats?.changed);

  const langInfo = useMemo(() => {
    if (!active) return { id: 'text', label: 'Plain Text', previewKind: 'none' as const };
    const byTitle = detectLanguage(active.title);
    if (byTitle.id !== 'text' || byTitle.previewKind !== 'none') return byTitle;
    return detectLanguage(active.language || 'text');
  }, [active]);

  const lines = useMemo(
    () => (active && !isBinaryArtifact ? active.content.replace(/\r\n/g, '\n').split('\n') : []),
    [active, isBinaryArtifact]
  );

  const lineChangeMap = useMemo(() => {
    const map = new Map<number, 'add' | 'mod'>();
    if (!active || !hasChanges) return map;
    const diff = computeLineDiff(baselineContent, active.content);
    for (let i = 0; i < diff.length; i++) {
      const cur = diff[i];
      if (cur.type === 'add' && cur.newLine !== null) {
        const prev = diff[i - 1];
        map.set(cur.newLine, prev && prev.type === 'del' ? 'mod' : 'add');
      }
    }
    return map;
  }, [active, baselineContent, hasChanges]);

  const canLivePreview = effectivePreviewKind !== 'none';
  const canSplitView = canLivePreview && !isBinaryArtifact;

  // Auto-select appropriate view mode when switching artifacts
  useEffect(() => {
    if (!active) return;
    if (lastAutoSwitchedIdRef.current !== active.id) {
      lastAutoSwitchedIdRef.current = active.id;
      if (
        effectivePreviewKind === 'image' ||
        effectivePreviewKind === 'svg' ||
        effectivePreviewKind === 'csv' ||
        effectivePreviewKind === 'pdf'
      ) {
        setViewMode('preview');
        return;
      }
      if (effectivePreviewKind === 'markdown' && mode === 'research') {
        setViewMode('preview');
        return;
      }
    }
    if (isBinaryArtifact && viewMode !== 'preview') {
      setViewMode('preview');
    } else if ((viewMode === 'preview' || viewMode === 'split') && !canLivePreview) {
      setViewMode('code');
    } else if (viewMode === 'diff' && !hasChanges) {
      setViewMode('code');
    }
  }, [active, effectivePreviewKind, isBinaryArtifact, canLivePreview, viewMode, hasChanges, mode]);

  const handleSaveManualSnapshot = () => {
    if (!active || isBinaryArtifact) return;
    const list = versionsRef.current.get(active.id) || [];
    const latest = list[list.length - 1];
    if (latest && latest.content === active.content) return;
    list.push({
      version: list.length + 1,
      content: active.content,
      savedAt: Date.now(),
      label: 'Snapshot',
    });
    if (list.length > 20) list.shift();
    versionsRef.current.set(active.id, list);
    setVersionsTick((t) => t + 1);
  };

  const handleRestoreVersion = (snap: ArtifactVersionSnapshot) => {
    if (!active) return;
    localEditFlagRef.current = true;
    onUpdateArtifact(active.id, { content: snap.content });
    setHistoryOpen(false);
  };

  const handleLineClick = useCallback((lineNo: number, shiftKey: boolean) => {
    setSelectedLines((prev) => {
      if (shiftKey && prev) {
        return {
          start: Math.min(prev.start, lineNo),
          end: Math.max(prev.end, lineNo),
        };
      }
      if (prev && prev.start === lineNo && prev.end === lineNo) {
        return null;
      }
      return { start: lineNo, end: lineNo };
    });
  }, []);

  const handleSendSelectionToChat = () => {
    if (!active || !selectedLines) return;
    const snippet = lines.slice(selectedLines.start - 1, selectedLines.end).join('\n');
    const rangeLabel =
      selectedLines.start === selectedLines.end
        ? `line ${selectedLines.start}`
        : `lines ${selectedLines.start}-${selectedLines.end}`;
    const instruction =
      selectionPrompt.trim() || `Review and improve ${rangeLabel} in ${active.title}.`;
    const prompt = `[Canvas Selection: \`${active.title}:${selectedLines.start}-${selectedLines.end}\`]\n${instruction}\n\n\`\`\`${langInfo.id}\n${snippet}\n\`\`\``;
    sendPrompt(prompt);
    setSelectionPrompt('');
    setSelectedLines(null);
  };

  const handleFixRuntimeErrorInChat = () => {
    if (!active || runtimeErrors.length === 0) return;
    const errList = runtimeErrors
      .slice(-4)
      .map((e) => `- ${e.message}${e.line ? ` (line ${e.line}${e.col ? `:${e.col}` : ''})` : ''}`)
      .join('\n');
    const prompt = `Fix the runtime error(s) in Canvas artifact \`${active.title}\`:\n${errList}\n\nCurrent code:\n\`\`\`${langInfo.id}\n${active.content.slice(0, 6000)}\n\`\`\``;
    sendPrompt(prompt);
  };

  const handleRuntimeError = useCallback((err: HtmlPreviewRuntimeError) => {
    setRuntimeErrors((prev) => {
      if (prev.some((p) => p.message === err.message && p.line === err.line)) {
        return prev;
      }
      return [...prev.slice(-9), err];
    });
  }, []);

  const handleUploadLocalFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const lang = detectLanguage(file.name);
    const kind = previewKindToCanvasKind(lang.previewKind);
    const mimeType = file.type || getFileMimeType(file.name);

    if (isBinaryPreviewFile(file.name)) {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      }).catch(() => '');
      onCreateArtifact({
        title: file.name,
        language: lang.id,
        kind,
        content: '',
        dataUrl,
        mimeType,
      });
      setViewMode('preview');
    } else {
      const content = await file.text().catch(() => '');
      onCreateArtifact({
        title: file.name,
        language: lang.id,
        kind,
        content,
        mimeType,
      });
      setViewMode(lang.previewKind !== 'none' ? 'preview' : 'code');
    }
    e.target.value = '';
  };

  const handleCreateDefault = () => {
    if (mode === 'research' || mode === 'writing') {
      onCreateArtifact({
        title: mode === 'research' ? 'research-brief.md' : 'draft.md',
        language: 'markdown',
        kind: 'markdown',
        content:
          mode === 'research'
            ? '# Research Brief\n\n## Core Question\n\n## Key Findings\n- \n\n## Sources & Trade-offs\n'
            : '# Document Title\n\nWrite or refine your draft here, or pin assistant responses directly into this canvas.\n',
      });
      setViewMode('split');
    } else {
      onCreateArtifact({
        title: 'prototype.html',
        language: 'html',
        kind: 'html',
        content: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <style>
      body { margin: 0; font-family: system-ui, sans-serif; background: #09090b; color: #f4f4f5; display: grid; place-items: center; min-height: 100vh; }
      .box { padding: 2rem; border: 1px solid #27272a; border-radius: 10px; max-width: 420px; }
      h1 { margin: 0 0 0.5rem; font-size: 1.25rem; }
      p { margin: 0; color: #a1a1aa; font-size: 0.9rem; line-height: 1.5; }
    </style>
  </head>
  <body>
    <div class="box">
      <h1>Live Vibe Canvas</h1>
      <p>Use Split mode to edit HTML/CSS/JS side-by-side with live preview and automatic runtime error capture.</p>
    </div>
  </body>
</html>`,
      });
      setViewMode('split');
    }
  };

  const handleCopy = () => {
    if (!active || isBinaryArtifact) return;
    navigator.clipboard.writeText(active.content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const handleDownload = () => {
    if (!active) return;
    if (active.dataUrl) {
      const a = document.createElement('a');
      a.href = active.dataUrl;
      a.download = active.title || 'artifact';
      a.click();
      return;
    }
    const blob = new Blob([active.content], {
      type: active.mimeType || 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = active.title || 'artifact.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = () => {
    if (!active || isBinaryArtifact) return;
    const win = window.open('', '_blank', 'width=900,height=720');
    if (!win) return;
    const title = active.title || 'Document';
    const isHtml = effectivePreviewKind === 'html' || effectivePreviewKind === 'svg';
    const escapeHtml = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const bodyHtml = isHtml
      ? active.content
      : `<pre style="white-space:pre-wrap;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif;line-height:1.6;font-size:13px;">${escapeHtml(active.content)}</pre>`;
    win.document.open();
    win.document.write(
      `<!doctype html><html><head><meta charset="utf-8"/><title>${escapeHtml(title)}</title><style>@page{margin:16mm;}body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;max-width:820px;margin:24px auto;padding:0 16px;}</style></head><body>${bodyHtml}</body></html>`
    );
    win.document.close();
    win.focus();
    window.setTimeout(() => win.print(), 200);
  };

  const currentVersionNumber = activeVersions.length || 1;
  const showHtmlViewportBar =
    effectivePreviewKind === 'html' && (viewMode === 'preview' || viewMode === 'split');

  return (
    <aside className="w-full flex flex-col h-full border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] min-w-0">
      <input
        ref={uploadInputRef}
        type="file"
        onChange={handleUploadLocalFile}
        className="hidden"
      />

      {/* Top tab bar */}
      <div className="shrink-0 h-9 flex items-center justify-between gap-2 px-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="flex items-center gap-1 overflow-x-auto min-w-0">
          <button
            type="button"
            onClick={() => setLiveUrlMode((v) => !v)}
            title="Live Localhost / Web URL Preview"
            className={`h-7 inline-flex items-center gap-1.5 px-2.5 text-[11.5px] rounded-[var(--radius-sm)] transition-colors shrink-0 cursor-pointer whitespace-nowrap ${
              liveUrlMode
                ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium border border-[var(--accent)]/50'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <Globe className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />
            <span>Live URL</span>
          </button>
          {artifacts.map((art) => {
            const isSelected = !liveUrlMode && active?.id === art.id;
            const artSnaps = versionsRef.current.get(art.id);
            const artBaseline = artSnaps?.[0]?.content;
            const artModified =
              !isBinaryPreviewFile(art.title) &&
              artBaseline !== undefined &&
              artBaseline !== art.content;
            return (
              <div
                key={art.id}
                onContextMenu={(ev) => {
                  openContextMenu(ev, {
                    title: art.title,
                    subtitle: `Canvas · ${art.kind}`,
                    items: [
                      {
                        id: 'canvas-ask-ai',
                        label: 'Attach to Chat (Ask AI)',
                        icon: <SendHorizontal className="w-3.5 h-3.5 text-[var(--accent)]" />,
                        onSelect: () => onSendArtifactToPrompt(art),
                      },
                      {
                        id: 'canvas-copy',
                        label: 'Copy Content',
                        disabled: Boolean(art.dataUrl && !art.content),
                        icon: <Copy className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
                        onSelect: () => {
                          void navigator.clipboard?.writeText(art.content).catch(() => {});
                        },
                      },
                      { type: 'separator', id: 'sep-canvas-del' },
                      {
                        id: 'canvas-delete',
                        label: 'Delete Artifact',
                        danger: true,
                        icon: <Trash2 className="w-3.5 h-3.5" />,
                        onSelect: () => onDeleteArtifact(art.id),
                      },
                    ],
                  });
                }}
                className={`group h-7 flex items-center gap-1.5 px-2.5 text-[11.5px] rounded-[var(--radius-sm)] transition-colors shrink-0 ${
                  isSelected
                    ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] font-medium border border-[var(--border-subtle)] shadow-2xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setLiveUrlMode(false);
                    onSelectArtifact(art.id);
                  }}
                  className="flex items-center gap-1.5 max-w-[150px] truncate cursor-pointer"
                >
                  {renderFileIcon(art.title, 'w-3.5 h-3.5 shrink-0')}
                  <span className="truncate">{art.title}</span>
                  {artModified && (
                    <span title="Modified in session" className="text-[10px] text-amber-400 shrink-0">
                      ●
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteArtifact(art.id)}
                  aria-label={`Close ${art.title}`}
                  className="p-0.5 text-[var(--text-muted)] hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
          <button
            type="button"
            onClick={handleCreateDefault}
            title="New canvas file or note"
            className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors shrink-0 cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => uploadInputRef.current?.click()}
            title="Open local file in Canvas (Image, SVG, CSV, PDF, Code)"
            className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close canvas"
          className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Live Localhost / Web URL Preview Mode */}
      {liveUrlMode ? (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="shrink-0 px-3 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-1.5">
            <div className="flex items-center gap-1.5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  applyLiveUrl(liveUrlInput);
                }}
                className="flex-1 flex items-center gap-1.5 min-w-0"
              >
                <input
                  type="text"
                  value={liveUrlInput}
                  onChange={(e) => setLiveUrlInput(e.target.value)}
                  placeholder="http://localhost:5173 or https://..."
                  aria-label="Live preview URL"
                  className="flex-1 min-w-0 px-2.5 py-1 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer shrink-0"
                >
                  Go
                </button>
              </form>

              <button
                type="button"
                onClick={() => setIframeReloadKey((k) => k + 1)}
                title="Reload preview"
                className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>

              <div className="flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                {(
                  [
                    { id: 'desktop', icon: Monitor, title: 'Desktop (100%)' },
                    { id: 'tablet', icon: Tablet, title: 'Tablet (768px)' },
                    { id: 'mobile', icon: Smartphone, title: 'Mobile (390px)' },
                  ] as const
                ).map(({ id, icon: Icon, title }) => (
                  <button
                    key={id}
                    type="button"
                    title={title}
                    onClick={() => setViewport(id)}
                    className={`p-1 rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                      viewport === id
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                ))}
              </div>

              <a
                href={committedUrl}
                target="_blank"
                rel="noreferrer"
                title="Open in external browser"
                className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="flex items-center gap-1.5 text-[10.5px] font-mono text-[var(--text-muted)] overflow-x-auto">
              <span className="shrink-0">Quick ports:</span>
              {QUICK_LOCAL_PORTS.map((port) => {
                const url = `http://localhost:${port}`;
                const activePort = committedUrl === url;
                return (
                  <button
                    key={port}
                    type="button"
                    onClick={() => applyLiveUrl(url)}
                    className={`px-1.5 py-0.5 rounded border transition-colors cursor-pointer shrink-0 ${
                      activePort
                        ? 'border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    :{port}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex-1 min-h-0 bg-[var(--bg-code)] flex items-stretch justify-center overflow-auto p-2">
            <div
              className="h-full bg-white rounded-[var(--radius-sm)] overflow-hidden border border-[var(--border-subtle)] shadow-md transition-[width] duration-200"
              style={{
                width:
                  viewport === 'mobile'
                    ? '390px'
                    : viewport === 'tablet'
                      ? '768px'
                      : '100%',
                maxWidth: '100%',
              }}
            >
              <iframe
                key={`${committedUrl}-${iframeReloadKey}`}
                src={committedUrl}
                title={`Live preview ${committedUrl}`}
                className="w-full h-full border-0 bg-white"
              />
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendLiveIssue();
            }}
            className="shrink-0 p-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center gap-2"
          >
            <input
              type="text"
              value={issueNote}
              onChange={(e) => setIssueNote(e.target.value)}
              placeholder="Describe UI bug or change on this page to send to Chat…"
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer shrink-0"
            >
              <SendHorizontal className="w-3.5 h-3.5" />
              <span>Send to Agent</span>
            </button>
          </form>
        </div>
      ) : !active ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
          <div className="w-10 h-10 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-center mb-3">
            {mode === 'research' || mode === 'writing' ? (
              <FileText className="w-5 h-5 text-[var(--text-secondary)]" />
            ) : (
              <Code2 className="w-5 h-5 text-[var(--text-secondary)]" />
            )}
          </div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)] m-0">
            {mode === 'research'
              ? 'Research Scratchpad'
              : mode === 'writing'
                ? 'Editorial Scratchpad'
                : 'AI Artifacts & Live Preview'}
          </h3>
          <p className="mt-1.5 text-xs text-[var(--text-muted)] max-w-xs leading-relaxed">
            Edit code side-by-side with live preview, track version snapshots, catch runtime errors, or preview URLs directly beside chat.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={handleCreateDefault}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>
                {mode === 'research'
                  ? 'New Research Brief'
                  : mode === 'writing'
                    ? 'New Markdown Draft'
                    : 'New HTML Prototype'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setLiveUrlMode(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />
              <span>Live URL</span>
            </button>
            <button
              type="button"
              onClick={() => uploadInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Open File</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* File toolbar */}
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
      )}
    </aside>
  );
};
