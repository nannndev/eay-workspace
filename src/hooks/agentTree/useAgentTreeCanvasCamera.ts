import React, { useCallback, useEffect } from 'react';
import {
  computeTidyLayout,
  LayoutOrientation,
  TreeViewMode,
} from '../../lib/agentTree/layout';

type CanvasCamera = { x: number; y: number; zoom: number };

/** Pan/zoom camera, wheel & gesture capture, keyboard shortcuts and pointer drag for AgentTreeCanvas. */
export function useAgentTreeCanvasCamera({
  viewportRef,
  layoutBoundsRef,
  viewportSize,
  camera,
  setCamera,
  isDragging,
  setIsDragging,
  setIsInteracting,
  wheelIdleTimerRef,
  pointerInsideRef,
  didDragRef,
  dragOriginRef,
  activePointersRef,
  pinchStateRef,
  gestureStartZoomRef,
  cameraRef,
  layout,
  viewMode,
  orientation,
  filter,
  simulationActive,
  inspectorOpen,
  setInspectorOpen,
  quickSpawnOpen,
  setQuickSpawnOpen,
  setSelectedNodeId,
}: {
  viewportRef: React.RefObject<HTMLDivElement | null>;
  layoutBoundsRef: React.RefObject<{ width: number; height: number; count: number }>;
  viewportSize: { w: number; h: number };
  camera: CanvasCamera;
  setCamera: React.Dispatch<React.SetStateAction<CanvasCamera>>;
  isDragging: boolean;
  setIsDragging: React.Dispatch<React.SetStateAction<boolean>>;
  setIsInteracting: React.Dispatch<React.SetStateAction<boolean>>;
  wheelIdleTimerRef: React.RefObject<number | null>;
  pointerInsideRef: React.RefObject<boolean>;
  didDragRef: React.RefObject<boolean>;
  dragOriginRef: React.RefObject<{ x: number; y: number; camX: number; camY: number } | null>;
  activePointersRef: React.RefObject<Map<number, { x: number; y: number }>>;
  pinchStateRef: React.RefObject<{
    dist: number;
    midX: number;
    midY: number;
    zoom: number;
    camX: number;
    camY: number;
  } | null>;
  gestureStartZoomRef: React.RefObject<number>;
  cameraRef: React.RefObject<CanvasCamera>;
  layout: ReturnType<typeof computeTidyLayout>;
  viewMode: TreeViewMode;
  orientation: LayoutOrientation;
  filter: 'all' | 'working' | 'idle';
  simulationActive: boolean;
  inspectorOpen: boolean;
  setInspectorOpen: React.Dispatch<React.SetStateAction<boolean>>;
  quickSpawnOpen: boolean;
  setQuickSpawnOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSelectedNodeId: React.Dispatch<React.SetStateAction<string | null>>;
}) {
  const MIN_ZOOM = 0.25;
  const MAX_ZOOM = 2.2;

  const fitToView = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const vw = el.clientWidth;
    const vh = el.clientHeight;
    if (vw <= 20 || vh <= 20) return;

    const { width: bw, height: bh, count } = layoutBoundsRef.current;
    const safeW = Number.isFinite(bw) && bw > 0 ? bw : 400;
    const safeH = Number.isFinite(bh) && bh > 0 ? bh : 240;
    const isSingleRoot = count <= 1;
    const scaleX = (vw - 48) / safeW;
    const scaleY = (vh - 48) / safeH;
    const maxZoom = isSingleRoot ? 1.0 : 1.04;
    const minZoom = count <= 5 ? 0.75 : 0.52;
    const zoom = Math.max(minZoom, Math.min(maxZoom, Math.min(scaleX, scaleY)));
    const x = (vw - safeW * zoom) / 2;
    const y = isSingleRoot
      ? Math.max(48, (vh - safeH * zoom) / 2 - 56)
      : Math.max(24, (vh - safeH * zoom) / 2);
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(zoom)) {
      setCamera({ x, y, zoom });
    }
  }, []);

  const zoomAroundPoint = useCallback(
    (nextZoomRaw: number, clientOffsetX: number, clientOffsetY: number) => {
      setCamera((prev) => {
        const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(nextZoomRaw.toFixed(4))));
        const ratio = nextZoom / prev.zoom;
        return {
          zoom: nextZoom,
          x: clientOffsetX - (clientOffsetX - prev.x) * ratio,
          y: clientOffsetY - (clientOffsetY - prev.y) * ratio,
        };
      });
    },
    []
  );

  const zoomByCenter = useCallback(
    (factorOrAbsolute: { factor?: number; absolute?: number }) => {
      const el = viewportRef.current;
      const vw = el?.clientWidth || viewportSize.w;
      const vh = el?.clientHeight || viewportSize.h;
      const cx = (vw - (inspectorOpen ? 160 : 0)) / 2;
      const cy = vh / 2;
      setIsInteracting(false);
      setCamera((prev) => {
        const target =
          factorOrAbsolute.absolute !== undefined
            ? factorOrAbsolute.absolute
            : prev.zoom * (factorOrAbsolute.factor ?? 1);
        const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(target.toFixed(4))));
        const ratio = nextZoom / prev.zoom;
        return {
          zoom: nextZoom,
          x: cx - (cx - prev.x) * ratio,
          y: cy - (cy - prev.y) * ratio,
        };
      });
    },
    [inspectorOpen, viewportSize.h, viewportSize.w]
  );

  // Non-passive native wheel & Safari gesture interception so pinch/Ctrl+scroll
  // zooms ONLY the Agent Tree canvas and never zooms the whole browser UI.
  useEffect(() => {
    if (viewMode !== 'graph') return;
    const el = viewportRef.current;
    if (!el) return;

    const markLiveInteraction = () => {
      setIsInteracting(true);
      if (wheelIdleTimerRef.current !== null) {
        window.clearTimeout(wheelIdleTimerRef.current);
      }
      wheelIdleTimerRef.current = window.setTimeout(() => {
        setIsInteracting(false);
        wheelIdleTimerRef.current = null;
      }, 140);
    };

    const onNativeWheel = (e: WheelEvent) => {
      // Allow scrollable overlays inside the viewport if any exist in the future,
      // otherwise always capture wheel/pinch events for the canvas.
      e.preventDefault();
      e.stopPropagation();
      markLiveInteraction();

      const unitMultiplier =
        e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const dx = e.deltaX * unitMultiplier;
      const dy = e.deltaY * unitMultiplier;

      const rect = el.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;

      // Trackpad pinch (browsers set ctrlKey=true) or explicit Ctrl/Cmd + wheel -> smooth zoom
      if (e.ctrlKey || e.metaKey) {
        const clamped = Math.max(-120, Math.min(120, dy));
        const factor = Math.exp(-clamped * 0.01);
        zoomAroundPoint(cameraRef.current.zoom * factor, cursorX, cursorY);
        return;
      }

      // Trackpad 2-finger pan (horizontal/diagonal movement) -> pan smoothly
      if (Math.abs(dx) > 0) {
        setCamera((prev) => ({
          ...prev,
          x: prev.x - dx,
          y: prev.y - dy,
        }));
        return;
      }

      // Pure vertical mouse wheel / scroll -> smooth cursor-anchored zoom
      const clamped = Math.max(-180, Math.min(180, dy));
      const factor = Math.exp(-clamped * 0.0022);
      zoomAroundPoint(cameraRef.current.zoom * factor, cursorX, cursorY);
    };

    type SafariGestureEvent = Event & {
      scale?: number;
      clientX?: number;
      clientY?: number;
    };

    const onGestureStart = (ev: Event) => {
      const e = ev as SafariGestureEvent;
      e.preventDefault();
      gestureStartZoomRef.current = cameraRef.current.zoom;
      markLiveInteraction();
    };

    const onGestureChange = (ev: Event) => {
      const e = ev as SafariGestureEvent;
      e.preventDefault();
      markLiveInteraction();
      const scale = typeof e.scale === 'number' && Number.isFinite(e.scale) ? e.scale : 1;
      const rect = el.getBoundingClientRect();
      const cursorX =
        typeof e.clientX === 'number' ? e.clientX - rect.left : rect.width / 2;
      const cursorY =
        typeof e.clientY === 'number' ? e.clientY - rect.top : rect.height / 2;
      zoomAroundPoint(gestureStartZoomRef.current * scale, cursorX, cursorY);
    };

    const onGestureEnd = (ev: Event) => {
      ev.preventDefault();
    };

    el.addEventListener('wheel', onNativeWheel, { passive: false });
    el.addEventListener('gesturestart', onGestureStart, { passive: false });
    el.addEventListener('gesturechange', onGestureChange, { passive: false });
    el.addEventListener('gestureend', onGestureEnd, { passive: false });

    return () => {
      el.removeEventListener('wheel', onNativeWheel);
      el.removeEventListener('gesturestart', onGestureStart);
      el.removeEventListener('gesturechange', onGestureChange);
      el.removeEventListener('gestureend', onGestureEnd);
      if (wheelIdleTimerRef.current !== null) {
        window.clearTimeout(wheelIdleTimerRef.current);
        wheelIdleTimerRef.current = null;
      }
    };
  }, [viewMode, zoomAroundPoint]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (quickSpawnOpen) setQuickSpawnOpen(false);
        else if (inspectorOpen) {
          setInspectorOpen(false);
          setSelectedNodeId(null);
        }
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isTyping || viewMode !== 'graph') return;

      // Capture Cmd/Ctrl + (+/-/0) while pointer is over canvas so browser zoom doesn't hijack it,
      // and support single-key +, -, 0, F shortcuts.
      const isMod = e.ctrlKey || e.metaKey;
      if (isMod && !pointerInsideRef.current) return;

      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        zoomByCenter({ factor: 1.18 });
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        zoomByCenter({ factor: 1 / 1.18 });
      } else if (e.key === '0') {
        e.preventDefault();
        zoomByCenter({ absolute: 1 });
      } else if (!isMod && (e.key === 'f' || e.key === 'F')) {
        e.preventDefault();
        setIsInteracting(false);
        fitToView();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quickSpawnOpen, inspectorOpen, viewMode, zoomByCenter, fitToView]);

  const focusNode = useCallback(
    (nodeId: string) => {
      const el = viewportRef.current;
      const pos = layout.nodes.find((p) => p.node.id === nodeId);
      if (!el || !pos) return;
      const vw = el.clientWidth;
      const vh = el.clientHeight;
      if (vw <= 20 || vh <= 20) return;
      const targetZoom = Math.max(0.85, Math.min(1.1, camera.zoom));
      const cx = pos.x + pos.width / 2;
      const cy = pos.y + pos.height / 2;
      const rightOffset = inspectorOpen ? 160 : 0;
      const x = (vw - rightOffset) / 2 - cx * targetZoom;
      const y = vh / 2 - cy * targetZoom;
      if (Number.isFinite(x) && Number.isFinite(y)) {
        setCamera({ zoom: targetZoom, x, y });
      }
    },
    [layout.nodes, camera.zoom, inspectorOpen]
  );

  useEffect(() => {
    if (viewMode !== 'graph') return;
    const id = window.requestAnimationFrame(fitToView);
    return () => window.cancelAnimationFrame(id);
  }, [fitToView, orientation, filter, simulationActive, viewMode, layout.nodes.length]);

  useEffect(() => {
    if (viewMode !== 'graph') return;
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        window.requestAnimationFrame(fitToView);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [fitToView, viewMode]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-node-card="true"]')) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Start 2-finger touch pinch if two pointers are down
    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      const rect = viewportRef.current?.getBoundingClientRect();
      const midX = (pts[0].x + pts[1].x) / 2 - (rect?.left ?? 0);
      const midY = (pts[0].y + pts[1].y) / 2 - (rect?.top ?? 0);
      pinchStateRef.current = {
        dist,
        midX,
        midY,
        zoom: cameraRef.current.zoom,
        camX: cameraRef.current.x,
        camY: cameraRef.current.y,
      };
      dragOriginRef.current = null;
      setIsDragging(true);
      setIsInteracting(true);
      didDragRef.current = true;
      return;
    }

    didDragRef.current = false;
    setIsDragging(true);
    setIsInteracting(true);
    dragOriginRef.current = {
      x: e.clientX,
      y: e.clientY,
      camX: cameraRef.current.x,
      camY: cameraRef.current.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Handle 2-finger touch pinch zoom + pan
    if (activePointersRef.current.size === 2 && pinchStateRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const nextDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      const rect = viewportRef.current?.getBoundingClientRect();
      const nextMidX = (pts[0].x + pts[1].x) / 2 - (rect?.left ?? 0);
      const nextMidY = (pts[0].y + pts[1].y) / 2 - (rect?.top ?? 0);
      const start = pinchStateRef.current;
      const nextZoom = Math.max(
        MIN_ZOOM,
        Math.min(MAX_ZOOM, Number((start.zoom * (nextDist / start.dist)).toFixed(4)))
      );
      const ratio = nextZoom / start.zoom;
      const nextX = nextMidX - (start.midX - start.camX) * ratio;
      const nextY = nextMidY - (start.midY - start.camY) * ratio;
      if (Number.isFinite(nextX) && Number.isFinite(nextY)) {
        setCamera({ zoom: nextZoom, x: nextX, y: nextY });
      }
      return;
    }

    const origin = dragOriginRef.current;
    if (!isDragging || !origin || typeof origin.camX !== 'number') return;
    const dx = e.clientX - origin.x;
    const dy = e.clientY - origin.y;
    if (Math.hypot(dx, dy) > 4) {
      didDragRef.current = true;
    }
    const nextX = origin.camX + dx;
    const nextY = origin.camY + dy;
    if (!Number.isFinite(nextX) || !Number.isFinite(nextY)) return;
    setCamera((prev) => ({ ...prev, x: nextX, y: nextY }));
  };

  const handlePointerUp = (e?: React.PointerEvent<HTMLDivElement>) => {
    if (e) {
      activePointersRef.current.delete(e.pointerId);
    } else {
      activePointersRef.current.clear();
    }
    if (activePointersRef.current.size < 2) {
      pinchStateRef.current = null;
    }
    if (activePointersRef.current.size === 0) {
      setIsDragging(false);
      setIsInteracting(false);
      dragOriginRef.current = null;
    }
  };

  return {
    fitToView,
    zoomByCenter,
    focusNode,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
  };
}
