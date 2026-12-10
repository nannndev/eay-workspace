import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { WorkspaceMessage } from '../../types/gateway';

export interface VirtualizerOptions {
  /** Number of messages above which DOM windowing activates. */
  threshold?: number;
  /** Extra items rendered above and below the visible viewport. */
  overscan?: number;
  /** Keep the final item mounted even when scrolled far up (preserves active streaming state). */
  pinLastItem?: boolean;
  /** Pixel tolerance from bottom considered "pinned to bottom" for auto-follow. */
  bottomThresholdPx?: number;
  /** Pixel distance from bottom before the "Latest" jump button is shown. */
  showScrollBottomThresholdPx?: number;
}

export interface VirtualWindow {
  startIndex: number;
  endIndex: number;
  topSpacerHeight: number;
  bottomSpacerHeight: number;
  /** True when the last item is mounted separately below bottomSpacerHeight. */
  renderPinnedTail: boolean;
  isVirtualized: boolean;
  totalHeight: number;
}

/**
 * Fast, allocation-free heuristic height estimate (in px, including vertical spacing)
 * used before a message row has been measured by ResizeObserver.
 */
export function estimateMessageHeight(msg: WorkspaceMessage): number {
  const contentLen = msg.content ? msg.content.length : 0;
  const reasoningLen = msg.reasoning ? msg.reasoning.length : 0;

  if (msg.role === 'user') {
    const lines = Math.max(1, Math.ceil(contentLen / 64));
    const attachmentH = msg.attachments && msg.attachments.length > 0 ? 84 : 0;
    return Math.min(480, 68 + lines * 22 + attachmentH);
  }

  // Assistant message: metadata header + text lines + code block / tool overhead
  const approxLines = Math.max(1, Math.ceil(contentLen / 76));
  const codeBlockBonus = msg.content && msg.content.includes('```') ? 140 : 0;
  const reasoningBonus = reasoningLen > 0 ? 52 : 0;
  const toolBonus = msg.toolEvents && msg.toolEvents.length > 0 ? 64 : 0;
  const errorBonus = msg.error ? 96 : 0;

  return Math.min(
    1400,
    92 + approxLines * 24 + codeBlockBonus + reasoningBonus + toolBonus + errorBonus
  );
}

/**
 * Binary search returning the largest index `i` with `offsets[i] <= target`.
 */
function findStartIndex(offsets: Float64Array, count: number, scrollTop: number): number {
  if (count <= 1 || scrollTop <= 0) return 0;
  let lo = 0;
  let hi = count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >>> 1;
    if (offsets[mid] <= scrollTop) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return lo;
}

