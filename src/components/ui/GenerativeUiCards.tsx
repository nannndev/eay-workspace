import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Maximize2,
  PanelRightOpen,
  Play,
  ShieldCheck,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { CanvasArtifact } from '../../types/gateway';

export interface DetectedAuthAction {
  url: string;
  provider: string;
  host: string;
}

const AUTH_URL_PATTERNS = [
  /\/sso\/session-requests\//i,
  /\/oauth2?\/authorize/i,
  /\/login\/device/i,
  /\/device\/activate/i,
  /\/authorize\?/i,
  /\/consent\?/i,
  /\/mcp\/auth/i,
];

function inferProviderName(host: string): string {
  const h = host.toLowerCase().replace(/^www\./, '');
  if (h.includes('vercel.com')) return 'Vercel';
  if (h.includes('github.com')) return 'GitHub';
  if (h.includes('notion.so') || h.includes('notion.com')) return 'Notion';
  if (h.includes('linear.app')) return 'Linear';
  if (h.includes('figma.com')) return 'Figma';
  if (h.includes('slack.com')) return 'Slack';
  if (h.includes('supabase.com')) return 'Supabase';
  if (h.includes('stripe.com')) return 'Stripe';
  if (h.includes('sentry.io')) return 'Sentry';
  if (h.includes('atlassian.com')) return 'Atlassian';
  if (h.includes('cloudflare.com')) return 'Cloudflare';
  if (h.includes('google.com') || h.includes('accounts.google')) return 'Google';
  const root = h.split('.').slice(-2, -1)[0] || h;
  return root.charAt(0).toUpperCase() + root.slice(1);
}

