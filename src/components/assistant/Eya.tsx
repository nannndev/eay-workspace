import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Footprints, Home, MessageCircle } from 'lucide-react';
import { GatewayEvent, GatewayHealth } from '../../types/gateway';
import {
  detectStreamEventReaction,
  type EyaGesture,
  type EyaReaction,
  type EyaSentiment,
} from '../../lib/workspace/eyaReactions';
import type { EyaSessionNotice } from '../../hooks/workspace/useEyaSessionNotice';
import { COPILOT_NAME, EyaCharacter, EyaMood } from './EyaCharacter';
import type { EyaRoamPhase } from './EyaRoamer';
import { EyaSessionBubble } from './EyaSessionBubble';

/**
 * Live state snapshot published by `AssistantPanel` so `Eya` in the workspace
 * sidebar mirrors chat streams, typing, approvals, errors, sentiment, and visual reactions in real time.
 */
export interface AssistantLiveState {
  mood: EyaMood;
  streaming: boolean;
  listening: boolean;
  justCompleted: boolean;
  pendingApprovalsCount: number;
  error: string;
  activeToolLabel?: string;
  sentiment?: EyaSentiment;
  reaction?: EyaReaction | null;
  reactionNonce?: number;
  gesture?: EyaGesture | null;
  gestureNonce?: number;
  lastActivityAt: number;
}

export interface EyaProps {
  /** Whether the AssistantPanel slide-over drawer is currently open */
  assistantOpen?: boolean;
  /** Live state reported by AssistantPanel (streaming, typing, approvals, errors, completion) */
  assistantState?: AssistantLiveState | null;
  /** Gateway connection health */
  health: GatewayHealth;
  /** Total pending gateway approvals across the workspace */
  approvalsCount?: number;
  /** Active workspace chat stream / agent run count */
  activeRunsCount?: number;
  /** Whether any workspace session currently has an error status */
  hasSessionError?: boolean;
  /** Recent gateway system events used to wake Eya on activity */
  liveEvents?: GatewayEvent[];
  /** Current active project name for contextual quips */
  projectName?: string;
  /** Display mode: full sidebar dock or compact mini-rail icon */
  variant?: 'sidebar' | 'rail';
  /** Fully ASCII interface mode */
  isAscii?: boolean;
  /** Respect reduced motion preference */
  reducedMotion?: boolean;
  /** Milliseconds of complete quiet before Eya drifts into cozy sleep (default 90s) */
  idleSleepAfterMs?: number;
  /** Toggle or open the AssistantPanel drawer */
  onToggleAssistant?: () => void;
  /** Whether Eya is currently roaming freely around the workspace (shorthand) */
  roaming?: boolean;
  /** Full roaming lifecycle phase (docked, roaming, or walking back home) */
  roamPhase?: EyaRoamPhase;
  /** Toggle Eya roaming mode (hop out / walk back to sidebar dock) */
  onToggleRoaming?: () => void;
  /** Active running or freshly completed session notification bubble */
  sessionNotice?: EyaSessionNotice | null;
  /** Jump directly to a notified session when clicking Eya's bubble */
  onOpenSession?: (projectId: string | null, sessionId: string) => void;
  /** Dismiss the active session notification bubble */
  onDismissSessionNotice?: () => void;
  className?: string;
}

export interface ResolvedEyaSidebarState {
  mood: EyaMood;
  isActiveGlow: boolean;
  statusLabel: string;
}

const DEFAULT_IDLE_SLEEP_MS = 90_000;

/**
 * Pure state resolver combining AssistantPanel chat streams, workspace agent activity,
 * gateway health, system events, and idle sleep timing into a single Eya mood + status line.
 */
