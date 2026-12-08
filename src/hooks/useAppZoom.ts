import { useCallback, useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';

const ZOOM_STORAGE_KEY = 'eay_ui_zoom_v1';
const MIN_ZOOM = 0.75;
const MAX_ZOOM = 1.5;
const ZOOM_STEP = 0.1;

function clampZoom(v: number): number {
  const rounded = Math.round(v * 100) / 100;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, rounded));
}

function readStoredZoom(): number {
  try {
    const raw = localStorage.getItem(ZOOM_STORAGE_KEY);
    if (!raw) return 1;
    const parsed = Number.parseFloat(raw);
    return Number.isFinite(parsed) ? clampZoom(parsed) : 1;
  } catch {
    return 1;
  }
}

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

async function applyZoomFactor(factor: number): Promise<void> {
  if (isTauriRuntime()) {
    try {
      await invoke('set_app_zoom', { factor });
      return;
    } catch {
      // Fallback to CSS zoom if command unavailable
    }
  }
  if (typeof document !== 'undefined') {
    (document.documentElement.style as unknown as { zoom?: string }).zoom =
      factor === 1 ? '' : String(factor);
  }
}

/**
 * IDE-style global UI zoom (`Cmd/Ctrl + =/+`, `Cmd/Ctrl + -`, `Cmd/Ctrl + 0`) backed by
 * native Tauri WebView zoom (or CSS zoom in browser dev), persisted in localStorage.
 */
export function useAppZoom() {
  const [zoom, setZoom] = useState<number>(() => readStoredZoom());
  const [showHud, setShowHud] = useState(false);
  const hudTimerRef = useRef<number | null>(null);

  const flashHud = useCallback(() => {
    setShowHud(true);
    if (hudTimerRef.current !== null) {
      window.clearTimeout(hudTimerRef.current);
    }
    hudTimerRef.current = window.setTimeout(() => {
      setShowHud(false);
      hudTimerRef.current = null;
    }, 1500);
  }, []);

  const updateZoom = useCallback(
    (next: number, showIndicator = true) => {
      const clamped = clampZoom(next);
      setZoom(clamped);
      try {
        localStorage.setItem(ZOOM_STORAGE_KEY, String(clamped));
      } catch {
        // Ignore storage failures
      }
      void applyZoomFactor(clamped);
      if (showIndicator) flashHud();
    },
    [flashHud]
  );

  const zoomIn = useCallback(() => updateZoom(zoom + ZOOM_STEP), [zoom, updateZoom]);
  const zoomOut = useCallback(() => updateZoom(zoom - ZOOM_STEP), [zoom, updateZoom]);
  const resetZoom = useCallback(() => updateZoom(1), [updateZoom]);

  // Apply persisted zoom on mount
  useEffect(() => {
    if (zoom !== 1) {
      void applyZoomFactor(zoom);
    }
    return () => {
      if (hudTimerRef.current !== null) {
        window.clearTimeout(hudTimerRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const isZoomIn =
        e.key === '=' || e.key === '+' || e.code === 'Equal' || e.code === 'NumpadAdd';
      const isZoomOut =
        e.key === '-' || e.key === '_' || e.code === 'Minus' || e.code === 'NumpadSubtract';
      const isReset = e.key === '0' || e.code === 'Digit0' || e.code === 'Numpad0';

      if (isZoomIn) {
        e.preventDefault();
        setZoom((prev) => {
          const next = clampZoom(prev + ZOOM_STEP);
          try {
            localStorage.setItem(ZOOM_STORAGE_KEY, String(next));
          } catch {}
          void applyZoomFactor(next);
          return next;
        });
        flashHud();
      } else if (isZoomOut) {
        e.preventDefault();
        setZoom((prev) => {
          const next = clampZoom(prev - ZOOM_STEP);
          try {
            localStorage.setItem(ZOOM_STORAGE_KEY, String(next));
          } catch {}
          void applyZoomFactor(next);
          return next;
        });
        flashHud();
      } else if (isReset) {
        e.preventDefault();
        setZoom(1);
        try {
          localStorage.setItem(ZOOM_STORAGE_KEY, '1');
        } catch {}
        void applyZoomFactor(1);
        flashHud();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [flashHud]);

  return {
    zoom,
    zoomPercent: Math.round(zoom * 100),
    showHud,
    zoomIn,
    zoomOut,
    resetZoom,
  };
}
