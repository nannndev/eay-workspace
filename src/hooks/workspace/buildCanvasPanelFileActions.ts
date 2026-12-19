import React from 'react';
import { CanvasArtifact, WorkspaceMode } from '../../types/gateway';
import { FilePreviewKind, detectLanguage } from '../../lib/files/codeHighlighter';
import { getFileMimeType, isBinaryPreviewFile } from '../../lib/files/fileIcons';
import { CanvasViewMode, previewKindToCanvasKind } from '../../lib/workspace/canvasPanelUtils';

interface BuildCanvasPanelFileActionsArgs {
  mode: WorkspaceMode;
  active: CanvasArtifact | null;
  isBinaryArtifact: boolean;
  effectivePreviewKind: FilePreviewKind;
  onCreateArtifact: (artifact: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
  setViewMode: React.Dispatch<React.SetStateAction<CanvasViewMode>>;
  setCopied: React.Dispatch<React.SetStateAction<boolean>>;
}

/** Upload, create, copy, download and print handlers for the Canvas panel. Holds no React state. */
export function buildCanvasPanelFileActions({
  mode,
  active,
  isBinaryArtifact,
  effectivePreviewKind,
  onCreateArtifact,
  setViewMode,
  setCopied,
}: BuildCanvasPanelFileActionsArgs) {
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

  return {
    handleUploadLocalFile,
    handleCreateDefault,
    handleCopy,
    handleDownload,
    handleExportPdf,
  };
}
