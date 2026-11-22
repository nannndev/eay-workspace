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

export type InterfaceMode = 'standard' | 'terminal';
export type IconStyle = 'colorful' | 'monochrome';
export type SurfacePattern = 'none' | 'dots' | 'grid' | 'mesh' | 'aurora' | 'scanlines';
export type FontScale = 'sm' | 'md' | 'lg';
export type ChatWidth = 'narrow' | 'standard' | 'wide';
export type MotionPreset = 'fluid' | 'snappy' | 'reduced';
export type SnapshotLayout = 'popover' | 'rail' | 'inline' | 'top';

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

export type ThemeCategory =
  | 'colorful-dark'
  | 'colorful-light'
  | 'studio'
  | 'pastel-dark'
  | 'light'
  | 'terminal';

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
  terminalScanlines: boolean;
  snapshotLayout: SnapshotLayout;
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
  terminalScanlines: true,
  snapshotLayout: 'popover',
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

export interface WorkspaceTheme {
  id: string;
  name: string;
  description: string;
  isDark: boolean;
  isCustom?: boolean;
  colorful?: boolean;
  category?: ThemeCategory;
  palette: ThemePalette;
  syntax?: ThemeSyntaxPalette;
  density: ThemeDensity;
  radius: ThemeRadius;
  fontUI: ThemeFontUI;
  fontMono: ThemeFontMono;
}