export function resolveEyaSidebarState(params: {
  health: GatewayHealth;
  assistantState?: AssistantLiveState | null;
  approvalsCount: number;
  activeRunsCount: number;
  hasSessionError: boolean;
  isSleeping: boolean;
  assistantOpen: boolean;
  activeReaction?: EyaReaction | null;
}): ResolvedEyaSidebarState {
  const {
    health,
    assistantState,
    approvalsCount,
    activeRunsCount,
    hasSessionError,
    isSleeping,
    assistantOpen,
    activeReaction = null,
  } = params;

  const isOnline = health.status === 'ok';
  if (!isOnline) {
    return {
      mood: 'offline',
      isActiveGlow: false,
      statusLabel: 'Offline · zzz',
    };
  }

  const totalApprovals = Math.max(approvalsCount, assistantState?.pendingApprovalsCount ?? 0);
  if (totalApprovals > 0) {
    return {
      mood: 'approval',
      isActiveGlow: true,
      statusLabel:
        totalApprovals === 1 ? 'Needs approval' : `${totalApprovals} approvals waiting`,
    };
  }

  if (assistantState?.error) {
    return {
      mood: 'error',
      isActiveGlow: false,
      statusLabel: 'Hit a snag · check chat',
    };
  }

  if (assistantState?.streaming) {
    return {
      mood: 'thinking',
      isActiveGlow: true,
      statusLabel:
        activeReaction === 'wince'
          ? 'Spotted an error…'
          : assistantState.activeToolLabel
          ? `Running ${assistantState.activeToolLabel}…`
          : 'Streaming reply…',
    };
  }

  if (activeRunsCount > 0) {
    return {
      mood: 'thinking',
      isActiveGlow: true,
      statusLabel:
        activeReaction === 'wince'
          ? 'Stream error noticed'
          : activeRunsCount === 1
          ? '1 active stream'
          : `${activeRunsCount} active streams`,
    };
  }

  if (hasSessionError) {
    return {
      mood: 'error',
      isActiveGlow: false,
      statusLabel: 'Session error detected',
    };
  }

  if (activeReaction === 'nod') {
    return {
      mood: 'happy',
      isActiveGlow: true,
      statusLabel: 'Approved · got it!',
    };
  }

  if (activeReaction === 'wince') {
    return {
      mood: 'error',
      isActiveGlow: false,
      statusLabel: 'Oof · hit a snag',
    };
  }

  if (activeReaction === 'celebrate' || assistantState?.justCompleted) {
    return {
      mood: 'happy',
      isActiveGlow: true,
      statusLabel: 'All set!',
    };
  }

  if (activeReaction === 'curious') {
    return {
      mood: 'listening',
      isActiveGlow: true,
      statusLabel: 'Waiting for your input',
    };
  }

  if (assistantState?.listening) {
    return {
      mood: 'listening',
      isActiveGlow: true,
      statusLabel: 'Listening…',
    };
  }

  if (isSleeping && !assistantOpen) {
    return {
      mood: 'sleeping',
      isActiveGlow: false,
      statusLabel: 'Sleeping · click to wake',
    };
  }

  return {
    mood: 'idle',
    isActiveGlow: false,
    statusLabel: assistantOpen ? 'Chatting with you' : 'Cozy & ready',
  };
}

/**
 * Workspace sidebar companion component for **Eya** — displays the 3D-style
 * cozy character integrated with `AssistantPanel` streams, workspace activity,
 * and system events. Automatically sleeps when idle and glows warmly when active
 * using the `eya-float`, `eya-blink`, and `eya-orb-glow` CSS animations.
 */
