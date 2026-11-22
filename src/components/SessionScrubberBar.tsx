import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  GitBranch,
  History,
  LayoutPanelTop,
  ListTree,
  PanelRight,
  PenLine,
  RotateCcw,
  SlidersHorizontal,
  Undo2,
  X,
} from 'lucide-react';
import { WorkspaceMessage } from '../types/gateway';
import { SNAPSHOT_LAYOUT_OPTIONS, SnapshotLayout } from '../types/theme';

export interface SessionSnapshotProps {
  messages: WorkspaceMessage[];
  scrubCount: number | null;
  disabled?: boolean;
  isTerminal?: boolean;
  canUndoRevert: boolean;
  undoMessageCount: number;
  layout?: SnapshotLayout;
  onLayoutChange?: (next: SnapshotLayout) => void;
  onScrubChange: (nextCount: number | null) => void;
  onRevertToSnapshot: (targetCount: number, prefillPrompt?: string) => void;
  onBranchFromSnapshot?: (targetCount: number) => void;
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

function summarizeMessage(msg: WorkspaceMessage | null, maxLen = 46): string {
  if (!msg) return 'Empty session state (before first message)';
  const actor = msg.role === 'user' ? 'User' : msg.model || 'Assistant';
  const raw = (msg.content || 'Attachment').replace(/\s+/g, ' ').trim();
  const clipped = raw.length > maxLen ? `${raw.slice(0, maxLen)}…` : raw;
  return `${actor} · "${clipped}"`;
}

const LAYOUT_ICON_MAP: Record<SnapshotLayout, React.ComponentType<{ className?: string }>> = {
  popover: ListTree,
  rail: PanelRight,
  inline: SlidersHorizontal,
  top: LayoutPanelTop,
};

/** Compact 4-way layout switcher for toggling Popover / Side Rail / Inline / Classic Top Bar. */
export const SnapshotLayoutSwitcher: React.FC<{
  layout: SnapshotLayout;
  onChange?: (next: SnapshotLayout) => void;
  compact?: boolean;
}> = ({ layout, onChange, compact = false }) => {
  if (!onChange) return null;
  return (
    <div
      role="group"
      aria-label="Snapshot layout preference"
      className="inline-flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] shrink-0"
    >
      {SNAPSHOT_LAYOUT_OPTIONS.map((opt) => {
        const Icon = LAYOUT_ICON_MAP[opt.id];
        const active = layout === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            title={`Snapshot layout: ${opt.label}`}
            aria-label={`Snapshot layout: ${opt.label}`}
            aria-pressed={active}
            className={`inline-flex items-center justify-center gap-1 rounded-[calc(var(--radius-sm)-2px)] transition-colors cursor-pointer ${
              compact ? 'p-1' : 'px-1.5 py-0.5 text-[10px] font-sans'
            } ${
              active
                ? 'bg-[var(--bg-elevated)] text-[var(--accent)] border border-[var(--border-strong)]/60'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-transparent'
            }`}
          >
            <Icon className="w-3 h-3" />
            {!compact && <span className="hidden xl:inline">{opt.shortLabel}</span>}
          </button>
        );
      })}
    </div>
  );
};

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

/**
 * Compact utility-bar control used when snapshotLayout is 'popover' (default) or 'inline'.
 * Sits right next to Branch & Export on the single Chat Utility Bar.
 */
