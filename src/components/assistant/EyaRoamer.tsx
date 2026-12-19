import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Home, MessageCircle } from 'lucide-react';
import type { GatewayEvent, GatewayHealth } from '../../types/gateway';
import {
  EYA_SIZE,
  TUCK_IN_DURATION_MS,
  getDockAnchorPoint,
  pickCozyWaypoint,
} from '../../lib/assistant/eyaRoamerGeometry';
import type { EyaSessionNotice } from '../../hooks/workspace/useEyaSessionNotice';
import { useEyaRoamerPresence } from '../../hooks/assistant/useEyaRoamerPresence';
import { useEyaRoamerMovement } from '../../hooks/assistant/useEyaRoamerMovement';
import { COPILOT_NAME, EyaCharacter } from './EyaCharacter';
import type { AssistantLiveState } from './Eya';
import { EyaSessionBubble } from './EyaSessionBubble';

export { getDockAnchorPoint, pickCozyWaypoint };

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


const DEFAULT_IDLE_SLEEP_MS = 90_000;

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
  const {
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
  } = useEyaRoamerPresence({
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
  });

  const { handlePointerDown } = useEyaRoamerMovement({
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
  });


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
