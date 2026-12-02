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
  'cross-fade': 'Silky Fade (GPU)',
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
  /** Only flushSync React inside startViewTransition when DOM markup changes (e.g. interfaceMode switch). */
  syncReactCommit?: boolean;
  onCommit: () => void;
  /** Deferred React state sync executed cleanly after the View Transition finishes (or immediately on instant/fallback). */
  onAfterCapture?: () => void;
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

type ActiveViewTransition = {
  ready: Promise<void>;
  finished: Promise<void>;
  updateCallbackDone: Promise<void>;
  skipTransition?: () => void;
};

type DocumentWithViewTransition = Document & {
  startViewTransition?: (callback: () => void | Promise<void>) => ActiveViewTransition;
};

let lastRandomPattern: ConcreteTransitionPattern | null = null;
let activeFallbackTimer: number | null = null;
let activeRootAnim: Animation | null = null;
let activeViewTransition: ActiveViewTransition | null = null;
let activeViewTransitionAnims: Animation[] = [];
let pendingAfterCapture: (() => void) | null = null;

function flushPendingAfterCapture() {
  if (!pendingAfterCapture) return;
  const cb = pendingAfterCapture;
  pendingAfterCapture = null;
  cb();
}

function cancelActiveViewTransitionAnims() {
  for (const anim of activeViewTransitionAnims) {
    try {
      anim.cancel();
    } catch {
      // Ignore already-finished animations
    }
  }
  activeViewTransitionAnims = [];
}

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

function buildClipPathKeyframes(
  pattern: ConcreteTransitionPattern,
  x: number,
  y: number,
  vw: number,
  vh: number,
  maxRadius: number
): Keyframe[] {
  switch (pattern) {
    case 'diamond-burst': {
      const dMax = Math.ceil(Math.max(x, vw - x) + Math.max(y, vh - y) + 60);
      return [
        {
          clipPath: `polygon(${x}px ${y}px, ${x}px ${y}px, ${x}px ${y}px, ${x}px ${y}px)`,
        },
        {
          clipPath: `polygon(${x}px ${y - dMax}px, ${x + dMax}px ${y}px, ${x}px ${y + dMax}px, ${x - dMax}px ${y}px)`,
        },
      ];
    }
    case 'hex-portal': {
      const hexRadius = Math.ceil(maxRadius * 1.24);
      return [
        { clipPath: buildRegularPolygon(x, y, 0, 6, -30) },
        { clipPath: buildRegularPolygon(x, y, hexRadius, 6, -30) },
      ];
    }
    case 'star-burst':
      // Streamlined 5-point (10-vertex) 2-stop star keeps Skia triangulation light at 60/120fps
      return [
        { clipPath: buildStarPolygon(x, y, 0, 0, 5, -90) },
        {
          clipPath: buildStarPolygon(
            x,
            y,
            Math.ceil(maxRadius * 2.15),
            Math.ceil(maxRadius * 1.18),
            5,
            -90
          ),
        },
      ];
    case 'stepped-cascade':
      return [
        { clipPath: buildSteppedPolygon([-8, -22, -36, -50, -64]), offset: 0 },
        { clipPath: buildSteppedPolygon([84, 66, 48, 30, 12]), offset: 0.52 },
        { clipPath: buildSteppedPolygon([112, 112, 112, 112, 112]), offset: 1 },
      ];
    case 'split-curtain':
      return [
        { clipPath: 'polygon(0% 0%, 0% 0%, 0% 50%, 0% 100%, 0% 100%)', offset: 0 },
        { clipPath: 'polygon(0% 0%, 44% 0%, 76% 50%, 44% 100%, 0% 100%)', offset: 0.48 },
        { clipPath: 'polygon(0% 0%, 140% 0%, 172% 50%, 140% 100%, 0% 100%)', offset: 1 },
      ];
    case 'diagonal-weave':
      return [
        { clipPath: 'polygon(-28% 0%, -28% 0%, -56% 100%, -56% 100%)' },
        { clipPath: 'polygon(-28% 0%, 140% 0%, 112% 100%, -56% 100%)' },
      ];
    case 'pixel-curtain': {
      // Sharp inset() without animated corner radii stays on Chromium's fast compositor path
      const leftPct = Math.round((x / Math.max(1, vw)) * 100);
      const topPct = Math.round((y / Math.max(1, vh)) * 100);
      const rightPct = 100 - leftPct;
      const bottomPct = 100 - topPct;
      return [
        { clipPath: `inset(${topPct}% ${rightPct}% ${bottomPct}% ${leftPct}%)` },
        { clipPath: 'inset(0% 0% 0% 0%)' },
      ];
    }
    case 'cross-fade':
      return [{ opacity: 0 }, { opacity: 1 }];
    case 'radial-ripple':
    case 'iris-grid':
    default:
      return [
        { clipPath: `circle(0px at ${x}px ${y}px)` },
        { clipPath: `circle(${maxRadius}px at ${x}px ${y}px)` },
      ];
  }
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
        [{ opacity: 0.92 }, { opacity: 1 }],
        {
          duration: Math.round(durationMs * 0.65),
          easing,
        }
      );
    }
  }
}

