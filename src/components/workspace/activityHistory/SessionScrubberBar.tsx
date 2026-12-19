import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  FolderGit2,
  GitBranch,
  History,
  PenLine,
  RotateCcw,
  Undo2,
  X,
} from 'lucide-react';
import {
  SessionSnapshotProps,
  SnapshotLayoutSwitcher,
  SnapshotRangeSlider,
  formatShortTime,
  summarizeMessage,
} from '../snapshots/SnapshotControls';

export type { SessionSnapshotProps } from '../snapshots/SnapshotControls';
export { SnapshotLayoutSwitcher } from '../snapshots/SnapshotControls';
export { SessionSnapshotStatusBanner } from '../snapshots/SnapshotStatusBanner';
export {
  SessionSnapshotUtilityControl,
  SessionSnapshotRail,
} from '../snapshots/SnapshotUtilityAndRail';

/**
 * Classic full-width top scrubber bar ('top' layout).
 */
export const SessionScrubberBar: React.FC<SessionSnapshotProps> = ({
  messages,
  scrubCount,
  disabled = false,
  isTerminal = false,
  canUndoRevert,
  undoMessageCount,
  layout = 'top',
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

  if (total === 0 && !canUndoRevert) return null;

  const currentTip = activeCount > 0 ? messages[activeCount - 1] : null;
  const nextHiddenMessage = activeCount < total ? messages[activeCount] : null;
  const hiddenCount = total - activeCount;

  const tipPreview = summarizeMessage(currentTip, 48);

  const handleSliderChange = (val: number) => {
    if (val >= total) {
      onScrubChange(null);
    } else {
      onScrubChange(val);
    }
  };

  return (
    <div
      className={`px-5 py-2 border-b transition-colors shrink-0 ${
        isScrubbing
          ? 'border-[var(--accent)]/50 bg-[var(--bg-elevated)]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/90'
      }`}
    >
      <div className="max-w-4xl mx-auto space-y-2">
        {/* Main Scrubber Row */}
        {total > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            {/* Label + Counter */}
            <div className="flex items-center gap-2 shrink-0">
              <History
                className={`w-3.5 h-3.5 ${
                  isScrubbing ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                }`}
              />
              <span className="text-[11px] font-mono font-medium text-[var(--text-primary)] tabular-nums whitespace-nowrap">
                {isScrubbing
                  ? `Snapshot ${activeCount} / ${total}`
                  : isTerminal
                  ? `HEAD · ${total} msg${total === 1 ? '' : 's'}`
                  : `Latest · ${total} msg${total === 1 ? '' : 's'}`}
              </span>
            </div>

            {/* Step Controls + Slider Track */}
            <div className="flex-1 min-w-[180px] flex items-center gap-2">
              <button
                type="button"
                disabled={disabled || activeCount <= 0}
                onClick={() => handleSliderChange(Math.max(0, activeCount - 1))}
                title="Previous snapshot"
                aria-label="Previous message snapshot"
                className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-30 transition-colors shrink-0 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              <div className="relative flex-1 flex items-center py-1">
                <SnapshotRangeSlider
                  messages={messages}
                  activeCount={activeCount}
                  disabled={disabled}
                  onChange={handleSliderChange}
                  wrapperClassName="w-full"
                  inputClassName="w-full"
                  placement="bottom"
                />

                {/* Subtle Turn Tick Markers (when conversation has <= 24 messages) */}
                {total > 1 && total <= 24 && (
                  <div
                    className="pointer-events-none absolute inset-x-[6px] -bottom-0.5 flex items-center justify-between"
                    aria-hidden="true"
                  >
                    <span className="w-1 h-1 rounded-full bg-[var(--border-strong)]" />
                    {messages.map((m, i) => {
                      const pos = i + 1;
                      const reached = pos <= activeCount;
                      return (
                        <span
                          key={m.id}
                          className={`rounded-full transition-colors ${
                            m.role === 'user' ? 'w-1 h-1' : 'w-1.5 h-1.5'
                          }`}
                          style={{
                            backgroundColor: reached
                              ? 'var(--accent)'
                              : 'var(--border-strong)',
                            opacity: reached ? 0.8 : 0.45,
                          }}
                        />
                      );
                    })}
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={disabled || activeCount >= total}
                onClick={() => handleSliderChange(Math.min(total, activeCount + 1))}
                title="Next snapshot"
                aria-label="Next message snapshot"
                className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-30 transition-colors shrink-0 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Timestamp + Quick Layout Switcher */}
            <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
              <div className="hidden md:flex items-center gap-2">
                {currentTip?.createdAt ? (
                  <span>{formatShortTime(currentTip.createdAt)}</span>
                ) : (
                  <span>start</span>
                )}
                {isScrubbing && (
                  <span className="text-amber-500 dark:text-amber-400">-{hiddenCount} later</span>
                )}
              </div>
              <SnapshotLayoutSwitcher layout={layout} onChange={onLayoutChange} compact />
            </div>
          </div>
        )}

        {/* Active Historical Snapshot Preview & Revert Controls */}
        <AnimatePresence initial={false}>
          {isScrubbing && (
            <motion.div
              key="scrub-actions"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden"
            >
              <div className="pt-1.5 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="min-w-0 flex-1 text-[11px] font-mono text-[var(--text-secondary)] truncate">
                  {tipPreview}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onScrubChange(null)}
                    className="px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Return to Latest
                  </button>

                  {onBranchFromSnapshot && activeCount > 0 && (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onBranchFromSnapshot(activeCount)}
                      title="Fork a new independent branch from this snapshot without modifying the main thread"
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--accent)]/60 bg-[var(--accent-soft)] text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-40 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <GitBranch className="w-3 h-3 text-[var(--accent)]" />
                      <span>Branch Here</span>
                    </button>
                  )}

                  {nextHiddenMessage?.role === 'user' && nextHiddenMessage.content && (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() =>
                        onRevertToSnapshot(activeCount, nextHiddenMessage.content)
                      }
                      title="Revert to this snapshot and load the next user prompt into the composer for editing"
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-40 transition-colors whitespace-nowrap cursor-pointer"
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
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-emerald-500/45 bg-emerald-500/15 text-emerald-300 hover:border-emerald-400 disabled:opacity-40 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <FolderGit2 className="w-3 h-3" />
                      <span>Revert Files &amp; Chat</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onRevertToSnapshot(activeCount)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 transition-opacity whitespace-nowrap cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Revert Here</span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Post-Revert Undo Bar */}
        <AnimatePresence initial={false}>
          {canUndoRevert && !isScrubbing && (
            <motion.div
              key="undo-revert"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden"
            >
              <div className="pt-1.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs">
                <span className="text-[11px] text-[var(--text-secondary)]">
                  Conversation reverted to snapshot{' '}
                  <span className="font-mono text-[var(--text-primary)] tabular-nums">
                    {total}
                  </span>
                  . Previous state ({undoMessageCount} msgs) is still recoverable.
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={onUndoRevert}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Undo2 className="w-3 h-3" />
                    <span>Undo Revert</span>
                  </button>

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
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
