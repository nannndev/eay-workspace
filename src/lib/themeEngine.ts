import {
  AppearancePreferences,
  BUILTIN_THEMES,
  DEFAULT_APPEARANCE,
  ThemePalette,
  ThemeRadius,
  WorkspaceTheme,
} from '../types/theme';

const ACTIVE_THEME_KEY = 'eay_workspace_active_theme_v1';
const CUSTOM_THEMES_KEY = 'eay_workspace_custom_themes_v1';

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [12, 12, 16];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('')
  );
}

function mixHex(a: string, b: string, weightB: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return rgbToHex(
    r1 + (r2 - r1) * weightB,
    g1 + (g2 - g1) * weightB,
    b1 + (b2 - b1) * weightB
  );
}

export function getContrastForeground(hexColor: string): string {
  try {
    const [r, g, b] = hexToRgb(hexColor);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.58 ? '#09090B' : '#F8FAFC';
  } catch {
    return '#09090B';
  }
}

export function isDarkHex(hexColor: string): boolean {
  try {
    const [r, g, b] = hexToRgb(hexColor);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance < 0.45;
  } catch {
    return true;
  }
}

/**
 * Generates a cohesive 12-token theme palette from a base canvas color and accent color.
 */
export function generateHarmoniousPalette(bgCanvas: string, accent: string): ThemePalette {
  const dark = isDarkHex(bgCanvas);
  const liftTarget = dark ? '#FFFFFF' : '#000000';
  const surfaceMix = dark ? 0.045 : 0.0;

  return {
    bgCanvas,
    bgSurface: dark ? mixHex(bgCanvas, liftTarget, surfaceMix) : '#FFFFFF',
    bgElevated: dark ? mixHex(bgCanvas, liftTarget, 0.085) : mixHex(bgCanvas, liftTarget, 0.04),
    bgHover: dark ? mixHex(bgCanvas, liftTarget, 0.125) : mixHex(bgCanvas, liftTarget, 0.075),
    bgCode: dark ? mixHex(bgCanvas, liftTarget, 0.025) : mixHex(bgCanvas, liftTarget, 0.025),
    borderSubtle: dark ? mixHex(bgCanvas, liftTarget, 0.11) : mixHex(bgCanvas, liftTarget, 0.1),
    borderStrong: dark ? mixHex(bgCanvas, liftTarget, 0.18) : mixHex(bgCanvas, liftTarget, 0.19),
    textPrimary: dark ? mixHex('#F5F6FA', accent, 0.04) : '#111113',
    textSecondary: dark ? mixHex('#A3A8B8', accent, 0.06) : '#4B505C',
    textMuted: dark ? mixHex('#6D7282', accent, 0.05) : '#757B88',
    accent,
    accentFg: getContrastForeground(accent),
  };
}

function getRadiusPx(
  radius: ThemeRadius,
  terminalMode: boolean
): { base: string; sm: string; lg: string } {
  if (terminalMode) {
    return { base: '2px', sm: '1px', lg: '3px' };
  }
  switch (radius) {
    case 'sharp':
      return { base: '4px', sm: '3px', lg: '6px' };
    case 'soft':
      return { base: '12px', sm: '8px', lg: '16px' };
    case 'balanced':
    default:
      return { base: '8px', sm: '6px', lg: '12px' };
  }
}

