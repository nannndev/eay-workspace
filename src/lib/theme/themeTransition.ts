import { flushSync } from 'react-dom';
import {
  CubicBezierTuple,
  DEFAULT_APPEARANCE,
  MotionPreset,
  ThemeTransitionCurvePreset,
  ThemeTransitionPattern,
  TRANSITION_CURVE_PRESETS,
} from '../../types/theme';

export type ConcreteTransitionPattern = Exclude<ThemeTransitionPattern, 'random' | 'none'>;

export const MIN_TRANSITION_DURATION_MS = 400;
export const MAX_TRANSITION_DURATION_MS = 2500;
export const DEFAULT_TRANSITION_DURATION_MS = DEFAULT_APPEARANCE.transitionDurationMs;

export const RANDOM_TRANSITION_POOL: ConcreteTransitionPattern[] = [
  'diamond-burst',
  'hex-portal',
  'star-burst',
  'stepped-cascade',
  'split-curtain',
  'diagonal-weave',
  'pixel-curtain',
  'iris-grid',
  'radial-ripple',
];

export const TRANSITION_PATTERN_LABELS: Record<ThemeTransitionPattern, string> = {
  random: 'Random Pattern',
  'diamond-burst': 'Diamond Prism',
  'hex-portal': 'Hexagon Aperture',
  'star-burst': 'Starburst Facet',
  'stepped-cascade': 'Stepped Cascade',
  'split-curtain': 'Chevron Blade',
  'diagonal-weave': 'Diagonal Sweep',
  'pixel-curtain': 'Shutter Frame',
  'iris-grid': 'Iris Circle',
  'radial-ripple': 'Fluid Bloom',
  none: 'Instant',
};

export interface WholeUiTransitionOptions {
  pattern: ThemeTransitionPattern;
  motionPreset: MotionPreset;
  durationMs?: number;
  transitionCurve?: ThemeTransitionCurvePreset;
  customTransitionBezier?: CubicBezierTuple;
  origin?: { x: number; y: number };
  accentColor?: string;
  onCommit: () => void;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function clampTransitionDuration(ms?: number): number {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) {
    return DEFAULT_TRANSITION_DURATION_MS;
  }
  return Math.round(clamp(ms, MIN_TRANSITION_DURATION_MS, MAX_TRANSITION_DURATION_MS));
}

export function sanitizeBezierTuple(tuple?: readonly number[]): CubicBezierTuple {
  if (!Array.isArray(tuple) || tuple.length < 4) {
    return [...DEFAULT_APPEARANCE.customTransitionBezier];
  }
  const [rawX1, rawY1, rawX2, rawY2] = tuple;
  if (![rawX1, rawY1, rawX2, rawY2].every((v) => typeof v === 'number' && Number.isFinite(v))) {
    return [...DEFAULT_APPEARANCE.customTransitionBezier];
  }
  return [
    round2(clamp(rawX1, 0, 1)),
    round2(clamp(rawY1, -0.6, 1.6)),
    round2(clamp(rawX2, 0, 1)),
    round2(clamp(rawY2, -0.6, 1.6)),
  ];
}

export function formatCubicBezier(tuple: CubicBezierTuple): string {
  const [x1, y1, x2, y2] = sanitizeBezierTuple(tuple);
  return `cubic-bezier(${x1}, ${y1}, ${x2}, ${y2})`;
}

export function parseCubicBezierInput(raw: string): CubicBezierTuple | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const wrapped = trimmed.match(/^cubic-bezier\s*\(([^)]+)\)$/i);
  const inner = wrapped ? wrapped[1] : trimmed;
  const parts = inner
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isFinite(n))) return null;
  return sanitizeBezierTuple(nums);
}

export function resolveTransitionBezierTuple(
  curve: ThemeTransitionCurvePreset = DEFAULT_APPEARANCE.transitionCurve,
  customBezier?: CubicBezierTuple
): CubicBezierTuple {
  if (curve === 'custom') {
    return sanitizeBezierTuple(customBezier);
  }
  const found = TRANSITION_CURVE_PRESETS.find((preset) => preset.id === curve);
  return found ? [...found.bezier] : [...TRANSITION_CURVE_PRESETS[0].bezier];
}

