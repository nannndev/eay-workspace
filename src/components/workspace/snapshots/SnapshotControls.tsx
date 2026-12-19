import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  LayoutPanelTop,
  ListTree,
  PanelRight,
  SlidersHorizontal,
} from 'lucide-react';
import { WorkspaceMessage } from '../../../types/gateway';
import { SNAPSHOT_LAYOUT_OPTIONS, SnapshotLayout } from '../../../types/theme';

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
  canRevertFilesForCount?: (targetCount: number) => boolean;
  onRevertFilesAndChat?: (targetCount: number) => void;
  onBranchFromSnapshot?: (targetCount: number) => void;
  onUndoRevert: () => void;
  onDismissUndo: () => void;
}

export function formatShortTime(ts?: number): string {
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

export function summarizeMessage(msg: WorkspaceMessage | null, maxLen = 46): string {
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

interface SnapshotRangeSliderProps {
  messages: WorkspaceMessage[];
  activeCount: number;
  disabled?: boolean;
  onChange: (nextVal: number) => void;
  wrapperClassName?: string;
  inputClassName?: string;
  placement?: 'top' | 'bottom';
}

export const SnapshotRangeSlider: React.FC<SnapshotRangeSliderProps> = ({
  messages,
  activeCount,
  disabled = false,
  onChange,
  wrapperClassName = '',
  inputClassName = 'w-full',
  placement = 'bottom',
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [isKeyboardActive, setIsKeyboardActive] = useState(false);

  useEffect(() => {
    if (!isDragging) return;
    const stopDragging = () => setIsDragging(false);
    window.addEventListener('pointerup', stopDragging);
    window.addEventListener('pointercancel', stopDragging);
    window.addEventListener('mouseup', stopDragging);
    window.addEventListener('touchend', stopDragging);
    window.addEventListener('blur', stopDragging);
    return () => {
      window.removeEventListener('pointerup', stopDragging);
      window.removeEventListener('pointercancel', stopDragging);
      window.removeEventListener('mouseup', stopDragging);
      window.removeEventListener('touchend', stopDragging);
      window.removeEventListener('blur', stopDragging);
    };
  }, [isDragging]);

  const total = messages.length;
  const ratio = total > 0 ? Math.max(0, Math.min(1, activeCount / total)) : 1;
  const progressPct = Math.round(ratio * 100);
  const shiftPct = 15 + ratio * 70;
  const showTooltip = !disabled && (isDragging || isKeyboardActive);

  const tip = activeCount > 0 ? messages[activeCount - 1] : null;
  const tipTime = tip?.createdAt ? formatShortTime(tip.createdAt) : '';
  const tipShortId = tip?.id
    ? tip.id.length > 10
      ? `${tip.id.slice(0, 8)}…`
      : tip.id
    : '';
  const tipActor = tip ? (tip.role === 'user' ? 'User' : tip.model || 'Assistant') : 'Start';
  const tipSnippet = tip
    ? (tip.content || 'Attachment').replace(/\s+/g, ' ').trim()
    : 'Empty session state';

  const valueText = tip
    ? `Snapshot ${activeCount} of ${total}${tipTime ? `, ${tipTime}` : ''}${tipShortId ? `, ID ${tipShortId}` : ''}`
    : `Snapshot 0 of ${total}, start`;

  return (
    <div className={`relative flex items-center ${wrapperClassName}`}>
      <input
        type="range"
        min={0}
        max={total}
        step={1}
        value={activeCount}
        disabled={disabled}
        onPointerDown={() => {
          if (disabled) return;
          setIsKeyboardActive(false);
          setIsDragging(true);
        }}
        onMouseDown={() => {
          if (disabled) return;
          setIsKeyboardActive(false);
          setIsDragging(true);
        }}
        onTouchStart={() => {
          if (disabled) return;
          setIsKeyboardActive(false);
          setIsDragging(true);
        }}
        onKeyDown={(e) => {
          if (
            e.key === 'ArrowLeft' ||
            e.key === 'ArrowRight' ||
            e.key === 'ArrowUp' ||
            e.key === 'ArrowDown' ||
            e.key === 'Home' ||
            e.key === 'End' ||
            e.key === 'PageUp' ||
            e.key === 'PageDown'
          ) {
            setIsKeyboardActive(true);
          }
        }}
        onBlur={() => setIsKeyboardActive(false)}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label="Scrub conversation message snapshots"
        aria-valuetext={valueText}
        className={`snapshot-range-slider cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${inputClassName}`}
        style={{
          background: `linear-gradient(to right, var(--accent) 0%, var(--accent) ${progressPct}%, var(--border-strong) ${progressPct}%, var(--border-strong) 100%)`,
        }}
      />

      <div
        style={{
          left: `calc(${ratio * 100}% + ${(0.5 - ratio) * 13}px)`,
          transform: `translateX(-${shiftPct}%)`,
        }}
        className={`pointer-events-none absolute z-50 ${
          placement === 'top' ? 'bottom-full mb-2.5' : 'top-full mt-2.5'
        }`}
      >
        <AnimatePresence>
          {showTooltip && (
            <motion.div
              key="slider-tooltip"
              role="tooltip"
              initial={{ opacity: 0, y: placement === 'top' ? 4 : -4, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: placement === 'top' ? 3 : -3, scale: 0.96 }}
              transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
              className="relative min-w-[152px] max-w-[224px] px-2.5 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 backdrop-blur-md shadow-lg text-left"
            >
              {/* Caret anchored precisely over slider thumb */}
              <span
                aria-hidden="true"
                style={{ left: `${shiftPct}%` }}
                className={`absolute -translate-x-1/2 w-2 h-2 rotate-45 bg-[var(--bg-surface)] border-[var(--border-strong)] ${
                  placement === 'top'
                    ? '-bottom-1 border-r border-b'
                    : '-top-1 border-l border-t'
                }`}
              />

              <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums whitespace-nowrap">
                <span className="inline-flex items-center gap-1 min-w-0">
                  <span className="text-[var(--accent)] font-semibold">
                    #{activeCount}/{total}
                  </span>
                  <span className="text-[var(--text-secondary)] truncate max-w-[76px]">
                    {tipActor}
                  </span>
                </span>
                <span className="text-[var(--text-muted)] shrink-0">
                  {tipTime || (tipShortId ? `id:${tipShortId}` : 'start')}
                </span>
              </div>

              <div className="flex items-center justify-between gap-1.5 mt-0.5 text-[10.5px]">
                <span className="text-[var(--text-primary)] truncate">{tipSnippet}</span>
                {tipShortId && tipTime && (
                  <span className="font-mono text-[9.5px] text-[var(--text-muted)] shrink-0">
                    {tipShortId}
                  </span>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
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