export const SessionSnapshotUtilityControl: React.FC<SessionSnapshotProps> = ({
  messages,
  scrubCount,
  disabled = false,
  layout = 'popover',
  onLayoutChange,
  onScrubChange,
  onRevertToSnapshot,
  onBranchFromSnapshot,
}) => {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const total = messages.length;
  const activeCount = scrubCount === null ? total : Math.max(0, Math.min(total, scrubCount));
  const isScrubbing = scrubCount !== null && activeCount < total;
  const progressPct = total > 0 ? Math.round((activeCount / total) * 100) : 100;

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (total === 0) return null;

  const handleSliderChange = (val: number) => {
    if (val >= total) onScrubChange(null);
    else onScrubChange(val);
  };

  if (layout === 'inline') {
    return (
      <div className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <History
          className={`w-3 h-3 shrink-0 ${
            isScrubbing ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
          }`}
        />
        <button
          type="button"
          disabled={disabled || activeCount <= 0}
          onClick={() => handleSliderChange(Math.max(0, activeCount - 1))}
          aria-label="Previous message snapshot"
          className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
        >
          <ChevronLeft className="w-3 h-3" />
        </button>
        <input
          type="range"
          min={0}
          max={total}
          step={1}
          value={activeCount}
          disabled={disabled}
          onChange={(e) => handleSliderChange(Number(e.target.value))}
          aria-label="Scrub conversation message snapshots"
          className="snapshot-range-slider w-20 sm:w-28 cursor-pointer disabled:opacity-40"
          style={{
            background: `linear-gradient(to right, var(--accent) 0%, var(--accent) ${progressPct}%, var(--border-strong) ${progressPct}%, var(--border-strong) 100%)`,
          }}
        />
        <button
          type="button"
          disabled={disabled || activeCount >= total}
          onClick={() => handleSliderChange(Math.min(total, activeCount + 1))}
          aria-label="Next message snapshot"
          className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
        >
          <ChevronRight className="w-3 h-3" />
        </button>
        <span
          className={`text-[10px] font-mono tabular-nums px-0.5 ${
            isScrubbing ? 'text-[var(--accent)] font-semibold' : 'text-[var(--text-muted)]'
          }`}
        >
          {activeCount}/{total}
        </span>
        {onLayoutChange && (
          <button
            type="button"
            onClick={() => onLayoutChange('popover')}
            title="Switch to Compact Popover layout (or change in Appearance settings)"
            className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <ListTree className="w-3 h-3" />
          </button>
        )}
      </div>
    );
  }

  // Default: 'popover' layout
  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Conversation snapshots & timeline history"
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] border font-mono text-[10.5px] tabular-nums transition-colors cursor-pointer ${
          isScrubbing || open
            ? 'border-[var(--accent)]/60 bg-[var(--accent-soft)] text-[var(--text-primary)]'
            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
        }`}
      >
        <History className={`w-3 h-3 ${isScrubbing ? 'text-[var(--accent)]' : ''}`} />
        <span>
          {activeCount}/{total}
        </span>
        <ChevronDown className="w-2.5 h-2.5 opacity-70" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -3, scale: 0.97 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-label="Snapshot timeline popover"
            className="custom-context-menu absolute right-0 mt-1.5 z-40 w-80 rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 backdrop-blur-md text-xs font-sans overflow-hidden"
          >
            <div className="px-3 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/55 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-primary)]">
                <History className="w-3.5 h-3.5 text-[var(--accent)]" />
                Snapshots ({activeCount}/{total})
              </span>
              <SnapshotLayoutSwitcher layout={layout} onChange={onLayoutChange} compact />
            </div>

            {/* Compact Slider */}
            <div className="px-3 py-2 border-b border-[var(--border-subtle)] flex items-center gap-2">
              <button
                type="button"
                disabled={disabled || activeCount <= 0}
                onClick={() => handleSliderChange(Math.max(0, activeCount - 1))}
                aria-label="Previous message snapshot"
                className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-30 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <input
                type="range"
                min={0}
                max={total}
                step={1}
                value={activeCount}
                disabled={disabled}
                onChange={(e) => handleSliderChange(Number(e.target.value))}
                aria-label="Scrub conversation message snapshots"
                className="snapshot-range-slider flex-1 cursor-pointer disabled:opacity-40"
                style={{
                  background: `linear-gradient(to right, var(--accent) 0%, var(--accent) ${progressPct}%, var(--border-strong) ${progressPct}%, var(--border-strong) 100%)`,
                }}
              />
              <button
                type="button"
                disabled={disabled || activeCount >= total}
                onClick={() => handleSliderChange(Math.min(total, activeCount + 1))}
                aria-label="Next message snapshot"
                className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-30 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Vertical Turn Checkpoints List */}
            <div className="p-1.5 max-h-56 overflow-y-auto space-y-0.5">
              {messages.map((m, idx) => {
                const pos = idx + 1;
                const isSelected = pos === activeCount;
                const isHidden = pos > activeCount;
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => handleSliderChange(pos)}
                    className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-[var(--radius-sm)] text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--accent)]/45'
                        : isHidden
                        ? 'text-[var(--text-muted)] opacity-55 hover:opacity-100 hover:bg-[var(--bg-hover)] border border-transparent'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          isSelected
                            ? 'bg-[var(--accent)]'
                            : m.role === 'user'
                            ? 'bg-[var(--text-secondary)]'
                            : 'bg-[var(--text-muted)]'
                        }`}
                      />
                      <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums shrink-0">
                        #{pos}
                      </span>
                      <span className="truncate text-[11px]">
                        {m.role === 'user' ? 'User' : m.model || 'Assistant'}:{' '}
                        {(m.content || 'Attachment').replace(/\s+/g, ' ').trim()}
                      </span>
                    </div>
                    <span className="font-mono text-[9.5px] text-[var(--text-muted)] tabular-nums shrink-0">
                      {formatShortTime(m.createdAt)}
                    </span>
                  </button>
                );
              })}
            </div>

            {isScrubbing && (
              <div className="px-2.5 py-2 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/45 flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onScrubChange(null);
                    setOpen(false);
                  }}
                  className="px-2 py-1 text-[11px] rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Latest
                </button>
                <div className="flex items-center gap-1.5">
                  {onBranchFromSnapshot && activeCount > 0 && (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        onBranchFromSnapshot(activeCount);
                        setOpen(false);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--accent)]/60 bg-[var(--accent-soft)] text-[var(--text-primary)] cursor-pointer"
                    >
                      <GitBranch className="w-3 h-3 text-[var(--accent)]" />
                      Branch
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      onRevertToSnapshot(activeCount);
                      setOpen(false);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Revert
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

