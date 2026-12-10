import React, { useEffect, useId, useMemo } from 'react';
import {
  AlertCircle,
  Download,
  Maximize2,
} from 'lucide-react';
import { FilePreviewKind, renderHighlightedLine } from '../../lib/files/codeHighlighter';
import { getFileMimeType } from '../../lib/files/fileIcons';
import { CSVPreview } from './CSVPreview';
import { ImagePreview } from './ImagePreview';
import { MarkdownPreview } from './MarkdownPreview';

export interface HtmlPreviewRuntimeError {
  message: string;
  line?: number;
  col?: number;
  timestamp: number;
}

export interface FileRichPreviewProps {
  path: string;
  content: string;
  dataUrl?: string;
  mimeType?: string;
  previewKind: FilePreviewKind;
  size?: number;
  error?: string;
  compact?: boolean;
  defaultShowOutline?: boolean;
  htmlViewport?: 'desktop' | 'tablet' | 'mobile';
  reloadKey?: number;
  onOpenCode?: () => void;
  onPreviewUrl?: (url: string) => void;
  onRuntimeError?: (err: HtmlPreviewRuntimeError) => void;
}

function formatBytes(bytes?: number): string {
  if (bytes === undefined || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function triggerDownload(filename: string, href: string, mime = 'application/pdf') {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename.split('/').pop() || 'download';
  a.type = mime;
  a.click();
}

function injectHtmlErrorBridge(html: string, previewId: string): string {
  const bridge = `<script>(function(){
  var pid=${JSON.stringify(previewId)};
  function emit(msg,line,col){
    try{parent.postMessage({type:'eay-canvas-preview-error',previewId:pid,message:String(msg||'Runtime error'),line:typeof line==='number'?line:undefined,col:typeof col==='number'?col:undefined},'*');}catch(_){}
  }
  window.addEventListener('error',function(e){
    emit(e.message||(e.error&&e.error.message)||'Uncaught error',e.lineno,e.colno);
  });
  window.addEventListener('unhandledrejection',function(e){
    var r=e.reason;
    emit('Unhandled Promise rejection: '+(r&&r.message?r.message:String(r)));
  });
  var origErr=console.error;
  console.error=function(){
    try{
      var parts=[];
      for(var i=0;i<arguments.length;i++){
        var a=arguments[i];
        parts.push(typeof a==='object'&&a!==null?(a.message||JSON.stringify(a)):String(a));
      }
      emit(parts.join(' '));
    }catch(_){}
    if(origErr) origErr.apply(console,arguments);
  };
})();</script>`;

  if (/<head[\s>]/i.test(html)) {
    return html.replace(/<head([^>]*)>/i, `<head$1>${bridge}`);
  }
  if (/<html[\s>]/i.test(html)) {
    return html.replace(/<html([^>]*)>/i, `<html$1><head>${bridge}</head>`);
  }
  return `<!doctype html><html><head><meta charset="utf-8" />${bridge}</head><body>${html}</body></html>`;
}

export const FileRichPreview: React.FC<FileRichPreviewProps> = ({
  path,
  content,
  dataUrl,
  mimeType,
  previewKind,
  size,
  error,
  compact = false,
  defaultShowOutline = false,
  htmlViewport = 'desktop',
  reloadKey = 0,
  onOpenCode,
  onPreviewUrl,
  onRuntimeError,
}) => {
  const previewId = useId();

  useEffect(() => {
    if (previewKind !== 'html' || !onRuntimeError) return;
    const handleMessage = (ev: MessageEvent) => {
      const data = ev.data;
      if (
        data &&
        data.type === 'eay-canvas-preview-error' &&
        data.previewId === previewId &&
        typeof data.message === 'string'
      ) {
        onRuntimeError({
          message: data.message,
          line: typeof data.line === 'number' ? data.line : undefined,
          col: typeof data.col === 'number' ? data.col : undefined,
          timestamp: Date.now(),
        });
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [previewKind, previewId, onRuntimeError]);

  const htmlSrcDoc = useMemo(
    () => (previewKind === 'html' ? injectHtmlErrorBridge(content, previewId) : ''),
    [previewKind, content, previewId]
  );

  const formattedJson = useMemo(() => {
    if (previewKind !== 'json') return { ok: true, text: content, err: null as string | null };
    try {
      const parsed = JSON.parse(content);
      return { ok: true, text: JSON.stringify(parsed, null, 2), err: null as string | null };
    } catch (e) {
      return {
        ok: false,
        text: content,
        err: e instanceof Error ? e.message : 'Invalid JSON syntax',
      };
    }
  }, [previewKind, content]);

  if (previewKind === 'image' || previewKind === 'svg') {
    return (
      <ImagePreview
        path={path}
        content={content}
        dataUrl={dataUrl}
        mimeType={mimeType}
        size={size}
        error={error}
        compact={compact}
        onOpenCode={onOpenCode}
      />
    );
  }

  if (previewKind === 'csv') {
    return <CSVPreview path={path} content={content} compact={compact} />;
  }

  if (previewKind === 'markdown') {
    return (
      <MarkdownPreview
        path={path}
        content={content}
        compact={compact}
        defaultShowOutline={defaultShowOutline}
        onPreviewUrl={onPreviewUrl}
      />
    );
  }

  if (previewKind === 'html') {
    const isConstrainedViewport = htmlViewport !== 'desktop';
    return (
      <div
        className={`h-full w-full flex flex-col ${
          isConstrainedViewport ? 'bg-[var(--bg-code)] items-center overflow-auto p-2' : 'bg-white'
        }`}
      >
        <div
          className={`h-full flex-1 flex flex-col bg-white transition-[width] duration-200 ${
            isConstrainedViewport
              ? 'rounded-[var(--radius-sm)] overflow-hidden border border-[var(--border-subtle)] shadow-md'
              : 'w-full'
          }`}
          style={{
            width:
              htmlViewport === 'mobile'
                ? '390px'
                : htmlViewport === 'tablet'
                  ? '768px'
                  : '100%',
            maxWidth: '100%',
          }}
        >
          <iframe
            key={`${previewId}-${reloadKey}`}
            title={`Preview ${path}`}
            sandbox="allow-scripts"
            srcDoc={htmlSrcDoc}
            className="w-full flex-1 border-0 bg-white"
          />
        </div>
      </div>
    );
  }

  if (previewKind === 'pdf') {
    const pdfSrc = dataUrl || (content.trim().startsWith('data:application/pdf') ? content.trim() : null);
    if (!pdfSrc) {
      return (
        <div className="h-full flex flex-col items-center justify-center p-6 text-center gap-2 bg-[var(--bg-app)]">
          <Maximize2 className="w-5 h-5 text-[var(--text-muted)]" />
          <div className="text-[13px] font-medium text-[var(--text-primary)]">PDF Preview Unavailable</div>
          <p className="text-[11.5px] text-[var(--text-muted)] max-w-md">
            {error || 'Open a local project folder to view binary PDF files directly in this tab.'}
          </p>
        </div>
      );
    }
    return (
      <div className="h-full flex flex-col bg-[var(--bg-app)]">
        {!compact && (
          <div className="shrink-0 h-9 px-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span className="font-mono">
              PDF Document {size !== undefined ? `· ${formatBytes(size)}` : ''}
            </span>
            <button
              type="button"
              onClick={() => triggerDownload(path, pdfSrc, mimeType || getFileMimeType(path))}
              className="h-6 px-2 rounded-md border border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] inline-flex items-center gap-1"
            >
              <Download className="w-3 h-3" />
              Download PDF
            </button>
          </div>
        )}
        <iframe title={`PDF ${path}`} src={pdfSrc} className="w-full flex-1 border-0 bg-white" />
      </div>
    );
  }

  if (previewKind === 'json') {
    return (
      <div className={`h-full overflow-auto bg-[var(--bg-app)] ${compact ? 'p-3' : 'p-4'}`}>
        {!formattedJson.ok && (
          <div className="mb-3 px-3 py-2 rounded-lg border border-amber-500/30 bg-amber-500/10 text-[11.5px] text-amber-500 flex items-center gap-2">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>JSON parse error: {formattedJson.err}</span>
          </div>
        )}
        <pre className="text-[12.5px] font-mono leading-[1.6] whitespace-pre">
          {formattedJson.text.split('\n').map((line, i) => (
            <div key={i}>{renderHighlightedLine(line, 'json')}</div>
          ))}
        </pre>
      </div>
    );
  }

  return null;
};
