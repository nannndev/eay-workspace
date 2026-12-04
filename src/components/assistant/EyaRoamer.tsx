import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Home, MessageCircle } from 'lucide-react';
import type { GatewayEvent, GatewayHealth } from '../../types/gateway';
import {
  detectStreamEventReaction,
  type EyaReaction,
} from '../../lib/workspace/eyaReactions';
import type { EyaSessionNotice } from '../../hooks/workspace/useEyaSessionNotice';
import { COPILOT_NAME, EyaCharacter } from './EyaCharacter';
import { type AssistantLiveState, resolveEyaSidebarState } from './Eya';
import { EyaSessionBubble } from './EyaSessionBubble';

export type EyaRoamPhase = 'docked' | 'roaming' | 'returning';

export interface EyaRoamerProps {
  /** Lifecycle phase: docked (hidden), roaming (walking freely), or returning (walking back to sidebar dock) */
  phase: EyaRoamPhase;
  /** Whether the AssistantPanel slide-over drawer is open (avoids walking behind it) */
  assistantOpen?: boolean;
  /** Live state from AssistantPanel */
  assistantState?: AssistantLiveState | null;
  /** Gateway health */
  health: GatewayHealth;
  /** Pending approvals count */
  approvalsCount?: number;
  /** Active workspace runs count */
  activeRunsCount?: number;
  /** Any workspace session error */
  hasSessionError?: boolean;
  /** Live gateway stream events */
  liveEvents?: GatewayEvent[];
  /** Current active project name */
  projectName?: string;
  /** Fully ASCII mode */
  isAscii?: boolean;
  /** Reduced motion preference */
  reducedMotion?: boolean;
  /** Idle sleep timeout in ms */
  idleSleepAfterMs?: number;
  /** Active running or freshly finished session notice for clickable speech bubble */
  sessionNotice?: EyaSessionNotice | null;
  /** Jump directly to a notified session when clicking Eya's bubble */
  onOpenSession?: (projectId: string | null, sessionId: string) => void;
  /** Dismiss the active session notification bubble */
  onDismissSessionNotice?: () => void;
  /** Open or toggle AssistantPanel */
  onOpenAssistant: () => void;
  /** Trigger the animated walk back to the sidebar dock */
  onRequestReturnToDock: () => void;
  /** Fired once Eya finishes walking back and tucking into her sidebar dock */
  onArrivedAtDock: () => void;
}

interface Point {
  x: number;
  y: number;
}

interface Footprint {
  id: number;
  x: number;
  y: number;
}

const EYA_SIZE = 56;
const SAFE_MARGIN = 22;
const BOTTOM_SAFE = 42;
const TOP_SAFE = 68;
const WALK_SPEED_PX_PER_SEC = 76;
const RETURN_MIN_SPEED = 240;
const RETURN_MAX_DURATION_SEC = 1.25;
const TUCK_IN_DURATION_MS = 280;
const HOVER_LEAVE_GRACE_MS = 160;
const DEFAULT_IDLE_SLEEP_MS = 90_000;

const STROLL_QUIPS = [
  'Just stretching my little paws~',
  'Exploring the cozy corners of your workspace!',
  'Double-click me anytime to chat!',
  'You can drag me anywhere you like~',
];

/**
 * Finds the exact screen coordinates of Eya's home slot in the workspace sidebar
 * so she can hop smoothly out of her dock and walk accurately right back into it.
 */
export function getDockAnchorPoint(): Point {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return { x: 24, y: 520 };
  }
  const el = document.querySelector<HTMLElement>('[data-eya-dock-anchor="true"]');
  if (el) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return {
        x: rect.left + rect.width / 2 - EYA_SIZE / 2,
        y: rect.top + rect.height / 2 - EYA_SIZE / 2,
      };
    }
  }
  return { x: 28, y: Math.max(TOP_SAFE, window.innerHeight - EYA_SIZE - 64) };
}

