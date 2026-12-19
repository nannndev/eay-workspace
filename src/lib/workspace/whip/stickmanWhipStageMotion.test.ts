import { describe, expect, it } from 'vitest';
import {
  ARM_ANGLE_KEYS,
  BANDANA_FLUTTER_KEYS,
  ELBOW_BEND_KEYS,
  HermiteKey,
  LUNGE_X_KEYS,
  TORSO_ANGLE_KEYS,
  WHIP_C1X_KEYS,
  WHIP_C1Y_KEYS,
  WHIP_C2X_KEYS,
  WHIP_C2Y_KEYS,
  WHIP_ENDX_KEYS,
  WHIP_ENDY_KEYS,
  clamp,
  evalHermite,
  f1,
  formatShortModel,
} from './stickmanWhipStageMotion';

describe('clamp', () => {
  it('bounds a value to the range', () => {
    expect(clamp(-1, 0, 1)).toBe(0);
    expect(clamp(2, 0, 1)).toBe(1);
    expect(clamp(0.5, 0, 1)).toBe(0.5);
  });
});

describe('evalHermite', () => {
  const linear: HermiteKey[] = [
    { t: 0, v: 0 },
    { t: 1, v: 10 },
  ];

  it('hits every key value exactly', () => {
    for (const k of LUNGE_X_KEYS) expect(evalHermite(k.t, LUNGE_X_KEYS)).toBeCloseTo(k.v, 10);
  });

  it('eases between keys with zero tangents and clamps the phase', () => {
    expect(evalHermite(0.5, linear)).toBeCloseTo(5, 10);
    expect(evalHermite(0.25, linear)).toBeCloseTo(1.5625, 10);
    expect(evalHermite(-1, linear)).toBe(0);
    expect(evalHermite(2, linear)).toBe(10);
  });

  it('uses the seam tangent on the outer segments', () => {
    expect(evalHermite(0.25, linear, 10)).toBeCloseTo(2.5, 10);
  });

  it('returns the later value for zero-length segments', () => {
    const keys: HermiteKey[] = [
      { t: 0.5, v: 1 },
      { t: 0.5, v: 2 },
      { t: 1, v: 3 },
    ];
    expect(evalHermite(0.5, keys)).toBe(2);
    expect(evalHermite(0.1, keys)).toBe(3);
  });

  it('keeps every track seamless across the loop', () => {
    const tracks = [
      LUNGE_X_KEYS, TORSO_ANGLE_KEYS, ARM_ANGLE_KEYS, ELBOW_BEND_KEYS, WHIP_C1X_KEYS, WHIP_C1Y_KEYS,
      WHIP_C2X_KEYS, WHIP_C2Y_KEYS, WHIP_ENDX_KEYS, WHIP_ENDY_KEYS, BANDANA_FLUTTER_KEYS,
    ];
    for (const keys of tracks) {
      expect(keys[0].t).toBe(0);
      expect(keys[keys.length - 1].t).toBe(1);
      expect(evalHermite(0, keys)).toBeCloseTo(evalHermite(1, keys), 10);
    }
  });
});

describe('formatShortModel', () => {
  it('defaults, strips known prefixes and truncates long names', () => {
    expect(formatShortModel()).toBe('AI Worker');
    expect(formatShortModel('Agent/coder')).toBe('coder');
    expect(formatShortModel('provider/gpt')).toBe('gpt');
    expect(formatShortModel('a'.repeat(22))).toBe('a'.repeat(22));
    expect(formatShortModel('b'.repeat(23))).toBe(`${'b'.repeat(20)}…`);
  });
});

describe('f1', () => {
  it('formats with one decimal', () => {
    expect(f1(1)).toBe('1.0');
    expect(f1(2.36)).toBe('2.4');
  });
});
