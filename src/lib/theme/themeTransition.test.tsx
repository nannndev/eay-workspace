// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BUILTIN_THEMES, DEFAULT_APPEARANCE } from '../../types/theme';
import {
  clampTransitionDuration,
  parseCubicBezierInput,
  resolveTransitionDuration,
  resolveTransitionEasing,
  runWholeUiThemeTransition,
  sanitizeBezierTuple,
} from './themeTransition';
import { ThemeAppearanceTab } from '../../components/theme/ThemeAppearanceTab';

const originalStartViewTransition = Object.getOwnPropertyDescriptor(
  document,
  'startViewTransition'
);
const originalAnimate = document.documentElement.animate;
const originalMatchMedia = window.matchMedia;

function mockMatchMedia(reduced = false) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: reduced && query.includes('prefers-reduced-motion'),
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

afterEach(() => {
  cleanup();
  if (originalStartViewTransition) {
    Object.defineProperty(document, 'startViewTransition', originalStartViewTransition);
  } else {
    Reflect.deleteProperty(document, 'startViewTransition');
  }
  document.documentElement.animate = originalAnimate;
  window.matchMedia = originalMatchMedia;
  document.documentElement.classList.remove('theme-transitioning');
  document.documentElement.removeAttribute('data-vt-active');
  document.documentElement.style.removeProperty('--vt-duration');
  document.documentElement.style.removeProperty('--vt-easing');
  vi.restoreAllMocks();
});