/**
 * Slim 30px vertical timeline rail docked on the right side of the chat area ('rail' layout).
 */
export const SessionSnapshotRail: React.FC<SessionSnapshotProps> = ({
  messages,
  scrubCount,
  disabled = false,
  layout = 'rail',
  onLayoutChange,
  onScrubChange,
}) => {
  const [hovered, setHovered] = useState<{ pos: number; top: number } | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const asideRef = useRef<HTMLElement | null>(null);
  const pickerWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!pickerOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (pickerWrapRef.current && !pickerWrapRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPickerOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [pickerOpen]);

  const total = messages.length;
  if (total === 0) return null;

  const activeCount = scrubCount === null ? total : Math.max(0, Math.min(total, scrubCount));
  const isScrubbing = scrubCount !== null && activeCount < total;

  const handleSelect = (pos: number) => {
    if (disabled) return;
    if (pos >= total) onScrubChange(null);
    else onScrubChange(pos);
  };

  const handleHover = (pos: number, el: HTMLElement) => {
    const asideRect = asideRef.current?.getBoundingClientRect();
    const btnRect = el.getBoundingClientRect();
    const top = asideRect ? btnRect.top - asideRect.top + btnRect.height / 2 : 48;
    setHovered({ pos, top });
  };

  const hoveredMessage = hovered ? messages[hovered.pos - 1] : null;

  return (
    <aside
      ref={asideRef}
      aria-label="Vertical snapshot timeline rail"
      className="relative w-8 shrink-0 border-l border-[var(--border-subtle)] bg-[var(--bg-surface)]/75 flex flex-col items-center py-2 gap-1.5 select-none"
    >
      {/* Top layout switcher / status button */}
      <div ref={pickerWrapRef} className="relative">
        <button
          type="button"
          onClick={() => setPickerOpen((v) => !v)}
          aria-expanded={pickerOpen}
          title={`Snapshot timeline (${activeCount}/${total}) — click to change layout`}
          className={`p-1 rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
            isScrubbing || pickerOpen
              ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          <History className="w-3.5 h-3.5" />
        </button>

        <AnimatePresence>
          {pickerOpen && onLayoutChange && (
            <motion.div
              initial={{ opacity: 0, x: 4, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 4, scale: 0.96 }}
              transition={{ duration: 0.14 }}
              className="custom-context-menu absolute right-9 top-0 z-40 p-1.5 rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 backdrop-blur-md"
            >
              <div className="text-[9.5px] font-mono uppercase tracking-wider text-[var(--text-muted)] px-1 pb-1">
                Snapshot Layout
              </div>
              <SnapshotLayoutSwitcher
                layout={layout}
                onChange={(next) => {
                  setPickerOpen(false);
                  onLayoutChange(next);
                }}
                compact
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Step Up */}
      <button
        type="button"
        disabled={disabled || activeCount <= 0}
        onClick={() => handleSelect(Math.max(0, activeCount - 1))}
        title="Previous snapshot"
        aria-label="Previous message snapshot"
        className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-25 cursor-pointer"
      >
        <ChevronUp className="w-3 h-3" />
      </button>

      {/* Vertical Checkpoint Dots */}
      <div
        onScroll={() => setHovered(null)}
        className="flex-1 min-h-0 overflow-y-auto py-1 flex flex-col items-center gap-1.5 w-full"
      >
        {messages.map((m, idx) => {
          const pos = idx + 1;
          const reached = pos <= activeCount;
          const isCurrent = pos === activeCount;
          return (
            <div key={m.id} className="flex items-center justify-center w-full">
              <button
                type="button"
                disabled={disabled}
                onClick={() => handleSelect(pos)}
                onMouseEnter={(e) => handleHover(pos, e.currentTarget)}
                onMouseLeave={() => setHovered((h) => (h?.pos === pos ? null : h))}
                onFocus={(e) => handleHover(pos, e.currentTarget)}
                onBlur={() => setHovered((h) => (h?.pos === pos ? null : h))}
                aria-label={`Jump to snapshot ${pos} of ${total}`}
                className="p-1 rounded-full flex items-center justify-center cursor-pointer disabled:cursor-not-allowed group"
              >
                <span
                  className={`block rounded-full transition-all ${
                    isCurrent
                      ? 'w-2.5 h-2.5 bg-[var(--accent)] ring-2 ring-[var(--accent)]/35'
                      : reached
                      ? m.role === 'user'
                        ? 'w-1.5 h-1.5 bg-[var(--accent)]/80 group-hover:scale-125'
                        : 'w-2 h-2 bg-[var(--accent)]/60 group-hover:scale-125'
                      : 'w-1.5 h-1.5 bg-[var(--border-strong)] opacity-55 group-hover:opacity-100 group-hover:scale-125'
                  }`}
                />
              </button>
            </div>
          );
        })}
      </div>

      {/* Floating Tooltip rendered at aside level so overflow-y-auto never clips it */}
      {hovered && hoveredMessage && (
        <div
          style={{ top: hovered.top }}
          className="pointer-events-none absolute right-9 -translate-y-1/2 z-40 w-56 px-2.5 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 backdrop-blur-md shadow-lg text-left"
        >
          <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-[var(--text-muted)]">
            <span className="text-[var(--accent)] font-semibold">
              #{hovered.pos} · {hoveredMessage.role === 'user' ? 'User' : hoveredMessage.model || 'Assistant'}
            </span>
            <span>{formatShortTime(hoveredMessage.createdAt)}</span>
          </div>
          <div className="text-[11px] text-[var(--text-primary)] truncate mt-0.5">
            {(hoveredMessage.content || 'Attachment').replace(/\s+/g, ' ').trim()}
          </div>
        </div>
      )}

      {/* Step Down */}
      <button
        type="button"
        disabled={disabled || activeCount >= total}
        onClick={() => handleSelect(Math.min(total, activeCount + 1))}
        title="Next snapshot"
        aria-label="Next message snapshot"
        className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-25 cursor-pointer"
      >
        <ChevronDown className="w-3 h-3" />
      </button>

      {/* Compact counter */}
      <span className="text-[9px] font-mono text-[var(--text-muted)] tabular-nums leading-none">
        {activeCount}/{total}
      </span>
    </aside>
  );
};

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
  onBranchFromSnapshot,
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
