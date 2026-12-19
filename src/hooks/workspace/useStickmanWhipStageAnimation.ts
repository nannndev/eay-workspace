import { useEffect, useRef } from 'react';
import type React from 'react';
import { WhipFrequency, WhipSoundEffect } from '../../types/theme';
import { playWhipImpactSound } from '../../lib/audio/soundEffects';
import {
  computeWhipStandPoint,
  pickNextWhipTarget,
  triggerWhipTargetImpact,
} from '../../lib/workspace/whip/whipTargets';
import { createStickmanWhipFrameRenderers } from '../../lib/workspace/whip/stickmanWhipStageRenderers';

export interface UseStickmanWhipStageAnimationArgs {
  cycleMs: number;
  frequency: WhipFrequency;
  sound: WhipSoundEffect;
  isContinuous: boolean;
  smartPaused: boolean;
  turbo: boolean;
  visible: boolean;
  compact: boolean;
  isTerminal: boolean;
  reducedMotion: boolean;
  showTargetBar: boolean;
  facing: 1 | -1;
  inlineTargetSelector?: string;
  setTurbo: React.Dispatch<React.SetStateAction<boolean>>;
  setCrackCount: React.Dispatch<React.SetStateAction<number>>;
  setIsRoaming: React.Dispatch<React.SetStateAction<boolean>>;
  turboTimerRef: React.RefObject<number | null>;
  stageRootRef: React.RefObject<HTMLDivElement | null>;
  roamWrapperRef: React.RefObject<HTMLDivElement | null>;
  roamFlipRef: React.RefObject<HTMLDivElement | null>;
}

/**
 * Animation state, DOM refs and the rAF loop for StickmanWhipStage. Called right after the
 * component's own useState/useRef group so hook order is unchanged.
 */
