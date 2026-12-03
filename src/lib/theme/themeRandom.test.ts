import { describe, expect, it } from 'vitest';
import { BUILTIN_THEMES } from '../../types/theme';
import { sanitizeFx } from './themeFx';
import { contrastRatio, randomizeTheme } from './themeRandom';

const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const base = { ...BUILTIN_THEMES[0], fx: { pattern: 'dots' as const } };

describe('randomizeTheme', () => {
  it('makes readable palettes and valid fx', () => {
    for (let s = 1; s < 60; s++) {
      const t = randomizeTheme(base, { palette: false, fx: false, fonts: false }, seeded(s));
      expect(contrastRatio(t.palette.textPrimary, t.palette.bgCanvas)).toBeGreaterThanOrEqual(4.5);
      expect(sanitizeFx(t.fx)).toEqual(t.fx);
    }
  });

  it('leaves locked parts alone', () => {
    const t = randomizeTheme(base, { palette: true, fx: true, fonts: true }, seeded(7));
    expect(t.palette).toEqual(base.palette);
    expect(t.fx).toEqual(base.fx);
    expect(t.fontUI).toBe(base.fontUI);
    const onlyFx = randomizeTheme(base, { palette: true, fx: false, fonts: true }, seeded(7));
    expect(onlyFx.palette).toEqual(base.palette);
    expect(onlyFx.fx).not.toEqual(base.fx);
  });

  it('measures contrast', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 0);
    expect(contrastRatio('#777777', '#777777')).toBe(1);
  });
});
