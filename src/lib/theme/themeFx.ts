import type {
  FxBorderStyle,
  FxFocusRing,
  FxGradient,
  FxIconStroke,
  FxIconStyle,
  FxPattern,
  FxScrollbar,
  FxShadow,
  ThemeFx,
  ThemePalette,
} from '../../types/theme';

export const FX_PATTERNS: FxPattern[] = [
  'none', 'dots', 'grid', 'blueprint', 'stripes', 'crosshatch', 'checker',
  'waves', 'halftone', 'topo', 'scanlines', 'noise',
];
export const FX_GRADIENTS: FxGradient[] = ['solid', 'linear', 'radial', 'conic', 'mesh'];
export const FX_BORDER_STYLES: FxBorderStyle[] = ['solid', 'dashed', 'glow'];
export const FX_SHADOWS: FxShadow[] = ['flat', 'soft', 'hard', 'glow'];
export const FX_ICON_STYLES: FxIconStyle[] = ['colorful', 'monochrome', 'accent', 'duotone'];
export const FX_ICON_STROKES: FxIconStroke[] = ['thin', 'regular', 'bold'];
export const FX_SCROLLBARS: FxScrollbar[] = ['thin', 'accent', 'hidden'];
export const FX_FOCUS_RINGS: FxFocusRing[] = ['accent', 'glow'];

/** The `--icon-*` tokens in styles/palettes.css; accent/duotone icon styles recolor them. */
const ICON_VARS = [
  'add', 'agents', 'canvas', 'changes', 'chat', 'code', 'command', 'db', 'edit', 'eye', 'file-go',
  'file-js', 'file-json', 'file-py', 'file-rs', 'file-style', 'file-ts', 'files', 'folder',
  'folder-open', 'gateway', 'palette', 'research', 'search', 'terminal', 'tree', 'workspace', 'writing',
].map((n) => `--icon-${n}`);

const FX_VARS = ['--fx-surface-image', '--fx-surface-size', '--fx-card-shadow', '--fx-selection', '--fx-caret', '--border-subtle'];
const FX_DATA = ['fxSurface', 'fxCard', 'fxBorderWidth', 'fxBorderStyle', 'fxIconStroke', 'fxSelection', 'fxCaret', 'fxScrollbar', 'fxFocus'];

const HEX = /^#[0-9a-fA-F]{6}$/;
const oneOf = <T extends string>(list: readonly T[], v: unknown): T | undefined =>
  typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : undefined;
const num = (v: unknown, min: number, max: number): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(max, Math.max(min, v))) : undefined;
const color = (v: unknown): string | undefined =>
  v === 'accent' || v === 'border' ? v : typeof v === 'string' && HEX.test(v) ? v.toUpperCase() : undefined;

/**
 * Only known enums, clamped numbers and #rrggbb colors survive. Themes come from synced prefs and
 * the assistant, and these values end up inside CSS, so nothing else may pass.
 */
export function sanitizeFx(input: unknown): ThemeFx | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const i = input as Record<string, unknown>;
  const fx: ThemeFx = {
    pattern: oneOf(FX_PATTERNS, i.pattern),
    patternSize: num(i.patternSize, 8, 96),
    patternOpacity: num(i.patternOpacity, 0, 100),
    patternColor: color(i.patternColor),
    gradient: oneOf(FX_GRADIENTS, i.gradient),
    gradientAngle: num(i.gradientAngle, 0, 360),
    gradientIntensity: num(i.gradientIntensity, 0, 100),
    borderWidth: i.borderWidth === 0 || i.borderWidth === 1 || i.borderWidth === 2 ? i.borderWidth : undefined,
    borderStyle: oneOf(FX_BORDER_STYLES, i.borderStyle),
    shadow: oneOf(FX_SHADOWS, i.shadow),
    iconStyle: oneOf(FX_ICON_STYLES, i.iconStyle),
    iconStroke: oneOf(FX_ICON_STROKES, i.iconStroke),
    selection: color(i.selection),
    caret: color(i.caret),
    scrollbar: oneOf(FX_SCROLLBARS, i.scrollbar),
    focusRing: oneOf(FX_FOCUS_RINGS, i.focusRing),
  };
  const kept = Object.fromEntries(Object.entries(fx).filter(([, v]) => v !== undefined)) as ThemeFx;
  return Object.keys(kept).length ? kept : undefined;
}