export function useMessageVirtualizer(
  messages: WorkspaceMessage[],
  sessionId: string,
  isStreaming: boolean,
  scrollContainerRef: React.RefObject<HTMLDivElement | null>,
  options: VirtualizerOptions = {}
) {
  const {
    threshold = 16,
    overscan = 5,
    pinLastItem = true,
    bottomThresholdPx = 80,
    showScrollBottomThresholdPx = 180,
  } = options;

  const heightCacheRef = useRef<Map<string, number>>(new Map());
  const observedElementsRef = useRef<Map<Element, { id: string; index: number }>>(new Map());
  const resizeObserverRef = useRef<ResizeObserver | null>(null);
  const measureRafRef = useRef<number | null>(null);
  const scrollRafRef = useRef<number | null>(null);
  const followRafRef = useRef<number | null>(null);

  const isPinnedToBottomRef = useRef<boolean>(true);
  const [viewportHeight, setViewportHeight] = useState<number>(0);
  const [scrollTop, setScrollTop] = useState<number>(0);
  const [showScrollBottom, setShowScrollBottom] = useState<boolean>(false);
  const [measureVersion, setMeasureVersion] = useState<number>(0);

  // Keep latest message list accessible to ResizeObserver without recreating it
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  // Reset scroll pin & height cache when switching sessions
  const prevSessionIdRef = useRef(sessionId);
  useEffect(() => {
    if (prevSessionIdRef.current !== sessionId) {
      prevSessionIdRef.current = sessionId;
      heightCacheRef.current.clear();
      isPinnedToBottomRef.current = true;
      setShowScrollBottom(false);
      setScrollTop(0);
      setMeasureVersion((v) => v + 1);
    }
  }, [sessionId]);

  // Compute cumulative top offsets & total height whenever messages or measurements update
  const layout = useMemo(() => {
    const count = messages.length;
    const offsets = new Float64Array(count + 1);
    const heights = new Float64Array(count);
    const cache = heightCacheRef.current;

    let running = 0;
    for (let i = 0; i < count; i++) {
      const msg = messages[i];
      const h = cache.get(msg.id) ?? estimateMessageHeight(msg);
      offsets[i] = running;
      heights[i] = h;
      running += h;
    }
    offsets[count] = running;
    return { offsets, heights, totalHeight: running, count };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, measureVersion]);

  const layoutRef = useRef(layout);
  layoutRef.current = layout;

  const isVirtualized = messages.length > threshold && viewportHeight > 0;

  const virtualWindow = useMemo<VirtualWindow>(() => {
    const count = layout.count;
    if (count === 0) {
      return {
        startIndex: 0,
        endIndex: -1,
        topSpacerHeight: 0,
        bottomSpacerHeight: 0,
        renderPinnedTail: false,
        isVirtualized: false,
        totalHeight: 0,
      };
    }

    if (!isVirtualized) {
      return {
        startIndex: 0,
        endIndex: count - 1,
        topSpacerHeight: 0,
        bottomSpacerHeight: 0,
        renderPinnedTail: false,
        isVirtualized: false,
        totalHeight: layout.totalHeight,
      };
    }

    const firstVisible = findStartIndex(layout.offsets, count, scrollTop);
    const bottomEdge = scrollTop + viewportHeight;
    let lastVisible = firstVisible;
    while (lastVisible < count - 1 && layout.offsets[lastVisible + 1] < bottomEdge) {
      lastVisible++;
    }

    const startIndex = Math.max(0, firstVisible - overscan);
    const endIndex = Math.min(count - 1, lastVisible + overscan);
    const topSpacerHeight = Math.round(layout.offsets[startIndex]);

    const shouldPinTail = pinLastItem && isStreaming && endIndex < count - 1;
    const bottomSpacerHeight = shouldPinTail
      ? Math.max(0, Math.round(layout.offsets[count - 1] - layout.offsets[endIndex + 1]))
      : Math.max(0, Math.round(layout.totalHeight - layout.offsets[endIndex + 1]));

    return {
      startIndex,
      endIndex,
      topSpacerHeight,
      bottomSpacerHeight,
      renderPinnedTail: shouldPinTail,
      isVirtualized: true,
      totalHeight: layout.totalHeight,
    };
  }, [layout, isVirtualized, scrollTop, viewportHeight, overscan, pinLastItem, isStreaming]);

  const scheduleMeasureFlush = useCallback(() => {
    if (measureRafRef.current !== null) return;
    measureRafRef.current = window.requestAnimationFrame(() => {
      measureRafRef.current = null;
      setMeasureVersion((v) => v + 1);
    });
  }, []);

  const scheduleFollowBottom = useCallback(() => {
    if (!isPinnedToBottomRef.current) return;
    if (followRafRef.current !== null) return;
    followRafRef.current = window.requestAnimationFrame(() => {
      followRafRef.current = null;
      const el = scrollContainerRef.current;
      if (!el || !isPinnedToBottomRef.current) return;
      el.scrollTop = el.scrollHeight;
      setScrollTop(el.scrollTop);
    });
  }, [scrollContainerRef]);

  // Observe viewport size of the scroll container
  useLayoutEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const updateViewport = () => {
      const h = el.clientHeight;
      setViewportHeight((prev) => (prev === h ? prev : h));
    };
    updateViewport();

    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updateViewport);
    ro.observe(el);
    return () => ro.disconnect();
  }, [scrollContainerRef]);

  // Single shared ResizeObserver for all mounted message rows
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;

    const ro = new ResizeObserver((entries) => {
      const container = scrollContainerRef.current;
      const currentLayout = layoutRef.current;
      const cache = heightCacheRef.current;
      let changed = false;
      let scrollDelta = 0;

      for (const entry of entries) {
        const meta = observedElementsRef.current.get(entry.target);
        if (!meta) continue;
        const measured = Math.round(
          entry.borderBoxSize?.[0]?.blockSize ??
            (entry.target as HTMLElement).offsetHeight ??
            entry.contentRect.height
        );
        if (measured <= 0) continue;

        const prev =
          cache.get(meta.id) ??
          (meta.index < currentLayout.count ? currentLayout.heights[meta.index] : measured);

        if (Math.abs(measured - prev) < 1) continue;

        cache.set(meta.id, measured);
        changed = true;

        // Compensate scrollTop if an item strictly above the user's current viewport resized
        if (
          container &&
          !isPinnedToBottomRef.current &&
          meta.index < currentLayout.count &&
          currentLayout.offsets[meta.index] + prev <= container.scrollTop + 4
        ) {
          scrollDelta += measured - prev;
        }
      }

      if (scrollDelta !== 0 && container) {
        container.scrollTop += scrollDelta;
      }

      if (changed) {
        scheduleMeasureFlush();
        if (isPinnedToBottomRef.current) {
          scheduleFollowBottom();
        }
      }
    });

    resizeObserverRef.current = ro;
    for (const el of observedElementsRef.current.keys()) {
      ro.observe(el);
    }

    return () => {
      ro.disconnect();
      resizeObserverRef.current = null;
      if (measureRafRef.current !== null) {
        window.cancelAnimationFrame(measureRafRef.current);
        measureRafRef.current = null;
      }
      if (followRafRef.current !== null) {
        window.cancelAnimationFrame(followRafRef.current);
        followRafRef.current = null;
      }
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = null;
      }
    };
  }, [scrollContainerRef, scheduleMeasureFlush, scheduleFollowBottom]);

  // Ref registrar for each mounted message row wrapper
  const registerRowRef = useCallback((id: string, index: number, el: HTMLDivElement | null) => {
    const map = observedElementsRef.current;
    // Remove any stale mapping for this element or id
    for (const [existingEl, meta] of map.entries()) {
      if (meta.id === id && existingEl !== el) {
        resizeObserverRef.current?.unobserve(existingEl);
        map.delete(existingEl);
      }
    }

    if (!el) return;

    const existing = map.get(el);
    if (!existing) {
      map.set(el, { id, index });
      resizeObserverRef.current?.observe(el);
      const h = Math.round(el.offsetHeight);
      if (h > 0) {
        const prev = heightCacheRef.current.get(id);
        if (prev === undefined || Math.abs(h - prev) >= 1) {
          heightCacheRef.current.set(id, h);
          scheduleMeasureFlush();
        }
      }
    } else if (existing.index !== index) {
      existing.index = index;
    }
  }, [scheduleMeasureFlush]);

  // Scroll event handler: updates sticky-bottom state + coalesced virtual window scrollTop
  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    isPinnedToBottomRef.current = distanceFromBottom <= bottomThresholdPx;
    const nextShowBottom = distanceFromBottom > showScrollBottomThresholdPx;
    setShowScrollBottom((prev) => (prev === nextShowBottom ? prev : nextShowBottom));

    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const current = scrollContainerRef.current;
      if (!current) return;
      const top = current.scrollTop;
      setScrollTop((prev) => (Math.abs(prev - top) < 2 ? prev : top));
    });
  }, [scrollContainerRef, bottomThresholdPx, showScrollBottomThresholdPx]);

  // Auto-follow when new messages arrive or streaming content grows while pinned to bottom
  const lastMsg = messages[messages.length - 1];
  const tailSignature = lastMsg
    ? `${messages.length}:${lastMsg.id}:${lastMsg.content?.length || 0}:${lastMsg.reasoning?.length || 0}`
    : '0';

  useEffect(() => {
    if (!isPinnedToBottomRef.current) return;
    const el = scrollContainerRef.current;
    if (!el) return;
    if (isStreaming) {
      scheduleFollowBottom();
    } else if (messages.length > 0) {
      scheduleFollowBottom();
    }
  }, [tailSignature, isStreaming, messages.length, scrollContainerRef, scheduleFollowBottom]);

  const scrollToBottom = useCallback(
    (behavior: ScrollBehavior = 'smooth') => {
      const el = scrollContainerRef.current;
      isPinnedToBottomRef.current = true;
      setShowScrollBottom(false);
      if (!el) return;
      if (typeof el.scrollTo === 'function' && el.scrollHeight > 0) {
        el.scrollTo({ top: el.scrollHeight, behavior });
      } else {
        el.scrollTop = el.scrollHeight;
      }
      setScrollTop(Math.max(0, el.scrollHeight - el.clientHeight));
    },
    [scrollContainerRef]
  );

  const scrollToIndex = useCallback(
    (index: number, behavior: ScrollBehavior = 'smooth'): boolean => {
      const el = scrollContainerRef.current;
      const currentLayout = layoutRef.current;
      if (!el || index < 0 || index >= currentLayout.count) return false;
      const targetTop = Math.max(0, Math.round(currentLayout.offsets[index]));
      isPinnedToBottomRef.current = index >= currentLayout.count - 1;
      if (typeof el.scrollTo === 'function') {
        el.scrollTo({ top: targetTop, behavior });
      } else {
        el.scrollTop = targetTop;
      }
      setScrollTop(targetTop);
      return true;
    },
    [scrollContainerRef]
  );

  const getItemOffset = useCallback((index: number): number => {
    const currentLayout = layoutRef.current;
    if (index < 0 || index >= currentLayout.count) return 0;
    return currentLayout.offsets[index];
  }, []);

  return {
    virtualWindow,
    showScrollBottom,
    isPinnedToBottomRef,
    handleScroll,
    registerRowRef,
    scrollToBottom,
    scrollToIndex,
    getItemOffset,
  };
}
