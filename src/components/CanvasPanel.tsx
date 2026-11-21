import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  FileDiff,
  FilePlus2,
  FileText,
  Pencil,
  RotateCcw,
  SendHorizontal,
  Trash2,
  WrapText,
  X,
} from 'lucide-react';
import { CanvasArtifact, WorkspaceMode } from '../types/gateway';
import { MarkdownRenderer } from './MarkdownRenderer';
import { DiffViewer } from './DiffViewer';
import { detectLanguage, renderHighlightedLine } from '../lib/codeHighlighter';
import { computeLineDiff, getDiffStats } from '../lib/diffEngine';
import { renderFileIcon } from './FileEditorModal';

interface CanvasPanelProps {
  mode: WorkspaceMode;
  artifacts: CanvasArtifact[];
  activeArtifactId: string | null;
  onSelectArtifact: (id: string) => void;
  onCreateArtifact: (artifact: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
  onUpdateArtifact: (id: string, patch: Partial<CanvasArtifact>) => void;
  onDeleteArtifact: (id: string) => void;
  onSendArtifactToPrompt: (artifact: CanvasArtifact) => void;
  onClose: () => void;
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
  onClose,
}) => {
  const [viewMode, setViewMode] = useState<'read' | 'edit' | 'diff' | 'preview'>('read');
  const [wrap, setWrap] = useState(false);
  const [copied, setCopied] = useState(false);
  const gutterRef = useRef<HTMLDivElement>(null);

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

  const baselineContent = active
    ? baselinesRef.current.get(active.id) ?? active.content
    : '';

  const diffStats = useMemo(() => {
    if (!active || baselineContent === active.content) return null;
    return getDiffStats(computeLineDiff(baselineContent, active.content));
  }, [active, baselineContent]);

  const hasChanges = Boolean(diffStats?.changed);

  const langInfo = useMemo(() => {
    if (!active) return { id: 'text', label: 'Plain Text', previewKind: 'none' as const };
    const byTitle = detectLanguage(active.title);
    if (byTitle.id !== 'text') return byTitle;
    return detectLanguage(active.language || 'text');
  }, [active]);

  const lines = useMemo(
    () => (active ? active.content.replace(/\r\n/g, '\n').split('\n') : []),
    [active]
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

  // If switching to an artifact without preview or diff, fall back gracefully
  useEffect(() => {
    if (!active) return;
    if (viewMode === 'preview' && active.kind !== 'html' && active.kind !== 'markdown') {
      setViewMode('read');
    } else if (viewMode === 'diff' && !hasChanges) {
      setViewMode('read');
    }
  }, [active, viewMode, hasChanges]);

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
      <p>Switch to Preview to render HTML/CSS/JS prototypes directly inside your workspace.</p>
    </div>
  </body>
</html>`,
      });
    }
    setViewMode('edit');
  };

  const handleCopy = () => {
    if (!active) return;
    navigator.clipboard.writeText(active.content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const handleDownload = () => {
    if (!active) return;
    const blob = new Blob([active.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = active.title || 'artifact.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const canLivePreview = active && (active.kind === 'html' || active.kind === 'markdown');

  return (
    <aside className="flex flex-col h-full border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] min-w-0">
      {/* Top tab bar */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
        <div className="flex items-center gap-1 overflow-x-auto min-w-0">
          {artifacts.map((art) => {
            const isSelected = active?.id === art.id;
            const artBaseline = baselinesRef.current.get(art.id);
            const artModified = artBaseline !== undefined && artBaseline !== art.content;
            return (
              <div
                key={art.id}
                className={`group flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] transition-colors shrink-0 ${
                  isSelected
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectArtifact(art.id)}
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

      {/* Empty canvas state */}
      {!active ? (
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
              ? 'Research Synthesis Canvas'
              : mode === 'writing'
              ? 'Editorial Draft Canvas'
              : 'Lightweight Code & Preview Canvas'}
          </h3>
          <p className="mt-1.5 text-xs text-[var(--text-muted)] max-w-xs leading-relaxed">
            Click Canvas or Preview on any code block in chat, or start a scratchpad file here to
            iterate alongside your model.
          </p>
          <button
            type="button"
            onClick={handleCreateDefault}
            className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity whitespace-nowrap"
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
        </div>
      ) : (
        <>
          {/* File toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="flex items-center gap-1.5 min-w-0">
              <input
                type="text"
                value={active.title}
                onChange={(e) => onUpdateArtifact(active.id, { title: e.target.value })}
                aria-label="Artifact filename"
                className="w-36 px-2 py-1 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              />
              <select
                value={active.kind}
                onChange={(e) => {
                  const kind = e.target.value as CanvasArtifact['kind'];
                  onUpdateArtifact(active.id, {
                    kind,
                    language: kind === 'html' ? 'html' : kind === 'markdown' ? 'markdown' : active.language,
                  });
                }}
                aria-label="Artifact type"
                className="px-2 py-1 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-secondary)] outline-none"
              >
                <option value="code">Code</option>
                <option value="html">HTML</option>
                <option value="markdown">Markdown</option>
              </select>
            </div>

            <div className="flex items-center gap-1 shrink-0 flex-wrap">
              {/* View Switcher: Code | Edit | Diff | Preview */}
              <div className="flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => setViewMode('read')}
                  className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[var(--radius-sm)] transition-colors whitespace-nowrap ${
                    viewMode === 'read'
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Code2 className="w-3 h-3" />
                  <span>Code</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('edit')}
                  className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[var(--radius-sm)] transition-colors whitespace-nowrap ${
                    viewMode === 'edit'
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Pencil className="w-3 h-3" />
                  <span>Edit</span>
                </button>
                {hasChanges && (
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
                      <span style={{ color: 'var(--diff-add-text)' }}>+{diffStats?.added}</span>
                      {' '}
                      <span style={{ color: 'var(--diff-del-text)' }}>-{diffStats?.removed}</span>
                    </span>
                  </button>
                )}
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
              </div>

              {hasChanges && (
                <button
                  type="button"
                  onClick={() => onUpdateArtifact(active.id, { content: baselineContent })}
                  title="Revert to initial snapshot"
                  className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-amber-400 hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}

              {viewMode === 'read' && (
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

              <button
                type="button"
                onClick={handleCopy}
                title="Copy content"
                className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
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

          {/* Editor / Diff / Preview body */}
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[var(--bg-code)]">
            {viewMode === 'preview' && active.kind === 'html' ? (
              <iframe
                title={active.title}
                sandbox="allow-scripts"
                srcDoc={active.content}
                className="w-full h-full border-0 bg-white"
              />
            ) : viewMode === 'preview' && active.kind === 'markdown' ? (
              <div className="h-full overflow-y-auto p-6 bg-[var(--bg-canvas)]">
                <MarkdownRenderer content={active.content} />
              </div>
            ) : viewMode === 'diff' && hasChanges ? (
              <DiffViewer
                filePath={active.title}
                language={langInfo.id}
                before={baselineContent}
                after={active.content}
                compact
              />
            ) : viewMode === 'edit' ? (
              <div className="flex-1 flex min-h-0 overflow-hidden font-mono text-[12.5px] leading-[1.65]">
                <div
                  ref={gutterRef}
                  aria-hidden="true"
                  className="w-11 shrink-0 py-3 pr-2.5 text-right text-[11px] text-[var(--text-muted)] select-none tabular-nums border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 overflow-hidden"
                >
                  {lines.map((_, idx) => (
                    <div key={idx} className="leading-[1.65]">
                      {idx + 1}
                    </div>
                  ))}
                </div>
                <textarea
                  value={active.content}
                  onChange={(e) => onUpdateArtifact(active.id, { content: e.target.value })}
                  onScroll={(e) => {
                    if (gutterRef.current) gutterRef.current.scrollTop = e.currentTarget.scrollTop;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Tab') {
                      e.preventDefault();
                      const el = e.currentTarget;
                      const start = el.selectionStart;
                      const end = el.selectionEnd;
                      const next =
                        active.content.slice(0, start) + '  ' + active.content.slice(end);
                      onUpdateArtifact(active.id, { content: next });
                      requestAnimationFrame(() => {
                        el.selectionStart = el.selectionEnd = start + 2;
                      });
                    }
                  }}
                  spellCheck={active.kind === 'markdown'}
                  className="flex-1 h-full resize-none py-3 px-3.5 bg-transparent text-[var(--text-primary)] outline-none leading-[1.65] whitespace-pre overflow-auto"
                />
              </div>
            ) : (
              /* Highlighted IDE Read View */
              <div className="flex-1 min-h-0 overflow-auto py-2 font-mono text-[12.5px] leading-[1.65]">
                <div className={wrap ? 'w-full' : 'min-w-max w-full'}>
                  {lines.map((line, idx) => {
                    const lineNo = idx + 1;
                    const changeKind = lineChangeMap.get(lineNo);
                    return (
                      <div
                        key={idx}
                        className="flex items-stretch hover:bg-[var(--editor-line-highlight)]"
                      >
                        <span className="relative w-11 shrink-0 pr-2.5 pl-1.5 text-right text-[11px] text-[var(--text-muted)] select-none tabular-nums border-r border-[var(--border-subtle)]/60">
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
                        </span>
                        <span
                          className={`flex-1 pl-3.5 pr-4 text-[var(--text-primary)] ${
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

          {/* Quiet footer metadata */}
          <div className="px-3.5 py-1.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
            <span>
              {lines.length} lines · {active.content.length} chars
              {hasChanges && ' · modified'}
            </span>
            <span>{langInfo.label}</span>
          </div>
        </>
      )}
    </aside>
  );
};
