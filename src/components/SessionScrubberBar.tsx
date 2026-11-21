import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  History,
  PenLine,
  RotateCcw,
  Undo2,
  X,
} from 'lucide-react';
import { WorkspaceMessage } from '../types/gateway';

interface SessionScrubberBarProps {
  messages: WorkspaceMessage[];
  scrubCount: number | null;
  disabled?: boolean;
  isTerminal?: boolean;
  canUndoRevert: boolean;
  undoMessageCount: number;
  onScrubChange: (nextCount: number | null) => void;
  onRevertToSnapshot: (targetCount: number, prefillPrompt?: string) => void;
  onUndoRevert: () => void;
  onDismissUndo: () => void;
}

function formatShortTime(ts?: number): string {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const SessionScrubberBar: React.FC<SessionScrubberBarProps> = ({
  messages,
  scrubCount,
  disabled = false,
  isTerminal = false,
  canUndoRevert,
  undoMessageCount,
  onScrubChange,
  onRevertToSnapshot,
  onUndoRevert,
  onDismissUndo,
}) => {
  const total = messages.length;
  const activeCount = scrubCount === null ? total : Math.max(0, Math.min(total, scrubCount));
  const isScrubbing = scrubCount !== null && activeCount < total;

  if (total === 0 && !canUndoRevert) return null;

  const progressPct = total > 0 ? Math.round((activeCount / total) * 100) : 100;
  const currentTip = activeCount > 0 ? messages[activeCount - 1] : null;
  const nextHiddenMessage = activeCount < total ? messages[activeCount] : null;
  const hiddenCount = total - activeCount;

  const tipPreview = currentTip
    ? `${currentTip.role === 'user' ? 'User' : currentTip.model || 'Assistant'} · "${(
        currentTip.content || 'Attachment'
      )
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 48)}${(currentTip.content || '').length > 48 ? '…' : ''}"`
    : 'Empty session state (before first message)';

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
                className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-30 transition-colors shrink-0"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              <div className="relative flex-1 flex items-center py-1">
                <input
                  type="range"
                  min={0}
                  max={total}
                  step={1}
                  value={activeCount}
                  disabled={disabled}
                  onChange={(e) => handleSliderChange(Number(e.target.value))}
                  aria-label="Scrub conversation message snapshots"
                  className="snapshot-range-slider w-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                  style={{
                    background: `linear-gradient(to right, var(--accent) 0%, var(--accent) ${progressPct}%, var(--border-strong) ${progressPct}%, var(--border-strong) 100%)`,
                  }}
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
                className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-30 transition-colors shrink-0"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Timestamp or Live Jump */}
            <div className="hidden md:flex items-center gap-2 shrink-0 text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
              {currentTip?.createdAt ? (
                <span>{formatShortTime(currentTip.createdAt)}</span>
              ) : (
                <span>start</span>
              )}
              {isScrubbing && (
                <span className="text-amber-400">-{hiddenCount} later</span>
              )}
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
                    className="px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap"
                  >
                    Return to Latest
                  </button>

                  {nextHiddenMessage?.role === 'user' && nextHiddenMessage.content && (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() =>
                        onRevertToSnapshot(activeCount, nextHiddenMessage.content)
                      }
                      title="Revert to this snapshot and load the next user prompt into the composer for editing"
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--accent)]/60 bg-[var(--accent-soft)] text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-40 transition-colors whitespace-nowrap"
                    >
                      <PenLine className="w-3 h-3" />
                      <span>Revert &amp; Edit</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onRevertToSnapshot(activeCount)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 transition-opacity whitespace-nowrap"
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
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors whitespace-nowrap"
                  >
                    <Undo2 className="w-3 h-3" />
                    <span>Undo Revert</span>
                  </button>
                  <button
                    type="button"
                    onClick={onDismissUndo}
                    aria-label="Dismiss undo notice"
                    className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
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
