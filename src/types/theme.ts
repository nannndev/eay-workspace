export type ThemeDensity = 'compact' | 'comfortable';
export type ThemeRadius = 'sharp' | 'balanced' | 'soft';
export type ThemeFontUI = 'Plus Jakarta Sans' | 'Manrope' | 'DM Sans';
export type ThemeFontMono = 'JetBrains Mono' | 'IBM Plex Mono';

export type InterfaceMode = 'standard' | 'terminal';
export type SurfacePattern = 'none' | 'dots' | 'grid' | 'mesh' | 'scanlines';
export type FontScale = 'sm' | 'md' | 'lg';
export type ChatWidth = 'narrow' | 'standard' | 'wide';
export type MotionPreset = 'fluid' | 'snappy' | 'reduced';
export type ThemeTransitionPattern =
  | 'random'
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

export type ThemeCategory = 'studio' | 'pastel-dark' | 'light' | 'terminal';

export interface AppearancePreferences {
  interfaceMode: InterfaceMode;
  surfacePattern: SurfacePattern;
  fontScale: FontScale;
  chatWidth: ChatWidth;
  motionPreset: MotionPreset;
  themeTransition: ThemeTransitionPattern;
  terminalScanlines: boolean;
}

export const DEFAULT_APPEARANCE: AppearancePreferences = {
  interfaceMode: 'standard',
  surfacePattern: 'dots',
  fontScale: 'md',
  chatWidth: 'standard',
  motionPreset: 'fluid',
  themeTransition: 'random',
  terminalScanlines: true,
};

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
}

export interface WorkspaceTheme {
  id: string;
  name: string;
  description: string;
  isDark: boolean;
  isCustom?: boolean;
  category?: ThemeCategory;
  palette: ThemePalette;
  density: ThemeDensity;
  radius: ThemeRadius;
  fontUI: ThemeFontUI;
  fontMono: ThemeFontMono;
}

