import type React from 'react';
import {
  ARM_ANGLE_KEYS,
  BANDANA_FLUTTER_KEYS,
  ELBOW_BEND_KEYS,
  LUNGE_X_KEYS,
  TORSO_ANGLE_KEYS,
  WHIP_C1X_KEYS,
  WHIP_C1Y_KEYS,
  WHIP_C2X_KEYS,
  WHIP_C2Y_KEYS,
  WHIP_ENDX_KEYS,
  WHIP_ENDY_KEYS,
  evalHermite,
  f1,
} from './stickmanWhipStageMotion';

export interface StickmanWhipFrameRendererDeps {
  shadowRef: React.RefObject<SVGEllipseElement | null>;
  backLegRef: React.RefObject<SVGPathElement | null>;
  frontLegRef: React.RefObject<SVGPathElement | null>;
  torsoRef: React.RefObject<SVGPathElement | null>;
  offArmRef: React.RefObject<SVGPathElement | null>;
  headGroupRef: React.RefObject<SVGGElement | null>;
  bandanaTailsRef: React.RefObject<SVGPathElement | null>;
  whipArmRef: React.RefObject<SVGPathElement | null>;
  whipHandleRef: React.RefObject<SVGPathElement | null>;
  whipRopeRef: React.RefObject<SVGPathElement | null>;
  impactSparkRef: React.RefObject<SVGGElement | null>;
  crackTextRef: React.RefObject<SVGTextElement | null>;
  targetCardRef: React.RefObject<HTMLDivElement | null>;
  hitRingRef: React.RefObject<HTMLSpanElement | null>;
  hitFlashRef: React.RefObject<HTMLSpanElement | null>;
  surgeWaveRef: React.RefObject<HTMLSpanElement | null>;
  faceCalmRef: React.RefObject<HTMLSpanElement | null>;
  faceWinceRef: React.RefObject<HTMLSpanElement | null>;
  sweatRef: React.RefObject<SVGSVGElement | null>;
  progressBarRef: React.RefObject<HTMLDivElement | null>;
  roamRef: React.RefObject<{ enabled: boolean; targetEl: HTMLElement | null }>;
  facing: 1 | -1;
}

/** Builds the per-frame painters for StickmanWhipStage; they mutate the given refs directly. */
export function createStickmanWhipFrameRenderers({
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
}: StickmanWhipFrameRendererDeps) {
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

  return { renderWalkFrame, renderFrame };
}