export function useStickmanWhipStageAnimation({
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
}: UseStickmanWhipStageAnimationArgs) {
  // Live animation parameter ref so slider/mode/context/turbo changes apply seamlessly mid-frame
  // without restarting or stuttering the rAF loop.
  const paramsRef = useRef({
    cycleMs,
    frequency,
    sound,
    isContinuous,
    smartPaused,
    turbo,
  });
  paramsRef.current = { cycleMs, frequency, sound, isContinuous, smartPaused, turbo };

  // Roaming state mutated inside rAF (zero React re-renders per frame)
  const roamRef = useRef<{
    enabled: boolean;
    x: number;
    y: number;
    facing: 1 | -1;
    walking: boolean;
    walkPhase: number;
    strikesLeft: number;
    targetEl: HTMLElement | null;
    initialized: boolean;
  }>({
    enabled: false,
    x: 0,
    y: 0,
    facing: 1,
    walking: false,
    walkPhase: 0,
    strikesLeft: 2,
    targetEl: null,
    initialized: false,
  });

  // Persistent animation clock state across Play/Pause toggles
  const clockRef = useRef({
    inRest: false,
    phase: 0,
    restElapsedMs: 0,
    restDurationMs: 0,
    burstStep: 0,
    idleTimeMs: 0,
    soundFiredThisStrike: false,
  });

  // Direct DOM refs updated inside rAF (zero React re-renders per frame)
  const shadowRef = useRef<SVGEllipseElement | null>(null);
  const backLegRef = useRef<SVGPathElement | null>(null);
  const frontLegRef = useRef<SVGPathElement | null>(null);
  const torsoRef = useRef<SVGPathElement | null>(null);
  const offArmRef = useRef<SVGPathElement | null>(null);
  const headGroupRef = useRef<SVGGElement | null>(null);
  const bandanaTailsRef = useRef<SVGPathElement | null>(null);
  const whipArmRef = useRef<SVGPathElement | null>(null);
  const whipHandleRef = useRef<SVGPathElement | null>(null);
  const whipRopeRef = useRef<SVGPathElement | null>(null);
  const impactSparkRef = useRef<SVGGElement | null>(null);
  const crackTextRef = useRef<SVGTextElement | null>(null);

  const targetCardRef = useRef<HTMLDivElement | null>(null);
  const hitRingRef = useRef<HTMLSpanElement | null>(null);
  const hitFlashRef = useRef<HTMLSpanElement | null>(null);
  const surgeWaveRef = useRef<HTMLSpanElement | null>(null);
  const faceCalmRef = useRef<HTMLSpanElement | null>(null);
  const faceWinceRef = useRef<HTMLSpanElement | null>(null);
  const sweatRef = useRef<SVGSVGElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!visible) {
      setTurbo(false);
      setCrackCount(0);
      setIsRoaming(false);
      roamRef.current = {
        enabled: false,
        x: 0,
        y: 0,
        facing: 1,
        walking: false,
        walkPhase: 0,
        strikesLeft: 2,
        targetEl: null,
        initialized: false,
      };
      clockRef.current = {
        inRest: false,
        phase: 0,
        restElapsedMs: 0,
        restDurationMs: 0,
        burstStep: 0,
        idleTimeMs: 0,
        soundFiredThisStrike: false,
      };
      if (turboTimerRef.current !== null) {
        window.clearTimeout(turboTimerRef.current);
        turboTimerRef.current = null;
      }
    }
  }, [visible]);

  const getWhipScope = (): HTMLElement | null => {
    const composerRoot = stageRootRef.current?.closest(
      '[data-whip-composer-root]'
    ) as HTMLElement | null;
    if (composerRoot) {
      return composerRoot.querySelector<HTMLElement>('[data-whip-scope="composer"]');
    }
    return (stageRootRef.current?.closest('[data-chat-pane]') as HTMLElement | null) ?? null;
  };

  // Enable roaming portal only in real browser viewports (never when inlineTargetSelector is set, or in compact/terminal/reducedMotion/jsdom)
  useEffect(() => {
    if (!visible || compact || isTerminal || reducedMotion || inlineTargetSelector) {
      setIsRoaming(false);
      roamRef.current.enabled = false;
      return;
    }
    const scope = getWhipScope();
    const bounds = scope?.getBoundingClientRect() ?? null;
    const initialTarget =
      showTargetBar && targetCardRef.current
        ? targetCardRef.current
        : pickNextWhipTarget(null, scope);
    if (!initialTarget) {
      setIsRoaming(false);
      roamRef.current.enabled = false;
      return;
    }
    const startPt = computeWhipStandPoint(initialTarget, bounds);
    if (startPt) {
      roamRef.current.x = startPt.x;
      roamRef.current.y = startPt.y;
      roamRef.current.facing = startPt.facing;
      roamRef.current.targetEl = initialTarget;
      roamRef.current.walking = false;
      roamRef.current.strikesLeft = 2 + Math.floor(Math.random() * 2);
      roamRef.current.initialized = true;
      roamRef.current.enabled = true;
      setIsRoaming(true);
    } else {
      // jsdom or unmounted layout: stay docked inline
      setIsRoaming(false);
      roamRef.current.enabled = false;
    }
  }, [visible, compact, isTerminal, reducedMotion, showTargetBar, inlineTargetSelector]);

  useEffect(() => {
    return () => {
      if (turboTimerRef.current !== null) {
        window.clearTimeout(turboTimerRef.current);
      }
    };
  }, []);

  const { renderWalkFrame, renderFrame } = createStickmanWhipFrameRenderers({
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
    facing,
  });

  // Single continuous rAF loop (zero React re-renders per frame; live parameter updates never hitch)
  useEffect(() => {
    if (!visible || isTerminal) return;

    if (reducedMotion) {
      // Freeze seamlessly at current pose (or clean ready pose on first static mount)
      const c = clockRef.current;
      renderFrame(c.phase, c.idleTimeMs, c.inRest, paramsRef.current.isContinuous);
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const rawDt = now - lastTs;
      lastTs = now;
      // Clamp dt so tab-switching never causes a giant teleport jump
      const dt = Math.min(Math.max(rawDt, 0), 48);

      const {
        cycleMs: liveCycleMs,
        frequency: liveFreq,
        sound: liveSound,
        isContinuous: liveContinuous,
        smartPaused: liveSmartPaused,
        turbo: liveTurbo,
      } = paramsRef.current;
      const c = clockRef.current;
      const r = roamRef.current;
      c.idleTimeMs += dt;

      // Keep floating roaming wrapper positioned smoothly in viewport coordinates
      const syncRoamDom = () => {
        if (!r.enabled || !roamWrapperRef.current) return;
        roamWrapperRef.current.style.transform = `translate3d(${r.x.toFixed(1)}px, ${r.y.toFixed(1)}px, 0)`;
        if (roamFlipRef.current) {
          roamFlipRef.current.style.transform = r.facing === -1 ? 'scaleX(-1)' : 'scaleX(1)';
        }
      };

      if (r.enabled && r.initialized) {
        const scope = getWhipScope();
        const bounds = scope?.getBoundingClientRect() ?? null;
        let stand = r.targetEl ? computeWhipStandPoint(r.targetEl, bounds) : null;
        if (!stand) {
          r.targetEl =
            pickNextWhipTarget(r.targetEl, scope) ?? (showTargetBar ? targetCardRef.current : null);
          stand = r.targetEl ? computeWhipStandPoint(r.targetEl, bounds) : null;
          r.walking = Boolean(stand);
        }

        if (stand && r.walking) {
          const dx = stand.x - r.x;
          const dy = stand.y - r.y;
          const dist = Math.hypot(dx, dy);
          const walkSpeed = liveTurbo ? 270 : 175;
          const step = (walkSpeed * dt) / 1000;
          if (Math.abs(dx) > 2) {
            r.facing = dx >= 0 ? 1 : -1;
          }
          if (dist <= step + 2) {
            r.x = stand.x;
            r.y = stand.y;
            r.facing = stand.facing;
            r.walking = false;
            c.inRest = false;
            c.phase = 0;
            c.soundFiredThisStrike = false;
            syncRoamDom();
          } else {
            r.x += (dx / dist) * step;
            r.y += (dy / dist) * step;
            r.walkPhase += (dt / 1000) * (liveTurbo ? 18 : 13);
            syncRoamDom();
            renderWalkFrame(r.walkPhase, c.idleTimeMs);
            rafId = window.requestAnimationFrame(tick);
            return;
          }
        } else if (stand) {
          // Gently track target if the user scrolls or layout shifts
          r.x += (stand.x - r.x) * Math.min(1, dt * 0.018);
          r.y += (stand.y - r.y) * Math.min(1, dt * 0.018);
          r.facing = stand.facing;
          syncRoamDom();
        }
      }

      if (liveSmartPaused) {
        // Politely rest in Ready pose with gentle breathing (e.g. waiting for user approval)
        if (!c.inRest && c.phase > 0.02 && c.phase < 0.98) {
          c.phase += dt / liveCycleMs;
          if (c.phase >= 1) {
            c.phase = 0;
            c.inRest = true;
            c.restElapsedMs = 0;
            c.soundFiredThisStrike = false;
          }
        } else {
          c.inRest = true;
          c.phase = 0;
          c.restElapsedMs = 0;
          c.soundFiredThisStrike = false;
        }
        renderFrame(c.phase, c.idleTimeMs, c.inRest, false);
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      if (c.inRest) {
        if (liveContinuous) {
          c.inRest = false;
          c.phase = 0;
          c.soundFiredThisStrike = false;
        } else {
          c.restElapsedMs += dt;
          if (c.restElapsedMs >= c.restDurationMs) {
            c.inRest = false;
            c.phase = 0;
            c.restElapsedMs = 0;
            c.soundFiredThisStrike = false;
          }
        }
      } else {
        const prevPhase = c.phase;
        c.phase += dt / liveCycleMs;

        // Fire Web Audio SFX + physical recoil on the exact frame the whip tip cracks the target
        if (!c.soundFiredThisStrike && prevPhase < 0.53 && c.phase >= 0.53) {
          c.soundFiredThisStrike = true;
          if (liveSound !== 'none') {
            playWhipImpactSound(liveSound);
          }
          if (r.enabled && r.targetEl && r.targetEl !== targetCardRef.current) {
            triggerWhipTargetImpact(r.targetEl, r.facing, liveTurbo);
          } else if (!r.enabled && inlineTargetSelector) {
            const inlineTarget =
              stageRootRef.current?.parentElement?.querySelector<HTMLElement>(inlineTargetSelector);
            if (inlineTarget) {
              triggerWhipTargetImpact(inlineTarget, facing, liveTurbo);
            }
          }
        }

        if (c.phase >= 1) {
          // Decide whether to walk to a new tagged UI target after completing a strike
          if (r.enabled && r.initialized) {
            r.strikesLeft -= 1;
            if (r.strikesLeft <= 0) {
              const scope = getWhipScope();
              const nextTarget = pickNextWhipTarget(r.targetEl, scope);
              r.strikesLeft = liveTurbo ? 3 : 2 + Math.floor(Math.random() * 2);
              if (nextTarget && nextTarget !== r.targetEl) {
                r.targetEl = nextTarget;
                r.walking = true;
                c.phase = 0;
                c.inRest = false;
                c.soundFiredThisStrike = false;
                renderWalkFrame(r.walkPhase, c.idleTimeMs);
                rafId = window.requestAnimationFrame(tick);
                return;
              }
            }
          }

          if (liveContinuous) {
            c.phase = c.phase % 1;
            c.soundFiredThisStrike = false;
          } else {
            c.phase = 0;
            c.inRest = true;
            c.restElapsedMs = 0;
            c.soundFiredThisStrike = false;
            if (liveFreq === 'chill') {
              c.restDurationMs = 1900;
            } else if (liveFreq === 'steady') {
              c.restDurationMs = 720;
            } else if (liveFreq === 'burst') {
              c.burstStep = (c.burstStep + 1) % 2;
              c.restDurationMs = c.burstStep === 1 ? 80 : 1250;
            } else {
              c.restDurationMs = 720;
            }
          }
        }
      }

      renderFrame(c.phase, c.idleTimeMs, c.inRest, liveContinuous);
      rafId = window.requestAnimationFrame(tick);
    };

    renderFrame(
      clockRef.current.phase,
      clockRef.current.idleTimeMs,
      clockRef.current.inRest,
      paramsRef.current.isContinuous
    );
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [visible, reducedMotion, isTerminal]);

  return {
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
  };
}
