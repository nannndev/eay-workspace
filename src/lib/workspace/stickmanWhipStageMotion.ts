export interface HermiteKey {
  t: number;
  v: number;
  /** Tangent dv/dt (optional; defaults to 0 for smooth ease-in-out) */
  m?: number;
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * C1-continuous Cubic Hermite spline evaluator over normalized phase u in [0, 1].
 * Guarantees smooth position AND velocity across every waypoint and loop seam.
 */
export function evalHermite(u: number, keys: readonly HermiteKey[], seamTangent = 0): number {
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
export const LUNGE_X_KEYS: readonly HermiteKey[] = [
  { t: 0.0, v: 0, m: 0 },
  { t: 0.11, v: -10.5, m: 0 },
  { t: 0.26, v: -3.2, m: 42 },
  { t: 0.36, v: -1.6, m: 0 },
  { t: 0.47, v: 1.4, m: 36 },
  { t: 0.54, v: 4.2, m: 4 },
  { t: 0.68, v: 2.0, m: -10 },
  { t: 1.0, v: 0, m: 0 },
];

export const TORSO_ANGLE_KEYS: readonly HermiteKey[] = [
  { t: 0.0, v: 0.04, m: 0 },
  { t: 0.11, v: -0.1, m: 0 },
  { t: 0.24, v: 0.28, m: 0.4 },
  { t: 0.36, v: -0.26, m: 0 },
  { t: 0.47, v: 0.06, m: 3.4 },
  { t: 0.54, v: 0.28, m: 0.3 },
  { t: 0.68, v: 0.14, m: -0.6 },
  { t: 1.0, v: 0.04, m: 0 },
];

export const ARM_ANGLE_KEYS: readonly HermiteKey[] = [
  { t: 0.0, v: -0.26, m: 0 },
  { t: 0.36, v: -1.96, m: 0 },
  { t: 0.47, v: -0.88, m: 12.5 },
  { t: 0.54, v: 0.1, m: 4.0 },
  { t: 0.68, v: 0.4, m: 0 },
  { t: 1.0, v: -0.26, m: 0 },
];

export const ELBOW_BEND_KEYS: readonly HermiteKey[] = [
  { t: 0.0, v: 0.42, m: 0 },
  { t: 0.36, v: 0.62, m: 0 },
  { t: 0.47, v: 0.32, m: -3.2 },
  { t: 0.54, v: 0.06, m: 0 },
  { t: 0.68, v: 0.34, m: 0.8 },
  { t: 1.0, v: 0.42, m: 0 },
];

// Single continuous whip rope control points (c1, c2, end), always attached to live hand tip (tip0X, tip0Y)
export const WHIP_C1X_KEYS: readonly HermiteKey[] = [
  { t: 0.0, v: 46, m: 0 },
  { t: 0.2, v: 26, m: -95 },
  { t: 0.36, v: 9, m: 0 },
  { t: 0.47, v: 50, m: 170 },
  { t: 0.54, v: 59, m: 30 },
  { t: 0.68, v: 53, m: -26 },
  { t: 1.0, v: 46, m: 0 },
];

export const WHIP_C1Y_KEYS: readonly HermiteKey[] = [
  { t: 0.0, v: 25, m: 0 },
  { t: 0.2, v: 8, m: -75 },
  { t: 0.36, v: 1.5, m: 0 },
  { t: 0.47, v: 4, m: 75 },
  { t: 0.54, v: 13.5, m: 90 },
  { t: 0.68, v: 32, m: 0 },
  { t: 1.0, v: 25, m: 0 },
];

export const WHIP_C2X_KEYS: readonly HermiteKey[] = [
  { t: 0.0, v: 43, m: 0 },
  { t: 0.2, v: 19, m: -105 },
  { t: 0.36, v: 3.5, m: 0 },
  { t: 0.47, v: 51, m: 240 },
  { t: 0.54, v: 68, m: 55 },
  { t: 0.68, v: 59, m: -55 },
  { t: 1.0, v: 43, m: 0 },
];

export const WHIP_C2Y_KEYS: readonly HermiteKey[] = [
  { t: 0.0, v: 32, m: 0 },
  { t: 0.2, v: 20, m: -65 },
  { t: 0.36, v: 13, m: 0 },
  { t: 0.47, v: 17.5, m: 85 },
  { t: 0.54, v: 27.5, m: 35 },
  { t: 0.68, v: 28, m: 12 },
  { t: 1.0, v: 32, m: 0 },
];

export const WHIP_ENDX_KEYS: readonly HermiteKey[] = [
  { t: 0.0, v: 52, m: 0 },
  { t: 0.2, v: 27, m: -120 },
  { t: 0.36, v: 10.5, m: 0 },
  { t: 0.47, v: 62, m: 310 },
  { t: 0.54, v: 84.5, m: 0 },
  { t: 0.68, v: 66, m: -75 },
  { t: 1.0, v: 52, m: 0 },
];

export const WHIP_ENDY_KEYS: readonly HermiteKey[] = [
  { t: 0.0, v: 34, m: 0 },
  { t: 0.2, v: 27, m: -42 },
  { t: 0.36, v: 21, m: 0 },
  { t: 0.47, v: 14.5, m: 35 },
  { t: 0.54, v: 22, m: 65 },
  { t: 0.68, v: 33.5, m: 0 },
  { t: 1.0, v: 34, m: 0 },
];

export const BANDANA_FLUTTER_KEYS: readonly HermiteKey[] = [
  { t: 0.0, v: 0, m: 0 },
  { t: 0.36, v: 0.24, m: 0 },
  { t: 0.54, v: -0.34, m: 0 },
  { t: 0.74, v: 0.08, m: 0 },
  { t: 1.0, v: 0, m: 0 },
];

export function formatShortModel(model?: string): string {
  if (!model) return 'AI Worker';
  const cleaned = model.replace(/^(agent|combo|provider)\//i, '');
  return cleaned.length > 22 ? `${cleaned.slice(0, 20)}…` : cleaned;
}

export function f1(n: number): string {
  return n.toFixed(1);
}
