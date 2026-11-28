import { useEffect, useRef, useState } from 'react';

export type PaneWidthTier = 'compact' | 'medium' | 'wide';

export const PANE_COMPACT_MAX_WIDTH = 360;
export const PANE_MEDIUM_MAX_WIDTH = 560;

/**
 * Resolves a container's pixel width into a responsive density tier.
 * Width `0` (unmeasured / jsdom) defaults to `'wide'` so full controls render until measured.
 */
export function getPaneWidthTier(width: number): PaneWidthTier {
  if (width <= 0) return 'wide';
  if (width < PANE_COMPACT_MAX_WIDTH) return 'compact';
  if (width < PANE_MEDIUM_MAX_WIDTH) return 'medium';
  return 'wide';
}

export function useContainerWidth<T extends HTMLElement = HTMLDivElement>(
  overrideWidth?: number
) {
  const ref = useRef<T | null>(null);
  const [measuredWidth, setMeasuredWidth] = useState<number>(overrideWidth ?? 0);

  useEffect(() => {
    if (typeof overrideWidth === 'number') {
      setMeasuredWidth(overrideWidth);
      return;
    }

    const node = ref.current;
    if (!node) return;

    const update = (nextWidth: number) => {
      const rounded = Math.round(nextWidth);
      setMeasuredWidth((prev) => (prev === rounded ? prev : rounded));
    };

    const initial = node.getBoundingClientRect().width;
    if (initial > 0) update(initial);

    if (typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        update(entry.contentRect.width);
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [overrideWidth]);

  const width = typeof overrideWidth === 'number' ? overrideWidth : measuredWidth;
  const tier = getPaneWidthTier(width);

  return { ref, width, tier };
}