/**
 * Picks a cozy non-intrusive waypoint along the workspace perimeter (bottom floor,
 * left/right margins, or cozy corners) at least a noticeable distance from `current`
 * so every stroll feels visibly alive without blocking center editor content.
 */
export function pickCozyWaypoint(
  viewportW: number,
  viewportH: number,
  assistantOpen: boolean,
  rng: () => number = Math.random,
  current?: Point
): Point {
  const rightInset = assistantOpen ? 445 : SAFE_MARGIN;
  const minX = SAFE_MARGIN;
  const maxX = Math.max(minX + 40, viewportW - EYA_SIZE - rightInset);
  const minY = TOP_SAFE;
  const maxY = Math.max(minY + 40, viewportH - EYA_SIZE - BOTTOM_SAFE);

  let best: Point = { x: minX + 120, y: maxY - 12 };

  for (let attempt = 0; attempt < 5; attempt++) {
    const roll = rng();
    let candidate: Point;
    // 64% chance: stroll along the cozy bottom desk floor
    if (roll < 0.64) {
      candidate = {
        x: Math.round(minX + rng() * (maxX - minX)),
        y: Math.round(maxY - rng() * Math.min(36, maxY - minY)),
      };
    } else if (roll < 0.84) {
      // 20% chance: visit the right edge
      candidate = {
        x: Math.round(maxX - rng() * 20),
        y: Math.round(minY + 0.32 * (maxY - minY) + rng() * 0.68 * (maxY - minY)),
      };
    } else {
      // 16% chance: visit the left edge near sidebar
      candidate = {
        x: Math.round(minX + rng() * 28),
        y: Math.round(minY + 0.32 * (maxY - minY) + rng() * 0.68 * (maxY - minY)),
      };
    }

    best = candidate;
    if (!current || Math.hypot(candidate.x - current.x, candidate.y - current.y) >= 150) {
      return candidate;
    }
  }

  return best;
}

function clampPoint(p: Point, viewportW: number, viewportH: number): Point {
  const maxX = Math.max(SAFE_MARGIN, viewportW - EYA_SIZE - SAFE_MARGIN);
  const maxY = Math.max(TOP_SAFE, viewportH - EYA_SIZE - BOTTOM_SAFE);
  return {
    x: Math.min(maxX, Math.max(SAFE_MARGIN, p.x)),
    y: Math.min(maxY, Math.max(TOP_SAFE, p.y)),
  };
}

/**
 * Free-roaming cozy 3D companion overlay for **Eya** — hops smoothly out of her
 * sidebar dock, strolls autonomously around the workspace edges (even when gateway
 * is offline), turns toward her walking direction, leaves faint cozy footsteps,
 * can be dragged anywhere, and walks all the way back into her sidebar dock with a
 * cozy tuck-in landing animation when called home.
 */