export const BUILTIN_THEMES: WorkspaceTheme[] = [
  // ── COLORFUL DARK STUDIO (MULTI-HUE DEPTH) ────────────────────
  {
    id: 'aurora-synth',
    name: 'Aurora Synth',
    description: 'Deep twilight indigo with luminous aurora cyan, electric violet, and coral depth.',
    isDark: true,
    colorful: true,
    category: 'colorful-dark',
    density: 'comfortable',
    radius: 'balanced',
    fontUI: 'Plus Jakarta Sans',
    fontMono: 'JetBrains Mono',
    palette: {
      bgCanvas: '#090D1A',
      bgSurface: '#10162B',
      bgElevated: '#17203B',
      bgHover: '#1F2A4D',
      bgCode: '#0B1021',
      borderSubtle: '#222F54',
      borderStrong: '#34477A',
      textPrimary: '#F0F6FF',
      textSecondary: '#A9B9DB',
      textMuted: '#6D80AB',
      accent: '#22D3EE',
      accentFg: '#041920',
      accentSecondary: '#A78BFA',
      accentTertiary: '#FB7185',
    },
    syntax: {
      keyword: '#C084FC',
      string: '#34D399',
      comment: '#64748B',
      number: '#FBBF24',
      type: '#22D3EE',
      function: '#60A5FA',
      property: '#F472B6',
      tag: '#FB7185',
      attr: '#38BDF8',
      operator: '#94A3B8',
    },
  },
  {
    id: 'tokyo-prism',
    name: 'Tokyo Prism',
    description: 'Vibrant nocturnal cobalt layered with magenta, electric sky, and warm gold syntax.',
    isDark: true,
    colorful: true,
    category: 'colorful-dark',
    density: 'comfortable',
    radius: 'balanced',
    fontUI: 'Manrope',
    fontMono: 'JetBrains Mono',
    palette: {
      bgCanvas: '#0D0E1C',
      bgSurface: '#15172E',
      bgElevated: '#1D203F',
      bgHover: '#262A52',
      bgCode: '#101224',
      borderSubtle: '#282C54',
      borderStrong: '#3E447D',
      textPrimary: '#F4F5FF',
      textSecondary: '#B3B8DF',
      textMuted: '#757CA8',
      accent: '#F472B6',
      accentFg: '#210615',
      accentSecondary: '#38BDF8',
      accentTertiary: '#FBBF24',
    },
    syntax: {
      keyword: '#F472B6',
      string: '#4ADE80',
      comment: '#6E74A3',
      number: '#FBBF24',
      type: '#38BDF8',
      function: '#818CF8',
      property: '#2DD4BF',
      tag: '#FB7185',
      attr: '#FCD34D',
      operator: '#9FA7D6',
    },
  },
  {
    id: 'ember-sunset',
    name: 'Ember Sunset',
    description: 'Rich dusk plum-espresso illuminated by tangerine, crimson-rose, and amber gold.',
    isDark: true,
    colorful: true,
    category: 'colorful-dark',
    density: 'comfortable',
    radius: 'soft',
    fontUI: 'DM Sans',
    fontMono: 'IBM Plex Mono',
    palette: {
      bgCanvas: '#140B13',
      bgSurface: '#1E111D',
      bgElevated: '#291728',
      bgHover: '#361F35',
      bgCode: '#180D17',
      borderSubtle: '#3A2138',
      borderStrong: '#573254',
      textPrimary: '#FFF4F0',
      textSecondary: '#D8B7C4',
      textMuted: '#997585',
      accent: '#FB923C',
      accentFg: '#240E02',
      accentSecondary: '#F43F5E',
      accentTertiary: '#FACC15',
    },
    syntax: {
      keyword: '#FB7185',
      string: '#FDE047',
      comment: '#8E6B7B',
      number: '#FB923C',
      type: '#38BDF8',
      function: '#F472B6',
      property: '#FDBA74',
      tag: '#F43F5E',
      attr: '#C084FC',
      operator: '#CBA6B5',
    },
  },
  {
    id: 'biolume-reef',
    name: 'Biolume Reef',
    description: 'Deep ocean abyssal teal enriched with glowing seafoam, azure, and coral reef highlights.',
    isDark: true,
    colorful: true,
    category: 'colorful-dark',
    density: 'comfortable',
    radius: 'balanced',
    fontUI: 'Plus Jakarta Sans',
    fontMono: 'JetBrains Mono',
    palette: {
      bgCanvas: '#061218',
      bgSurface: '#0B1D26',
      bgElevated: '#112A36',
      bgHover: '#173747',
      bgCode: '#08171F',
      borderSubtle: '#173645',
      borderStrong: '#245269',
      textPrimary: '#ECFEFF',
      textSecondary: '#99C4D1',
      textMuted: '#5D8C9C',
      accent: '#2DD4BF',
      accentFg: '#031E1B',
      accentSecondary: '#38BDF8',
      accentTertiary: '#FB7185',
    },
    syntax: {
      keyword: '#38BDF8',
      string: '#34D399',
      comment: '#588292',
      number: '#FDBA74',
      type: '#2DD4BF',
      function: '#A78BFA',
      property: '#FDA4AF',
      tag: '#FB7185',
      attr: '#7DD3FC',
      operator: '#8AB4C2',
    },
  },
  {
    id: 'catppuccin-chroma',
    name: 'Chroma Mocha',
    description: 'Velvet mocha-iris dark workspace with jewel lavender, peach, mint, and flamingo tokens.',
    isDark: true,
    colorful: true,
    category: 'colorful-dark',
    density: 'comfortable',
    radius: 'soft',
    fontUI: 'Manrope',
    fontMono: 'JetBrains Mono',
    palette: {
      bgCanvas: '#13111E',
      bgSurface: '#1B182B',
      bgElevated: '#242038',
      bgHover: '#2E2947',
      bgCode: '#161424',
      borderSubtle: '#2F2A47',
      borderStrong: '#463F69',
      textPrimary: '#F4F1FF',
      textSecondary: '#BEB8DA',
      textMuted: '#837CA6',
      accent: '#A78BFA',
      accentFg: '#140C2B',
      accentSecondary: '#34D399',
      accentTertiary: '#FB923C',
    },
    syntax: {
      keyword: '#CBA6F7',
      string: '#A6E3A1',
      comment: '#7F849C',
      number: '#FAB387',
      type: '#F9E2AF',
      function: '#89B4FA',
      property: '#94E2D5',
      tag: '#F38BA8',
      attr: '#89DCEB',
      operator: '#9399B2',
    },
  },

  // ── COLORFUL LIGHT STUDIO (LUMINOUS MULTI-TONE) ────────────────
  {
    id: 'solaris-prism',
    name: 'Solaris Prism',
    description: 'Luminous pearl-indigo daylight canvas with vivid iris, ocean cyan, and coral depth.',
    isDark: false,
    colorful: true,
    category: 'colorful-light',
    density: 'comfortable',
    radius: 'balanced',
    fontUI: 'Plus Jakarta Sans',
    fontMono: 'JetBrains Mono',
    palette: {
      bgCanvas: '#F4F5FF',
      bgSurface: '#FFFFFF',
      bgElevated: '#EAEBFF',
      bgHover: '#DFE2FF',
      bgCode: '#F1F2FE',
      borderSubtle: '#D8DCF8',
      borderStrong: '#B6BEEE',
      textPrimary: '#131531',
      textSecondary: '#474B78',
      textMuted: '#757AA6',
      accent: '#4F46E5',
      accentFg: '#FFFFFF',
      accentSecondary: '#0891B2',
      accentTertiary: '#E11D48',
    },
    syntax: {
      keyword: '#7C3AED',
      string: '#059669',
      comment: '#7A80A3',
      number: '#D97706',
      type: '#0284C7',
      function: '#4F46E5',
      property: '#DB2777',
      tag: '#E11D48',
      attr: '#0D9488',
      operator: '#5B618A',
    },
  },
  {
    id: 'citrus-breeze',
    name: 'Citrus Breeze',
    description: 'Airy coastal sky-ivory paired with vivid cerulean, sunlit tangerine, and emerald.',
    isDark: false,
    colorful: true,
    category: 'colorful-light',
    density: 'comfortable',
    radius: 'balanced',
    fontUI: 'Manrope',
    fontMono: 'JetBrains Mono',
    palette: {
      bgCanvas: '#F1F9FD',
      bgSurface: '#FFFFFF',
      bgElevated: '#E2F2FA',
      bgHover: '#D4EBF7',
      bgCode: '#EDF6FB',
      borderSubtle: '#CCE4F2',
      borderStrong: '#9ECBE4',
      textPrimary: '#0C2233',
      textSecondary: '#385C75',
      textMuted: '#6588A1',
      accent: '#0284C7',
      accentFg: '#FFFFFF',
      accentSecondary: '#EA580C',
      accentTertiary: '#059669',
    },
    syntax: {
      keyword: '#0369A1',
      string: '#047857',
      comment: '#6B8A9E',
      number: '#EA580C',
      type: '#7C3AED',
      function: '#0284C7',
      property: '#C2410C',
      tag: '#E11D48',
      attr: '#0D9488',
      operator: '#486B82',
    },
  },
  {
    id: 'blossom-studio',
    name: 'Blossom Studio',
    description: 'Radiant rose-quartz daylight studio with berry magenta, royal violet, and warm amber.',
    isDark: false,
    colorful: true,
    category: 'colorful-light',
    density: 'comfortable',
    radius: 'soft',
    fontUI: 'DM Sans',
    fontMono: 'JetBrains Mono',
    palette: {
      bgCanvas: '#FDF3F7',
      bgSurface: '#FFFDFE',
      bgElevated: '#F9E4EE',
      bgHover: '#F4D5E4',
      bgCode: '#FAF0F5',
      borderSubtle: '#F0CEE0',
      borderStrong: '#DFABC5',
      textPrimary: '#29101F',
      textSecondary: '#6E3F5A',
      textMuted: '#9B6B86',
      accent: '#DB2777',
      accentFg: '#FFFFFF',
      accentSecondary: '#7C3AED',
      accentTertiary: '#D97706',
    },
    syntax: {
      keyword: '#BE185D',
      string: '#0F766E',
      comment: '#967085',
      number: '#D97706',
      type: '#7C3AED',
      function: '#2563EB',
      property: '#DB2777',
      tag: '#E11D48',
      attr: '#9333EA',
      operator: '#704960',
    },
  },
  {
    id: 'botanical-chroma',
    name: 'Botanical Chroma',
    description: 'Fresh dew-mint workspace accented with lush emerald, studio cobalt, and marigold.',
    isDark: false,
    colorful: true,
    category: 'colorful-light',
    density: 'comfortable',
    radius: 'soft',
    fontUI: 'Plus Jakarta Sans',
    fontMono: 'JetBrains Mono',
    palette: {
      bgCanvas: '#EFFBF6',
      bgSurface: '#FCFFFD',
      bgElevated: '#DDF5EA',
      bgHover: '#CEEDDF',
      bgCode: '#E9F8F1',
      borderSubtle: '#C5E9D9',
      borderStrong: '#96D4B8',
      textPrimary: '#0D261D',
      textSecondary: '#356352',
      textMuted: '#639180',
      accent: '#059669',
      accentFg: '#FFFFFF',
      accentSecondary: '#2563EB',
      accentTertiary: '#D97706',
    },
    syntax: {
      keyword: '#047857',
      string: '#2563EB',
      comment: '#688F80',
      number: '#D97706',
      type: '#0D9488',
      function: '#4F46E5',
      property: '#059669',
      tag: '#DC2626',
      attr: '#7C3AED',
      operator: '#456E5E',
    },
  },
  {
    id: 'apricot-mirage',
    name: 'Apricot Mirage',
    description: 'Sunlit apricot-cream daylight theme with vivid coral-orange, plum violet, and lagoon teal.',
    isDark: false,
    colorful: true,
    category: 'colorful-light',
    density: 'comfortable',
    radius: 'balanced',
    fontUI: 'DM Sans',
    fontMono: 'IBM Plex Mono',
    palette: {
      bgCanvas: '#FFF6ED',
      bgSurface: '#FFFDFB',
      bgElevated: '#FDE8D4',
      bgHover: '#FADCC0',
      bgCode: '#FCF1E5',
      borderSubtle: '#F4D4B8',
      borderStrong: '#E4B48B',
      textPrimary: '#29170B',
      textSecondary: '#704B32',
      textMuted: '#9E7559',
      accent: '#EA580C',
      accentFg: '#FFFFFF',
      accentSecondary: '#9333EA',
      accentTertiary: '#0D9488',
    },
    syntax: {
      keyword: '#C2410C',
      string: '#0F766E',
      comment: '#9A775E',
      number: '#9333EA',
      type: '#0284C7',
      function: '#DB2777',
      property: '#B45309',
      tag: '#DC2626',
      attr: '#7C3AED',
      operator: '#78533A',
    },
  },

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
