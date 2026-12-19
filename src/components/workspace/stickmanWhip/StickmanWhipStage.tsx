import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  DEFAULT_WHIP_SETTINGS,
  StickmanWhipSettings,
  WhipContextMode,
  WhipFrequency,
  WhipSoundEffect,
} from '../../../types/theme';
import { resolveSmartWhipProfile } from '../../../lib/workspace/whip/smartWhip';
import { formatShortModel } from '../../../lib/workspace/whip/stickmanWhipStageMotion';
import { useStickmanWhipStageAnimation } from '../../../hooks/workspace/useStickmanWhipStageAnimation';
import { StickmanWhipStageButton } from './StickmanWhipStageButton';
import { StickmanWhipStageTargetBar } from './StickmanWhipStageTargetBar';

export interface StickmanWhipStageProps {
  /** True while the workspace session is actively streaming/running */
  isStreaming: boolean;
  /** User toggle: whether the stickman whip animation is enabled */
  enabled: boolean;
  /** Customizable whip speed, frequency cadence, and impact sound effect */
  whipSettings?: StickmanWhipSettings;
  /** Live session context so Smart Context mode adapts rhythm, speed, callout & pause state */
  contextMode?: WhipContextMode;
  /** Queued follow-up prompt count for urgency boost in Smart Context mode */
  queuedCount?: number;
  /** Active model or agent name being "whipped" to work faster */
  modelLabel?: string;
  /** Live phase label (e.g. Thinking, Calling tool, Streaming) */
  phaseLabel?: string;
  /** Terminal / ASCII interface mode */
  isTerminal?: boolean;
  /** Compact narrow split pane */
  compact?: boolean;
  /** Respect reduced motion preference (also used by preview Pause) */
  reducedMotion?: boolean;
  /** Whether to render the inline AI Engine status bar next to the stickman (true for settings preview) */
  showTargetBar?: boolean;
  /** Facing direction when docked inline (+1 = whips right, -1 = whips left toward an adjacent badge) */
  facing?: 1 | -1;
  /** Optional sibling CSS selector to recoil on whip impact while staying docked inline (disables viewport roaming) */
  inlineTargetSelector?: string;
  /** Quick one-click disable callback */
  onDisable?: () => void;
}

/**
 * Playful animated stickman cracking a continuous physics-driven whip at the active
 * workspace running bar while a session is streaming. Driven by a single 60/120fps
 * requestAnimationFrame loop mutating SVG/DOM refs directly (zero React re-renders
 * per frame) with C1-smooth Cubic Hermite splines and damped-spring target recoil.
 */