function rgba(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha.toFixed(3)})`;
}

const resolve = (c: string | undefined, p: ThemePalette, fallback: string) =>
  c === 'accent' ? p.accent : c === 'border' ? p.borderStrong : c && HEX.test(c) ? c : fallback;

/** Background layers (image list + size list) for a pattern drawn in `c` at `s` px. */
function patternLayers(pattern: FxPattern, c: string, s: number, alpha: number): Array<[string, string]> {
  const half = Math.max(2, Math.round(s / 2));
  switch (pattern) {
    case 'dots':
      return [[`radial-gradient(circle, ${c} 1px, transparent 1.5px)`, `${s}px ${s}px`]];
    case 'grid':
      return [
        [`linear-gradient(to right, ${c} 1px, transparent 1px)`, `${s}px ${s}px`],
        [`linear-gradient(to bottom, ${c} 1px, transparent 1px)`, `${s}px ${s}px`],
      ];
    case 'blueprint':
      return [
        [`linear-gradient(to right, ${c} 1px, transparent 1px)`, `${s * 4}px ${s * 4}px`],
        [`linear-gradient(to bottom, ${c} 1px, transparent 1px)`, `${s * 4}px ${s * 4}px`],
        [`linear-gradient(to right, ${c} 0.5px, transparent 0.5px)`, `${s}px ${s}px`],
        [`linear-gradient(to bottom, ${c} 0.5px, transparent 0.5px)`, `${s}px ${s}px`],
      ];
    case 'stripes':
      return [[`repeating-linear-gradient(45deg, ${c} 0 1px, transparent 1px ${half}px)`, 'auto']];
    case 'crosshatch':
      return [
        [`repeating-linear-gradient(45deg, ${c} 0 1px, transparent 1px ${half}px)`, 'auto'],
        [`repeating-linear-gradient(-45deg, ${c} 0 1px, transparent 1px ${half}px)`, 'auto'],
      ];
    case 'checker':
      return [[`conic-gradient(${c} 25%, transparent 0 50%, ${c} 0 75%, transparent 0)`, `${s}px ${s}px`]];
    case 'waves':
      return [[`radial-gradient(circle at 50% 100%, transparent 44%, ${c} 46%, ${c} 50%, transparent 52%)`, `${s}px ${half}px`]];
    case 'halftone':
      return [[`radial-gradient(circle, ${c} 0 22%, transparent 26%)`, `${s}px ${s}px`]];
    case 'topo':
      return [[`repeating-radial-gradient(circle at 28% 36%, transparent 0 ${s - 1}px, ${c} ${s - 1}px ${s}px)`, 'auto']];
    case 'scanlines':
      return [[`repeating-linear-gradient(0deg, transparent 0 3px, ${c} 3px 4px)`, 'auto']];
    case 'noise': {
      const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(#n)' opacity='${alpha.toFixed(2)}'/></svg>`;
      return [[`url("data:image/svg+xml,${encodeURIComponent(svg)}")`, `${s * 6}px ${s * 6}px`]];
    }
    default:
      return [];
  }
}

/** Gradient images, one per background layer (each sized to the full surface by the caller). */
function gradientLayers(fx: ThemeFx, p: ThemePalette): string[] {
  const kind = fx.gradient;
  if (!kind || kind === 'solid') return [];
  const a = ((fx.gradientIntensity ?? 40) / 100) * 0.6;
  const A = rgba(p.accent, a);
  const S = rgba(p.accentSecondary || p.accent, a);
  const T = rgba(p.accentTertiary || p.accentSecondary || p.accent, a);
  const deg = fx.gradientAngle ?? 135;
  switch (kind) {
    case 'linear':
      return [`linear-gradient(${deg}deg, ${A}, transparent 55%, ${S})`];
    case 'radial':
      return [`radial-gradient(ellipse 80% 70% at 50% 0%, ${A}, transparent 72%)`];
    case 'conic':
      return [`conic-gradient(from ${deg}deg at 50% 50%, ${A}, ${S}, ${T}, ${A})`];
    case 'mesh':
      return [
        `radial-gradient(ellipse 60% 50% at 12% 6%, ${A}, transparent 68%)`,
        `radial-gradient(ellipse 55% 46% at 88% 18%, ${S}, transparent 70%)`,
        `radial-gradient(ellipse 60% 48% at 50% 100%, ${T}, transparent 72%)`,
      ];
  }
}

