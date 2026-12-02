import { SurfacePattern, ThemePalette, ThemeTransitionPattern } from '../../types/theme';

export const COLOR_FIELDS: Array<{ key: keyof ThemePalette; label: string; hint: string }> = [
  { key: 'bgCanvas', label: 'Canvas', hint: 'Main background field' },
  { key: 'bgSurface', label: 'Surface', hint: 'Sidebar and panel surface' },
  { key: 'bgElevated', label: 'Elevated', hint: 'Inputs and elevated controls' },
  { key: 'bgHover', label: 'Hover', hint: 'Interactive row hover' },
  { key: 'bgCode', label: 'Code Surface', hint: 'Code blocks and editor' },
  { key: 'borderSubtle', label: 'Hairline Border', hint: 'Subtle dividers' },
  { key: 'borderStrong', label: 'Strong Border', hint: 'Active boundaries' },
  { key: 'textPrimary', label: 'Primary Text', hint: 'Headings and body copy' },
  { key: 'textSecondary', label: 'Secondary Text', hint: 'Labels and descriptions' },
  { key: 'textMuted', label: 'Muted Text', hint: 'Timestamps and metadata' },
  { key: 'accent', label: 'Primary Accent', hint: 'Primary actions and focus' },
  { key: 'accentSecondary', label: 'Secondary Accent', hint: 'Ambient glow & gradient blend' },
  { key: 'accentTertiary', label: 'Tertiary Accent', hint: 'Multi-hue atmospheric depth' },
];

export const QUICK_HARMONY_SEEDS: Array<{
  label: string;
  canvas: string;
  accent: string;
  secondary?: string;
  tertiary?: string;
}> = [
  { label: 'Obsidian Mono', canvas: '#070709', accent: '#E4E4E9' },
  { label: 'Cobalt Dual', canvas: '#090D16', accent: '#60A5FA', secondary: '#81A1C1' },
  { label: 'Cozy Espresso', canvas: '#0C0B09', accent: '#E2A579' },
  { label: 'Paper Light', canvas: '#F6F6F4', accent: '#18181B' },
  { label: 'Aurora Custom', canvas: '#090D1A', accent: '#22D3EE', secondary: '#A78BFA', tertiary: '#FB7185' },
  { label: 'Solaris Custom', canvas: '#F4F5FF', accent: '#4F46E5', secondary: '#0891B2', tertiary: '#E11D48' },
];

export const TRANSITION_OPTIONS: Array<{
  id: ThemeTransitionPattern;
  label: string;
  desc: string;
}> = [
  { id: 'random', label: 'Random Pattern', desc: 'Automatically shuffles a fresh whole-UI geometric pattern on every theme switch' },
  { id: 'cross-fade', label: 'Silky Fade (GPU)', desc: '100% GPU-composited opacity dissolve — ultra-smooth 60/120fps on any hardware' },
  { id: 'diamond-burst', label: 'Diamond Prism', desc: 'Crisp rotated diamond expands the whole UI outward from click origin' },
  { id: 'hex-portal', label: 'Hexagon Aperture', desc: '6-sided hexagonal portal opens the entire workspace smoothly' },
  { id: 'star-burst', label: 'Starburst Facet', desc: '8-pointed geometric star sweeps the full UI into view' },
  { id: 'stepped-cascade', label: 'Stepped Cascade', desc: 'Architectural 5-tier staircase wave glides horizontally across the screen' },
  { id: 'split-curtain', label: 'Chevron Blade', desc: 'Bold V-shaped chevron blade slices across the entire workspace' },
  { id: 'diagonal-weave', label: 'Diagonal Sweep', desc: '45° angled diagonal sweep with smooth opposite parallax drift' },
  { id: 'pixel-curtain', label: 'Shutter Frame', desc: 'Rounded viewport shutter unfolds the new UI from your click point' },
  { id: 'iris-grid', label: 'Iris Circle', desc: 'Smooth radial circle reveal radiating outward with subtle depth' },
  { id: 'radial-ripple', label: 'Fluid Bloom', desc: 'Soft-focus radial bloom with gentle scale breath across the whole UI' },
  { id: 'none', label: 'Instant', desc: 'Immediate switch with no motion effect' },
];

export const SURFACE_PATTERNS: Array<{ id: SurfacePattern; label: string }> = [
  { id: 'none', label: 'Clean' },
  { id: 'dots', label: 'Dot Matrix' },
  { id: 'grid', label: 'Tech Grid' },
  { id: 'ascii-grid', label: 'ASCII Matrix' },
  { id: 'mesh', label: 'Ambient Mesh' },
  { id: 'aurora', label: 'Chromatic Aura' },
  { id: 'scanlines', label: 'Scanlines' },
];
