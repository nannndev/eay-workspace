import React from 'react';
import { motion } from 'motion/react';
import { AlertCircle, ArrowUpRight, CheckCircle2, X } from 'lucide-react';
import type { EyaSessionNotice } from '../../hooks/workspace/useEyaSessionNotice';

export interface EyaSessionBubbleProps {
  notice: EyaSessionNotice;
  /** Jump directly to the session referenced by this notice */
  onOpenSession: (projectId: string | null, sessionId: string) => void;
  /** Dismiss the bubble without navigating */
  onDismiss?: () => void;
  /** Tail alignment relative to Eya */
  align?: 'center' | 'left';
  reducedMotion?: boolean;
  className?: string;
}

/**
 * Clickable cozy speech bubble floating above Eya whenever a workspace session
 * is running, finished, or errored — clicking jumps straight into that session.
 */
export const EyaSessionBubble: React.FC<EyaSessionBubbleProps> = ({
  notice,
  onOpenSession,
  onDismiss,
  align = 'center',
  reducedMotion = false,
  className = '',
}) => {
  const isRunning = notice.kind === 'running';
  const isError = notice.kind === 'error';

  const statusText = isRunning
    ? 'Running'
    : isError
    ? 'Session error'
    : 'Session done';

  const handleOpen = (e: React.MouseEvent) => {
    e.stopPropagation();
    onOpenSession(notice.projectId, notice.sessionId);
    if (!isRunning) {
      onDismiss?.();
    }
  };

  return (
    <motion.div
      key={notice.id}
      data-eya-session-bubble={notice.kind}
      data-eya-roam-action="true"
      initial={{ opacity: 0, y: 6, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 4, scale: 0.94 }}
      transition={{ duration: reducedMotion ? 0.01 : 0.18, ease: [0.22, 1, 0.36, 1] }}
      className={`pointer-events-auto relative flex items-center gap-1 pl-2 pr-1 py-1 rounded-xl border shadow-lg backdrop-blur-md w-fit max-w-[min(220px,100%)] ${
        isError
          ? 'border-red-500/45 bg-[var(--bg-elevated)]/95'
          : isRunning
          ? 'border-[var(--accent)]/55 bg-[var(--bg-elevated)]/95'
          : 'border-emerald-500/45 bg-[var(--bg-elevated)]/95'
      } ${className}`}
    >
      <button
        type="button"
        data-eya-roam-action="true"
        onClick={handleOpen}
        aria-label={`${statusText}: ${notice.title} — open session`}
        title={`Jump to ${notice.title}`}
        className="group flex items-center gap-1.5 min-w-0 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)] rounded-md"
      >
        {/* Status Indicator */}
        {isRunning ? (
          <span
            aria-hidden="true"
            className={`w-2 h-2 rounded-full bg-[var(--accent)] shrink-0 shadow-[0_0_6px_var(--accent)] ${
              !reducedMotion ? 'eya-orb-glow' : ''
            }`}
          />
        ) : isError ? (
          <AlertCircle className="w-3.5 h-3.5 text-red-500 shrink-0" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" aria-hidden="true" />
        )}

        {/* Compact Status + Session Title */}
        <span className="min-w-0 flex flex-col leading-tight">
          <span
            className={`text-[9.5px] font-semibold uppercase tracking-wide leading-none ${
              isError
                ? 'text-red-500'
                : isRunning
                ? 'text-[var(--accent)]'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {statusText}
          </span>
          <span className="text-[11px] font-medium text-[var(--text-primary)] truncate max-w-[140px] mt-0.5">
            {notice.title}
          </span>
        </span>

        <ArrowUpRight
          aria-hidden="true"
          className="w-3 h-3 text-[var(--text-muted)] group-hover:text-[var(--accent)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0"
        />
      </button>

      {onDismiss && (
        <button
          type="button"
          data-eya-roam-action="true"
          onClick={(e) => {
            e.stopPropagation();
            onDismiss();
          }}
          aria-label="Dismiss session notification"
          title="Dismiss"
          className="p-0.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer shrink-0"
        >
          <X className="w-2.5 h-2.5" />
        </button>
      )}

      {/* Little speech-bubble tail pointing down toward Eya */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute -bottom-[5px] w-2.5 h-2.5 rotate-45 bg-[var(--bg-elevated)] border-r border-b ${
          isError
            ? 'border-red-500/45'
            : isRunning
            ? 'border-[var(--accent)]/55'
            : 'border-emerald-500/45'
        } ${align === 'left' ? 'left-4' : 'left-1/2 -translate-x-1/2'}`}
      />
    </motion.div>
  );
};