/** CSS variables and data attributes for `fx`; exported for tests, applied by `applyThemeFx`. */
export function computeFx(rawFx: unknown, p: ThemePalette): { vars: Record<string, string>; data: Record<string, string> } {
  const fx = sanitizeFx(rawFx) || {};
  const vars: Record<string, string> = {};
  const data: Record<string, string> = {};

  const alpha = (fx.patternOpacity ?? 35) / 100;
  const layers =
    fx.pattern && fx.pattern !== 'none'
      ? patternLayers(fx.pattern, rgba(resolve(fx.patternColor, p, p.borderStrong), alpha), fx.patternSize ?? 22, alpha)
      : [];
  for (const g of gradientLayers(fx, p)) layers.push([g, '100% 100%']);
  if (fx.pattern || fx.gradient) {
    data.fxSurface = 'on';
    vars['--fx-surface-image'] = layers.length ? layers.map((l) => l[0]).join(', ') : 'none';
    vars['--fx-surface-size'] = layers.length ? layers.map((l) => l[1]).join(', ') : 'auto';
  }

  const shadows: string[] = [];
  if (fx.borderStyle === 'glow') shadows.push(`0 0 0 1px ${rgba(p.accent, 0.45)}`, `0 0 14px -2px ${rgba(p.accent, 0.4)}`);
  if (fx.shadow === 'soft') shadows.push('0 10px 28px -12px rgba(0, 0, 0, 0.38)');
  if (fx.shadow === 'hard') shadows.push(`4px 4px 0 0 ${p.borderStrong}`);
  if (fx.shadow === 'glow') shadows.push(`0 0 22px -6px ${rgba(p.accent, 0.6)}`);
  if (fx.shadow === 'flat' && !shadows.length) shadows.push('none');
  if (shadows.length) {
    data.fxCard = 'on';
    vars['--fx-card-shadow'] = shadows.join(', ');
  }

  if (fx.borderWidth === 0) vars['--border-subtle'] = 'transparent';
  if (fx.borderWidth === 2) data.fxBorderWidth = '2';
  if (fx.borderStyle === 'dashed') data.fxBorderStyle = 'dashed';

  if (fx.iconStyle === 'accent' || fx.iconStyle === 'duotone') {
    const second = p.accentSecondary || p.textSecondary;
    ICON_VARS.forEach((v, i) => {
      vars[v] = fx.iconStyle === 'duotone' && i % 2 ? second : p.accent;
    });
  }
  if (fx.iconStroke && fx.iconStroke !== 'regular') data.fxIconStroke = fx.iconStroke;

  if (fx.selection) {
    data.fxSelection = 'on';
    vars['--fx-selection'] = rgba(resolve(fx.selection, p, p.accent), 0.35);
  }
  if (fx.caret) {
    data.fxCaret = 'on';
    vars['--fx-caret'] = resolve(fx.caret, p, p.accent);
  }
  if (fx.scrollbar && fx.scrollbar !== 'thin') data.fxScrollbar = fx.scrollbar;
  if (fx.focusRing) data.fxFocus = fx.focusRing;
  return { vars, data };
}

/**
 * Applies the theme's `fx` on top of the base theme (call after the palette vars are set). Clears
 * whatever a previous theme set first. Skipped entirely in terminal/ascii chrome, which has its own look.
 */
export function applyThemeFx(root: HTMLElement, fx: unknown, p: ThemePalette, enabled: boolean): { iconStyle?: FxIconStyle; hasPattern: boolean } {
  for (const v of ICON_VARS) root.style.removeProperty(v);
  for (const v of FX_VARS) if (v !== '--border-subtle') root.style.removeProperty(v);
  for (const d of FX_DATA) delete root.dataset[d];
  if (!enabled) return { hasPattern: false };
  const { vars, data } = computeFx(fx, p);
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  Object.assign(root.dataset, data);
  const clean = sanitizeFx(fx);
  return { iconStyle: clean?.iconStyle, hasPattern: Boolean(clean?.pattern || clean?.gradient) };
}
