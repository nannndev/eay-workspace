import React, { useCallback, useEffect } from 'react';
import {
  EYA_SIZE,
  type Footprint,
  type Point,
  RETURN_MAX_DURATION_SEC,
  RETURN_MIN_SPEED,
  SAFE_MARGIN,
  STROLL_QUIPS,
  TUCK_IN_DURATION_MS,
  WALK_SPEED_PX_PER_SEC,
  clampPoint,
  getDockAnchorPoint,
  pickCozyWaypoint,
} from '../../lib/assistant/eyaRoamerGeometry';
import type { EyaRoamPhase } from '../../components/assistant/EyaRoamer';
import type { EyaRoamerPresence } from './useEyaRoamerPresence';

export type UseEyaRoamerMovementParams = Pick<
  EyaRoamerPresence,
  | 'setPos'
  | 'setWalking'
  | 'setTuckingIn'
  | 'setFacing'
  | 'dragging'
  | 'setDragging'
  | 'isSleeping'
  | 'setIsSleeping'
  | 'setWakePulse'
  | 'setFootprints'
  | 'posRef'
  | 'targetRef'
  | 'draggingRef'
  | 'hoveredRef'
  | 'dragOffsetRef'
  | 'dragStartRef'
  | 'didDragRef'
  | 'footprintIdRef'
  | 'lastStepDistRef'
  | 'tuckTimerRef'
  | 'onArrivedRef'
  | 'showBubble'
  | 'activeReaction'
  | 'resolved'
> & {
  phase: EyaRoamPhase;
  assistantOpen: boolean;
  isAscii: boolean;
  reducedMotion: boolean;
};

/**
 * `EyaRoamer` movement: viewport clamping, dodging the AssistantPanel, footprints,
 * the return-to-dock walk, the autonomous stroll loop and pointer dragging.
 */
