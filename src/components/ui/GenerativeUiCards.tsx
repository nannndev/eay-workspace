import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  ExternalLink,
  Eye,
  PanelRightOpen,
  Play,
  ShieldCheck,
  Sparkles,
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
  return n === 'widget' || n === 'ui' || n === 'eay-ui' || n === 'html-widget';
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