describe('themeTransition duration & curve preferences', () => {
  it('uses an unrushed default duration and clamps out-of-range durations', () => {
    expect(DEFAULT_APPEARANCE.transitionDurationMs).toBe(1250);
    expect(clampTransitionDuration(undefined)).toBe(1250);
    expect(clampTransitionDuration(100)).toBe(400);
    expect(clampTransitionDuration(5000)).toBe(2500);
    expect(resolveTransitionDuration('diamond-burst', 'fluid', 1800)).toBe(1800);
    expect(resolveTransitionDuration('diamond-burst', 'snappy', 1000)).toBe(780);
  });

  it('sanitizes x1/x2 into [0,1] while preserving y overshoot and parses cubic-bezier strings', () => {
    expect(sanitizeBezierTuple([-0.4, 1.4, 1.5, -0.3])).toEqual([0, 1.4, 1, -0.3]);
    expect(parseCubicBezierInput('cubic-bezier(0.32, 0.72, 0.18, 1)')).toEqual([
      0.32, 0.72, 0.18, 1,
    ]);
    expect(parseCubicBezierInput('0.15, 1.25, 0.4, 1')).toEqual([0.15, 1.25, 0.4, 1]);
    expect(parseCubicBezierInput('invalid curve')).toBeNull();
    expect(parseCubicBezierInput('0.1, 0.2, 0.3')).toBeNull();

    expect(resolveTransitionEasing('apple-silk')).toBe('cubic-bezier(0.25, 0.9, 0.25, 1)');
    expect(resolveTransitionEasing('custom', [0.12, 1.2, 0.28, 1])).toBe(
      'cubic-bezier(0.12, 1.2, 0.28, 1)'
    );
  });

  it('applies configured duration and custom curve easing to View Transition WAAPI animations', async () => {
    mockMatchMedia(false);
    const animateSpy = vi.fn();
    document.documentElement.animate = animateSpy;
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      writable: true,
      value: (cb: () => void) => {
        cb();
        return {
          ready: Promise.resolve(),
          finished: Promise.resolve(),
          updateCallbackDone: Promise.resolve(),
          skipTransition: vi.fn(),
          types: new Set<string>(),
        };
      },
    });

    const onCommit = vi.fn();
    runWholeUiThemeTransition({
      pattern: 'radial-ripple',
      motionPreset: 'fluid',
      durationMs: 1950,
      transitionCurve: 'custom',
      customTransitionBezier: [0.18, 1.15, 0.24, 1],
      onCommit,
    });

    expect(onCommit).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(animateSpy).toHaveBeenCalledTimes(2));

    const newOpts = animateSpy.mock.calls[0][1] as KeyframeAnimationOptions;
    const oldOpts = animateSpy.mock.calls[1][1] as KeyframeAnimationOptions;
    expect(newOpts.duration).toBe(1950);
    expect(newOpts.easing).toBe('cubic-bezier(0.18, 1.15, 0.24, 1)');
    expect(oldOpts.duration).toBe(1950);
    expect(oldOpts.easing).toBe('cubic-bezier(0.18, 1.15, 0.24, 1)');
  });

  it('sets --vt-duration and --vt-easing CSS variables in fallback transition mode', () => {
    mockMatchMedia(false);
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      writable: true,
      value: undefined,
    });
    const onCommit = vi.fn();

    runWholeUiThemeTransition({
      pattern: 'hex-portal',
      motionPreset: 'fluid',
      durationMs: 1650,
      transitionCurve: 'spring-bounce',
      onCommit,
    });

    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(document.documentElement.classList.contains('theme-transitioning')).toBe(true);
    expect(document.documentElement.style.getPropertyValue('--vt-duration')).toBe('1650ms');
    expect(document.documentElement.style.getPropertyValue('--vt-easing')).toBe(
      'cubic-bezier(0.34, 1.35, 0.42, 1)'
    );
  });

  it('allows updating duration presets, easing curve presets, and custom cubic-bezier input in ThemeAppearanceTab', async () => {
    const onUpdateAppearance = vi.fn();
    const onPreviewTransition = vi.fn();

    render(
      <ThemeAppearanceTab
        activeTheme={BUILTIN_THEMES[0]}
        appearance={DEFAULT_APPEARANCE}
        onUpdateAppearance={onUpdateAppearance}
        onPreviewTransition={onPreviewTransition}
      />
    );

    expect(screen.getByText('Transition Speed & Duration')).toBeTruthy();
    expect(screen.getByText('Easing Curve Preference')).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: /Cinema · 2200ms/i }));
    expect(onUpdateAppearance).toHaveBeenCalledWith({ transitionDurationMs: 2200 });
    expect(onPreviewTransition).toHaveBeenCalledWith(
      DEFAULT_APPEARANCE.themeTransition,
      expect.any(Object),
      { transitionDurationMs: 2200 }
    );

    await userEvent.click(screen.getByRole('button', { name: /Spring Elastic/i }));
    expect(onUpdateAppearance).toHaveBeenCalledWith({ transitionCurve: 'spring-bounce' });
    expect(onPreviewTransition).toHaveBeenCalledWith(
      DEFAULT_APPEARANCE.themeTransition,
      expect.any(Object),
      { transitionCurve: 'spring-bounce' }
    );

    const input = screen.getByLabelText(/CSS.*value/i) as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'cubic-bezier(0.15, 0.85, 0.25, 1)' } });
    expect(onUpdateAppearance).toHaveBeenCalledWith({
      transitionCurve: 'custom',
      customTransitionBezier: [0.15, 0.85, 0.25, 1],
    });
  });

  it('uses pure GPU opacity keyframes for cross-fade and defers onAfterCapture until finished', async () => {
    mockMatchMedia(false);
    const animateSpy = vi.fn();
    document.documentElement.animate = animateSpy;

    let resolveFinished!: () => void;
    const finishedPromise = new Promise<void>((res) => {
      resolveFinished = res;
    });

    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      writable: true,
      value: (cb: () => void) => {
        cb();
        return {
          ready: Promise.resolve(),
          finished: finishedPromise,
          updateCallbackDone: Promise.resolve(),
          skipTransition: vi.fn(),
          types: new Set<string>(),
        };
      },
    });

    const onCommit = vi.fn();
    const onAfterCapture = vi.fn();
    runWholeUiThemeTransition({
      pattern: 'cross-fade',
      motionPreset: 'fluid',
      durationMs: 600,
      onCommit,
      onAfterCapture,
    });

    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onAfterCapture).not.toHaveBeenCalled();

    await waitFor(() => expect(animateSpy).toHaveBeenCalledTimes(2));
    expect(animateSpy.mock.calls[0][0]).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    expect(animateSpy.mock.calls[1][0]).toEqual([{ opacity: 1 }, { opacity: 0 }]);

    resolveFinished();
    await waitFor(() => expect(onAfterCapture).toHaveBeenCalledTimes(1));
  });
});
