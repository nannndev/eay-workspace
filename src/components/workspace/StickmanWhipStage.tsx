import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import {
  DEFAULT_WHIP_SETTINGS,
  StickmanWhipSettings,
  WhipContextMode,
  WhipFrequency,
  WhipSoundEffect,
} from '../../types/theme';
import { playWhipImpactSound } from '../../lib/audio/soundEffects';
import { resolveSmartWhipProfile } from '../../lib/workspace/smartWhip';
import {
  computeWhipStandPoint,
  pickNextWhipTarget,
  triggerWhipTargetImpact,
} from '../../lib/workspace/whipTargets';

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

interface HermiteKey {
  t: number;
  v: number;
  /** Tangent dv/dt (optional; defaults to 0 for smooth ease-in-out) */
  m?: number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * C1-continuous Cubic Hermite spline evaluator over normalized phase u in [0, 1].
 * Guarantees smooth position AND velocity across every waypoint and loop seam.
 */
function evalHermite(u: number, keys: readonly HermiteKey[], seamTangent = 0): number {
  const x = clamp(u, 0, 1);
  const lastIdx = keys.length - 1;
  for (let i = 0; i < lastIdx; i++) {
    const k0 = keys[i];
    const k1 = keys[i + 1];
    if (x >= k0.t && x <= k1.t) {
      const dt = k1.t - k0.t;
      if (dt <= 0) return k1.v;
      const s = (x - k0.t) / dt;
      const s2 = s * s;
      const s3 = s2 * s;
      const h00 = 2 * s3 - 3 * s2 + 1;
      const h10 = s3 - 2 * s2 + s;
      const h01 = -2 * s3 + 3 * s2;
      const h11 = s3 - s2;
      const m0 = i === 0 ? seamTangent : (k0.m ?? 0);
      const m1 = i + 1 === lastIdx ? seamTangent : (k1.m ?? 0);
      return h00 * k0.v + h10 * dt * m0 + h01 * k1.v + h11 * dt * m1;
    }
  }
  return keys[lastIdx].v;
}

// Smooth C1-continuous keyframe tracks for stickman body & continuous whip rope.
// Includes a sprint run-up ("ancang-ancang lari") from u=0.0..0.34 before planting and cracking.
const LUNGE_X_KEYS: readonly HermiteKey[] = [
  { t: 0.0, v: 0, m: 0 },
  { t: 0.11, v: -10.5, m: 0 },
  { t: 0.26, v: -3.2, m: 42 },
  { t: 0.36, v: -1.6, m: 0 },
  { t: 0.47, v: 1.4, m: 36 },
  { t: 0.54, v: 4.2, m: 4 },
  { t: 0.68, v: 2.0, m: -10 },
  { t: 1.0, v: 0, m: 0 },
];

const TORSO_ANGLE_KEYS: readonly HermiteKey[] = [
  { t: 0.0, v: 0.04, m: 0 },
  { t: 0.11, v: -0.1, m: 0 },
  { t: 0.24, v: 0.28, m: 0.4 },
  { t: 0.36, v: -0.26, m: 0 },
  { t: 0.47, v: 0.06, m: 3.4 },
  { t: 0.54, v: 0.28, m: 0.3 },
  { t: 0.68, v: 0.14, m: -0.6 },
  { t: 1.0, v: 0.04, m: 0 },
];

const ARM_ANGLE_KEYS: readonly HermiteKey[] = [
  { t: 0.0, v: -0.26, m: 0 },
  { t: 0.36, v: -1.96, m: 0 },
  { t: 0.47, v: -0.88, m: 12.5 },
  { t: 0.54, v: 0.1, m: 4.0 },
  { t: 0.68, v: 0.4, m: 0 },
  { t: 1.0, v: -0.26, m: 0 },
];

const ELBOW_BEND_KEYS: readonly HermiteKey[] = [
  { t: 0.0, v: 0.42, m: 0 },
  { t: 0.36, v: 0.62, m: 0 },
  { t: 0.47, v: 0.32, m: -3.2 },
  { t: 0.54, v: 0.06, m: 0 },
  { t: 0.68, v: 0.34, m: 0.8 },
  { t: 1.0, v: 0.42, m: 0 },
];

// Single continuous whip rope control points (c1, c2, end), always attached to live hand tip (tip0X, tip0Y)
const WHIP_C1X_KEYS: readonly HermiteKey[] = [
  { t: 0.0, v: 46, m: 0 },
  { t: 0.2, v: 26, m: -95 },
  { t: 0.36, v: 9, m: 0 },
  { t: 0.47, v: 50, m: 170 },
  { t: 0.54, v: 59, m: 30 },
  { t: 0.68, v: 53, m: -26 },
  { t: 1.0, v: 46, m: 0 },
];

const WHIP_C1Y_KEYS: readonly HermiteKey[] = [
  { t: 0.0, v: 25, m: 0 },
  { t: 0.2, v: 8, m: -75 },
  { t: 0.36, v: 1.5, m: 0 },
  { t: 0.47, v: 4, m: 75 },
  { t: 0.54, v: 13.5, m: 90 },
  { t: 0.68, v: 32, m: 0 },
  { t: 1.0, v: 25, m: 0 },
];

const WHIP_C2X_KEYS: readonly HermiteKey[] = [
  { t: 0.0, v: 43, m: 0 },
  { t: 0.2, v: 19, m: -105 },
  { t: 0.36, v: 3.5, m: 0 },
  { t: 0.47, v: 51, m: 240 },
  { t: 0.54, v: 68, m: 55 },
  { t: 0.68, v: 59, m: -55 },
  { t: 1.0, v: 43, m: 0 },
];

const WHIP_C2Y_KEYS: readonly HermiteKey[] = [
  { t: 0.0, v: 32, m: 0 },
  { t: 0.2, v: 20, m: -65 },
  { t: 0.36, v: 13, m: 0 },
  { t: 0.47, v: 17.5, m: 85 },
  { t: 0.54, v: 27.5, m: 35 },
  { t: 0.68, v: 28, m: 12 },
  { t: 1.0, v: 32, m: 0 },
];

const WHIP_ENDX_KEYS: readonly HermiteKey[] = [
  { t: 0.0, v: 52, m: 0 },
  { t: 0.2, v: 27, m: -120 },
  { t: 0.36, v: 10.5, m: 0 },
  { t: 0.47, v: 62, m: 310 },
  { t: 0.54, v: 84.5, m: 0 },
  { t: 0.68, v: 66, m: -75 },
  { t: 1.0, v: 52, m: 0 },
];

const WHIP_ENDY_KEYS: readonly HermiteKey[] = [
  { t: 0.0, v: 34, m: 0 },
  { t: 0.2, v: 27, m: -42 },
  { t: 0.36, v: 21, m: 0 },
  { t: 0.47, v: 14.5, m: 35 },
  { t: 0.54, v: 22, m: 65 },
  { t: 0.68, v: 33.5, m: 0 },
  { t: 1.0, v: 34, m: 0 },
];

const BANDANA_FLUTTER_KEYS: readonly HermiteKey[] = [
  { t: 0.0, v: 0, m: 0 },
  { t: 0.36, v: 0.24, m: 0 },
  { t: 0.54, v: -0.34, m: 0 },
  { t: 0.74, v: 0.08, m: 0 },
  { t: 1.0, v: 0, m: 0 },
];

function formatShortModel(model?: string): string {
  if (!model) return 'AI Worker';
  const cleaned = model.replace(/^(agent|combo|provider)\//i, '');
  return cleaned.length > 22 ? `${cleaned.slice(0, 20)}…` : cleaned;
}

function f1(n: number): string {
  return n.toFixed(1);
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

  // Procedural bouncy two-leg walking gait while roaming between tagged UI targets
  const renderWalkFrame = (walkPhase: number, idleMs: number) => {
    const stride = Math.sin(walkPhase);
    const bounce = Math.abs(Math.cos(walkPhase)) * 1.9;
    const hipX = 24;
    const hipY = 29.8 - bounce;
    const torsoAngle = 0.22 + stride * 0.06;

    if (shadowRef.current) {
      shadowRef.current.setAttribute('cx', '24.5');
      shadowRef.current.setAttribute('rx', f1(10.5 - bounce * 0.7));
    }

    // Alternating back & front legs with lifted foot arc
    const leg1FootX = 24 - stride * 8.5;
    const leg1Lift = Math.max(0, -Math.cos(walkPhase)) * 3.4;
    const leg1KneeX = (hipX + leg1FootX) * 0.5 + 2.2;
    const leg1KneeY = 35.0 - leg1Lift * 0.55;
    if (backLegRef.current) {
      backLegRef.current.setAttribute(
        'd',
        `M${f1(hipX - 0.5)} ${f1(hipY)}L${f1(leg1KneeX)} ${f1(leg1KneeY)}L${f1(leg1FootX)} ${f1(40 - leg1Lift)}`
      );
    }

    const leg2FootX = 24 + stride * 8.5;
    const leg2Lift = Math.max(0, Math.cos(walkPhase)) * 3.4;
    const leg2KneeX = (hipX + leg2FootX) * 0.5 + 2.2;
    const leg2KneeY = 35.0 - leg2Lift * 0.55;
    if (frontLegRef.current) {
      frontLegRef.current.setAttribute(
        'd',
        `M${f1(hipX + 0.5)} ${f1(hipY)}L${f1(leg2KneeX)} ${f1(leg2KneeY)}L${f1(leg2FootX)} ${f1(40 - leg2Lift)}`
      );
    }

    const torsoLen = 11.5;
    const shX = hipX + Math.sin(torsoAngle) * torsoLen;
    const shY = hipY - Math.cos(torsoAngle) * torsoLen;
    if (torsoRef.current) {
      torsoRef.current.setAttribute('d', `M${f1(hipX)} ${f1(hipY)}L${f1(shX)} ${f1(shY)}`);
    }

    if (offArmRef.current) {
      const swing = -stride * 4.2;
      const offElbX = shX - 4.2 + swing * 0.6;
      const offElbY = shY + 4.5;
      const offHandX = offElbX - 2.4 + swing;
      const offHandY = offElbY + 1.8 - Math.abs(swing) * 0.25;
      offArmRef.current.setAttribute(
        'd',
        `M${f1(shX)} ${f1(shY + 1.1)}L${f1(offElbX)} ${f1(offElbY)}L${f1(offHandX)} ${f1(offHandY)}`
      );
    }

    const headX = hipX + Math.sin(torsoAngle) * 17.2;
    const headY = hipY - Math.cos(torsoAngle) * 17.2;
    if (headGroupRef.current) {
      headGroupRef.current.setAttribute(
        'transform',
        `translate(${f1(headX)}, ${f1(headY)}) rotate(${f1(torsoAngle * 24)})`
      );
    }
    if (bandanaTailsRef.current) {
      const flutter = Math.sin(idleMs * 0.018) * 0.35;
      bandanaTailsRef.current.setAttribute(
        'd',
        `M-4.8 -1.6L${f1(-12.5)} ${f1(-3.8 - flutter * 5)}M-4.9 -0.8L${f1(-12)} ${f1(0.4 - flutter * 4)}`
      );
    }

    // Carrying whip arm swinging forward/back while jogging
    const armAngle = 0.25 + stride * 0.32;
    const elbX = shX + Math.cos(armAngle) * 6.4;
    const elbY = shY + Math.sin(armAngle) * 6.4;
    const handX = elbX + Math.cos(armAngle + 0.35) * 6.2;
    const handY = elbY + Math.sin(armAngle + 0.35) * 6.2;
    const tip0X = handX + 3.2;
    const tip0Y = handY + 0.6;
    if (whipArmRef.current) {
      whipArmRef.current.setAttribute(
        'd',
        `M${f1(shX)} ${f1(shY + 0.8)}L${f1(elbX)} ${f1(elbY)}L${f1(handX)} ${f1(handY)}`
      );
    }
    if (whipHandleRef.current) {
      whipHandleRef.current.setAttribute('d', `M${f1(handX)} ${f1(handY)}L${f1(tip0X)} ${f1(tip0Y)}`);
    }
    if (whipRopeRef.current) {
      const trail = Math.sin(walkPhase - 0.8) * 3.5;
      whipRopeRef.current.setAttribute(
        'd',
        `M${f1(tip0X)} ${f1(tip0Y)}C${f1(tip0X - 6)} ${f1(tip0Y + 9 + trail * 0.4)} ${f1(tip0X - 18)} ${f1(tip0Y + 13 - trail * 0.5)} ${f1(tip0X - 28)} ${f1(tip0Y + 11 + trail)}`
      );
    }
    if (impactSparkRef.current) impactSparkRef.current.style.opacity = '0';
    if (crackTextRef.current) crackTextRef.current.style.opacity = '0';
  };

  // Paint one frame of the procedural stickman + continuous whip + damped-spring target
  const renderFrame = (u: number, idleMs: number, isResting: boolean, continuousLoop: boolean) => {
    const breath = Math.sin(idleMs * 0.0042);
    const idleWeight = continuousLoop
      ? 0
      : isResting
        ? 1
        : Math.max(0, 1 - Math.sin(u * Math.PI) * 1.8);
    const loopMul = continuousLoop ? 1 : 0;

    const lungeX =
      (isResting ? 0 : evalHermite(u, LUNGE_X_KEYS, -6.3 * loopMul)) + breath * 0.35 * idleWeight;
    const torsoAngle =
      (isResting ? TORSO_ANGLE_KEYS[0].v : evalHermite(u, TORSO_ANGLE_KEYS, -0.56 * loopMul)) +
      breath * 0.025 * idleWeight;
    const armAngle =
      (isResting ? ARM_ANGLE_KEYS[0].v : evalHermite(u, ARM_ANGLE_KEYS, -3.4 * loopMul)) +
      breath * 0.05 * idleWeight;
    const elbowBend =
      (isResting ? ELBOW_BEND_KEYS[0].v : evalHermite(u, ELBOW_BEND_KEYS, 0.41 * loopMul)) +
      breath * 0.03 * idleWeight;

    // 1. Hip, legs & ground shadow (with sprint run-up strides during u ∈ [0.04, 0.34])
    const runUpWeight =
      !isResting && u >= 0.04 && u <= 0.35
        ? Math.sin(((u - 0.04) / 0.31) * Math.PI)
        : 0;
    const runPhase = u * Math.PI * 10;
    const runBounce = Math.abs(Math.sin(runPhase)) * 2.1 * runUpWeight;
    const hipX = 24 + lungeX;
    const hipY = 30 - runBounce + breath * 0.25 * idleWeight;

    if (shadowRef.current) {
      shadowRef.current.setAttribute('cx', f1(hipX + 0.5));
      shadowRef.current.setAttribute('rx', f1(11 - runBounce * 1.1 + Math.abs(lungeX) * 0.22));
    }
    if (backLegRef.current) {
      const stride = Math.sin(runPhase) * 6.8 * runUpWeight;
      const lift = Math.max(0, -Math.cos(runPhase)) * 3.2 * runUpWeight;
      const bFootX = 14.5 + lungeX * 0.65 - stride;
      const bFootY = 40 - lift;
      const bKneeX = (hipX + bFootX) * 0.5 + 1.5 * runUpWeight - (1 - runUpWeight) * 1.0;
      const bKneeY = 35.4 - lift * 0.55 + lungeX * 0.06;
      backLegRef.current.setAttribute(
        'd',
        `M${f1(hipX - 0.6)} ${f1(hipY)}L${f1(bKneeX)} ${f1(bKneeY)}L${f1(bFootX)} ${f1(bFootY)}`
      );
    }
    if (frontLegRef.current) {
      const stride = Math.sin(runPhase) * 6.8 * runUpWeight;
      const lift = Math.max(0, Math.cos(runPhase)) * 3.2 * runUpWeight;
      const fFootX = 31.8 + lungeX * 0.72 + stride;
      const fFootY = 40 - lift;
      const fKneeX = (hipX + fFootX) * 0.5 + 2.4 * runUpWeight + (1 - runUpWeight) * 1.4;
      const fKneeY = 35.1 - lift * 0.55 - lungeX * 0.06;
      frontLegRef.current.setAttribute(
        'd',
        `M${f1(hipX + 0.6)} ${f1(hipY)}L${f1(fKneeX)} ${f1(fKneeY)}L${f1(fFootX)} ${f1(fFootY)}`
      );
    }

    // 2. Torso & head
    const torsoLen = 11.5;
    const shX = hipX + Math.sin(torsoAngle) * torsoLen;
    const shY = hipY - Math.cos(torsoAngle) * torsoLen;

    if (torsoRef.current) {
      torsoRef.current.setAttribute('d', `M${f1(hipX)} ${f1(hipY)}L${f1(shX)} ${f1(shY)}`);
    }

    if (offArmRef.current) {
      const offElbX = shX - 5.4 - lungeX * 0.45;
      const offElbY = shY + 4.0 + torsoAngle * 2.2;
      const offHandX = offElbX - 3.6 - lungeX * 0.35;
      const offHandY = offElbY - 1.8 - torsoAngle * 3.5;
      offArmRef.current.setAttribute(
        'd',
        `M${f1(shX)} ${f1(shY + 1.2)}L${f1(offElbX)} ${f1(offElbY)}L${f1(offHandX)} ${f1(offHandY)}`
      );
    }

    const headX = hipX + Math.sin(torsoAngle) * 17.2;
    const headY = hipY - Math.cos(torsoAngle) * 17.2;
    const headDeg = torsoAngle * (180 / Math.PI) * 0.55;

    if (headGroupRef.current) {
      headGroupRef.current.setAttribute(
        'transform',
        `translate(${f1(headX)}, ${f1(headY)}) rotate(${f1(headDeg)})`
      );
    }

    if (bandanaTailsRef.current) {
      const flutter =
        (isResting ? 0 : evalHermite(u, BANDANA_FLUTTER_KEYS)) +
        Math.sin(idleMs * 0.009) * 0.08;
      const tail1Y = -4.2 - flutter * 6.5;
      const tail2Y = 0.2 - flutter * 5.0;
      const tailLen = 6.2 + Math.max(0, -flutter) * 3.5;
      bandanaTailsRef.current.setAttribute(
        'd',
        `M-4.8 -1.6L${f1(-4.8 - tailLen)} ${f1(tail1Y)}M-4.9 -0.8L${f1(-4.9 - tailLen * 0.95)} ${f1(tail2Y)}`
      );
    }

    // 3. Whipping arm (2-bone forward kinematics) + attached whip handle
    const L1 = 6.5;
    const L2 = 6.5;
    const elbX = shX + Math.cos(armAngle) * L1;
    const elbY = shY + Math.sin(armAngle) * L1;
    const foreAngle = armAngle + elbowBend;
    const handX = elbX + Math.cos(foreAngle) * L2;
    const handY = elbY + Math.sin(foreAngle) * L2;
    const handleAngle = foreAngle - 0.14;
    const tip0X = handX + Math.cos(handleAngle) * 3.8;
    const tip0Y = handY + Math.sin(handleAngle) * 3.8;

    if (whipArmRef.current) {
      whipArmRef.current.setAttribute(
        'd',
        `M${f1(shX)} ${f1(shY + 0.8)}L${f1(elbX)} ${f1(elbY)}L${f1(handX)} ${f1(handY)}`
      );
    }
    if (whipHandleRef.current) {
      whipHandleRef.current.setAttribute(
        'd',
        `M${f1(handX)} ${f1(handY)}L${f1(tip0X)} ${f1(tip0Y)}`
      );
    }

    // 4. Single continuous whip rope ALWAYS anchored cleanly at (tip0X, tip0Y)
    if (whipRopeRef.current) {
      const swayX = Math.sin(idleMs * 0.0055) * 1.4 * idleWeight;
      const swayY = Math.cos(idleMs * 0.0045) * 0.9 * idleWeight;
      const c1x =
        (isResting ? WHIP_C1X_KEYS[0].v : evalHermite(u, WHIP_C1X_KEYS, -45 * loopMul)) +
        swayX * 0.4;
      const c1y =
        (isResting ? WHIP_C1Y_KEYS[0].v : evalHermite(u, WHIP_C1Y_KEYS, -42 * loopMul)) +
        swayY * 0.4;
      const c2x =
        (isResting ? WHIP_C2X_KEYS[0].v : evalHermite(u, WHIP_C2X_KEYS, -68 * loopMul)) +
        swayX * 0.7;
      const c2y =
        (isResting ? WHIP_C2Y_KEYS[0].v : evalHermite(u, WHIP_C2Y_KEYS, -14 * loopMul)) +
        swayY * 0.7;
      const endX =
        (isResting ? WHIP_ENDX_KEYS[0].v : evalHermite(u, WHIP_ENDX_KEYS, -68 * loopMul)) + swayX;
      const endY =
        (isResting ? WHIP_ENDY_KEYS[0].v : evalHermite(u, WHIP_ENDY_KEYS, -12 * loopMul)) + swayY;

      whipRopeRef.current.setAttribute(
        'd',
        `M${f1(tip0X)} ${f1(tip0Y)}C${f1(c1x)} ${f1(c1y)} ${f1(c2x)} ${f1(c2y)} ${f1(endX)} ${f1(endY)}`
      );
    }

    // 5. Impact spark & comic CRACK! pop (smooth envelopes locked to u = 0.53)
    const dtHit = isResting ? -1 : u - 0.53;
    if (impactSparkRef.current) {
      if (dtHit >= 0 && dtHit <= 0.24) {
        const p = dtHit / 0.24;
        const opacity = p < 0.18 ? p / 0.18 : 1 - (p - 0.18) / 0.82;
        const scale = p < 0.22 ? 0.25 + (p / 0.22) * 0.98 : 1.23 - ((p - 0.22) / 0.78) * 0.85;
        const rot = -16 + p * 54;
        impactSparkRef.current.style.opacity = opacity.toFixed(3);
        impactSparkRef.current.setAttribute(
          'transform',
          `translate(84.5, 21.5) scale(${scale.toFixed(3)}) rotate(${f1(rot)})`
        );
      } else {
        impactSparkRef.current.style.opacity = '0';
      }
    }

    if (crackTextRef.current) {
      if (dtHit >= 0.005 && dtHit <= 0.35) {
        const p = (dtHit - 0.005) / 0.345;
        const opacity = p < 0.16 ? p / 0.16 : p < 0.65 ? 1 : 1 - (p - 0.65) / 0.35;
        const dy = 3.5 - p * 10.5;
        const sc = p < 0.18 ? 0.75 + (p / 0.18) * 0.33 : 1.08 - ((p - 0.18) / 0.82) * 0.14;
        const sxText = !roamRef.current.enabled && facing === -1 ? -sc : sc;
        crackTextRef.current.style.opacity = opacity.toFixed(3);
        crackTextRef.current.setAttribute(
          'transform',
          `translate(77, ${f1(10.5 + dy)}) scale(${sxText.toFixed(3)}, ${sc.toFixed(3)})`
        );
      } else {
        crackTextRef.current.style.opacity = '0';
      }
    }

    // 6. Whipped target card: true damped harmonic spring recoil (only when docked or currently whipping engine-bar)
    const hittingEngineBar =
      !roamRef.current.enabled ||
      roamRef.current.targetEl === null ||
      roamRef.current.targetEl === targetCardRef.current;
    if (targetCardRef.current) {
      if (hittingEngineBar && dtHit > 0 && dtHit < 0.4) {
        const env = Math.exp(-10.5 * dtHit);
        const wave = Math.sin(dtHit * 34);
        const impulse = env * wave;
        const tx = impulse * 7.2;
        const sx = 1 - impulse * 0.055;
        const sy = 1 + impulse * 0.085;
        const skew = -impulse * 5.2;
        const rot = impulse * 0.95;
        targetCardRef.current.style.transform = `translate3d(${tx.toFixed(2)}px, 0, 0) scaleX(${sx.toFixed(4)}) scaleY(${sy.toFixed(4)}) skewX(${skew.toFixed(2)}deg) rotate(${rot.toFixed(2)}deg)`;
      } else {
        targetCardRef.current.style.transform = 'translate3d(0, 0, 0)';
      }
    }

    // 7. Smooth energy surge wave + face wince + sweat drop (no blinking border ring)
    if (hitRingRef.current) {
      hitRingRef.current.style.opacity = '0';
    }
    if (hitFlashRef.current) {
      hitFlashRef.current.style.opacity = '0';
    }

    if (surgeWaveRef.current) {
      if (dtHit >= 0 && dtHit <= 0.34) {
        const p = dtHit / 0.34;
        const op = p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.85;
        const pct = -100 + p * 220;
        surgeWaveRef.current.style.opacity = op.toFixed(3);
        surgeWaveRef.current.style.transform = `translate3d(${pct.toFixed(1)}%, 0, 0)`;
      } else {
        surgeWaveRef.current.style.opacity = '0';
      }
    }

    const winceStrength =
      dtHit >= 0 && dtHit <= 0.27
        ? dtHit < 0.03
          ? dtHit / 0.03
          : dtHit < 0.2
            ? 1
            : 1 - (dtHit - 0.2) / 0.07
        : 0;
    if (faceCalmRef.current) {
      faceCalmRef.current.style.opacity = (1 - winceStrength).toFixed(3);
    }
    if (faceWinceRef.current) {
      faceWinceRef.current.style.opacity = winceStrength.toFixed(3);
      const ws = 0.88 + winceStrength * 0.22;
      faceWinceRef.current.style.transform = `scale(${ws.toFixed(3)})`;
    }

    if (sweatRef.current) {
      if (dtHit >= 0 && dtHit <= 0.33) {
        const p = dtHit / 0.33;
        const op = p < 0.18 ? p / 0.18 : 1 - (p - 0.18) / 0.82;
        const sx = -2 + p * 7.5;
        const sy = 2 - p * 9.5 + p * p * 3.5;
        const sc = 0.55 + Math.sin(p * Math.PI) * 0.55;
        sweatRef.current.style.opacity = op.toFixed(3);
        sweatRef.current.style.transform = `translate3d(${sx.toFixed(2)}px, ${sy.toFixed(2)}px, 0) scale(${sc.toFixed(3)})`;
      } else {
        sweatRef.current.style.opacity = '0';
      }
    }

    if (progressBarRef.current) {
      const progressU = isResting ? 0 : u;
      const surge = dtHit > 0 && dtHit < 0.35 ? Math.sin((dtHit / 0.35) * Math.PI) : 0;
      const pct = -100 + progressU * 300 + surge * 38;
      const scx = 0.78 + surge * 0.52;
      progressBarRef.current.style.transform = `translate3d(${pct.toFixed(1)}%, 0, 0) scaleX(${scx.toFixed(3)})`;
    }
  };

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
    <button
      type="button"
      onClick={handleTurboBoost}
      aria-label="Boost stickman whip speed"
      title={
        turbo
          ? 'TURBO WHIPPING! Click again to keep boosting'
          : 'Click stickman for TURBO whip overdrive!'
      }
      style={!isRoaming && facing === -1 ? { transform: 'scaleX(-1)' } : undefined}
      className={`group relative shrink-0 ${
        isInlineCompact ? '-my-2' : '-mb-0.5'
      } flex items-end cursor-pointer pointer-events-auto focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)] rounded`}
    >
      {isTerminal ? (
        <div
          data-stickman-ascii="true"
          className={`font-mono text-[10.5px] leading-none text-[var(--accent)] whitespace-pre px-1 py-1 ${
            !reducedMotion ? 'stickman-ascii-lunge' : ''
          }`}
        >
          {turbo ? ' o/===*!' : ' o/~~>*'}
        </div>
      ) : (
        <svg
          width={compact || isInlineCompact ? 56 : 78}
          height={compact || isInlineCompact ? 28 : 38}
          viewBox="0 0 88 44"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className="overflow-visible text-[var(--text-primary)]"
        >
          {/* Ground shadow under stickman's feet */}
          <ellipse
            ref={shadowRef}
            cx="24.5"
            cy="41.5"
            rx="11"
            ry="2"
            fill="currentColor"
            opacity="0.14"
          />

          {/* Back planted leg */}
          <path
            ref={backLegRef}
            d="M23.4 30L18.2 35.4L14.5 40"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Front lunging leg */}
          <path
            ref={frontLegRef}
            d="M24.6 30L29.4 35.1L31.8 40"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Torso */}
          <path
            ref={torsoRef}
            d="M24 30L24.5 18.5"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />

          {/* Balance off-hand */}
          <path
            ref={offArmRef}
            d="M24.5 19.7L19.1 23.7L15.5 21.9"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Head + Determined Headband + Fluttering Tails */}
          <g ref={headGroupRef} transform="translate(24.7, 12.8)">
            <circle
              cx="0"
              cy="0"
              r="5.1"
              fill="var(--bg-canvas)"
              stroke="currentColor"
              strokeWidth="2.2"
            />
            <path
              d="M-4.7 -1.6C-2.4 -2.3 2.4 -2.3 4.7 -1.6"
              stroke="var(--accent)"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            <path
              ref={bandanaTailsRef}
              d="M-4.8 -1.6L-11 -4.2M-4.9 -0.8L-10.8 0.2"
              stroke="var(--accent)"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            {/* Focused eye facing right toward the target */}
            <circle cx="2.2" cy="0.3" r="0.95" fill="currentColor" />
            <path
              d="M0.8 -1.1L3.4 -0.5"
              stroke="currentColor"
              strokeWidth="1"
              strokeLinecap="round"
            />
          </g>

          {/* Whipping Arm (2-bone kinematics) */}
          <path
            ref={whipArmRef}
            d="M24.5 19.3L30.8 16.9L37.2 18.2"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Whip Handle Grip */}
          <path
            ref={whipHandleRef}
            d="M37.2 18.2L41 18.4"
            stroke="var(--accent)"
            strokeWidth="2.6"
            strokeLinecap="round"
          />

