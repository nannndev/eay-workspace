import React, { useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  FilePlus2,
  FileText,
  SendHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { CanvasArtifact, WorkspaceMode } from '../types/gateway';
import { MarkdownRenderer } from './MarkdownRenderer';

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
  const [viewMode, setViewMode] = useState<'edit' | 'preview'>('edit');
  const [copied, setCopied] = useState(false);

  const active = artifacts.find((a) => a.id === activeArtifactId) || artifacts[0] || null;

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
                  className="flex items-center gap-1.5 max-w-[140px] truncate"
                >
                  {art.kind === 'markdown' ? (
                    <FileText className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                  ) : (
                    <Code2 className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                  )}
                  <span className="truncate">{art.title}</span>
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
          <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="flex items-center gap-2 min-w-0">
              <input
                type="text"
                value={active.title}
                onChange={(e) => onUpdateArtifact(active.id, { title: e.target.value })}
                aria-label="Artifact filename"
                className="w-40 px-2 py-1 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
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
                <option value="html">HTML Preview</option>
                <option value="markdown">Markdown</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {canLivePreview && (
                <div className="flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] mr-1">
                  <button
                    type="button"
                    onClick={() => setViewMode('edit')}
                    className={`inline-flex items-center gap-1 px-2 py-1 text-xs rounded-[var(--radius-sm)] transition-colors whitespace-nowrap ${
                      viewMode === 'edit'
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Code2 className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('preview')}
                    className={`inline-flex items-center gap-1 px-2 py-1 text-xs rounded-[var(--radius-sm)] transition-colors whitespace-nowrap ${
                      viewMode === 'preview'
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Eye className="w-3 h-3" />
                    <span>Preview</span>
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => onSendArtifactToPrompt(active)}
                title="Attach this canvas file to your next message"
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap"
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
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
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

          {/* Editor / Preview body */}
          <div className="flex-1 min-h-0 overflow-hidden bg-[var(--bg-code)]">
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
            ) : (
              <textarea
                value={active.content}
                onChange={(e) => onUpdateArtifact(active.id, { content: e.target.value })}
                spellCheck={active.kind === 'markdown'}
                className="w-full h-full resize-none p-4 bg-transparent text-[13px] leading-relaxed font-mono text-[var(--text-primary)] outline-none"
              />
            )}
          </div>

          {/* Quiet footer metadata */}
          <div className="px-3.5 py-1.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
            <span>
              {active.content.split('\n').length} lines · {active.content.length} chars
            </span>
            <span>{active.language}</span>
          </div>
        </>
      )}
    </aside>
  );
};