export const EyaRoamer: React.FC<EyaRoamerProps> = ({
  phase,
  assistantOpen = false,
  assistantState = null,
  health,
  approvalsCount = 0,
  activeRunsCount = 0,
  hasSessionError = false,
  liveEvents = [],
  projectName,
  isAscii = false,
  reducedMotion = false,
  idleSleepAfterMs = DEFAULT_IDLE_SLEEP_MS,
  sessionNotice = null,
  onOpenSession,
  onDismissSessionNotice,
  onOpenAssistant,
  onRequestReturnToDock,
  onArrivedAtDock,
}) => {
  const isMounted = phase !== 'docked';

  const [pos, setPos] = useState<Point>(() => getDockAnchorPoint());
  const [walking, setWalking] = useState(false);
  const [tuckingIn, setTuckingIn] = useState(false);
  const [hoppingOut, setHoppingOut] = useState(false);
  const [facing, setFacing] = useState<'right' | 'left'>('right');
  const [dragging, setDragging] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [isSleeping, setIsSleeping] = useState(false);
  const [wakePulse, setWakePulse] = useState(0);
  const [bubble, setBubble] = useState<string | null>(null);
  const [footprints, setFootprints] = useState<Footprint[]>([]);
  const [streamReaction, setStreamReaction] = useState<{
    kind: EyaReaction;
    nonce: number;
  } | null>(null);

  const posRef = useRef<Point>(pos);
  posRef.current = pos;
  const targetRef = useRef<Point | null>(null);
  const draggingRef = useRef(false);
  const hoveredRef = useRef(false);
  const dragOffsetRef = useRef<Point>({ x: 0, y: 0 });
  const dragStartRef = useRef<Point>({ x: 0, y: 0 });
  const didDragRef = useRef(false);
  const footprintIdRef = useRef(0);
  const lastStepDistRef = useRef(0);
  const lastEventKeyRef = useRef('');
  const prevPhaseRef = useRef<EyaRoamPhase>('docked');
  const bubbleTimerRef = useRef<number | null>(null);
  const reactionTimerRef = useRef<number | null>(null);
  const tuckTimerRef = useRef<number | null>(null);
  const hopTimerRef = useRef<number | null>(null);
  const hoverLeaveTimerRef = useRef<number | null>(null);
  const onArrivedRef = useRef(onArrivedAtDock);
  onArrivedRef.current = onArrivedAtDock;

  hoveredRef.current = hovered;
  draggingRef.current = dragging;

  const handleHoverEnter = useCallback(() => {
    if (phase !== 'roaming') return;
    if (hoverLeaveTimerRef.current !== null) {
      window.clearTimeout(hoverLeaveTimerRef.current);
      hoverLeaveTimerRef.current = null;
    }
    hoveredRef.current = true;
    setHovered(true);
    setIsSleeping(false);
    setWakePulse((n) => n + 1);
  }, [phase]);

  const handleHoverLeave = useCallback(() => {
    if (hoverLeaveTimerRef.current !== null) {
      window.clearTimeout(hoverLeaveTimerRef.current);
    }
    hoverLeaveTimerRef.current = window.setTimeout(() => {
      hoverLeaveTimerRef.current = null;
      hoveredRef.current = false;
      setHovered(false);
    }, HOVER_LEAVE_GRACE_MS);
  }, []);

  const showBubble = useCallback((text: string, durationMs = 2400) => {
    setBubble(text);
    if (bubbleTimerRef.current !== null) window.clearTimeout(bubbleTimerRef.current);
    bubbleTimerRef.current = window.setTimeout(() => {
      setBubble(null);
    }, durationMs);
  }, []);

  // Spawn directly at her sidebar dock when transitioning from docked -> roaming,
  // do a cute hop-out animation, and pick an immediate first stroll waypoint!
  useEffect(() => {
    const prev = prevPhaseRef.current;
    prevPhaseRef.current = phase;

    if (prev === 'docked' && phase === 'roaming') {
      const anchor = getDockAnchorPoint();
      posRef.current = anchor;
      setPos(anchor);
      setTuckingIn(false);
      setIsSleeping(false);
      setHoppingOut(true);

      if (hopTimerRef.current !== null) window.clearTimeout(hopTimerRef.current);
      hopTimerRef.current = window.setTimeout(() => setHoppingOut(false), 320);

      if (typeof window !== 'undefined') {
        const firstTarget = pickCozyWaypoint(
          window.innerWidth,
          window.innerHeight,
          assistantOpen,
          Math.random,
          anchor
        );
        targetRef.current = firstTarget;
        setFacing(firstTarget.x >= anchor.x ? 'right' : 'left');
        setWalking(!reducedMotion);
      }

      showBubble(
        projectName ? `Out for a stroll around ${projectName}~` : 'Yay! Out for a cozy stroll~',
        2400
      );
    }

    if (phase === 'returning') {
      if (hoverLeaveTimerRef.current !== null) {
        window.clearTimeout(hoverLeaveTimerRef.current);
        hoverLeaveTimerRef.current = null;
      }
      hoveredRef.current = false;
      setIsSleeping(false);
      setDragging(false);
      setHovered(false);
      showBubble('Heading back home~', 1800);
    }

    if (phase === 'docked') {
      if (hoverLeaveTimerRef.current !== null) {
        window.clearTimeout(hoverLeaveTimerRef.current);
        hoverLeaveTimerRef.current = null;
      }
      hoveredRef.current = false;
      setHovered(false);
      setWalking(false);
      setTuckingIn(false);
      setHoppingOut(false);
      targetRef.current = null;
      setFootprints([]);
      setBubble(null);
    }
  }, [phase, assistantOpen, projectName, reducedMotion, showBubble]);

  // Cleanup timers
  useEffect(() => {
    return () => {
      if (bubbleTimerRef.current !== null) window.clearTimeout(bubbleTimerRef.current);
      if (reactionTimerRef.current !== null) window.clearTimeout(reactionTimerRef.current);
      if (tuckTimerRef.current !== null) window.clearTimeout(tuckTimerRef.current);
      if (hopTimerRef.current !== null) window.clearTimeout(hopTimerRef.current);
      if (hoverLeaveTimerRef.current !== null) window.clearTimeout(hoverLeaveTimerRef.current);
    };
  }, []);

  // Detect live stream events for immediate wince / nod reactions
  const latestEvent = liveEvents.length > 0 ? liveEvents[0] : null;
  const latestEventKey = latestEvent
    ? `${latestEvent.id || ''}:${latestEvent.phase || ''}:${latestEvent.ts ?? liveEvents.length}`
    : '';

  useEffect(() => {
    if (!isMounted || !latestEvent || !latestEventKey || latestEventKey === lastEventKeyRef.current) {
      return;
    }
    lastEventKeyRef.current = latestEventKey;
    const detected = detectStreamEventReaction(latestEvent);
    if (!detected) return;
    setStreamReaction((prev) => ({ kind: detected, nonce: (prev?.nonce ?? 0) + 1 }));
    if (reactionTimerRef.current !== null) window.clearTimeout(reactionTimerRef.current);
    reactionTimerRef.current = window.setTimeout(() => setStreamReaction(null), 1500);
  }, [isMounted, latestEvent, latestEventKey]);

  const activeReaction: EyaReaction | null =
    assistantState?.reaction ?? streamReaction?.kind ?? null;
  const activeReactionNonce = assistantState?.reaction
    ? assistantState.reactionNonce ?? 0
    : streamReaction?.nonce ?? 0;
  const activeGesture = assistantState?.gesture ?? null;
  const activeGestureNonce = assistantState?.gestureNonce ?? 0;

  const hasLiveWork = Boolean(
    assistantOpen ||
      assistantState?.streaming ||
      assistantState?.listening ||
      assistantState?.justCompleted ||
      assistantState?.error ||
      activeReaction ||
      (assistantState?.pendingApprovalsCount ?? 0) > 0 ||
      approvalsCount > 0 ||
      activeRunsCount > 0 ||
      hasSessionError
  );

  // Idle -> cozy sleep timer (only while roaming, never while returning home)
  useEffect(() => {
    if (phase !== 'roaming' || health.status !== 'ok' || hasLiveWork) {
      setIsSleeping(false);
      return;
    }
    setIsSleeping(false);
    if (idleSleepAfterMs <= 0) return;
    const timer = window.setTimeout(() => {
      setIsSleeping(true);
      targetRef.current = null;
      setWalking(false);
    }, idleSleepAfterMs);
    return () => window.clearTimeout(timer);
  }, [
    phase,
    health.status,
    hasLiveWork,
    latestEventKey,
    assistantState?.lastActivityAt,
    wakePulse,
    idleSleepAfterMs,
  ]);

  const resolved = useMemo(
    () =>
      resolveEyaSidebarState({
        health,
        assistantState,
        approvalsCount,
        activeRunsCount,
        hasSessionError,
        isSleeping,
        assistantOpen,
        activeReaction,
      }),
    [
      health,
      assistantState,
      approvalsCount,
      activeRunsCount,
      hasSessionError,
      isSleeping,
      assistantOpen,
      activeReaction,
    ]
  );

  // Keep Eya visibly awake/cozy while actively strolling, hovered, or returning home even if gateway is offline
  const displayedMood =
    phase === 'returning'
      ? 'happy'
      : sessionNotice?.kind === 'done' && (resolved.mood === 'idle' || resolved.mood === 'offline')
      ? 'happy'
      : sessionNotice?.kind === 'error' && (resolved.mood === 'idle' || resolved.mood === 'offline')
      ? 'error'
      : sessionNotice?.kind === 'running' && (resolved.mood === 'idle' || resolved.mood === 'offline')
      ? 'thinking'
      : (walking || hovered) && resolved.mood === 'offline'
      ? 'idle'
      : resolved.mood;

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

  if (!isMounted) return null;

  const glowColor =
    displayedMood === 'approval'
      ? 'rgba(245, 158, 11, 0.36)'
      : displayedMood === 'error'
      ? 'rgba(239, 68, 68, 0.3)'
      : resolved.isActiveGlow || phase === 'returning'
      ? 'rgba(255, 168, 108, 0.44)'
      : 'rgba(255, 190, 140, 0.16)';

  const isActivelyWalking = walking && !hovered && !dragging && !tuckingIn;

  return (
    <div
      data-eya-roamer={phase}
      data-eya-walking={isActivelyWalking ? 'true' : 'false'}
      data-eya-tucking={tuckingIn ? 'true' : 'false'}
      data-eya-dragging={dragging ? 'true' : 'false'}
      data-eya-state={displayedMood}
      data-eya-reaction={activeReaction ?? 'none'}
      data-eya-gesture={activeGesture ?? 'none'}
      className="fixed inset-0 z-40 pointer-events-none overflow-hidden"
    >
      {/* Subtle fading cozy paw/sparkle footprints behind Eya */}
      {!reducedMotion &&
        footprints.map((fp) => (
          <span
            key={fp.id}
            aria-hidden="true"
            className="eya-footprint fixed w-2 h-1.5 rounded-full pointer-events-none"
            style={{
              left: `${fp.x}px`,
              top: `${fp.y}px`,
              background: 'rgba(255, 184, 132, 0.5)',
            }}
          />
        ))}

      {/* Roaming Eya Actor (strictly fixed 56x56 box so hover controls never shift Eya's position) */}
      <div
        role="region"
        aria-label={`${COPILOT_NAME} roaming companion`}
        onPointerDown={handlePointerDown}
        onDoubleClick={() => {
          if (phase === 'roaming') onOpenAssistant();
        }}
        onMouseEnter={handleHoverEnter}
        onMouseLeave={handleHoverLeave}
        style={{
          width: EYA_SIZE,
          height: EYA_SIZE,
          transform: `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0)`,
          willChange: 'transform',
        }}
        className={`fixed top-0 left-0 select-none flex items-center justify-center ${
          phase === 'returning'
            ? 'pointer-events-none'
            : dragging
            ? 'pointer-events-auto cursor-grabbing'
            : 'pointer-events-auto cursor-grab'
        }`}
      >
        {/* Floating clickable session bubble (priority) or passive cozy stroll speech bubble */}
        <AnimatePresence mode="wait">
          {!tuckingIn && sessionNotice && onOpenSession ? (
            <div
              key={`session-notice-${sessionNotice.id}`}
              className="absolute bottom-full left-1/2 -translate-x-1/2 pb-2 z-20"
            >
              <EyaSessionBubble
                notice={sessionNotice}
                onOpenSession={onOpenSession}
                onDismiss={onDismissSessionNotice}
                align="center"
                reducedMotion={reducedMotion}
              />
            </div>
          ) : bubble && !tuckingIn ? (
            <div
              key={bubble}
              className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 z-20"
            >
              <motion.div
                role="status"
                initial={{ opacity: 0, y: 6, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.94 }}
                transition={{ duration: reducedMotion ? 0.01 : 0.18 }}
                className="whitespace-nowrap max-w-[220px] truncate px-2.5 py-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)]/95 text-[11px] text-[var(--text-primary)] shadow-md backdrop-blur-sm"
              >
                {bubble}
              </motion.div>
            </div>
          ) : null}
        </AnimatePresence>

        {/* Subtle warm ambient glow while active/streaming/returning */}
        {!isAscii && !tuckingIn && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 rounded-full blur-xl transition-opacity duration-300 ${
              (resolved.isActiveGlow || phase === 'returning') && !reducedMotion
                ? 'eya-orb-glow'
                : ''
            }`}
            style={{
              background: `radial-gradient(circle, ${glowColor} 0%, transparent 72%)`,
              opacity:
                resolved.isActiveGlow || phase === 'returning' ? 1 : dragging ? 0.85 : 0.4,
            }}
          />
        )}

        {/* Hop-out & Tuck-in spring transition wrapper */}
        <motion.div
          animate={
            tuckingIn && !reducedMotion
              ? { y: [0, -11, 2], scale: [1, 1.08, 0.78], opacity: [1, 1, 0.18] }
              : hoppingOut && !reducedMotion
              ? { y: [2, -12, 0], scale: [0.78, 1.1, 1], opacity: [0.4, 1, 1] }
              : { y: 0, scale: 1, opacity: 1 }
          }
          transition={{
            duration: tuckingIn ? TUCK_IN_DURATION_MS / 1000 : 0.32,
            ease: [0.22, 1, 0.36, 1],
          }}
        >
          {/* Dedicated facing flip & drag lift wrapper (kept separate from CSS waddle keyframes) */}
          <div
            style={{
              transform: dragging
                ? 'translateY(-6px) rotate(-8deg) scale(1.06)'
                : facing === 'left' && isActivelyWalking
                ? 'scaleX(-1)'
                : 'scaleX(1)',
              transition: 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            {/* Walking waddle pauses smoothly whenever Eya is hovered so she stands still to greet you */}
            <div className={isActivelyWalking && !reducedMotion ? 'eya-waddle' : ''}>
              <EyaCharacter
                size="md"
                mood={displayedMood}
                reaction={activeReaction}
                reactionNonce={activeReactionNonce}
                gesture={activeGesture}
                gestureNonce={activeGestureNonce}
                interactive={phase === 'roaming'}
                isAscii={isAscii}
                reducedMotion={reducedMotion}
                projectName={projectName}
              />
            </div>
          </div>
        </motion.div>

        {/* Unobtrusive hover quick controls (positioned absolutely with pt-1.5 bridge so Eya never shifts!) */}
        <div
          className={`absolute top-full left-1/2 -translate-x-1/2 pt-1.5 z-20 ${
            phase === 'roaming' && (hovered || resolved.mood === 'approval') && !dragging
              ? 'pointer-events-auto'
              : 'pointer-events-none'
          }`}
        >
          <AnimatePresence>
            {phase === 'roaming' && (hovered || resolved.mood === 'approval') && !dragging && (
              <motion.div
                data-eya-roam-controls="true"
                initial={{ opacity: 0, y: -3, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -3, scale: 0.96 }}
                transition={{ duration: reducedMotion ? 0.01 : 0.14 }}
                className="flex items-center gap-1 whitespace-nowrap px-1.5 py-0.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)]/95 shadow-md backdrop-blur-sm"
              >
                <button
                  type="button"
                  data-eya-roam-action="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenAssistant();
                  }}
                  aria-label={`Chat with ${COPILOT_NAME}`}
                  title={`Open ${COPILOT_NAME} chat (⌘J)`}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <MessageCircle className="w-2.5 h-2.5 text-[var(--accent)]" />
                  <span>Chat</span>
                </button>
                <span aria-hidden="true" className="w-px h-3 bg-[var(--border-subtle)]" />
                <button
                  type="button"
                  data-eya-roam-action="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRequestReturnToDock();
                  }}
                  aria-label={`Call ${COPILOT_NAME} back to sidebar`}
                  title={`Send ${COPILOT_NAME} back to sidebar`}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <Home className="w-2.5 h-2.5" />
                  <span>Dock</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};