export const BUILTIN_THEMES: WorkspaceTheme[] = [
  // ── DEEP DARK STUDIO ───────────────────────────────────────────
  {
    id: 'deep-obsidian',
    name: 'Deep Obsidian',
    description: 'Ultra-low glare monochrome dark for long coding and research sessions.',
    isDark: true,
    category: 'studio',
    density: 'comfortable',
    radius: 'balanced',
    fontUI: 'Plus Jakarta Sans',
    fontMono: 'JetBrains Mono',
    palette: {
      bgCanvas: '#070709',
      bgSurface: '#0F0F12',
      bgElevated: '#16161B',
      bgHover: '#1D1D24',
      bgCode: '#0B0B0F',
      borderSubtle: '#1E1E26',
      borderStrong: '#2D2D38',
      textPrimary: '#F4F4F6',
      textSecondary: '#A4A4B3',
      textMuted: '#6E6E7D',
      accent: '#E4E4E9',
      accentFg: '#08080A',
    },
  },
  {
    id: 'midnight-cobalt',
    name: 'Midnight Slate',
    description: 'Cool deep navy-charcoal surfaces with crisp steel-blue focus cues.',
    isDark: true,
    category: 'studio',
    density: 'comfortable',
    radius: 'balanced',
    fontUI: 'Manrope',
    fontMono: 'JetBrains Mono',
    palette: {
      bgCanvas: '#090D16',
      bgSurface: '#101624',
      bgElevated: '#172033',
      bgHover: '#1E2940',
      bgCode: '#0C1220',
      borderSubtle: '#1D2940',
      borderStrong: '#2C3D5E',
      textPrimary: '#EFF4FC',
      textSecondary: '#9AA9C4',
      textMuted: '#647594',
      accent: '#60A5FA',
      accentFg: '#071121',
    },
  },
  {
    id: 'carbon-amber',
    name: 'Carbon Amber',
    description: 'Warm tungsten-lit charcoal studio engineered for zero blue-light fatigue.',
    isDark: true,
    category: 'studio',
    density: 'comfortable',
    radius: 'sharp',
    fontUI: 'DM Sans',
    fontMono: 'IBM Plex Mono',
    palette: {
      bgCanvas: '#0C0B09',
      bgSurface: '#141210',
      bgElevated: '#1D1A16',
      bgHover: '#26221C',
      bgCode: '#100E0C',
      borderSubtle: '#26221D',
      borderStrong: '#38322A',
      textPrimary: '#F6F3EC',
      textSecondary: '#B3AA9B',
      textMuted: '#7C7467',
      accent: '#F59E0B',
      accentFg: '#140E04',
    },
  },
  {
    id: 'pine-terminal',
    name: 'Pine Slate',
    description: 'Deep botanical dark slate with quiet sage emerald accents.',
    isDark: true,
    category: 'studio',
    density: 'compact',
    radius: 'balanced',
    fontUI: 'Plus Jakarta Sans',
    fontMono: 'JetBrains Mono',
    palette: {
      bgCanvas: '#060B09',
      bgSurface: '#0D1411',
      bgElevated: '#131E1A',
      bgHover: '#1A2923',
      bgCode: '#09100D',
      borderSubtle: '#192621',
      borderStrong: '#283D35',
      textPrimary: '#EEF6F2',
      textSecondary: '#98B2A6',
      textMuted: '#607A6E',
      accent: '#34D399',
      accentFg: '#051A12',
    },
  },
  {
    id: 'nordic-dusk',
    name: 'Nordic Dusk',
    description: 'Soft arctic dark slate with glacier cyan highlights and gentle contrast.',
    isDark: true,
    category: 'studio',
    density: 'comfortable',
    radius: 'soft',
    fontUI: 'Manrope',
    fontMono: 'IBM Plex Mono',
    palette: {
      bgCanvas: '#12161F',
      bgSurface: '#191F2C',
      bgElevated: '#212939',
      bgHover: '#293347',
      bgCode: '#151A25',
      borderSubtle: '#273042',
      borderStrong: '#38445C',
      textPrimary: '#ECEFF4',
      textSecondary: '#A8B5C9',
      textMuted: '#73829C',
      accent: '#88C0D0',
      accentFg: '#0E1721',
    },
  },

  // ── DEEP DARK + PASTEL ACCENTS ─────────────────────────────────
  {
    id: 'obsidian-lavender',
    name: 'Obsidian Lavender',
    description: 'Ultra-deep obsidian paired with luminous pastel lavender accents.',
    isDark: true,
    category: 'pastel-dark',
    density: 'comfortable',
    radius: 'balanced',
    fontUI: 'Plus Jakarta Sans',
    fontMono: 'JetBrains Mono',
    palette: {
      bgCanvas: '#08070E',
      bgSurface: '#100E1B',
      bgElevated: '#181529',
      bgHover: '#221E38',
      bgCode: '#0C0A14',
      borderSubtle: '#231F38',
      borderStrong: '#363056',
      textPrimary: '#F5F3FF',
      textSecondary: '#B8B1D6',
      textMuted: '#7B739E',
      accent: '#C4B5FD',
      accentFg: '#140E26',
    },
  },
  {
    id: 'velvet-rose',
    name: 'Velvet Rose',
    description: 'Deep plum-black studio brought alive with soft sakura pastel rose.',
    isDark: true,
    category: 'pastel-dark',
    density: 'comfortable',
    radius: 'soft',
    fontUI: 'Manrope',
    fontMono: 'JetBrains Mono',
    palette: {
      bgCanvas: '#0B070A',
      bgSurface: '#150E13',
      bgElevated: '#20151D',
      bgHover: '#2C1D28',
      bgCode: '#100A0E',
      borderSubtle: '#2C1E28',
      borderStrong: '#442E3E',
      textPrimary: '#FFF1F4',
      textSecondary: '#D2B3BE',
      textMuted: '#91707D',
      accent: '#FDA4AF',
      accentFg: '#240910',
    },
  },
  {
    id: 'abyssal-mint',
    name: 'Abyssal Mint',
    description: 'Pitch-deep abyssal teal canvas lifted by crisp pastel mint-aqua.',
    isDark: true,
    category: 'pastel-dark',
    density: 'comfortable',
    radius: 'balanced',
    fontUI: 'Plus Jakarta Sans',
    fontMono: 'JetBrains Mono',
    palette: {
      bgCanvas: '#050A0A',
      bgSurface: '#0C1414',
      bgElevated: '#132020',
      bgHover: '#1B2D2D',
      bgCode: '#081010',
      borderSubtle: '#1A2D2C',
      borderStrong: '#294745',
      textPrimary: '#ECFDF7',
      textSecondary: '#9EC7BC',
      textMuted: '#638A80',
      accent: '#6EE7B7',
      accentFg: '#041C14',
    },
  },
  {
    id: 'midnight-peach',
    name: 'Midnight Peach',
    description: 'Warm deep espresso-obsidian accented with glowing pastel apricot peach.',
    isDark: true,
    category: 'pastel-dark',
    density: 'comfortable',
    radius: 'balanced',
    fontUI: 'DM Sans',
    fontMono: 'IBM Plex Mono',
    palette: {
      bgCanvas: '#0C0807',
      bgSurface: '#16100E',
      bgElevated: '#211815',
      bgHover: '#2D211D',
      bgCode: '#110C0A',
      borderSubtle: '#2E211D',
      borderStrong: '#47342D',
      textPrimary: '#FFF6F0',
      textSecondary: '#D1B8AA',
      textMuted: '#92796C',
      accent: '#FDBA74',
      accentFg: '#211003',
    },
  },
  {
    id: 'ink-periwinkle',
    name: 'Ink Periwinkle',
    description: 'Deep midnight ink canvas paired with airy pastel sky-periwinkle highlights.',
    isDark: true,
    category: 'pastel-dark',
    density: 'comfortable',
    radius: 'soft',
    fontUI: 'Manrope',
    fontMono: 'JetBrains Mono',
    palette: {
      bgCanvas: '#070913',
      bgSurface: '#0E1324',
      bgElevated: '#161D35',
      bgHover: '#1F2948',
      bgCode: '#0A0E1C',
      borderSubtle: '#1E2745',
      borderStrong: '#303F6B',
      textPrimary: '#F0F6FF',
      textSecondary: '#A8B9DC',
      textMuted: '#6D7FA6',
      accent: '#93C5FD',
      accentFg: '#081428',
    },
  },

  // ── LIGHT STUDIO THEMES ────────────────────────────────────────
  {
    id: 'paper-studio',
    name: 'Paper Studio',
    description: 'High-clarity neutral alabaster editorial surface with crisp charcoal ink.',
    isDark: false,
    category: 'light',
    density: 'comfortable',
    radius: 'balanced',
    fontUI: 'Plus Jakarta Sans',
    fontMono: 'JetBrains Mono',
    palette: {
      bgCanvas: '#F6F6F4',
      bgSurface: '#FFFFFF',
      bgElevated: '#EFEFED',
      bgHover: '#E7E7E4',
      bgCode: '#F2F2EF',
      borderSubtle: '#E2E2DE',
      borderStrong: '#CCCCCC',
      textPrimary: '#111113',
      textSecondary: '#52525B',
      textMuted: '#7A7A85',
      accent: '#18181B',
      accentFg: '#FFFFFF',
    },
  },
  {
    id: 'porcelain-sky',
    name: 'Porcelain Sky',
    description: 'Clean snow-porcelain daylight theme accented with vivid studio cobalt.',
    isDark: false,
    category: 'light',
    density: 'comfortable',
    radius: 'balanced',
    fontUI: 'Manrope',
    fontMono: 'JetBrains Mono',
    palette: {
      bgCanvas: '#F3F6FB',
      bgSurface: '#FFFFFF',
      bgElevated: '#E8EFF8',
      bgHover: '#DCE7F5',
      bgCode: '#EEF3FA',
      borderSubtle: '#D9E4F2',
      borderStrong: '#BCCDE4',
      textPrimary: '#0F172A',
      textSecondary: '#475569',
      textMuted: '#74849B',
      accent: '#2563EB',
      accentFg: '#FFFFFF',
    },
  },
  {
    id: 'matcha-linen',
    name: 'Matcha Linen',
    description: 'Soft botanical cream-linen daylight canvas with serene sage-matcha accents.',
    isDark: false,
    category: 'light',
    density: 'comfortable',
    radius: 'soft',
    fontUI: 'Plus Jakarta Sans',
    fontMono: 'JetBrains Mono',
    palette: {
      bgCanvas: '#F3F7F2',
      bgSurface: '#FCFDFB',
      bgElevated: '#E6EFE5',
      bgHover: '#DAE7D9',
      bgCode: '#ECF3EB',
      borderSubtle: '#D6E4D5',
      borderStrong: '#B7CEB6',
      textPrimary: '#122119',
      textSecondary: '#455E50',
      textMuted: '#708A7B',
      accent: '#059669',
      accentFg: '#FFFFFF',
    },
  },
  {
    id: 'sakura-ivory',
    name: 'Sakura Ivory',
    description: 'Warm blush-ivory editorial daylight palette with lively pastel sakura rose.',
    isDark: false,
    category: 'light',
    density: 'comfortable',
    radius: 'soft',
    fontUI: 'DM Sans',
    fontMono: 'JetBrains Mono',
    palette: {
      bgCanvas: '#FAF4F6',
      bgSurface: '#FFFDFE',
      bgElevated: '#F4E6EB',
      bgHover: '#EEDAE1',
      bgCode: '#F6ECEF',
      borderSubtle: '#EBD6DE',
      borderStrong: '#D9B8C5',
      textPrimary: '#24121A',
      textSecondary: '#664956',
      textMuted: '#967483',
      accent: '#DB2777',
      accentFg: '#FFFFFF',
    },
  },
  {
    id: 'latte-sand',
    name: 'Latte Sand',
    description: 'Low-glare warm parchment daylight theme with roasted amber-terracotta ink.',
    isDark: false,
    category: 'light',
    density: 'comfortable',
    radius: 'balanced',
    fontUI: 'DM Sans',
    fontMono: 'IBM Plex Mono',
    palette: {
      bgCanvas: '#F7F3EA',
      bgSurface: '#FDFBF7',
      bgElevated: '#EFE7D8',
      bgHover: '#E6DBC6',
      bgCode: '#F2ECE0',
      borderSubtle: '#E4D9C5',
      borderStrong: '#CEC0A6',
      textPrimary: '#211A12',
      textSecondary: '#635544',
      textMuted: '#8F7E6A',
      accent: '#C26B18',
      accentFg: '#FFFFFF',
    },
  },

  // ── TERMINAL TUI THEMES ────────────────────────────────────────
  {
    id: 'phosphor-crt',
    name: 'Phosphor CRT',
    description: 'Classic high-contrast monochrome emerald terminal for focused keyboard sessions.',
    isDark: true,
    category: 'terminal',
    density: 'compact',
    radius: 'sharp',
    fontUI: 'DM Sans',
    fontMono: 'JetBrains Mono',
    palette: {
      bgCanvas: '#040806',
      bgSurface: '#08100C',
      bgElevated: '#0D1913',
      bgHover: '#13241B',
      bgCode: '#060C09',
      borderSubtle: '#15291F',
      borderStrong: '#224534',
      textPrimary: '#D9FCE8',
      textSecondary: '#7BC99F',
      textMuted: '#4A8264',
      accent: '#22C55E',
      accentFg: '#031208',
    },
  },
  {
    id: 'amber-vt100',
    name: 'Amber VT100',
    description: 'Retro warm phosphor-amber console tuned for sharp monospace clarity.',
    isDark: true,
    category: 'terminal',
    density: 'compact',
    radius: 'sharp',
    fontUI: 'DM Sans',
    fontMono: 'IBM Plex Mono',
    palette: {
      bgCanvas: '#080603',
      bgSurface: '#110D07',
      bgElevated: '#1A140B',
      bgHover: '#241C0F',
      bgCode: '#0C0905',
      borderSubtle: '#292012',
      borderStrong: '#42331C',
      textPrimary: '#FDECC8',
      textSecondary: '#CFA96D',
      textMuted: '#8B6F42',
      accent: '#F59E0B',
      accentFg: '#140D02',
    },
  },
];
