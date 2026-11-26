import React from 'react';
import { ArrowDownToLine, ExternalLink, Loader2, RefreshCw, X } from 'lucide-react';
import { DesktopUpdaterState } from '../../hooks/useDesktopUpdater';

interface DesktopUpdateBannerProps {
  updater: DesktopUpdaterState;
}

export const DesktopUpdateBanner: React.FC<DesktopUpdateBannerProps> = ({ updater }) => {
  if (updater.dismissed) return null;
  if (updater.status !== 'available' && updater.status !== 'downloading') return null;

  const isDownloading = updater.status === 'downloading';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 w-[320px] max-w-[calc(100vw-2rem)] rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-3.5 shadow-lg"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
            <RefreshCw className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
            <span>Update available</span>
          </div>
          <p className="mt-1 text-[11.5px] text-[var(--text-secondary)] leading-relaxed">
            EAY Workspace{' '}
            <span className="font-mono font-semibold text-[var(--text-primary)]">
              v{updater.availableVersion}
            </span>{' '}
            is ready (current <span className="font-mono">v{updater.currentVersion}</span>).
          </p>
        </div>
        {!isDownloading && (
          <button
            type="button"
            onClick={updater.dismiss}
            aria-label="Dismiss update notification"
            className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {isDownloading && (
        <div className="mt-2.5">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
            <div
              className="h-full bg-[var(--accent)] transition-all duration-150"
              style={{ width: `${updater.downloadProgress ?? 15}%` }}
            />
          </div>
          <p className="mt-1 text-[10.5px] font-mono text-[var(--text-muted)]">
            Downloading update{updater.downloadProgress !== null ? ` · ${updater.downloadProgress}%` : '...'}
          </p>
        </div>
      )}

      <div className="mt-3 flex items-center justify-end gap-2">
        {!isDownloading && (
          <button
            type="button"
            onClick={updater.dismiss}
            className="px-2.5 py-1.5 text-[11px] font-medium rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            Later
          </button>
        )}
        <button
          type="button"
          disabled={isDownloading}
          onClick={() => void updater.installUpdate()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg,#ffffff)] hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer"
        >
          {isDownloading ? (
            <>
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>Installing…</span>
            </>
          ) : updater.canAutoInstall ? (
            <>
              <ArrowDownToLine className="w-3 h-3" />
              <span>Install &amp; Restart</span>
            </>
          ) : (
            <>
              <ExternalLink className="w-3 h-3" />
              <span>Download</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
