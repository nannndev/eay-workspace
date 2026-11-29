import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { FolderGit2, GitBranch, History, PenLine, RotateCcw, Undo2, X } from 'lucide-react';
import {
  SessionSnapshotProps,
  SnapshotLayoutSwitcher,
  summarizeMessage,
} from './SnapshotControls';

/**
 * Slim 1-row banner shown only when actively previewing an older snapshot or when an undo buffer
 * is available (used by 'popover', 'rail', and 'inline' layouts so idle height is 0px).
 */
export const SessionSnapshotStatusBanner: React.FC<SessionSnapshotProps> = ({
  messages,
  scrubCount,
  disabled = false,
  canUndoRevert,
  undoMessageCount,
  layout = 'popover',
  onLayoutChange,
  onScrubChange,
  onRevertToSnapshot,
  canRevertFilesForCount,
  onRevertFilesAndChat,
  onBranchFromSnapshot,
  onUndoRevert,
  onDismissUndo,
}) => {
  const total = messages.length;
  const activeCount = scrubCount === null ? total : Math.max(0, Math.min(total, scrubCount));
  const isScrubbing = scrubCount !== null && activeCount < total;

  if (!isScrubbing && !canUndoRevert) return null;

  const currentTip = activeCount > 0 ? messages[activeCount - 1] : null;
  const nextHiddenMessage = activeCount < total ? messages[activeCount] : null;
  const hiddenCount = total - activeCount;

  return (
    <AnimatePresence initial={false}>
      {isScrubbing ? (
        <motion.div
          key="snapshot-active-strip"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
          className="overflow-hidden shrink-0 border-b border-[var(--accent)]/45 bg-[var(--bg-elevated)]"
        >
          <div className="px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[var(--accent)] tabular-nums shrink-0">
                <History className="w-3.5 h-3.5" />
                {activeCount}/{total}
              </span>
              <span className="text-[10.5px] font-mono text-amber-600 dark:text-amber-400 shrink-0 tabular-nums">
                -{hiddenCount} later
              </span>
              <span className="text-[11px] font-mono text-[var(--text-secondary)] truncate">
                {summarizeMessage(currentTip, 54)}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onScrubChange(null)}
                className="px-2 py-0.5 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap cursor-pointer"
              >
                Return to Latest
              </button>

              {onBranchFromSnapshot && activeCount > 0 && (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onBranchFromSnapshot(activeCount)}
                  title="Fork a new independent branch from this snapshot without modifying the main thread"
                  className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--accent)]/60 bg-[var(--accent-soft)] text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-40 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <GitBranch className="w-3 h-3 text-[var(--accent)]" />
                  <span>Branch Here</span>
                </button>
              )}

              {nextHiddenMessage?.role === 'user' && nextHiddenMessage.content && (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onRevertToSnapshot(activeCount, nextHiddenMessage.content)}
                  title="Revert to this snapshot and load the next user prompt into the composer"
                  className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-40 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <PenLine className="w-3 h-3" />
                  <span>Revert &amp; Edit</span>
                </button>
              )}

              {onRevertFilesAndChat && canRevertFilesForCount?.(activeCount) && (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onRevertFilesAndChat(activeCount)}
                  title="Roll back both conversation history AND working-tree files on disk to this checkpoint"
                  className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-[var(--radius-sm)] border border-emerald-500/45 bg-emerald-500/15 text-emerald-300 hover:border-emerald-400 disabled:opacity-40 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <FolderGit2 className="w-3 h-3" />
                  <span>Revert Files &amp; Chat</span>
                </button>
              )}

              <button
                type="button"
                disabled={disabled}
                onClick={() => onRevertToSnapshot(activeCount)}
                className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 transition-opacity whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Revert Here</span>
              </button>
            </div>
          </div>
        </motion.div>
      ) : canUndoRevert ? (
        <motion.div
          key="snapshot-undo-strip"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
          className="overflow-hidden shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]"
        >
          <div className="px-4 py-1.5 flex items-center justify-between gap-2 text-xs">
            <span className="text-[11px] text-[var(--text-secondary)]">
              Reverted to snapshot{' '}
              <span className="font-mono text-[var(--text-primary)] tabular-nums">{total}</span>{' '}
              ({undoMessageCount} msgs recoverable).
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onUndoRevert}
                className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Undo2 className="w-3 h-3" />
                <span>Undo Revert</span>
              </button>
              <SnapshotLayoutSwitcher layout={layout} onChange={onLayoutChange} compact />
              <button
                type="button"
                onClick={onDismissUndo}
                aria-label="Dismiss undo notice"
                className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
};