export const StickmanWhipStage: React.FC<StickmanWhipStageProps> = ({
  isStreaming,
  enabled,
  whipSettings = DEFAULT_WHIP_SETTINGS,
  contextMode,
  queuedCount = 0,
  modelLabel,
  phaseLabel = 'Working…',
  isTerminal = false,
  compact = false,
  reducedMotion = false,
  showTargetBar = true,
  facing = 1,
  inlineTargetSelector,
  onDisable,
}) => {
  const [turbo, setTurbo] = useState(false);
  const [crackCount, setCrackCount] = useState(0);
  const [isRoaming, setIsRoaming] = useState(false);
  const turboTimerRef = useRef<number | null>(null);
  const stageRootRef = useRef<HTMLDivElement | null>(null);
  const roamWrapperRef = useRef<HTMLDivElement | null>(null);
  const roamFlipRef = useRef<HTMLDivElement | null>(null);

  const smartProfile = resolveSmartWhipProfile({
    settings: whipSettings,
    contextMode,
    queuedCount,
    fallbackPhaseLabel: phaseLabel,
  });

  const speed = smartProfile.effectiveSpeed;
  const frequency: WhipFrequency = smartProfile.effectiveFrequency;
  const sound: WhipSoundEffect = whipSettings.sound || DEFAULT_WHIP_SETTINGS.sound;
  const smartPaused = smartProfile.paused && !turbo;
  const isContinuous = !smartPaused && (turbo || frequency === 'rapid');
  const cycleMs = Math.max(300, Math.round((turbo ? 620 : 1150) / speed));
  const visible = isStreaming && enabled;

  const {
    shadowRef,
    backLegRef,
    frontLegRef,
    torsoRef,
    offArmRef,
    headGroupRef,
    bandanaTailsRef,
    whipArmRef,
    whipHandleRef,
    whipRopeRef,
    impactSparkRef,
    crackTextRef,
    targetCardRef,
    hitRingRef,
    hitFlashRef,
    surgeWaveRef,
    faceCalmRef,
    faceWinceRef,
    sweatRef,
    progressBarRef,
    roamRef,
  } = useStickmanWhipStageAnimation({
    cycleMs,
    frequency,
    sound,
    isContinuous,
    smartPaused,
    turbo,
    visible,
    compact,
    isTerminal,
    reducedMotion,
    showTargetBar,
    facing,
    inlineTargetSelector,
    setTurbo,
    setCrackCount,
    setIsRoaming,
    turboTimerRef,
    stageRootRef,
    roamWrapperRef,
    roamFlipRef,
  });

  const handleTurboBoost = () => {
    if (reducedMotion) return;
    setTurbo(true);
    setCrackCount((c) => c + 1);
    if (turboTimerRef.current !== null) {
      window.clearTimeout(turboTimerRef.current);
    }
    turboTimerRef.current = window.setTimeout(() => {
      setTurbo(false);
      turboTimerRef.current = null;
    }, 2400);
  };

  const shortModel = formatShortModel(modelLabel);
  const displayPhaseLabel = turbo
    ? 'Overdrive!'
    : smartProfile.smartActive
      ? smartProfile.statusLabel
      : phaseLabel;
  const displayCallout = turbo
    ? 'TURBO!'
    : smartProfile.smartActive
      ? smartProfile.callout
      : crackCount > 0
        ? 'FASTER!'
        : 'CRACK!';
  const cycleStyle = {
    '--whip-cycle': `${cycleMs}ms`,
    '--whip-iterations': isContinuous ? 'infinite' : '1',
  } as React.CSSProperties;

  const isInlineCompact = Boolean(inlineTargetSelector) && !showTargetBar;

  const stickmanButton = (
    <StickmanWhipStageButton
      handleTurboBoost={handleTurboBoost}
      turbo={turbo}
      isRoaming={isRoaming}
      facing={facing}
      isInlineCompact={isInlineCompact}
      isTerminal={isTerminal}
      reducedMotion={reducedMotion}
      compact={compact}
      displayCallout={displayCallout}
      shadowRef={shadowRef}
      backLegRef={backLegRef}
      frontLegRef={frontLegRef}
      torsoRef={torsoRef}
      offArmRef={offArmRef}
      headGroupRef={headGroupRef}
      bandanaTailsRef={bandanaTailsRef}
      whipArmRef={whipArmRef}
      whipHandleRef={whipHandleRef}
      whipRopeRef={whipRopeRef}
      impactSparkRef={impactSparkRef}
      crackTextRef={crackTextRef}
    />
  );

  return (
    <AnimatePresence initial={false}>
      {visible && (
        <motion.div
          ref={stageRootRef}
          key="stickman-whip-stage"
          data-stickman-whip="active"
          data-stickman-turbo={turbo ? 'true' : 'false'}
          data-stickman-roaming={isRoaming ? 'true' : 'false'}
          data-whip-speed={speed.toFixed(1)}
          data-whip-frequency={frequency}
          data-whip-sound={sound}
          data-whip-smart={smartProfile.smartActive ? 'true' : 'false'}
          data-whip-context={smartProfile.activeContext || 'manual'}
          data-whip-paused={smartPaused ? 'true' : 'false'}
          initial={compact || isInlineCompact ? { opacity: 0 } : { opacity: 0, height: 0, y: 4 }}
          animate={compact || isInlineCompact ? { opacity: 1 } : { opacity: 1, height: 'auto', y: 0 }}
          exit={compact || isInlineCompact ? { opacity: 0 } : { opacity: 0, height: 0, y: 4 }}
          transition={{ duration: reducedMotion ? 0.01 : 0.16, ease: [0.16, 1, 0.3, 1] }}
          className={
            isInlineCompact
              ? 'inline-flex items-center overflow-visible shrink-0'
              : !showTargetBar && isRoaming
                ? 'h-0 overflow-visible'
                : compact
                  ? 'overflow-hidden'
                  : 'overflow-visible mb-1'
          }
          style={{ ...cycleStyle, contain: 'layout style' }}
        >
          <div
            className={
              isInlineCompact
                ? 'inline-flex items-center select-none'
                : !showTargetBar && isRoaming
                  ? 'select-none'
                  : 'flex items-end gap-1.5 pl-1 pr-2 py-0.5 select-none'
            }
          >
            {/* Inline stickman when docked (compact/terminal/reducedMotion/jsdom); when roaming, portal floats inside composer toolbar */}
            {!isRoaming ? (
              stickmanButton
            ) : showTargetBar ? (
              <div className="w-[78px] h-[38px] shrink-0" aria-hidden="true" />
            ) : null}

            {isRoaming &&
              typeof document !== 'undefined' &&
              createPortal(
                <div
                  ref={roamWrapperRef}
                  data-stickman-roamer="true"
                  className="fixed left-0 top-0 z-50 pointer-events-none select-none will-change-transform"
                  style={{
                    transform: `translate3d(${roamRef.current.x.toFixed(1)}px, ${roamRef.current.y.toFixed(1)}px, 0)`,
                  }}
                >
                  <div ref={roamFlipRef} className="origin-center will-change-transform">
                    {stickmanButton}
                  </div>
                </div>,
                document.body
              )}

            {/* THE WHIPPED TARGET ELEMENT: Live AI Engine Bar (shown in settings preview; hidden in composer) */}
            {showTargetBar && (
              <StickmanWhipStageTargetBar
                targetCardRef={targetCardRef}
                hitRingRef={hitRingRef}
                hitFlashRef={hitFlashRef}
                surgeWaveRef={surgeWaveRef}
                faceCalmRef={faceCalmRef}
                faceWinceRef={faceWinceRef}
                sweatRef={sweatRef}
                progressBarRef={progressBarRef}
                shortModel={shortModel}
                compact={compact}
                displayPhaseLabel={displayPhaseLabel}
                reducedMotion={reducedMotion}
                onDisable={onDisable}
              />
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
