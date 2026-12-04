// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { BUILTIN_THEMES } from '../../types/theme';
import { applyThemeFx, computeFx, sanitizeFx } from './themeFx';

const p = BUILTIN_THEMES[0].palette;

describe('sanitizeFx', () => {
  it('keeps known values, clamps numbers, drops everything else', () => {
    expect(
      sanitizeFx({
        pattern: 'hex',
        gradient: 'conic',
        patternSize: 500,
        patternColor: 'red;}body{display:none',
        selection: '#aabbcc',
        borderWidth: 3,
        shadow: 'glow',
        extra: 'x',
      })
    ).toEqual({ gradient: 'conic', patternSize: 96, selection: '#AABBCC', shadow: 'glow' });
    expect(sanitizeFx({ pattern: 'nope' })).toBeUndefined();
    expect(sanitizeFx('x')).toBeUndefined();
  });
});

describe('computeFx', () => {
  it('builds surface layers for every pattern and gradient', () => {
    for (const pattern of ['dots', 'grid', 'blueprint', 'stripes', 'crosshatch', 'checker', 'waves', 'halftone', 'topo', 'scanlines', 'noise']) {
      const { vars, data } = computeFx({ pattern, gradient: 'mesh' }, p);
      expect(data.fxSurface).toBe('on');
      // One size per image layer, or CSS cycles the sizes and tiles the gradients.
      const images = vars['--fx-surface-image'].match(/(?:^|, )(?:[a-z-]+-gradient|url)\(/g)!.length;
      expect(vars['--fx-surface-size'].split(', ').length).toBe(images);
    }
    expect(computeFx({}, p)).toEqual({ vars: {}, data: {} });
  });

  it('maps borders, shadows, icons and chrome options', () => {
    const { vars, data } = computeFx(
      { borderWidth: 0, borderStyle: 'glow', shadow: 'hard', iconStyle: 'duotone', iconStroke: 'bold', caret: 'accent', scrollbar: 'hidden', focusRing: 'glow' },
      { ...p, accentSecondary: '#00FF00' }
    );
    expect(vars['--border-subtle']).toBe('transparent');
    expect(vars['--fx-card-shadow']).toContain(p.borderStrong);
    expect(vars['--icon-add']).toBe(p.accent);
    expect(vars['--icon-agents']).toBe('#00FF00');
    expect(vars['--fx-caret']).toBe(p.accent);
    expect(data).toMatchObject({ fxCard: 'on', fxIconStroke: 'bold', fxCaret: 'on', fxScrollbar: 'hidden', fxFocus: 'glow' });
  });
});

describe('applyThemeFx', () => {
  it('clears the previous theme effects and skips terminal chrome', () => {
    const root = document.createElement('div');
    applyThemeFx(root, { pattern: 'dots', iconStyle: 'accent' }, p, true);
    expect(root.dataset.fxSurface).toBe('on');
    expect(root.style.getPropertyValue('--icon-add')).toBe(p.accent);
    applyThemeFx(root, undefined, p, true);
    expect(root.dataset.fxSurface).toBeUndefined();
    expect(root.style.getPropertyValue('--icon-add')).toBe('');
    expect(applyThemeFx(root, { pattern: 'dots' }, p, false).hasPattern).toBe(false);
    expect(root.dataset.fxSurface).toBeUndefined();
  });
});