export function resolveTransitionEasing(
  curve: ThemeTransitionCurvePreset = DEFAULT_APPEARANCE.transitionCurve,
  customBezier?: CubicBezierTuple
): string {
  return formatCubicBezier(resolveTransitionBezierTuple(curve, customBezier));
}

export function resolveTransitionDuration(
  _pattern: ConcreteTransitionPattern,
  motionPreset: MotionPreset,
  configuredDurationMs?: number
): number {
  const base = clampTransitionDuration(configuredDurationMs);
  const speedFactor = motionPreset === 'snappy' ? 0.78 : 1;
  return Math.max(320, Math.round(base * speedFactor));
}

type DocumentWithViewTransition = Document & {
  startViewTransition?: (callback: () => void | Promise<void>) => {
    ready: Promise<void>;
    finished: Promise<void>;
    updateCallbackDone: Promise<void>;
  };
};

let lastRandomPattern: ConcreteTransitionPattern | null = null;
let activeFallbackTimer: number | null = null;
let activeRootAnim: Animation | null = null;

function pickRandomPattern(): ConcreteTransitionPattern {
  const candidates = RANDOM_TRANSITION_POOL.filter((p) => p !== lastRandomPattern);
  const chosen = candidates[Math.floor(Math.random() * candidates.length)] || 'diamond-burst';
  lastRandomPattern = chosen;
  return chosen;
}

function buildRegularPolygon(
  cx: number,
  cy: number,
  radius: number,
  sides: number,
  offsetDeg: number
): string {
  const pts: string[] = [];
  for (let i = 0; i < sides; i++) {
    const rad = ((offsetDeg + (360 / sides) * i) * Math.PI) / 180;
    const px = Math.round(cx + radius * Math.cos(rad));
    const py = Math.round(cy + radius * Math.sin(rad));
    pts.push(`${px}px ${py}px`);
  }
  return `polygon(${pts.join(', ')})`;
}

function buildStarPolygon(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  points: number,
  offsetDeg: number
): string {
  const pts: string[] = [];
  const total = points * 2;
  for (let i = 0; i < total; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const rad = ((offsetDeg + (360 / total) * i) * Math.PI) / 180;
    const px = Math.round(cx + r * Math.cos(rad));
    const py = Math.round(cy + r * Math.sin(rad));
    pts.push(`${px}px ${py}px`);
  }
  return `polygon(${pts.join(', ')})`;
}

function buildSteppedPolygon(edges: [number, number, number, number, number]): string {
  const [e0, e1, e2, e3, e4] = edges;
  return `polygon(0% 0%, ${e0}% 0%, ${e0}% 20%, ${e1}% 20%, ${e1}% 40%, ${e2}% 40%, ${e2}% 60%, ${e3}% 60%, ${e3}% 80%, ${e4}% 80%, ${e4}% 100%, 0% 100%)`;
}

function applyFallbackTransition(
  onCommit: () => void,
  durationMs: number,
  easing: string,
  skipMotion: boolean
) {
  const root = document.documentElement;
  if (!skipMotion) {
    root.style.setProperty('--vt-duration', `${durationMs}ms`);
    root.style.setProperty('--vt-easing', easing);
    root.classList.add('theme-transitioning');
    if (activeFallbackTimer) {
      window.clearTimeout(activeFallbackTimer);
    }
    activeFallbackTimer = window.setTimeout(() => {
      root.classList.remove('theme-transitioning');
    }, durationMs + 60);
  }

  onCommit();

  if (!skipMotion) {
    const appRoot = document.getElementById('root');
    if (appRoot && typeof appRoot.animate === 'function') {
      activeRootAnim?.cancel();
      activeRootAnim = appRoot.animate(
        [
          { transform: 'scale(0.99)', opacity: 0.92 },
          { transform: 'scale(1)', opacity: 1 },
        ],
        {
          duration: Math.round(durationMs * 0.9),
          easing,
        }
      );
    }
  }
}

