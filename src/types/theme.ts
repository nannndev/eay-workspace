export type ThemeDensity = 'compact' | 'comfortable';
export type ThemeRadius = 'sharp' | 'balanced' | 'soft';
export type ThemeFontUI =
  | 'Plus Jakarta Sans'
  | 'Manrope'
  | 'DM Sans'
  | 'Outfit'
  | 'Bricolage Grotesque'
  | 'Urbanist'
  | 'Public Sans'
  | 'Lora';
export type ThemeFontMono =
  | 'JetBrains Mono'
  | 'IBM Plex Mono'
  | 'Fira Code'
  | 'Space Mono';

export const UI_FONT_OPTIONS: Array<{ value: ThemeFontUI; label: string; style: string }> = [
  { value: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans', style: 'Geometric Sans' },
  { value: 'Manrope', label: 'Manrope', style: 'Modern Neo-Grotesque' },
  { value: 'DM Sans', label: 'DM Sans', style: 'Clean Editorial' },
  { value: 'Outfit', label: 'Outfit', style: 'Rounded Studio' },
  { value: 'Bricolage Grotesque', label: 'Bricolage Grotesque', style: 'Expressive Display' },
  { value: 'Urbanist', label: 'Urbanist', style: 'Airy Geometric' },
  { value: 'Public Sans', label: 'Public Sans', style: 'Crisp Technical' },
  { value: 'Lora', label: 'Lora', style: 'Editorial Serif' },
];

export const MONO_FONT_OPTIONS: Array<{ value: ThemeFontMono; label: string; style: string }> = [
  { value: 'JetBrains Mono', label: 'JetBrains Mono', style: 'IDE Standard' },
  { value: 'IBM Plex Mono', label: 'IBM Plex Mono', style: 'Technical Swiss' },
  { value: 'Fira Code', label: 'Fira Code', style: 'Ligature Dev' },
  { value: 'Space Mono', label: 'Space Mono', style: 'Retro Geometric' },
];

export type InterfaceMode = 'standard' | 'terminal' | 'ascii';
export type IconStyle = 'colorful' | 'monochrome';
export type SurfacePattern = 'none' | 'dots' | 'grid' | 'mesh' | 'aurora' | 'scanlines' | 'ascii-grid';
export type FontScale = 'sm' | 'md' | 'lg';
export type ChatWidth = 'narrow' | 'standard' | 'wide';
export type MotionPreset = 'fluid' | 'snappy' | 'reduced';
export type SnapshotLayout = 'popover' | 'rail' | 'inline' | 'top';
export type AgentSoundStyle = 'ping' | 'click';
export type WhipFrequency = 'chill' | 'steady' | 'rapid' | 'burst';
export type WhipSoundEffect = 'crack' | 'whoosh' | 'thwack' | 'boing' | 'laser' | 'none';
export type WhipContextMode =
  | 'thinking'
  | 'calling_tool'
  | 'streaming'
  | 'stalled'
  | 'error_retry'
  | 'waiting_approval';

export interface StickmanWhipSettings {
  /** Swing velocity multiplier (0.5x – 2.0x) */
  speed: number;
  /** Cadence between strikes */
  frequency: WhipFrequency;
  /** Synthesized Web Audio sound played on whip impact */
  sound: WhipSoundEffect;
  /** Automatically adapt whip rhythm, speed, callout, and pause state to live session context */
  smartMode?: boolean;
}

export const DEFAULT_WHIP_SETTINGS: StickmanWhipSettings = {
  speed: 1,
  frequency: 'rapid',
  sound: 'crack',
  smartMode: true,
};

export const SNAPSHOT_LAYOUT_OPTIONS: Array<{
  id: SnapshotLayout;
  label: string;
  shortLabel: string;
  desc: string;
}> = [
  {
    id: 'popover',
    label: 'Compact Popover',
    shortLabel: 'Popover',
    desc: 'Zero extra bar height. Compact History trigger in the utility bar with dropdown timeline.',
  },
  {
    id: 'rail',
    label: 'Side Timeline Rail',
    shortLabel: 'Side Rail',
    desc: 'Slim 30px vertical checkpoint rail pinned to the right edge of the chat area.',
  },
  {
    id: 'inline',
    label: 'Inline Mini-Scrubber',
    shortLabel: 'Inline',
    desc: 'Short slider tucked directly into the top mode bar so everything fits on one row.',
  },
  {
    id: 'top',
    label: 'Classic Top Bar',
    shortLabel: 'Top Bar',
    desc: 'Full-width horizontal snapshot scrubber bar pinned above the message stream.',
  },
];
export type ThemeTransitionPattern =
  | 'random'
  | 'cross-fade'
  | 'iris-grid'
  | 'diamond-burst'
  | 'hex-portal'
  | 'star-burst'
  | 'diagonal-weave'
  | 'stepped-cascade'
  | 'split-curtain'
  | 'pixel-curtain'
  | 'radial-ripple'
  | 'none';

export type CubicBezierTuple = [number, number, number, number];

export type ThemeTransitionCurvePreset =
  | 'smooth-glide'
  | 'apple-silk'
  | 'ultra-ease-out'
  | 'spring-bounce'
  | 'linear'
  | 'custom';

export const TRANSITION_CURVE_PRESETS: Array<{
  id: ThemeTransitionCurvePreset;
  label: string;
  desc: string;
  bezier: CubicBezierTuple;
}> = [
  {
    id: 'smooth-glide',
    label: 'Smooth Glide',
    desc: 'Unrushed S-curve with calm launch and silk settle',
    bezier: [0.42, 0, 0.18, 1],
  },
  {
    id: 'apple-silk',
    label: 'Apple Silk',
    desc: 'Refined iOS-style asymmetric fluid deceleration',
    bezier: [0.25, 0.9, 0.25, 1],
  },
  {
    id: 'ultra-ease-out',
    label: 'Ultra Ease-Out',
    desc: 'Crisp fast opening with a long gentle tail',
    bezier: [0.22, 1, 0.36, 1],
  },
  {
    id: 'spring-bounce',
    label: 'Spring Elastic',
    desc: 'Lively overshoot curve that settles back cleanly',
    bezier: [0.34, 1.35, 0.42, 1],
  },
  {
    id: 'linear',
    label: 'Linear Sweep',
    desc: 'Even constant velocity from start to finish',
    bezier: [0, 0, 1, 1],
  },
  {
    id: 'custom',
    label: 'Custom Bezier',
    desc: 'Dial your own control points or cubic-bezier() curve',
    bezier: [0.32, 0.72, 0.18, 1],
  },
];

export type ThemeCategory =
  | 'liquid-glass'
  | 'studio'
  | 'pastel-dark'
  | 'light'
  | 'terminal'
  | 'ascii';

export type ToastPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export type ToastSurfaceStyle = 'glass' | 'solid' | 'minimal';
export type ToastAnimationStyle = 'slide-ease' | 'spring-drop' | 'scale-fade';

export interface ToastPreferences {
  position: ToastPosition;
  surface: ToastSurfaceStyle;
  animation: ToastAnimationStyle;
  blurPx: number;
  durationMs: number;
  showProgressBar: boolean;
}

export const DEFAULT_TOAST_PREFERENCES: ToastPreferences = {
  position: 'top-center',
  surface: 'glass',
  animation: 'slide-ease',
  blurPx: 14,
  durationMs: 3600,
  showProgressBar: true,
};

export const CRT_INTENSITY_PRESETS: Array<{
  id: 'off' | 'subtle' | 'classic' | 'heavy';
  label: string;
  value: number;
  desc: string;
}> = [
  { id: 'off', label: 'Off', value: 0, desc: 'Pure flat crisp ASCII surface' },
  { id: 'subtle', label: 'Subtle', value: 25, desc: 'Faint raster lines for long sessions' },
  { id: 'classic', label: 'Classic CRT', value: 55, desc: 'Balanced retro-monitor phosphor depth' },
  { id: 'heavy', label: 'Heavy Tube', value: 85, desc: 'Bold arcade-grade CRT scanline grid' },
];

export interface AppearancePreferences {
  interfaceMode: InterfaceMode;
  iconStyle: IconStyle;
  surfacePattern: SurfacePattern;
  fontScale: FontScale;
  fontUIOverride: ThemeFontUI | 'theme' | 'custom';
  fontMonoOverride: ThemeFontMono | 'theme' | 'custom';
  customFontUI: string;
  customFontMono: string;
  chatWidth: ChatWidth;
  motionPreset: MotionPreset;
  themeTransition: ThemeTransitionPattern;
  transitionDurationMs: number;
  transitionCurve: ThemeTransitionCurvePreset;
  customTransitionBezier: CubicBezierTuple;
  terminalScanlines: boolean;
  /** 0–100 CRT-style scanline intensity for ASCII / Terminal retro-monitor depth overlay */
  crtScanlineIntensity: number;
  /** Subtle curved-screen edge vignette depth when CRT scanlines are active */
  crtVignette: boolean;
  snapshotLayout: SnapshotLayout;
  agentSoundOn: boolean;
  agentSoundStyle: AgentSoundStyle;
  /** Playful animated stickman cracking a whip while a workspace session is running. */
  stickmanWhipOn?: boolean;
  /** Fine-grained customization for Stickman whip speed, cadence frequency, and impact SFX. */
  stickmanWhipSettings?: StickmanWhipSettings;
  toast: ToastPreferences;
  /** Blur email addresses (account lists, owners) for screen sharing. */
  privacyEmails: boolean;
  /** Blur project names and chat/session titles for screen sharing. */
  privacyNames: boolean;
}

export const DEFAULT_APPEARANCE: AppearancePreferences = {
  interfaceMode: 'standard',
  iconStyle: 'colorful',
  surfacePattern: 'dots',
  fontScale: 'md',
  fontUIOverride: 'theme',
  fontMonoOverride: 'theme',
  customFontUI: '',
  customFontMono: '',
  chatWidth: 'standard',
  motionPreset: 'fluid',
  themeTransition: 'random',
  transitionDurationMs: 1250,
  transitionCurve: 'smooth-glide',
  customTransitionBezier: [0.32, 0.72, 0.18, 1],
  terminalScanlines: true,
  crtScanlineIntensity: 35,
  crtVignette: true,
  snapshotLayout: 'popover',
  agentSoundOn: true,
  agentSoundStyle: 'ping',
  stickmanWhipOn: false,
  stickmanWhipSettings: DEFAULT_WHIP_SETTINGS,
  toast: DEFAULT_TOAST_PREFERENCES,
  privacyEmails: false,
  privacyNames: false,
};

export interface ThemeSyntaxPalette {
  keyword: string;
  string: string;
  comment: string;
  number: string;
  type: string;
  function: string;
  property: string;
  tag: string;
  attr: string;
  operator: string;
}

export interface ThemePalette {
  bgCanvas: string;
  bgSurface: string;
  bgElevated: string;
  bgHover: string;
  bgCode: string;
  borderSubtle: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentFg: string;
  accentSecondary?: string;
  accentTertiary?: string;
}

/** Per-theme effects; every field is optional and an unset one falls back to Appearance / defaults. */
export type FxPattern =
  | 'none' | 'dots' | 'grid' | 'blueprint' | 'stripes' | 'crosshatch' | 'checker'
  | 'waves' | 'halftone' | 'topo' | 'scanlines' | 'noise';
export type FxGradient = 'solid' | 'linear' | 'radial' | 'conic' | 'mesh';
export type FxBorderStyle = 'solid' | 'dashed' | 'glow';
export type FxShadow = 'flat' | 'soft' | 'hard' | 'glow';
export type FxIconStyle = 'colorful' | 'monochrome' | 'accent' | 'duotone';
export type FxIconStroke = 'thin' | 'regular' | 'bold';
export type FxScrollbar = 'thin' | 'accent' | 'hidden';
export type FxFocusRing = 'accent' | 'glow';
/** `accent`, `border`, or a #rrggbb color. */
export type FxColor = string;

export interface ThemeFx {
  pattern?: FxPattern;
  patternSize?: number;
  patternOpacity?: number;
  patternColor?: FxColor;
  gradient?: FxGradient;
  gradientAngle?: number;
  gradientIntensity?: number;
  borderWidth?: 0 | 1 | 2;
  borderStyle?: FxBorderStyle;
  shadow?: FxShadow;
  iconStyle?: FxIconStyle;
  iconStroke?: FxIconStroke;
  selection?: FxColor;
  caret?: FxColor;
  scrollbar?: FxScrollbar;
  focusRing?: FxFocusRing;
}

export interface WorkspaceTheme {
  id: string;
  name: string;
  description: string;
  isDark: boolean;
  isCustom?: boolean;
  colorful?: boolean;
  glass?: boolean;
  category?: ThemeCategory;
  palette: ThemePalette;
  syntax?: ThemeSyntaxPalette;
  density: ThemeDensity;
  radius: ThemeRadius;
  fontUI: ThemeFontUI;
  fontMono: ThemeFontMono;
  fx?: ThemeFx;
}

export { BUILTIN_THEMES } from '../lib/theme/themePresets';
