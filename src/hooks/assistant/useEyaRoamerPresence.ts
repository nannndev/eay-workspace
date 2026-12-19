import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GatewayEvent, GatewayHealth } from '../../types/gateway';
import {
  detectStreamEventReaction,
  type EyaReaction,
} from '../../lib/workspace/eyaReactions';
import { resolveEyaSidebarState } from '../../lib/assistant/eyaSidebarState';
import {
  type Footprint,
  HOVER_LEAVE_GRACE_MS,
  type Point,
  getDockAnchorPoint,
  pickCozyWaypoint,
} from '../../lib/assistant/eyaRoamerGeometry';
import type { EyaSessionNotice } from '../workspace/useEyaSessionNotice';
import type { AssistantLiveState } from '../../components/assistant/Eya';
import type { EyaRoamPhase } from '../../components/assistant/EyaRoamer';

export interface UseEyaRoamerPresenceParams {
  phase: EyaRoamPhase;
  assistantOpen: boolean;
  assistantState: AssistantLiveState | null;
  health: GatewayHealth;
  approvalsCount: number;
  activeRunsCount: number;
  hasSessionError: boolean;
  liveEvents: GatewayEvent[];
  projectName?: string;
  reducedMotion: boolean;
  idleSleepAfterMs: number;
  sessionNotice: EyaSessionNotice | null;
  onArrivedAtDock: () => void;
}

/**
 * `EyaRoamer` state, refs, hover/bubble handlers, phase transitions, stream-event reactions,
 * idle sleep timer and resolved mood. Movement loops live in `useEyaRoamerMovement`.
 */
export function useEyaRoamerPresence({
  phase,
  assistantOpen,
  assistantState,
  health,
  approvalsCount,
  activeRunsCount,
  hasSessionError,
  liveEvents,
  projectName,
  reducedMotion,
  idleSleepAfterMs,
  sessionNotice,
  onArrivedAtDock,
}: UseEyaRoamerPresenceParams) {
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

  return {
    isMounted,
    pos,
    setPos,
    walking,
    setWalking,
    tuckingIn,
    setTuckingIn,
    hoppingOut,
    facing,
    setFacing,
    dragging,
    setDragging,
    hovered,
    isSleeping,
    setIsSleeping,
    setWakePulse,
    bubble,
    footprints,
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
    handleHoverEnter,
    handleHoverLeave,
    showBubble,
    activeReaction,
    activeReactionNonce,
    activeGesture,
    activeGestureNonce,
    resolved,
    displayedMood,
  };
}

export type EyaRoamerPresence = ReturnType<typeof useEyaRoamerPresence>;