export function useEyaRoamerMovement({
  phase,
  assistantOpen,
  isAscii,
  reducedMotion,
  setPos,
  setWalking,
  setTuckingIn,
  setFacing,
  dragging,
  setDragging,
  isSleeping,
  setIsSleeping,
  setWakePulse,
  setFootprints,
  posRef,
  targetRef,
  draggingRef,
  hoveredRef,
  dragOffsetRef,
  dragStartRef,
  didDragRef,
  footprintIdRef,
  lastStepDistRef,
  tuckTimerRef,
  onArrivedRef,
  showBubble,
  activeReaction,
  resolved,
}: UseEyaRoamerMovementParams) {
  // Keep Eya inside viewport when window resizes
  useEffect(() => {
    if (phase !== 'roaming' || typeof window === 'undefined') return;
    const onResize = () => {
      setPos((cur) => clampPoint(cur, window.innerWidth, window.innerHeight));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [phase]);

  // If AssistantPanel opens right on top of Eya, gently walk her left so she stays visible
  useEffect(() => {
    if (phase !== 'roaming' || !assistantOpen || typeof window === 'undefined') return;
    const safeRightEdge = window.innerWidth - 445 - EYA_SIZE;
    if (posRef.current.x > safeRightEdge && safeRightEdge > SAFE_MARGIN) {
      targetRef.current = { x: Math.max(SAFE_MARGIN, safeRightEdge - 24), y: posRef.current.y };
      setFacing('left');
      setWalking(true);
    }
  }, [phase, assistantOpen]);

  // Helper to spawn a fading cozy footprint
  const dropFootprint = useCallback(
    (p: Point) => {
      if (isAscii || reducedMotion) return;
      const id = ++footprintIdRef.current;
      const fp: Footprint = {
        id,
        x: p.x + EYA_SIZE * 0.5,
        y: p.y + EYA_SIZE - 4,
      };
      setFootprints((prev) => [...prev.slice(-5), fp]);
      window.setTimeout(() => {
        setFootprints((prev) => prev.filter((item) => item.id !== id));
      }, 900);
    },
    [isAscii, reducedMotion]
  );

  // RETURN-TO-DOCK ANIMATION LOOP: walk briskly from Eya's exact last spot straight to the sidebar dock,
  // then play a smooth tuck-in hop before completing dock handoff!
  useEffect(() => {
    if (phase !== 'returning') return;

    if (reducedMotion || typeof window === 'undefined') {
      const dest = getDockAnchorPoint();
      posRef.current = dest;
      setPos(dest);
      setWalking(false);
      setTuckingIn(true);
      tuckTimerRef.current = window.setTimeout(() => {
        setTuckingIn(false);
        onArrivedRef.current();
      }, 40);
      return () => {
        if (tuckTimerRef.current !== null) window.clearTimeout(tuckTimerRef.current);
      };
    }

    let rafId = 0;
    let disposed = false;
    let lastTs = performance.now();
    const startDist = Math.hypot(
      getDockAnchorPoint().x - posRef.current.x,
      getDockAnchorPoint().y - posRef.current.y
    );
    // Keep return crisp & lively even across wide ultrawide monitors
    const returnSpeed = Math.max(RETURN_MIN_SPEED, startDist / RETURN_MAX_DURATION_SEC);
    setWalking(true);
    setTuckingIn(false);
    lastStepDistRef.current = 0;

    const tickReturn = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const dest = getDockAnchorPoint();
      const cur = posRef.current;
      const dx = dest.x - cur.x;
      const dy = dest.y - cur.y;
      const dist = Math.hypot(dx, dy);

      if (dist <= 6) {
        posRef.current = dest;
        setPos(dest);
        setWalking(false);
        setTuckingIn(true);
        tuckTimerRef.current = window.setTimeout(() => {
          if (!disposed) {
            setTuckingIn(false);
            onArrivedRef.current();
          }
        }, TUCK_IN_DURATION_MS);
        return;
      }

      const step = Math.min(dist, returnSpeed * dt);
      const nextPos = {
        x: cur.x + (dx / dist) * step,
        y: cur.y + (dy / dist) * step,
      };
      posRef.current = nextPos;
      setPos(nextPos);
      setFacing(dx >= 0 ? 'right' : 'left');

      lastStepDistRef.current += step;
      if (lastStepDistRef.current >= 24) {
        lastStepDistRef.current = 0;
        dropFootprint(nextPos);
      }

      rafId = window.requestAnimationFrame(tickReturn);
    };

    rafId = window.requestAnimationFrame(tickReturn);
    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      if (tuckTimerRef.current !== null) window.clearTimeout(tuckTimerRef.current);
    };
  }, [phase, reducedMotion, dropFootprint]);

  // AUTONOMOUS ROAMING STROLL LOOP (works even when gateway is offline!)
  const shouldPauseStroll =
    phase !== 'roaming' ||
    reducedMotion ||
    dragging ||
    isSleeping ||
    activeReaction === 'wince';

  useEffect(() => {
    if (shouldPauseStroll || typeof window === 'undefined') {
      if (phase === 'roaming') setWalking(false);
      return;
    }

    let rafId = 0;
    let pauseTimer: number | null = null;
    let lastTs = performance.now();
    let disposed = false;

    const scheduleNextWaypoint = (delayMs: number) => {
      if (pauseTimer !== null) window.clearTimeout(pauseTimer);
      pauseTimer = window.setTimeout(() => {
        if (disposed || draggingRef.current || hoveredRef.current) {
          if (!disposed) scheduleNextWaypoint(1400);
          return;
        }
        const next = pickCozyWaypoint(
          window.innerWidth,
          window.innerHeight,
          assistantOpen,
          Math.random,
          posRef.current
        );
        targetRef.current = next;
        setFacing(next.x >= posRef.current.x ? 'right' : 'left');
        setWalking(true);
      }, delayMs);
    };

    // Start moving promptly if no waypoint is active yet
    if (!targetRef.current) {
      scheduleNextWaypoint(400);
    } else {
      setWalking(true);
    }

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const target = targetRef.current;
      if (target && !draggingRef.current && !hoveredRef.current) {
        const cur = posRef.current;
        const dx = target.x - cur.x;
        const dy = target.y - cur.y;
        const dist = Math.hypot(dx, dy);

        if (dist <= 4) {
          posRef.current = target;
          setPos(target);
          targetRef.current = null;
          setWalking(false);
          lastStepDistRef.current = 0;
          if (Math.random() < 0.3) {
            const q = STROLL_QUIPS[Math.floor(Math.random() * STROLL_QUIPS.length)];
            showBubble(q, 2400);
          }
          scheduleNextWaypoint(1800 + Math.random() * 2400);
        } else {
          const speed =
            resolved.mood === 'thinking'
              ? WALK_SPEED_PX_PER_SEC * 0.65
              : WALK_SPEED_PX_PER_SEC;
          const step = Math.min(dist, speed * dt);
          const nextPos = {
            x: cur.x + (dx / dist) * step,
            y: cur.y + (dy / dist) * step,
          };
          posRef.current = nextPos;
          setPos(nextPos);
          setFacing(dx >= 0 ? 'right' : 'left');
          setWalking(true);

          lastStepDistRef.current += step;
          if (lastStepDistRef.current >= 26) {
            lastStepDistRef.current = 0;
            dropFootprint(nextPos);
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      if (pauseTimer !== null) window.clearTimeout(pauseTimer);
    };
  }, [shouldPauseStroll, phase, assistantOpen, resolved.mood, dropFootprint, showBubble]);

  // Pointer drag handlers so user can pick Eya up and move her anywhere
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phase !== 'roaming') return;
    if ((e.target as HTMLElement)?.closest('[data-eya-roam-action="true"]')) return;
    if (e.button !== 0) return;

    setIsSleeping(false);
    setWakePulse((n) => n + 1);
    targetRef.current = null;
    setWalking(false);
    setDragging(true);
    didDragRef.current = false;
    dragStartRef.current = { x: e.clientX, y: e.clientY };
    dragOffsetRef.current = {
      x: e.clientX - posRef.current.x,
      y: e.clientY - posRef.current.y,
    };

    const onMove = (ev: PointerEvent) => {
      const moved = Math.hypot(
        ev.clientX - dragStartRef.current.x,
        ev.clientY - dragStartRef.current.y
      );
      if (moved > 5) didDragRef.current = true;
      const next = clampPoint(
        {
          x: ev.clientX - dragOffsetRef.current.x,
          y: ev.clientY - dragOffsetRef.current.y,
        },
        window.innerWidth,
        window.innerHeight
      );
      if (ev.movementX < -1) setFacing('left');
      else if (ev.movementX > 1) setFacing('right');
      posRef.current = next;
      setPos(next);
    };

    const onUp = () => {
      setDragging(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (didDragRef.current) {
        showBubble('Ooh, cozy spot right here!', 2000);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return { handlePointerDown };
}
