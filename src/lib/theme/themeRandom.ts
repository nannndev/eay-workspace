import { MONO_FONT_OPTIONS, UI_FONT_OPTIONS, type ThemeFx, type WorkspaceTheme } from '../../types/theme';
import { generateHarmoniousPalette, hexToRgb } from './themeEngine';
import {
  FX_BORDER_STYLES,
  FX_FOCUS_RINGS,
  FX_GRADIENTS,
  FX_ICON_STROKES,
  FX_ICON_STYLES,
  FX_PATTERNS,
  FX_SCROLLBARS,
  FX_SHADOWS,
} from './themeFx';

export interface RandomizeLocks {
  palette: boolean;
  fx: boolean;
  fonts: boolean;
}

type Rng = () => number;
const pick = <T,>(rng: Rng, list: readonly T[]): T => list[Math.floor(rng() * list.length)];

function hsl(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`.toUpperCase();
}

/** WCAG relative luminance contrast ratio between two #rrggbb colors. */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = hexToRgb(hex).map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * A random theme built on `base`, changing only what is unlocked. Palettes come from the harmony
 * generator, so text stays readable; a pick that still misses 4.5:1 body contrast is retried.
 */
export function randomizeTheme(base: WorkspaceTheme, locks: RandomizeLocks, rng: Rng = Math.random): WorkspaceTheme {
  const next: WorkspaceTheme = { ...base, palette: { ...base.palette } };

  if (!locks.palette) {
    for (let tries = 0; tries < 8; tries++) {
      const dark = rng() < 0.7;
      const hue = rng() * 360;
      const canvas = dark ? hsl(hue, 0.25 + rng() * 0.3, 0.04 + rng() * 0.06) : hsl(hue, 0.2 + rng() * 0.3, 0.95 + rng() * 0.04);
      const accentHue = (hue + 120 + rng() * 120) % 360;
      const accent = hsl(accentHue, 0.7 + rng() * 0.3, dark ? 0.55 + rng() * 0.12 : 0.4 + rng() * 0.1);
      const spread = 40 + rng() * 80;
      const palette = generateHarmoniousPalette(
        canvas,
        accent,
        hsl((accentHue + spread) % 360, 0.8, dark ? 0.6 : 0.45),
        hsl((accentHue - spread + 360) % 360, 0.8, dark ? 0.6 : 0.45)
      );
      next.palette = palette;
      next.isDark = dark;
      next.colorful = true;
      if (contrastRatio(palette.textPrimary, palette.bgCanvas) >= 4.5 && contrastRatio(palette.textMuted, palette.bgSurface) >= 3) break;
    }
  }

  if (!locks.fonts) {
    next.fontUI = pick(rng, UI_FONT_OPTIONS).value;
    next.fontMono = pick(rng, MONO_FONT_OPTIONS).value;
    next.radius = pick(rng, ['sharp', 'balanced', 'soft'] as const);
  }

  if (!locks.fx) {
    const fx: ThemeFx = {
      pattern: pick(rng, FX_PATTERNS),
      patternSize: 12 + Math.round(rng() * 40),
      patternOpacity: 12 + Math.round(rng() * 33),
      patternColor: pick(rng, ['accent', 'border'] as const),
      gradient: pick(rng, FX_GRADIENTS),
      gradientAngle: Math.round(rng() * 360),
      gradientIntensity: 25 + Math.round(rng() * 55),
      borderWidth: pick(rng, [0, 1, 1, 2] as const),
      borderStyle: pick(rng, FX_BORDER_STYLES),
      shadow: pick(rng, FX_SHADOWS),
      iconStyle: pick(rng, FX_ICON_STYLES),
      iconStroke: pick(rng, FX_ICON_STROKES),
      selection: 'accent',
      caret: 'accent',
      scrollbar: pick(rng, FX_SCROLLBARS.filter((s) => s !== 'hidden')),
      focusRing: pick(rng, FX_FOCUS_RINGS),
    };
    next.fx = fx;
  }
  return next;
}
