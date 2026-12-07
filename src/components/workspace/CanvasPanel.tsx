import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileDiff,
  FilePlus2,
  FileText,
  Globe,
  Monitor,
  Printer,
  RefreshCw,
  RotateCcw,
  SendHorizontal,
  Smartphone,
  Tablet,
  Trash2,
  Upload,
  WrapText,
  X,
} from 'lucide-react';
import { CanvasArtifact, CanvasArtifactKind, WorkspaceMode } from '../../types/gateway';
import { DiffViewer } from '../files/DiffViewer';
import { EditorCursorPosition, FileCodeViewer } from '../files/FileCodeViewer';
import { FileRichPreview } from '../files/FileRichPreview';
import { FilePreviewKind, detectLanguage } from '../../lib/files/codeHighlighter';
import { computeLineDiff, getDiffStats } from '../../lib/files/diffEngine';
import { getFileMimeType, isBinaryPreviewFile, renderFileIcon } from '../../lib/files/fileIcons';
import { CustomSelect } from '../ui/CustomSelect';
import { useContextMenu } from '../ui/ContextMenuProvider';

interface CanvasPanelProps {
  mode: WorkspaceMode;
  artifacts: CanvasArtifact[];
  activeArtifactId: string | null;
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

export const CanvasPanel: React.FC<CanvasPanelProps> = ({
  mode,
  artifacts,
  activeArtifactId,
  onSelectArtifact,
  onCreateArtifact,
  onUpdateArtifact,
  onDeleteArtifact,
  onSendArtifactToPrompt,
  onSendPromptToChat,
  onClose,
}) => {
  const [viewMode, setViewMode] = useState<'code' | 'diff' | 'preview'>('code');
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
  const [issueNote, setIssueNote] = useState('');
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const { openContextMenu } = useContextMenu();

  const applyLiveUrl = (raw: string) => {
    const normalized = normalizeLiveUrl(raw);
    setLiveUrlInput(normalized);
    setCommittedUrl(normalized);
    setIframeReloadKey((k) => k + 1);
    try {
      localStorage.setItem(LIVE_URL_STORAGE_KEY, normalized);
    } catch {
      // Ignore storage errors
    }
  };

  const handleSendLiveIssue = () => {
    const note = issueNote.trim();
    const prompt = note
      ? `[Live Preview @ ${committedUrl} (${viewport})]\n${note}`
      : `Inspect the live app running at ${committedUrl} (${viewport} viewport) and help me refine the UI.`;
    if (onSendPromptToChat) {
      onSendPromptToChat(prompt);
    } else {
      onSendArtifactToPrompt({
        id: 'live-preview',
        title: 'live-preview-note.md',
        language: 'markdown',
        kind: 'markdown',
        content: prompt,
        updatedAt: Date.now(),
      });
    }
    setIssueNote('');
  };
  const lastAutoSwitchedIdRef = useRef<string | null>(null);

  // Store initial content snapshot per artifact so we can always show real Changes (Diff)
  const baselinesRef = useRef<Map<string, string>>(new Map());

  const active = artifacts.find((a) => a.id === activeArtifactId) || artifacts[0] || null;

  useEffect(() => {
    for (const art of artifacts) {
      if (!baselinesRef.current.has(art.id)) {
        baselinesRef.current.set(art.id, art.content);
      }
    }
  }, [artifacts]);

  const effectivePreviewKind = useMemo(() => resolveCanvasPreviewKind(active), [active]);
  const isBinaryArtifact = Boolean(
    active &&
      (effectivePreviewKind === 'image' ||
        effectivePreviewKind === 'pdf' ||
        isBinaryPreviewFile(active.title))
  );

  const baselineContent = active
    ? baselinesRef.current.get(active.id) ?? active.content
    : '';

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

  // Compute gutter change indicators when artifact has edits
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

  // Auto-select Preview when switching to visual/data artifacts (image, svg, csv, pdf)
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
    }
    if (isBinaryArtifact && viewMode !== 'preview') {
      setViewMode('preview');
    } else if (viewMode === 'preview' && !canLivePreview) {
      setViewMode('code');
    } else if (viewMode === 'diff' && !hasChanges) {
      setViewMode('code');
    }
  }, [active, effectivePreviewKind, isBinaryArtifact, canLivePreview, viewMode, hasChanges]);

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
      <p>Switch to Preview to render HTML, SVG, CSV tables, images, JSON, or Markdown directly inside your workspace.</p>
    </div>
  </body>
