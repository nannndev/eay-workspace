import React, { useCallback, useEffect, useRef, useState } from 'react';

interface UseResizablePanelOptions {
  storageKey: string;
  defaultSize: number;
  min: number;
  max: number;
  /** Which edge of the panel is being dragged:
   * - 'right': dragging right increases width (e.g. left sidebar)
   * - 'left': dragging left increases width (e.g. right explorer / canvas)
   * - 'top': dragging up increases height (e.g. bottom terminal drawer)
   */
  edge: 'left' | 'right' | 'top';
}

export function useResizablePanel({
  storageKey,
  defaultSize,
  min,
  max,
  edge,
}: UseResizablePanelOptions) {
  const [size, setSize] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(`eay_panel_size_${storageKey}`);
      const num = raw ? Number(raw) : NaN;
      if (!Number.isNaN(num) && num >= min && num <= max) return num;
    } catch {
      // ignore storage errors
    }
    return defaultSize;
  });

  const [isDragging, setIsDragging] = useState(false);
  const startCoordRef = useRef(0);
  const startSizeRef = useRef(size);

  useEffect(() => {
    try {
      localStorage.setItem(`eay_panel_size_${storageKey}`, String(Math.round(size)));
    } catch {
      // ignore
    }
  }, [storageKey, size]);

  const onMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      startCoordRef.current = edge === 'top' ? e.clientY : e.clientX;
      startSizeRef.current = size;
      setIsDragging(true);

      const cursor = edge === 'top' ? 'row-resize' : 'col-resize';
      const prevCursor = document.body.style.cursor;
      const prevSelect = document.body.style.userSelect;
      document.body.style.cursor = cursor;
      document.body.style.userSelect = 'none';

      const onMouseMove = (ev: MouseEvent) => {
        const current = edge === 'top' ? ev.clientY : ev.clientX;
        const delta =
          edge === 'right'
            ? current - startCoordRef.current
            : startCoordRef.current - current;
        const next = Math.max(min, Math.min(max, startSizeRef.current + delta));
        setSize(next);
      };

      const onMouseUp = () => {
        setIsDragging(false);
        document.body.style.cursor = prevCursor;
        document.body.style.userSelect = prevSelect;
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
      };

      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    },
    [edge, min, max, size]
  );

  const resetSize = useCallback(() => {
    setSize(defaultSize);
  }, [defaultSize]);

  return {
    size,
    setSize,
    isDragging,
    resetSize,
    handleProps: {
      onMouseDown,
      onDoubleClick: resetSize,
    },
  };
}
