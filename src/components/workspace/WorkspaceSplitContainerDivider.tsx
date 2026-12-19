import React, { useCallback, useState } from 'react';
import {
  MAX_SPLIT_RATIO,
  MIN_SPLIT_RATIO,
  SplitDirection,
  clampSplitRatio,
} from '../../lib/workspace/layout/workspaceLayout';

interface SplitDividerProps {
  direction: SplitDirection;
  ratio: number;
  containerRef: React.RefObject<HTMLDivElement | null>;
  onResize: (ratio: number) => void;
  onReset: () => void;
}
export const SplitDivider: React.FC<SplitDividerProps> = ({
  direction,
  ratio,
  containerRef,
  onResize,
  onReset,
}) => {
  const [dragging, setDragging] = useState(false);

  const startResize = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      const container = containerRef.current;
      if (!container) return;

      setDragging(true);
      const prevCursor = document.body.style.cursor;
      const prevUserSelect = document.body.style.userSelect;
      document.body.style.cursor = direction === 'horizontal' ? 'col-resize' : 'row-resize';
      document.body.style.userSelect = 'none';

      const onMove = (ev: PointerEvent) => {
        const rect = container.getBoundingClientRect();
        const raw =
          direction === 'horizontal'
            ? (ev.clientX - rect.left) / Math.max(1, rect.width)
            : (ev.clientY - rect.top) / Math.max(1, rect.height);
        onResize(clampSplitRatio(raw));
      };

      const onUp = () => {
        setDragging(false);
        document.body.style.cursor = prevCursor;
        document.body.style.userSelect = prevUserSelect;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [containerRef, direction, onResize]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      const step = e.shiftKey ? 0.08 : 0.02;
      if (direction === 'horizontal') {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          onResize(clampSplitRatio(ratio - step));
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          onResize(clampSplitRatio(ratio + step));
          return;
        }
      } else {
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          onResize(clampSplitRatio(ratio - step));
          return;
        }
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          onResize(clampSplitRatio(ratio + step));
          return;
        }
      }
      if (e.key === 'Home') {
        e.preventDefault();
        onResize(MIN_SPLIT_RATIO);
      } else if (e.key === 'End') {
        e.preventDefault();
        onResize(MAX_SPLIT_RATIO);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onReset();
      }
    },
    [direction, ratio, onResize, onReset]
  );

  const isHorizontal = direction === 'horizontal';
  const pctFirst = Math.round(ratio * 100);
  const pctSecond = 100 - pctFirst;

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation={isHorizontal ? 'vertical' : 'horizontal'}
      aria-valuenow={pctFirst}
      aria-valuemin={Math.round(MIN_SPLIT_RATIO * 100)}
      aria-valuemax={Math.round(MAX_SPLIT_RATIO * 100)}
      aria-label="Resize split pane (arrow keys to resize, double-click to reset)"
      title="Drag or use arrow keys to resize · Double-click to reset"
      onPointerDown={startResize}
      onKeyDown={handleKeyDown}
      onDoubleClick={onReset}
      className={`group relative shrink-0 select-none z-10 flex items-center justify-center transition-colors focus:outline-none ${
        isHorizontal
          ? 'w-[5px] -mx-[2px] cursor-col-resize'
          : 'h-[5px] -my-[2px] cursor-row-resize'
      }`}
    >
      <span
        className={`block transition-all ${
          isHorizontal ? 'h-full' : 'w-full'
        } ${
          dragging
            ? isHorizontal
              ? 'w-[2px] bg-[var(--accent)]'
              : 'h-[2px] bg-[var(--accent)]'
            : isHorizontal
            ? 'w-px bg-[var(--border-subtle)] group-hover:w-[2px] group-hover:bg-[var(--accent)] group-focus-visible:w-[2px] group-focus-visible:bg-[var(--accent)]'
            : 'h-px bg-[var(--border-subtle)] group-hover:h-[2px] group-hover:bg-[var(--accent)] group-focus-visible:h-[2px] group-focus-visible:bg-[var(--accent)]'
        }`}
      />
      {dragging && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute z-40 px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[10px] font-mono tabular-nums text-[var(--text-primary)] shadow-sm whitespace-nowrap"
        >
          {pctFirst}% / {pctSecond}%
        </span>
      )}
    </div>
  );
};