/**
 * Animates the entire workspace UI from old theme snapshot -> live new theme
 * using native View Transitions API + pure compositor-friendly clip-path / opacity keyframes
 * (zero full-viewport filter/blur re-rasterization so playback stays locked at 60/120fps).
 */
export function runWholeUiThemeTransition({
  pattern,
  motionPreset,
  durationMs,
  transitionCurve,
  customTransitionBezier,
  origin,
  accentColor,
  syncReactCommit = false,
  onCommit,
  onAfterCapture,
}: WholeUiTransitionOptions): ConcreteTransitionPattern | 'none' {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const isInstant = pattern === 'none' || motionPreset === 'reduced' || prefersReduced;
  if (isInstant) {
    flushPendingAfterCapture();
    onCommit();
    onAfterCapture?.();
    return 'none';
  }

  const resolvedPattern: ConcreteTransitionPattern =
    pattern === 'random' ? pickRandomPattern() : pattern;

  const duration = resolveTransitionDuration(resolvedPattern, motionPreset, durationMs);
  const easing = resolveTransitionEasing(transitionCurve, customTransitionBezier);

  const doc = document as DocumentWithViewTransition;
  if (typeof doc.startViewTransition !== 'function') {
    flushPendingAfterCapture();
    applyFallbackTransition(onCommit, duration, easing, false);
    onAfterCapture?.();
    return resolvedPattern;
  }

  // Skip any overlapping in-flight transition cleanly so rapid theme switches never queue jank
  if (activeViewTransition) {
    cancelActiveViewTransitionAnims();
    try {
      activeViewTransition.skipTransition?.();
    } catch {
      // Ignore if already completed
    }
    activeViewTransition = null;
    flushPendingAfterCapture();
  }

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const x = Math.round(origin?.x ?? vw / 2);
  const y = Math.round(origin?.y ?? vh / 2);
  const maxRadius = Math.ceil(
    Math.hypot(Math.max(x, vw - x), Math.max(y, vh - y)) * 1.03
  );

  const root = document.documentElement;
  root.classList.remove('theme-transitioning');
  root.setAttribute('data-vt-active', resolvedPattern);
  if (accentColor) {
    root.style.setProperty('--vt-accent', accentColor);
  }

  pendingAfterCapture = onAfterCapture ?? null;

  try {
    const transition = doc.startViewTransition(() => {
      if (syncReactCommit) {
        flushSync(() => {
          onCommit();
        });
      } else {
        // Pure CSS-token commit (<1ms) — skips synchronous full-tree React re-render during frame capture
        onCommit();
      }
    });
    activeViewTransition = transition;

    transition.ready
      .then(() => {
        if (activeViewTransition !== transition) return;

        const newKeyframes = buildClipPathKeyframes(
          resolvedPattern,
          x,
          y,
          vw,
          vh,
          maxRadius
        );

        const newAnim = root.animate(newKeyframes, {
          duration,
          easing,
          fill: 'both',
          pseudoElement: '::view-transition-new(root)',
        });

        // For cross-fade, fade old out cleanly on GPU; for clip-path reveals, keep old opaque
        // so the compositor avoids blending two full-viewport alpha layers every frame.
        const oldKeyframes: Keyframe[] =
          resolvedPattern === 'cross-fade'
            ? [{ opacity: 1 }, { opacity: 0 }]
            : [{ opacity: 1 }, { opacity: 1 }];

        const oldAnim = root.animate(oldKeyframes, {
          duration,
          easing,
          fill: 'both',
          pseudoElement: '::view-transition-old(root)',
        });

        activeViewTransitionAnims = [newAnim, oldAnim].filter(Boolean);
      })
      .catch(() => {
        // Ignore aborted transition when switching rapidly
      });

    transition.finished
      .catch(() => {})
      .finally(() => {
        if (activeViewTransition === transition) {
          activeViewTransition = null;
          activeViewTransitionAnims = [];
          root.removeAttribute('data-vt-active');
          flushPendingAfterCapture();
        }
      });
  } catch {
    activeViewTransition = null;
    root.removeAttribute('data-vt-active');
    applyFallbackTransition(onCommit, duration, easing, false);
    flushPendingAfterCapture();
  }

  return resolvedPattern;
}
