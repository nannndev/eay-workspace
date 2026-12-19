import React from 'react';
import { ExternalLink, Monitor, RefreshCw, SendHorizontal, Smartphone, Tablet } from 'lucide-react';
import { CanvasViewport, QUICK_LOCAL_PORTS } from '../../../lib/workspace/canvasPanelUtils';

interface CanvasPanelLiveUrlViewProps {
  liveUrlInput: string;
  setLiveUrlInput: React.Dispatch<React.SetStateAction<string>>;
  applyLiveUrl: (raw: string) => void;
  setIframeReloadKey: React.Dispatch<React.SetStateAction<number>>;
  viewport: CanvasViewport;
  setViewport: React.Dispatch<React.SetStateAction<CanvasViewport>>;
  committedUrl: string;
  iframeReloadKey: number;
  issueNote: string;
  setIssueNote: React.Dispatch<React.SetStateAction<string>>;
  handleSendLiveIssue: () => void;
}

/** Live localhost / web URL preview mode of the Canvas panel. */
export const CanvasPanelLiveUrlView: React.FC<CanvasPanelLiveUrlViewProps> = ({
  liveUrlInput,
  setLiveUrlInput,
  applyLiveUrl,
  setIframeReloadKey,
  viewport,
  setViewport,
  committedUrl,
  iframeReloadKey,
  issueNote,
  setIssueNote,
  handleSendLiveIssue,
}) => (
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
);