export function applyThemeToDocument(
  theme: WorkspaceTheme,
  appearance: AppearancePreferences = DEFAULT_APPEARANCE
): void {
  const root = document.documentElement;
  const p = theme.palette;
  const [ar, ag, ab] = hexToRgb(p.accent);
  const isTerminal = appearance.interfaceMode === 'terminal';
  const rad = getRadiusPx(theme.radius, isTerminal);

  root.classList.toggle('dark', theme.isDark);
  root.dataset.theme = theme.id;
  root.dataset.density = theme.density;
  root.dataset.interfaceMode = appearance.interfaceMode;
  root.dataset.surfacePattern = appearance.surfacePattern;
  root.dataset.motion = appearance.motionPreset;
  root.dataset.terminalScanlines = appearance.terminalScanlines ? 'on' : 'off';

  const fontSizeMap = { sm: '14.5px', md: '16px', lg: '17px' };
  root.style.fontSize = fontSizeMap[appearance.fontScale] || '16px';

  root.style.setProperty('--bg-canvas', p.bgCanvas);
  root.style.setProperty('--bg-surface', p.bgSurface);
  root.style.setProperty('--bg-elevated', p.bgElevated);
  root.style.setProperty('--bg-hover', p.bgHover);
  root.style.setProperty('--bg-code', p.bgCode);
  root.style.setProperty('--border-subtle', p.borderSubtle);
  root.style.setProperty('--border-strong', p.borderStrong);
  root.style.setProperty('--text-primary', p.textPrimary);
  root.style.setProperty('--text-secondary', p.textSecondary);
  root.style.setProperty('--text-muted', p.textMuted);
  root.style.setProperty('--accent', p.accent);
  root.style.setProperty('--accent-fg', p.accentFg || getContrastForeground(p.accent));
  root.style.setProperty('--accent-soft', `rgba(${ar}, ${ag}, ${ab}, ${theme.isDark ? 0.14 : 0.1})`);
  root.style.setProperty('--accent-glow', `rgba(${ar}, ${ag}, ${ab}, ${theme.isDark ? 0.26 : 0.16})`);
  root.style.setProperty('--radius-base', rad.base);
  root.style.setProperty('--radius-sm', rad.sm);
  root.style.setProperty('--radius-lg', rad.lg);

  const monoStack = `"${theme.fontMono}", ui-monospace, SFMono-Regular, monospace`;
  const uiStack = isTerminal
    ? monoStack
    : `"${theme.fontUI}", -apple-system, BlinkMacSystemFont, sans-serif`;

  root.style.setProperty('--font-ui', uiStack);
  root.style.setProperty('--font-mono', monoStack);
}

export function loadCustomThemes(): WorkspaceTheme[] {
  try {
    const raw = localStorage.getItem(CUSTOM_THEMES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomThemes(themes: WorkspaceTheme[]): void {
  localStorage.setItem(CUSTOM_THEMES_KEY, JSON.stringify(themes));
}

export function loadActiveThemeId(): string {
  return localStorage.getItem(ACTIVE_THEME_KEY) || BUILTIN_THEMES[0].id;
}

export function saveActiveThemeId(themeId: string): void {
  localStorage.setItem(ACTIVE_THEME_KEY, themeId);
}

const APPEARANCE_KEY = 'eay_workspace_appearance_v2';
const LEGACY_APPEARANCE_KEY = 'eay_workspace_appearance_v1';

export function loadAppearance(): AppearancePreferences {
  try {
    const raw = localStorage.getItem(APPEARANCE_KEY);
    if (raw) {
      return { ...DEFAULT_APPEARANCE, ...JSON.parse(raw) };
    }
    const legacy = localStorage.getItem(LEGACY_APPEARANCE_KEY);
    if (legacy) {
      const parsed = JSON.parse(legacy) as Partial<AppearancePreferences>;
      const migrated: AppearancePreferences = {
        ...DEFAULT_APPEARANCE,
        ...parsed,
        themeTransition:
          !parsed.themeTransition || parsed.themeTransition === 'iris-grid'
            ? 'random'
            : parsed.themeTransition,
      };
      localStorage.setItem(APPEARANCE_KEY, JSON.stringify(migrated));
      return migrated;
    }
    return DEFAULT_APPEARANCE;
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

export function saveAppearance(prefs: AppearancePreferences): void {
  localStorage.setItem(APPEARANCE_KEY, JSON.stringify(prefs));
}

export function resolveThemeById(
  id: string,
  customThemes: WorkspaceTheme[]
): WorkspaceTheme {
  return (
    BUILTIN_THEMES.find((t) => t.id === id) ||
    customThemes.find((t) => t.id === id) ||
    BUILTIN_THEMES[0]
  );
}