/** Extracts MCP step-up / SSO / OAuth authorization URLs from assistant markdown. */
export function extractAuthActions(content: string): DetectedAuthAction[] {
  const matches = content.match(/https?:\/\/[^\s<>()\]"']+/g);
  if (!matches) return [];
  const seen = new Set<string>();
  const out: DetectedAuthAction[] = [];

  for (const raw of matches) {
    const url = raw.replace(/[.,;:!?*`]+$/, '');
    if (seen.has(url)) continue;
    if (!AUTH_URL_PATTERNS.some((re) => re.test(url))) continue;
    try {
      const parsed = new URL(url);
      seen.add(url);
      out.push({
        url,
        provider: inferProviderName(parsed.hostname),
        host: parsed.hostname,
      });
    } catch {
      // Ignore malformed URLs.
    }
  }
  return out;
}

export const McpAuthActionCards: React.FC<{
  actions: DetectedAuthAction[];
  onQuickReply?: (text: string) => void;
}> = ({ actions, onQuickReply }) => {
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [openedUrls, setOpenedUrls] = useState<Record<string, boolean>>({});

  if (actions.length === 0) return null;

  return (
    <div className="space-y-2 pt-1">
      {actions.map((act) => {
        const isCopied = copiedUrl === act.url;
        const wasOpened = Boolean(openedUrls[act.url]);
        return (
          <div
            key={act.url}
            className="rounded-[var(--radius-base)] border border-[var(--accent)]/40 bg-[var(--bg-surface)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="mt-0.5 p-1.5 rounded-[var(--radius-sm)] bg-[var(--accent)]/15 text-[var(--accent)] shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-2">
                  <span>{act.provider} Authorization Required</span>
                  <span className="text-[10px] font-mono font-normal px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                    MCP Step-Up Auth
                  </span>
                </div>
                <div className="text-[11px] font-mono text-[var(--text-muted)] truncate mt-0.5 max-w-[440px]">
                  {act.url}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <a
                href={act.url}
                target="_blank"
                rel="noreferrer"
                onClick={() => setOpenedUrls((prev) => ({ ...prev, [act.url]: true }))}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg,#fff)] hover:opacity-90 transition-opacity no-underline cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Authorize {act.provider}</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(act.url);
                  setCopiedUrl(act.url);
                  window.setTimeout(() => setCopiedUrl(null), 1600);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{isCopied ? 'Copied' : 'Copy'}</span>
              </button>
              {onQuickReply && (
                <button
                  type="button"
                  onClick={() =>
                    onQuickReply(
                      `I have completed the ${act.provider} authorization. Please continue with my previous request.`
                    )
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                    wasOpened
                      ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                      : 'border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent)]'
                  }`}
                >
                  <Play className="w-3 h-3" />
                  <span>Done, Continue</span>
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export function isGenerativeWidgetLang(lang: string): boolean {
  const n = lang.trim().toLowerCase();
  return (
    n === 'widget' ||
    n === 'ui' ||
    n === 'eay-ui' ||
    n === 'html-widget' ||
    n === 'svg' ||
    n === 'chart'
  );
}

function buildWidgetSrcDoc(code: string, widgetId: string): string {
  const style = typeof window !== 'undefined' ? getComputedStyle(document.documentElement) : null;
  const bg = style?.getPropertyValue('--bg-canvas').trim() || '#0e1014';
  const surface = style?.getPropertyValue('--bg-surface').trim() || '#15181f';
  const text = style?.getPropertyValue('--text-primary').trim() || '#e6e8ee';
  const muted = style?.getPropertyValue('--text-muted').trim() || '#8b92a5';
  const border = style?.getPropertyValue('--border-subtle').trim() || 'rgba(255,255,255,0.09)';
  const accent = style?.getPropertyValue('--accent').trim() || '#6366f1';

  const resizeScript = `<script>
(function(){
  var id=${JSON.stringify(widgetId)};
  function post(){
    var h=Math.max(document.documentElement.scrollHeight,document.body?document.body.scrollHeight:0);
    if(h>0) parent.postMessage({type:'eay-widget-height',id:id,height:h},'*');
  }
  window.addEventListener('load',post);
  if(typeof ResizeObserver!=='undefined'){
    new ResizeObserver(post).observe(document.documentElement);
  }
  setTimeout(post,60); setTimeout(post,250);
})();
</script>`;

  if (/<html[\s>]/i.test(code)) {
    return code.includes('</body>')
      ? code.replace('</body>', `${resizeScript}</body>`)
      : `${code}${resizeScript}`;
  }

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  :root {
    --bg-canvas: ${bg};
    --bg-surface: ${surface};
    --text-primary: ${text};
    --text-muted: ${muted};
    --border-subtle: ${border};
    --accent: ${accent};
    color-scheme: dark;
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 12px;
    background: transparent;
    color: var(--text-primary);
    font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif;
    font-size: 13px;
    line-height: 1.5;
  }
  svg {
    max-width: 100%;
    height: auto;
    display: block;
    margin: 0 auto;
  }
  a { color: var(--accent); }
  button {
    font: inherit;
    color: inherit;
    cursor: pointer;
  }
</style>
</head>
<body>${code}${resizeScript}</body>
</html>`;
}

export const InlineWidgetCard: React.FC<{
  hint: string;
  code: string;
  onOpenArtifact?: (artifact: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
}> = ({ hint, code, onOpenArtifact }) => {
  const widgetId = useId();
  const [view, setView] = useState<'preview' | 'code'>('preview');
  const [height, setHeight] = useState<number>(220);
  const [copied, setCopied] = useState(false);

  const srcDoc = useMemo(() => buildWidgetSrcDoc(code, widgetId), [code, widgetId]);

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      const data = ev.data;
      if (data && data.type === 'eay-widget-height' && data.id === widgetId && typeof data.height === 'number') {
        setHeight(Math.max(110, Math.min(640, Math.ceil(data.height) + 8)));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [widgetId]);

  const title = hint || 'Interactive Widget';

  return (
    <div className="my-3 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60">
        <div className="flex items-center gap-2 min-w-0 text-xs font-medium text-[var(--text-primary)]">
          <Sparkles className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
          <span className="truncate">{title}</span>
          <span className="text-[10px] font-mono text-[var(--text-muted)] px-1.5 py-0.5 rounded bg-[var(--bg-elevated)]">
            Generative UI
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setView(view === 'preview' ? 'code' : 'preview')}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            {view === 'preview' ? <Code2 className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{view === 'preview' ? 'Code' : 'Preview'}</span>
          </button>
          {onOpenArtifact && (
            <button
              type="button"
              onClick={() =>
                onOpenArtifact({
                  title: title.endsWith('.html') ? title : `${title}.html`,
                  language: 'html',
                  content: code,
                  kind: 'html',
                })
              }
              className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
            >
              <PanelRightOpen className="w-3.5 h-3.5" />
              <span>Canvas</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(code);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1600);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>
      {view === 'preview' ? (
        <iframe
          title={title}
          sandbox="allow-scripts"
          srcDoc={srcDoc}
          style={{ height: `${height}px` }}
          className="w-full border-0 block bg-transparent"
        />
      ) : (
        <pre className="m-0 p-3.5 overflow-x-auto text-xs font-mono text-[var(--text-primary)] bg-[var(--bg-code)]">
          <code>{code}</code>
        </pre>
      )}
    </div>
  );
};

// ── Built-in eay_media inline cards (image / audio / document) ─────────────

export interface EayMediaPayload {
  kind: 'image' | 'audio' | 'document';
  url: string;
  filename?: string;
  title?: string;
  prompt?: string;
  format?: string;
  mime_type?: string;
  size_bytes?: number;
  model?: string;
  voice?: string;
  preview?: string;
}

export function isMediaBlockLang(lang: string): boolean {
  const n = lang.trim().toLowerCase();
  return n === 'eay-media' || n === 'eay_media';
}

export function resolveMediaAssetUrl(url: string, gatewayUrl?: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (/^(https?:|data:|blob:)/i.test(trimmed)) return trimmed;
  const base = (gatewayUrl || 'http://127.0.0.1:20128').replace(/\/+$/, '');
  const cleanBase = base.endsWith('/v1') ? base.slice(0, -3) : base;
  return trimmed.startsWith('/') ? `${cleanBase}${trimmed}` : `${cleanBase}/${trimmed}`;
}

function formatByteSize(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function appendDownloadParam(url: string): string {
  if (!url || url.startsWith('data:') || url.startsWith('blob:')) return url;
  return url.includes('?') ? `${url}&download=1` : `${url}?download=1`;
}

export const InlineMediaCard: React.FC<{
  code: string;
  gatewayUrl?: string;
  onOpenArtifact?: (artifact: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
}> = ({ code, gatewayUrl, onOpenArtifact }) => {
  const [zoomed, setZoomed] = useState(false);

  const payload = useMemo<EayMediaPayload | null>(() => {
    try {
      const parsed = JSON.parse(code);
      if (!parsed || typeof parsed !== 'object' || typeof parsed.url !== 'string') return null;
      const kind = parsed.kind;
      if (kind !== 'image' && kind !== 'audio' && kind !== 'document') return null;
      return parsed as EayMediaPayload;
    } catch {
      return null;
    }
  }, [code]);

  useEffect(() => {
    if (!zoomed) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomed(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomed]);

  if (!payload) {
    return (
      <pre className="my-2 p-3 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-code)] text-xs font-mono overflow-x-auto">
        <code>{code}</code>
      </pre>
    );
  }

  const assetUrl = resolveMediaAssetUrl(payload.url, gatewayUrl);
  const downloadUrl = appendDownloadParam(assetUrl);
  const filename = payload.filename || payload.url.split('/').pop() || 'generated-file';
  const sizeLabel = formatByteSize(payload.size_bytes);

  if (payload.kind === 'image') {
    const caption = payload.title || payload.prompt || filename;
    return (
      <>
        <div className="my-3 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60">
            <div className="flex items-center gap-2 min-w-0">
              <ImageIcon className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              <span className="text-xs font-medium text-[var(--text-primary)] truncate">{filename}</span>
              {payload.model && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] text-[var(--text-muted)] shrink-0">
                  {payload.model}
                </span>
              )}
              {sizeLabel && (
                <span className="text-[10px] font-mono text-[var(--text-muted)] shrink-0">{sizeLabel}</span>
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setZoomed(true)}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Zoom</span>
              </button>
              {onOpenArtifact && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenArtifact({
                      title: filename,
                      language: 'image',
                      content: '',
                      kind: 'image',
                      dataUrl: assetUrl,
                      mimeType: payload.mime_type || 'image/png',
                    })
                  }
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                >
                  <PanelRightOpen className="w-3.5 h-3.5" />
                  <span>Canvas</span>
                </button>
              )}
              <a
                href={downloadUrl}
                download={filename}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors no-underline cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </a>
            </div>
          </div>
          <div className="p-3 bg-[var(--bg-canvas)]/60 flex justify-center">
            <img
              src={assetUrl}
              alt={caption}
              onClick={() => setZoomed(true)}
              className="max-h-[420px] max-w-full rounded-[var(--radius-sm)] object-contain cursor-zoom-in border border-[var(--border-subtle)]"
            />
          </div>
          {caption && caption !== filename && (
            <div className="px-3 py-2 text-xs text-[var(--text-secondary)] border-t border-[var(--border-subtle)] truncate">
              {caption}
            </div>
          )}
        </div>
        {zoomed && (
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setZoomed(false)}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-6"
          >
            <button
              type="button"
              onClick={() => setZoomed(false)}
              aria-label="Close zoom"
              className="fixed top-4 right-4 p-2 rounded-full bg-black/60 text-white hover:bg-black/80 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={assetUrl}
              alt={caption}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[90vh] max-w-[92vw] rounded-[var(--radius-base)] object-contain shadow-2xl"
            />
          </div>
        )}
      </>
    );
  }

  if (payload.kind === 'audio') {
    return (
      <div className="my-3 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Volume2 className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span className="text-xs font-medium text-[var(--text-primary)] truncate">
              {payload.title || filename}
            </span>
            {payload.voice && (
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-muted)] shrink-0">
                {payload.voice}
              </span>
            )}
            {sizeLabel && (
              <span className="text-[10px] font-mono text-[var(--text-muted)] shrink-0">{sizeLabel}</span>
            )}
          </div>
          <a
            href={downloadUrl}
            download={filename}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors no-underline shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download</span>
          </a>
        </div>
        <audio controls src={assetUrl} className="w-full h-9" />
      </div>
    );
  }

  // Document card (PDF / DOCX / HTML / CSV / MD)
  const fmt = (payload.format || filename.split('.').pop() || 'file').toUpperCase();
  const isCsv = fmt === 'CSV';
  const canOpenInline = fmt === 'PDF' || fmt === 'HTML';
  const canOpenCanvas = fmt === 'PDF' || fmt === 'HTML' || fmt === 'CSV' || fmt === 'MD';

  return (
    <div className="my-3 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-start gap-3 min-w-0">
        <div className="mt-0.5 p-2 rounded-[var(--radius-sm)] bg-[var(--accent)]/15 text-[var(--accent)] shrink-0">
          {isCsv ? <FileSpreadsheet className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
              {payload.title || filename}
            </span>
            <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[var(--accent)]/15 text-[var(--accent)]">
              {fmt}
            </span>
            {sizeLabel && <span className="text-[11px] font-mono text-[var(--text-muted)]">{sizeLabel}</span>}
          </div>
          <div className="text-[11px] font-mono text-[var(--text-muted)] truncate mt-0.5">{filename}</div>
          {payload.preview && (
            <div className="text-xs text-[var(--text-secondary)] line-clamp-2 mt-1">{payload.preview}</div>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <a
          href={downloadUrl}
          download={filename}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg,#fff)] hover:opacity-90 transition-opacity no-underline cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Download {fmt}</span>
        </a>
        {canOpenInline && (
          <a
            href={assetUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors no-underline cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Open</span>
          </a>
        )}
        {onOpenArtifact && canOpenCanvas && (
          <button
            type="button"
            onClick={() =>
              onOpenArtifact({
                title: filename,
                language: fmt.toLowerCase(),
                content: payload.preview || '',
                kind: fmt === 'PDF' ? 'pdf' : fmt === 'HTML' ? 'html' : fmt === 'CSV' ? 'csv' : 'markdown',
                dataUrl: fmt === 'PDF' ? assetUrl : undefined,
                mimeType: payload.mime_type,
              })
            }
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <PanelRightOpen className="w-3.5 h-3.5" />
            <span>Canvas</span>
          </button>
        )}
      </div>
    </div>
  );
};