</html>`,
      });
    }
    setViewMode('code');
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

  return (
    <aside className="w-full flex flex-col h-full border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] min-w-0">
      {/* Hidden local file uploader for Canvas */}
      <input
        ref={uploadInputRef}
        type="file"
        onChange={handleUploadLocalFile}
        className="hidden"
      />

      {/* Top tab bar (pixel-aligned h-9 with WorkspaceTabBar) */}
      <div className="shrink-0 h-9 flex items-center justify-between gap-2 px-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="flex items-center gap-1 overflow-x-auto min-w-0">
          <button
            type="button"
            onClick={() => setLiveUrlMode((v) => !v)}
            title="Live Localhost / Dev Server Preview"
            className={`h-7 inline-flex items-center gap-1.5 px-2.5 text-[11.5px] rounded-[var(--radius-sm)] transition-colors shrink-0 cursor-pointer ${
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
            const artBaseline = baselinesRef.current.get(art.id);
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
                  className="flex items-center gap-1.5 max-w-[150px] truncate"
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
                  className="p-0.5 text-[var(--text-muted)] hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity"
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
            className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors shrink-0"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => uploadInputRef.current?.click()}
            title="Open local file in Canvas (Image, SVG, CSV, PDF, Code)"
            className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close canvas"
          className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Live Localhost / Dev Server Mode */}
      {liveUrlMode ? (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {/* Browser Address & Viewport Bar */}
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
                  placeholder="http://localhost:5173"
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

          {/* Responsive Iframe Stage */}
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

          {/* Prompt Bridge Footer */}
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
            Pin HTML prototypes, SVGs, CSVs, Markdown drafts, or preview a running localhost dev server right beside chat.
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
              <span>Live Localhost</span>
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
                className="w-36 px-2 py-1 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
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
            </div>

            <div className="flex items-center gap-1 shrink-0 flex-wrap">
              {/* View Switcher: Preview | Code | Diff */}
              <div className="flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                {canLivePreview && (
                  <button
                    type="button"
                    onClick={() => setViewMode('preview')}
                    className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[var(--radius-sm)] transition-colors whitespace-nowrap ${
                      viewMode === 'preview'
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Eye className="w-3 h-3" />
                    <span>Preview</span>
                  </button>
                )}
                {!isBinaryArtifact && (
                  <button
                    type="button"
                    onClick={() => setViewMode('code')}
                    className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[var(--radius-sm)] transition-colors whitespace-nowrap ${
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
                    className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[var(--radius-sm)] transition-colors whitespace-nowrap ${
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
                  onClick={() => onUpdateArtifact(active.id, { content: baselineContent })}
                  title="Revert to initial snapshot"
                  className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-amber-400 hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}

              {viewMode === 'code' && !isBinaryArtifact && (
                <button
                  type="button"
                  onClick={() => setWrap((v) => !v)}
                  title="Toggle word wrap"
                  className={`p-1.5 rounded-[var(--radius-sm)] transition-colors ${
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
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap"
              >
                <SendHorizontal className="w-3 h-3" />
                <span>Ask AI</span>
              </button>

              {!isBinaryArtifact && (
                <button
                  type="button"
                  onClick={handleCopy}
                  title="Copy content"
                  className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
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
                  className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={handleDownload}
                title="Download file"
                className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDeleteArtifact(active.id)}
                title="Delete file"
                className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-red-400 hover:bg-[var(--bg-hover)] transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Editor / Diff / Rich Preview body */}
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[var(--bg-code)]">
            {viewMode === 'preview' && canLivePreview ? (
              <FileRichPreview
                path={active.title}
                content={active.content}
                dataUrl={active.dataUrl}
                mimeType={active.mimeType}
                previewKind={effectivePreviewKind}
                onOpenCode={!isBinaryArtifact ? () => setViewMode('code') : undefined}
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
                ariaLabel={`Edit ${active.title}`}
                onUpdateDraft={(next) => onUpdateArtifact(active.id, { content: next })}
                onCursorChange={setCursorPos}
              />
            )}
          </div>

          {/* Quiet footer metadata */}
          <div className="shrink-0 h-7 px-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
            <span className="truncate">
              Scratchpad · Session only
              {isBinaryArtifact
                ? ` · ${active.mimeType || 'Binary asset'}`
                : ` · ${lines.length} lines · ${active.content.length} chars${hasChanges ? ' · edited' : ''}`}
            </span>
            <span className="shrink-0 flex items-center gap-2">
              {!isBinaryArtifact && viewMode === 'code' && (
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