/**
 * Animates the entire workspace UI from old theme snapshot -> live new theme
 * using native View Transitions API + GPU clip-path geometry & depth motion.
 * Supports non-repeating random geometric patterns, configurable durations, and easing curves.
 */
export function runWholeUiThemeTransition({
  pattern,
  motionPreset,
  durationMs,
  transitionCurve,
  customTransitionBezier,
  origin,
  accentColor,
  onCommit,
}: WholeUiTransitionOptions): ConcreteTransitionPattern | 'none' {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const isInstant = pattern === 'none' || motionPreset === 'reduced' || prefersReduced;
  if (isInstant) {
    onCommit();
    return 'none';
  }

  const resolvedPattern: ConcreteTransitionPattern =
    pattern === 'random' ? pickRandomPattern() : pattern;

  const duration = resolveTransitionDuration(resolvedPattern, motionPreset, durationMs);
  const easing = resolveTransitionEasing(transitionCurve, customTransitionBezier);

  const doc = document as DocumentWithViewTransition;
  if (typeof doc.startViewTransition !== 'function') {
    applyFallbackTransition(onCommit, duration, easing, false);
    return resolvedPattern;
  }

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const x = Math.round(origin?.x ?? vw / 2);
  const y = Math.round(origin?.y ?? vh / 2);
  const maxRadius = Math.ceil(
    Math.hypot(Math.max(x, vw - x), Math.max(y, vh - y)) * 1.08
  );

  const root = document.documentElement;
  root.classList.remove('theme-transitioning');
  root.setAttribute('data-vt-active', resolvedPattern);
  if (accentColor) {
    root.style.setProperty('--vt-accent', accentColor);
  }

  try {
    const transition = doc.startViewTransition(() => {
      flushSync(() => {
        onCommit();
      });
    });

    transition.ready
      .then(() => {
        if (resolvedPattern === 'diamond-burst') {
          const dMax = Math.ceil(Math.max(x, vw - x) + Math.max(y, vh - y) + 60);
          root.animate(
            [
              {
                clipPath: `polygon(${x}px ${y}px, ${x}px ${y}px, ${x}px ${y}px, ${x}px ${y}px)`,
                transform: 'scale(1.016)',
                filter: 'brightness(1.05)',
              },
              {
                clipPath: `polygon(${x}px ${y - dMax}px, ${x + dMax}px ${y}px, ${x}px ${y + dMax}px, ${x - dMax}px ${y}px)`,
                transform: 'scale(1)',
                filter: 'brightness(1)',
              },
            ],
            {
              duration,
              easing,
              fill: 'both',
              pseudoElement: '::view-transition-new(root)',
            }
          );

          root.animate(
            [
              { transform: 'scale(1)', filter: 'brightness(1) saturate(1)' },
              { transform: 'scale(0.982)', filter: 'brightness(0.76) saturate(0.85)' },
            ],
            {
              duration,
              easing,
              fill: 'both',
              pseudoElement: '::view-transition-old(root)',
            }
          );
        } else if (resolvedPattern === 'hex-portal') {
          const hexRadius = Math.ceil(maxRadius * 1.24);
          root.animate(
            [
              {
                clipPath: buildRegularPolygon(x, y, 0, 6, -30),
                transform: 'scale(1.02)',
                filter: 'brightness(1.05)',
              },
              {
                clipPath: buildRegularPolygon(x, y, hexRadius, 6, -30),
                transform: 'scale(1)',
                filter: 'brightness(1)',
              },
            ],
            {
              duration,
              easing,
              fill: 'both',
              pseudoElement: '::view-transition-new(root)',
            }
          );

          root.animate(
            [
              { transform: 'scale(1)', filter: 'brightness(1) saturate(1)' },
              { transform: 'scale(0.982)', filter: 'brightness(0.76) saturate(0.85)' },
            ],
            {
              duration,
              easing,
              fill: 'both',
              pseudoElement: '::view-transition-old(root)',
            }
          );
        } else if (resolvedPattern === 'star-burst') {
          root.animate(
            [
              {
                clipPath: buildStarPolygon(x, y, 0, 0, 8, -90),
                transform: 'scale(1.02)',
                filter: 'brightness(1.06)',
                offset: 0,
              },
              {
                clipPath: buildStarPolygon(
                  x,
                  y,
                  Math.ceil(maxRadius * 0.96),
                  Math.ceil(maxRadius * 0.42),
                  8,
                  -90
                ),
                transform: 'scale(1.006)',
                filter: 'brightness(1.02)',
                offset: 0.56,
              },
              {
                clipPath: buildStarPolygon(
                  x,
                  y,
                  Math.ceil(maxRadius * 2.45),
                  Math.ceil(maxRadius * 1.7),
                  8,
                  -90
                ),
                transform: 'scale(1)',
                filter: 'brightness(1)',
                offset: 1,
              },
            ],
            {
              duration,
              easing,
              fill: 'both',
              pseudoElement: '::view-transition-new(root)',
            }
          );

          root.animate(
            [
              { transform: 'scale(1)', filter: 'brightness(1)' },
              { transform: 'scale(0.98)', filter: 'brightness(0.75)' },
            ],
            {
              duration,
              easing,
              fill: 'both',
              pseudoElement: '::view-transition-old(root)',
            }
          );
        } else if (resolvedPattern === 'stepped-cascade') {
          root.animate(
            [
              {
                clipPath: buildSteppedPolygon([-8, -22, -36, -50, -64]),
                transform: 'translate3d(-16px, 0, 0)',
                filter: 'brightness(1.04)',
                offset: 0,
              },
              {
                clipPath: buildSteppedPolygon([84, 66, 48, 30, 12]),
                transform: 'translate3d(-4px, 0, 0)',
                filter: 'brightness(1.02)',
                offset: 0.52,
              },
              {
                clipPath: buildSteppedPolygon([112, 112, 112, 112, 112]),
                transform: 'translate3d(0, 0, 0)',
                filter: 'brightness(1)',
                offset: 1,
              },
            ],
            {
              duration,
              easing,
              fill: 'both',
              pseudoElement: '::view-transition-new(root)',
            }
          );

          root.animate(
            [
              { transform: 'translate3d(0, 0, 0) scale(1)', filter: 'brightness(1)' },
              { transform: 'translate3d(14px, 0, 0) scale(0.985)', filter: 'brightness(0.76)' },
            ],
            {
              duration,
              easing,
              fill: 'both',
              pseudoElement: '::view-transition-old(root)',
            }
          );
        } else if (resolvedPattern === 'split-curtain') {
          root.animate(
            [
              {
                clipPath: 'polygon(0% 0%, 0% 0%, 0% 50%, 0% 100%, 0% 100%)',
                transform: 'translate3d(-18px, 0, 0) scale(1.012)',
                filter: 'brightness(1.05)',
                offset: 0,
              },
              {
                clipPath: 'polygon(0% 0%, 44% 0%, 76% 50%, 44% 100%, 0% 100%)',
                transform: 'translate3d(-5px, 0, 0) scale(1.004)',
                filter: 'brightness(1.02)',
                offset: 0.48,
              },
              {
                clipPath: 'polygon(0% 0%, 140% 0%, 172% 50%, 140% 100%, 0% 100%)',
                transform: 'translate3d(0, 0, 0) scale(1)',
                filter: 'brightness(1)',
                offset: 1,
              },
            ],
            {
              duration,
              easing,
              fill: 'both',
              pseudoElement: '::view-transition-new(root)',
            }
          );

          root.animate(
            [
              { transform: 'translate3d(0, 0, 0) scale(1)', filter: 'brightness(1)' },
              { transform: 'translate3d(16px, 0, 0) scale(0.984)', filter: 'brightness(0.76)' },
            ],
            {
              duration,
              easing,
              fill: 'both',
              pseudoElement: '::view-transition-old(root)',
            }
          );
        } else if (resolvedPattern === 'diagonal-weave') {
          root.animate(
            [
              {
                clipPath: 'polygon(-28% 0%, -28% 0%, -56% 100%, -56% 100%)',
                transform: 'translate3d(-20px, 0, 0) scale(1.014)',
                filter: 'brightness(1.05)',
              },
              {
                clipPath: 'polygon(-28% 0%, 140% 0%, 112% 100%, -56% 100%)',
                transform: 'translate3d(0, 0, 0) scale(1)',
                filter: 'brightness(1)',
              },
            ],
            {
              duration,
              easing,
              fill: 'both',
              pseudoElement: '::view-transition-new(root)',
            }
          );

          root.animate(
            [
              { transform: 'translate3d(0, 0, 0) scale(1)', filter: 'brightness(1)' },
              { transform: 'translate3d(18px, 0, 0) scale(0.984)', filter: 'brightness(0.76)' },
            ],
            {
              duration,
              easing,
              fill: 'both',
              pseudoElement: '::view-transition-old(root)',
            }
          );
        } else if (resolvedPattern === 'pixel-curtain') {
          const leftPct = Math.round((x / Math.max(1, vw)) * 100);
          const topPct = Math.round((y / Math.max(1, vh)) * 100);
          const rightPct = 100 - leftPct;
          const bottomPct = 100 - topPct;

          root.animate(
            [
              {
                clipPath: `inset(${topPct}% ${rightPct}% ${bottomPct}% ${leftPct}% round 24px)`,
                transform: 'scale(0.968)',
                filter: 'brightness(1.05)',
              },
              {
                clipPath: 'inset(0% 0% 0% 0% round 0px)',
                transform: 'scale(1)',
                filter: 'brightness(1)',
              },
            ],
            {
              duration,
              easing,
              fill: 'both',
              pseudoElement: '::view-transition-new(root)',
            }
          );

          root.animate(
            [
              { transform: 'scale(1)', filter: 'brightness(1)' },
              { transform: 'scale(1.018)', filter: 'brightness(0.76)' },
            ],
            {
              duration,
              easing,
              fill: 'both',
              pseudoElement: '::view-transition-old(root)',
            }
          );
        } else if (resolvedPattern === 'radial-ripple') {
          root.animate(
            [
              {
                clipPath: `circle(0px at ${x}px ${y}px)`,
                transform: 'scale(0.974)',
                filter: 'blur(4px) brightness(1.06)',
              },
              {
                clipPath: `circle(${maxRadius}px at ${x}px ${y}px)`,
                transform: 'scale(1)',
                filter: 'blur(0px) brightness(1)',
              },
            ],
            {
              duration,
              easing,
              fill: 'both',
              pseudoElement: '::view-transition-new(root)',
            }
          );

          root.animate(
            [
              { transform: 'scale(1)', filter: 'blur(0px) brightness(1)' },
              { transform: 'scale(1.018)', filter: 'blur(3px) brightness(0.76)' },
            ],
            {
              duration,
              easing,
              fill: 'both',
              pseudoElement: '::view-transition-old(root)',
            }
          );
        } else {
          // iris-grid
          root.animate(
            [
              {
                clipPath: `circle(0px at ${x}px ${y}px)`,
                transform: 'scale(1.016)',
                filter: 'brightness(1.05)',
              },
              {
                clipPath: `circle(${maxRadius}px at ${x}px ${y}px)`,
                transform: 'scale(1)',
                filter: 'brightness(1)',
              },
            ],
            {
              duration,
              easing,
              fill: 'both',
              pseudoElement: '::view-transition-new(root)',
            }
          );

          root.animate(
            [
              { transform: 'scale(1)', filter: 'brightness(1)' },
              { transform: 'scale(0.982)', filter: 'brightness(0.76)' },
            ],
            {
              duration,
              easing,
              fill: 'both',
              pseudoElement: '::view-transition-old(root)',
            }
          );
        }
      })
      .catch(() => {
        // Ignore aborted transition when switching rapidly
      });

    transition.finished
      .catch(() => {})
      .finally(() => {
        root.removeAttribute('data-vt-active');
      });
  } catch {
    root.removeAttribute('data-vt-active');
    applyFallbackTransition(onCommit, duration, easing, false);
  }

  return resolvedPattern;
}
