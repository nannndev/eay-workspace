import { useEffect, useMemo, useRef, useState } from 'react';
import type { GatewayEvent, GatewayHealth } from '../../types/gateway';
import {
  detectStreamEventReaction,
  type EyaGesture,
  type EyaReaction,
  type EyaSentiment,
} from '../../lib/workspace/eyaReactions';
import type { EyaMood } from '../../lib/assistant/eyaCharacterData';
import { resolveEyaSidebarState } from '../../lib/assistant/eyaSidebarState';
import type { EyaSessionNotice } from '../workspace/useEyaSessionNotice';
import type { AssistantLiveState } from '../../components/assistant/Eya';
import type { EyaRoamPhase } from '../../components/assistant/EyaRoamer';

export interface UseEyaDockStateParams {
  assistantOpen: boolean;
  assistantState: AssistantLiveState | null;
  health: GatewayHealth;
  approvalsCount: number;
  activeRunsCount: number;
  hasSessionError: boolean;
  liveEvents: GatewayEvent[];
  idleSleepAfterMs: number;
  onToggleAssistant?: () => void;
  roaming: boolean;
  roamPhase?: EyaRoamPhase;
  sessionNotice: EyaSessionNotice | null;
}

/**
 * Roam phase, stream-event reactions, idle sleep timer and resolved mood/glow for the
 * `Eya` sidebar dock (sidebar and mini-rail variants).
 */
export function useEyaDockState({
  assistantOpen,
  assistantState,
  health,
  approvalsCount,
  activeRunsCount,
  hasSessionError,
  liveEvents,
  idleSleepAfterMs,
  onToggleAssistant,
  roaming,
  roamPhase,
  sessionNotice,
}: UseEyaDockStateParams) {
  const effectiveRoamPhase: EyaRoamPhase = roamPhase ?? (roaming ? 'roaming' : 'docked');
  const isOutOfDock = effectiveRoamPhase !== 'docked';
  const isReturningHome = effectiveRoamPhase === 'returning';
  const prevRoamPhaseRef = useRef<EyaRoamPhase>(effectiveRoamPhase);
  const [justDockedNonce, setJustDockedNonce] = useState(0);

  useEffect(() => {
    if (prevRoamPhaseRef.current !== 'docked' && effectiveRoamPhase === 'docked') {
      setJustDockedNonce((n) => n + 1);
    }
    prevRoamPhaseRef.current = effectiveRoamPhase;
  }, [effectiveRoamPhase]);
  const [isSleeping, setIsSleeping] = useState(false);
  const [wakePulse, setWakePulse] = useState(0);
  const [streamEventReaction, setStreamEventReaction] = useState<{
    kind: EyaReaction;
    nonce: number;
  } | null>(null);
  const lastProcessedEventRef = useRef<string>('');
  const eventReactionTimerRef = useRef<number | null>(null);

  const latestEvent = liveEvents.length > 0 ? liveEvents[0] : null;
  const latestEventKey = latestEvent
    ? `${latestEvent.id || ''}:${latestEvent.phase || ''}:${latestEvent.ts ?? liveEvents.length}`
    : '';

  // React to gateway stream error / approval / UI-action events in real time
  useEffect(() => {
    if (!latestEvent || !latestEventKey || latestEventKey === lastProcessedEventRef.current) {
      return;
    }
    lastProcessedEventRef.current = latestEventKey;
    const detected = detectStreamEventReaction(latestEvent);
    if (!detected) return;

    setStreamEventReaction((prev) => ({ kind: detected, nonce: (prev?.nonce ?? 0) + 1 }));
    if (eventReactionTimerRef.current !== null) {
      window.clearTimeout(eventReactionTimerRef.current);
    }
    eventReactionTimerRef.current = window.setTimeout(() => {
      setStreamEventReaction(null);
    }, 1500);
  }, [latestEvent, latestEventKey]);

  useEffect(() => {
    return () => {
      if (eventReactionTimerRef.current !== null) {
        window.clearTimeout(eventReactionTimerRef.current);
      }
    };
  }, []);

  const activeReaction: EyaReaction | null =
    assistantState?.reaction ?? streamEventReaction?.kind ?? null;
  const activeReactionNonce =
    assistantState?.reaction
      ? assistantState.reactionNonce ?? 0
      : streamEventReaction?.nonce ?? 0;
  const activeGesture: EyaGesture | null = assistantState?.gesture ?? null;
  const activeGestureNonce = assistantState?.gestureNonce ?? 0;
  const activeSentiment: EyaSentiment =
    assistantState?.sentiment ??
    (activeReaction === 'wince'
      ? 'error'
      : activeReaction === 'nod'
      ? 'approval'
      : activeReaction === 'celebrate'
      ? 'positive'
      : activeReaction === 'curious'
      ? 'curious'
      : 'neutral');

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

  // Wake up on any chat stream, AssistantPanel state change, system event, or manual wake,
  // then drift into cozy sleep after `idleSleepAfterMs` of complete quiet.
  useEffect(() => {
    if (health.status !== 'ok') {
      setIsSleeping(false);
      return;
    }

    if (hasLiveWork) {
      setIsSleeping(false);
      return;
    }

    setIsSleeping(false);
    if (idleSleepAfterMs <= 0) return;

    const timer = window.setTimeout(() => {
      setIsSleeping(true);
    }, idleSleepAfterMs);

    return () => window.clearTimeout(timer);
  }, [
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

  const displayedMood: EyaMood =
    resolved.mood === 'idle' || resolved.mood === 'sleeping'
      ? sessionNotice?.kind === 'done'
        ? 'happy'
        : sessionNotice?.kind === 'error'
        ? 'error'
        : sessionNotice?.kind === 'running'
        ? 'thinking'
        : resolved.mood
      : resolved.mood;

  const isActiveGlow =
    resolved.isActiveGlow ||
    Boolean(sessionNotice && (sessionNotice.kind === 'running' || sessionNotice.kind === 'done'));

  const wakeEya = () => {
    if (isSleeping) setIsSleeping(false);
    setWakePulse((n) => n + 1);
  };

  const handleOpenAssistant = () => {
    wakeEya();
    onToggleAssistant?.();
  };

  const statusDotClass =
    displayedMood === 'approval'
      ? 'bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.75)]'
      : displayedMood === 'error'
      ? 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.65)]'
      : displayedMood === 'thinking' || displayedMood === 'listening'
      ? 'bg-[var(--accent)] shadow-[0_0_8px_var(--accent)]'
      : displayedMood === 'happy'
      ? 'bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.7)]'
      : displayedMood === 'sleeping'
      ? 'bg-amber-300/60'
      : displayedMood === 'offline'
      ? 'bg-[var(--text-muted)]/50'
      : 'bg-emerald-500/80';

  const glowColor =
    displayedMood === 'approval'
      ? 'rgba(245, 158, 11, 0.34)'
      : displayedMood === 'error'
      ? 'rgba(239, 68, 68, 0.28)'
      : displayedMood === 'thinking' || displayedMood === 'listening' || displayedMood === 'happy'
      ? 'rgba(255, 168, 108, 0.42)'
      : 'rgba(255, 190, 140, 0.18)';

  return {
    effectiveRoamPhase,
    isOutOfDock,
    isReturningHome,
    justDockedNonce,
    activeReaction,
    activeReactionNonce,
    activeGesture,
    activeGestureNonce,
    activeSentiment,
    resolved,
    displayedMood,
    isActiveGlow,
    wakeEya,
    handleOpenAssistant,
    statusDotClass,
    glowColor,
  };
}