export const Eya: React.FC<EyaProps> = ({
  assistantOpen = false,
  assistantState = null,
  health,
  approvalsCount = 0,
  activeRunsCount = 0,
  hasSessionError = false,
  liveEvents = [],
  projectName,
  variant = 'sidebar',
  isAscii = false,
  reducedMotion = false,
  idleSleepAfterMs = DEFAULT_IDLE_SLEEP_MS,
  onToggleAssistant,
  roaming = false,
  roamPhase,
  onToggleRoaming,
  sessionNotice = null,
  onOpenSession,
  onDismissSessionNotice,
  className = '',
}) => {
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

  // Compact mini-rail dock variant
  if (variant === 'rail') {
    return (
      <div
        data-eya-sidebar="rail"
        data-eya-active={isActiveGlow ? 'true' : 'false'}
        data-eya-state={displayedMood}
        data-eya-reaction={activeReaction ?? 'none'}
        data-eya-sentiment={activeSentiment}
        className={`relative flex items-center justify-center ${className}`}
      >
        {/* Floating clickable session notice bubble (portaled out of 56px rail overflow) */}
        {typeof document !== 'undefined' &&
          createPortal(
            <AnimatePresence>
              {!isOutOfDock && sessionNotice && onOpenSession && (
                <div className="pointer-events-none fixed bottom-20 left-16 z-50">
                  <EyaSessionBubble
                    notice={sessionNotice}
                    onOpenSession={onOpenSession}
                    onDismiss={onDismissSessionNotice}
                    align="left"
                    reducedMotion={reducedMotion}
                  />
                </div>
              )}
            </AnimatePresence>,
            document.body
          )}

        {isActiveGlow && !isAscii && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0.5 rounded-full blur-md ${
              !reducedMotion ? 'eya-orb-glow' : ''
            }`}
            style={{ background: `radial-gradient(circle, ${glowColor} 0%, transparent 72%)` }}
          />
        )}
        <button
          type="button"
          data-eya-dock-anchor="true"
          onClick={handleOpenAssistant}
          onMouseEnter={wakeEya}
          aria-label={`${COPILOT_NAME} (${isReturningHome ? 'Walking home' : isOutOfDock ? 'Out strolling' : resolved.statusLabel}) — open assistant`}
          aria-pressed={assistantOpen}
          title={`${COPILOT_NAME} · ${isReturningHome ? 'Walking home…' : isOutOfDock ? 'Out strolling' : resolved.statusLabel} (⌘J)`}
          className={`relative w-10 h-10 flex items-center justify-center rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
            assistantOpen
              ? 'bg-[var(--accent-soft)] border border-[var(--accent)]'
              : 'border border-transparent hover:bg-[var(--bg-hover)]'
          }`}
        >
          {isOutOfDock ? (
            <Footprints
              className={`w-4 h-4 text-[var(--accent)] ${
                isReturningHome && !reducedMotion ? 'eya-orb-glow' : ''
              }`}
            />
          ) : (
            <motion.div
              key={`rail-dock-${justDockedNonce}`}
              initial={justDockedNonce > 0 && !reducedMotion ? { scale: 0.72, y: -5, opacity: 0.35 } : false}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 22 }}
            >
              <EyaCharacter
                size="sm"
                mood={displayedMood}
                reaction={activeReaction}
                reactionNonce={activeReactionNonce}
                gesture={activeGesture}
                gestureNonce={activeGestureNonce}
                isAscii={isAscii}
                reducedMotion={reducedMotion}
              />
            </motion.div>
          )}
          <span
            aria-hidden="true"
            className={`absolute top-1 right-1 w-2 h-2 rounded-full border border-[var(--bg-surface)] ${statusDotClass} ${
              isActiveGlow && !reducedMotion ? 'eya-orb-glow' : ''
            }`}
          />
        </button>
      </div>
    );
  }

  // Ultra-compact workspace sidebar companion dock — expression-only, no name or offline clutter
  return (
    <section
      aria-label={`${COPILOT_NAME} workspace companion`}
      data-eya-sidebar="expanded"
      data-eya-roaming={isOutOfDock ? 'true' : 'false'}
      data-eya-roam-phase={effectiveRoamPhase}
      data-eya-active={isActiveGlow ? 'true' : 'false'}
      data-eya-state={displayedMood}
      data-eya-reaction={activeReaction ?? 'none'}
      data-eya-gesture={activeGesture ?? 'none'}
      data-eya-sentiment={activeSentiment}
      onMouseEnter={wakeEya}
      className={`relative overflow-visible px-2.5 py-1 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] shrink-0 ${className}`}
    >
      {/* Clickable session activity / completion speech bubble popping right above Eya */}
      <AnimatePresence>
        {!isOutOfDock && sessionNotice && onOpenSession && (
          <div className="pointer-events-none absolute bottom-full left-2 right-2 mb-1.5 z-40">
            <EyaSessionBubble
              notice={sessionNotice}
              onOpenSession={onOpenSession}
              onDismiss={onDismissSessionNotice}
              align="left"
              reducedMotion={reducedMotion}
            />
          </div>
        )}
      </AnimatePresence>

      <div className="relative flex items-center justify-between gap-2">
        {/* Compact Eya avatar trigger (expression communicates mood) or waiting nest when roaming */}
        <div className="relative flex items-center">
          {!isAscii && !isOutOfDock && (
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute -inset-1 rounded-full blur-md transition-opacity duration-300 ${
                isActiveGlow && !reducedMotion ? 'eya-orb-glow' : ''
              }`}
              style={{
                background: `radial-gradient(circle, ${glowColor} 0%, transparent 72%)`,
                opacity: isActiveGlow
                  ? 1
                  : displayedMood === 'sleeping' || displayedMood === 'offline'
                  ? 0.16
                  : 0.42,
              }}
            />
          )}

          {isOutOfDock ? (
            <button
              type="button"
              data-eya-dock-anchor="true"
              onClick={isReturningHome ? undefined : onToggleRoaming}
              disabled={isReturningHome}
              aria-label={
                isReturningHome
                  ? `${COPILOT_NAME} is walking back to sidebar`
                  : `Call ${COPILOT_NAME} back to sidebar`
              }
              title={
                isReturningHome
                  ? `${COPILOT_NAME} is walking home…`
                  : `Call ${COPILOT_NAME} back home`
              }
              className={`relative z-10 w-9 h-9 rounded-xl border border-dashed flex items-center justify-center transition-colors shrink-0 ${
                isReturningHome
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]/60 text-[var(--accent)] cursor-default'
                  : 'border-[var(--border-strong)] bg-[var(--bg-canvas)]/70 text-[var(--accent)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/50 cursor-pointer'
              }`}
            >
              <Footprints
                className={`w-3.5 h-3.5 ${isReturningHome && !reducedMotion ? 'eya-orb-glow' : ''}`}
              />
            </button>
          ) : (
            <motion.button
              type="button"
              key={`docked-eya-${justDockedNonce}`}
              data-eya-dock-anchor="true"
              onClick={handleOpenAssistant}
              aria-label={`Open ${COPILOT_NAME} assistant (${resolved.statusLabel})`}
              aria-pressed={assistantOpen}
              title={`${assistantOpen ? 'Hide' : 'Open'} ${COPILOT_NAME} (⌘J)`}
              initial={
                justDockedNonce > 0 && !reducedMotion
                  ? { scale: 0.72, y: -6, opacity: 0.3 }
                  : false
              }
              animate={{ scale: 1, y: 0, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 20 }}
              className={`relative z-10 w-9 h-9 rounded-xl flex items-center justify-center transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)] ${
                assistantOpen
                  ? 'bg-[var(--accent-soft)]/80 ring-1 ring-[var(--accent)]/50'
                  : 'hover:bg-[var(--bg-hover)]/70'
              }`}
            >
              <EyaCharacter
                size="sm"
                mood={displayedMood}
                reaction={activeReaction}
                reactionNonce={activeReactionNonce}
                gesture={activeGesture}
                gestureNonce={activeGestureNonce}
                isAscii={isAscii}
                reducedMotion={reducedMotion}
                projectName={projectName}
              />
            </motion.button>
          )}
        </div>

        {/* Minimal compact utility triggers (Chat + Roam/Home) */}
        <div className="relative z-10 flex items-center gap-1 shrink-0">
          {onToggleAssistant && isOutOfDock && (
            <button
              type="button"
              onClick={handleOpenAssistant}
              aria-label={`Open ${COPILOT_NAME} assistant (${isReturningHome ? 'Walking home' : 'Out strolling'})`}
              aria-pressed={assistantOpen}
              title={`${assistantOpen ? 'Hide' : 'Open'} ${COPILOT_NAME} (⌘J)`}
              className={`p-1.5 rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                assistantOpen
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" />
            </button>
          )}

          {onToggleRoaming && (
            <button
              type="button"
              onClick={onToggleRoaming}
              disabled={isReturningHome}
              aria-label={
                isReturningHome
                  ? `${COPILOT_NAME} returning to sidebar`
                  : isOutOfDock
                  ? `Return ${COPILOT_NAME} to sidebar`
                  : `Let ${COPILOT_NAME} roam around workspace`
              }
              aria-pressed={isOutOfDock}
              title={
                isReturningHome
                  ? `${COPILOT_NAME} is walking back home…`
                  : isOutOfDock
                  ? `Call ${COPILOT_NAME} back to sidebar`
                  : `Let ${COPILOT_NAME} walk around workspace`
              }
              className={`p-1.5 rounded-[var(--radius-sm)] border transition-colors shrink-0 ${
                isReturningHome
                  ? 'border-[var(--accent)]/60 bg-[var(--accent-soft)] text-[var(--accent)] opacity-75 cursor-default'
                  : isOutOfDock
                  ? 'border-[var(--accent)]/60 bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent-soft)]/80 cursor-pointer'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer'
              }`}
            >
              {isOutOfDock ? (
                <Home className="w-3.5 h-3.5" />
              ) : (
                <Footprints className="w-3.5 h-3.5" />
              )}
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
