import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDownToLine, ExternalLink, Loader2, Sparkles, X } from 'lucide-react';
import { DesktopUpdaterState } from '../../hooks/useDesktopUpdater';

interface DesktopUpdateBannerProps {
  updater: DesktopUpdaterState;
}

export const DesktopUpdateBanner: React.FC<DesktopUpdateBannerProps> = ({ updater }) => {
  const visible =
    !updater.dismissed && (updater.status === 'available' || updater.status === 'downloading');
  const isDownloading = updater.status === 'downloading';

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="status"
          aria-live="polite"
          data-desktop-update-banner="true"
          initial={{ opacity: 0, y: -18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -14, scale: 0.98 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="fixed top-3 left-1/2 -translate-x-1/2 z-[60] w-auto min-w-[340px] max-w-[min(560px,calc(100vw-2rem))] rounded-[var(--radius-md)] border border-[var(--accent)]/60 bg-[var(--bg-elevated)]/95 backdrop-blur-md px-4 py-2.5 shadow-[0_12px_36px_rgba(0,0,0,0.45),0_0_0_1px_color-mix(in_srgb,var(--accent)_25%,transparent)]"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                aria-hidden="true"
                className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--accent)]/15 text-[var(--accent)] ring-1 ring-[var(--accent)]/40"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {!isDownloading && (
                  <span className="absolute -top-0.5 -right-0.5 flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--accent)] opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-[var(--accent)]" />
                  </span>
                )}
              </span>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                  <span>Update available</span>
                  <span className="px-1.5 py-0.5 rounded bg-[var(--accent)]/15 text-[var(--accent)] font-mono text-[10.5px] font-semibold leading-none">
                    v{updater.availableVersion}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-[var(--text-secondary)] truncate">
                  {isDownloading
                    ? `Downloading update${updater.downloadProgress !== null ? ` · ${updater.downloadProgress}%` : '…'}`
                    : `EAY Workspace v${updater.availableVersion} is ready (current v${updater.currentVersion})`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={isDownloading}
                onClick={() => void updater.installUpdate()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11.5px] font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg,#ffffff)] hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer whitespace-nowrap"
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

              {!isDownloading && (
                <button
                  type="button"
                  onClick={updater.dismiss}
                  aria-label="Dismiss update notification"
                  title="Remind me later"
                  className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {isDownloading && (
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
              <div
                className="h-full bg-[var(--accent)] transition-all duration-150"
                style={{ width: `${updater.downloadProgress ?? 15}%` }}
              />
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};