          {/* Single Continuous Living Whip Rope (always attached to handle tip!) */}
          <path
            ref={whipRopeRef}
            d="M41 18.4C46 25 43 32 52 34"
            stroke="var(--accent)"
            strokeWidth="2.05"
            strokeLinecap="round"
            fill="none"
          />

          {/* Impact Starburst at Whip Contact Point */}
          <g
            ref={impactSparkRef}
            style={{ opacity: 0 }}
            transform="translate(84.5, 21.5) scale(0.25)"
          >
            <path
              d="M0 -6L1.1 -2L5.1 -1.7L1.9 0.7L3.3 4.7L-0.1 2.3L-3.3 4.7L-2.1 0.7L-5.3 -1.7L-1.3 -2L0 -6Z"
              fill="#FBBF24"
              stroke="var(--accent)"
              strokeWidth="0.9"
            />
            <line x1="-7.5" y1="-7.5" x2="-4.5" y2="-4.5" stroke="var(--accent)" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="2.5" y1="-10" x2="1.5" y2="-6.5" stroke="#FBBF24" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="6.5" y1="-5.5" x2="4" y2="-3.3" stroke="var(--accent)" strokeWidth="1.4" strokeLinecap="round" />
          </g>

          {/* Tiny Comic Onomatopoeia Pop ("CRACK!" / "TURBO!") */}
          <text
            ref={crackTextRef}
            x="0"
            y="0"
            textAnchor="middle"
            fill="var(--accent)"
            fontSize="7.2"
            fontWeight="800"
            fontFamily="var(--font-mono, ui-monospace, monospace)"
            letterSpacing="0.04em"
            style={{ opacity: 0 }}
            transform="translate(77, 10.5)"
          >
            {displayCallout}
          </text>
        </svg>
      )}
    </button>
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
              <div
                ref={targetCardRef}
                data-stickman-target="true"
                data-whip-target="engine-bar"
                className="stickman-whip-target relative flex-1 min-w-0 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 shadow-xs overflow-hidden"
              >
              {/* GPU-composited accent border rim highlight on exact whip impact */}
              <span
                ref={hitRingRef}
                aria-hidden="true"
                style={{ opacity: 0 }}
                className="pointer-events-none absolute inset-0 rounded-[var(--radius-sm)] ring-1 ring-inset ring-[var(--accent)]"
              />

              {/* Left-edge hot impact flash rim right where the whip tip lands */}
              <span
                ref={hitFlashRef}
                aria-hidden="true"
                style={{ opacity: 0 }}
                className="pointer-events-none absolute left-0 top-0 bottom-0 w-1.5 rounded-l-[var(--radius-sm)] bg-gradient-to-r from-[var(--accent)] via-amber-400/80 to-transparent"
              />

              {/* Turbo speed-surge wave shooting across the bar upon each whip crack */}
              <span
                ref={surgeWaveRef}
                aria-hidden="true"
                style={{ opacity: 0 }}
                className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-[var(--accent)]/20 to-transparent"
              />

              {/* Mini sweating AI worker badge + live status */}
              <div className="relative z-10 flex items-center gap-2 min-w-0">
                {/* Tiny worker face that winces (><) on exact impact */}
                <span
                  aria-hidden="true"
                  className="relative shrink-0 inline-flex items-center justify-center w-5 h-5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] font-mono text-[9.5px] font-bold text-[var(--text-primary)]"
                >
                  <span ref={faceCalmRef}>••</span>
                  <span
                    ref={faceWinceRef}
                    style={{ opacity: 0 }}
                    className="absolute inset-0 inline-flex items-center justify-center text-[var(--accent)]"
                  >
                    &gt;&lt;
                  </span>
                </span>

                <div className="min-w-0 flex items-center gap-1.5 text-[11px]">
                  <span className="font-mono font-semibold text-[var(--text-primary)] truncate">
                    {shortModel}
                  </span>
                  {!compact && (
                    <>
                      <span className="text-[var(--text-muted)]" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-[var(--text-secondary)] truncate">
                        {displayPhaseLabel}
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Right side: live turbo progress bar + flying sweat drop + quick off button */}
              <div className="relative z-10 flex items-center gap-2 shrink-0">
                {!compact && (
                  <div className="relative w-20 h-1.5 rounded-full bg-[var(--border-subtle)]/70 overflow-hidden">
                    <div
                      ref={progressBarRef}
                      className="h-full w-1/2 rounded-full bg-[var(--accent)] will-change-transform"
                    />
                  </div>
                )}

                {/* Flying sweat droplet popping off on whip hit */}
                {!reducedMotion && (
                  <svg
                    ref={sweatRef}
                    width="12"
                    height="12"
                    viewBox="0 0 12 12"
                    fill="none"
                    aria-hidden="true"
                    style={{ opacity: 0 }}
                    className="shrink-0 will-change-transform"
                  >
                    <path
                      d="M6 1.5C6 1.5 9.2 5.4 9.2 7.5C9.2 9.3 7.8 10.6 6 10.6C4.2 10.6 2.8 9.3 2.8 7.5C2.8 5.4 6 1.5 6 1.5Z"
                      fill="#38BDF8"
                      fillOpacity="0.85"
                    />
                  </svg>
                )}

                {onDisable && (
                  <button
                    type="button"
                    onClick={onDisable}
                    aria-label="Turn off stickman whip animation"
                    title="Hide stickman whip (toggle back on anytime in the top utility bar)"
                    className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
