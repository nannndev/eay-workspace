import {
  AppearancePreferences,
  BUILTIN_THEMES,
  DEFAULT_APPEARANCE,
  DEFAULT_WHIP_SETTINGS,
  StickmanWhipSettings,
  ThemePalette,
  ThemeRadius,
  ThemeTransitionCurvePreset,
  TRANSITION_CURVE_PRESETS,
  WhipFrequency,
  WhipSoundEffect,
  WorkspaceTheme,
} from '../../types/theme';
import { applyThemeFx, sanitizeFx } from './themeFx';
import {
  clampTransitionDuration,
  sanitizeBezierTuple,
} from './themeTransition';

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

function shiftHexHue(hex: string, degShift: number): string {
  const [r0, g0, b0] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r0, g0, b0);
  const min = Math.min(r0, g0, b0);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r0:
        h = (g0 - b0) / d + (g0 < b0 ? 6 : 0);
        break;
      case g0:
        h = (b0 - r0) / d + 2;
        break;
      default:
        h = (r0 - g0) / d + 4;
        break;
    }
    h *= 60;
  }

  const nextH = ((h + degShift) % 360 + 360) % 360;
  const nextS = Math.max(0.35, Math.min(0.85, s || 0.6));
  const c = (1 - Math.abs(2 * l - 1)) * nextS;
  const x = c * (1 - Math.abs(((nextH / 60) % 2) - 1));
  const m = l - c / 2;

  let r = 0;
  let g = 0;
  let b = 0;
  if (nextH < 60) [r, g, b] = [c, x, 0];
  else if (nextH < 120) [r, g, b] = [x, c, 0];
  else if (nextH < 180) [r, g, b] = [0, c, x];
  else if (nextH < 240) [r, g, b] = [0, x, c];
  else if (nextH < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

/**
 * Generates a cohesive multi-token theme palette from a base canvas color and accent color.
 */
export function generateHarmoniousPalette(
  bgCanvas: string,
  accent: string,
  accentSecondary?: string,
  accentTertiary?: string
): ThemePalette {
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
    accentSecondary: accentSecondary || shiftHexHue(accent, 52),
    accentTertiary: accentTertiary || shiftHexHue(accent, -58),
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

const SYNTAX_VAR_KEYS = [
  ['keyword', '--syn-keyword'],
  ['string', '--syn-string'],
  ['comment', '--syn-comment'],
  ['number', '--syn-number'],
  ['type', '--syn-type'],
  ['function', '--syn-function'],
  ['property', '--syn-property'],
  ['tag', '--syn-tag'],
  ['attr', '--syn-attr'],
  ['operator', '--syn-operator'],
] as const;

export function applyThemeToDocument(
  theme: WorkspaceTheme,
  appearance: AppearancePreferences = DEFAULT_APPEARANCE
): void {
  const root = document.documentElement;
  const p = theme.palette;
  const hasSecondary = Boolean(p.accentSecondary && p.accentSecondary !== p.accent);
  const secondary = p.accentSecondary || p.accent;
  const tertiary = p.accentTertiary || secondary;
  const [ar, ag, ab] = hexToRgb(p.accent);
  const [sr, sg, sb] = hexToRgb(secondary);
  const [tr, tg, tb] = hexToRgb(tertiary);
  const isTerminal = appearance.interfaceMode === 'terminal';
  const isAscii = appearance.interfaceMode === 'ascii';
  const isMonospaceChrome = isTerminal || isAscii;
  const isGlass = Boolean(
    !isMonospaceChrome && (theme.glass || theme.category === 'liquid-glass')
  );
  const isColorful = Boolean(!isAscii && (theme.colorful || hasSecondary));
  const rad = isAscii
    ? { base: '0px', sm: '0px', lg: '0px' }
    : isGlass
    ? { base: '14px', sm: '10px', lg: '20px' }
    : getRadiusPx(theme.radius, isTerminal);

  root.classList.toggle('dark', theme.isDark);
  root.dataset.theme = theme.id;
  root.dataset.themeColorful = isColorful ? 'true' : 'false';
  root.dataset.themeGlass = isGlass ? 'true' : 'false';
  root.dataset.iconStyle = appearance.iconStyle || 'colorful';
  root.dataset.density = theme.density;
  root.dataset.interfaceMode = appearance.interfaceMode;
  root.dataset.surfacePattern = appearance.surfacePattern;
  const crtIntensity =
    typeof appearance.crtScanlineIntensity === 'number' &&
    Number.isFinite(appearance.crtScanlineIntensity)
      ? Math.max(0, Math.min(100, Math.round(appearance.crtScanlineIntensity)))
      : DEFAULT_APPEARANCE.crtScanlineIntensity;
  const isCrtOn = Boolean(appearance.terminalScanlines && crtIntensity > 0);
  const crtNorm = crtIntensity / 100;

  root.dataset.motion = appearance.motionPreset;
  root.dataset.terminalScanlines = isCrtOn ? 'on' : 'off';
  root.dataset.crtVignette = isCrtOn && appearance.crtVignette !== false ? 'on' : 'off';
  root.dataset.privacyEmails = appearance.privacyEmails ? 'on' : 'off';
  root.dataset.privacyNames = appearance.privacyNames ? 'on' : 'off';

  root.style.setProperty('--crt-scanline-opacity', (crtNorm * 0.85).toFixed(3));
  root.style.setProperty(
    '--crt-scanline-alpha',
    (theme.isDark ? 0.14 + crtNorm * 0.34 : 0.05 + crtNorm * 0.16).toFixed(3)
  );
  root.style.setProperty(
    '--crt-vignette-opacity',
    (theme.isDark ? 0.12 + crtNorm * 0.32 : 0.04 + crtNorm * 0.14).toFixed(3)
  );

  const fontSizeMap = { sm: '14.5px', md: '16px', lg: '17px' };
  root.style.fontSize = fontSizeMap[appearance.fontScale] || '16px';

  root.style.setProperty('--bg-canvas', p.bgCanvas);

  if (isGlass) {
    const [surfR, surfG, surfB] = hexToRgb(p.bgSurface);
    const [elevR, elevG, elevB] = hexToRgb(p.bgElevated);
    const [hovR, hovG, hovB] = hexToRgb(p.bgHover);
    const [codeR, codeG, codeB] = hexToRgb(p.bgCode);
    root.style.setProperty(
      '--bg-surface',
      `rgba(${surfR}, ${surfG}, ${surfB}, ${theme.isDark ? 0.44 : 0.56})`
    );
    root.style.setProperty(
      '--bg-elevated',
      `rgba(${elevR}, ${elevG}, ${elevB}, ${theme.isDark ? 0.58 : 0.68})`
    );
    root.style.setProperty(
      '--bg-popover',
      `rgba(${surfR}, ${surfG}, ${surfB}, ${theme.isDark ? 0.8 : 0.86})`
    );
    root.style.setProperty(
      '--bg-hover',
      `rgba(${hovR}, ${hovG}, ${hovB}, ${theme.isDark ? 0.68 : 0.78})`
    );
    root.style.setProperty(
      '--bg-code',
      `rgba(${codeR}, ${codeG}, ${codeB}, ${theme.isDark ? 0.54 : 0.62})`
    );
    root.style.setProperty(
      '--border-subtle',
      theme.isDark ? 'rgba(255, 255, 255, 0.17)' : 'rgba(255, 255, 255, 0.74)'
    );
    root.style.setProperty(
      '--border-strong',
      theme.isDark ? 'rgba(255, 255, 255, 0.30)' : 'rgba(255, 255, 255, 0.92)'
    );
    root.style.setProperty(
      '--glass-highlight-top',
      theme.isDark ? 'rgba(255, 255, 255, 0.36)' : 'rgba(255, 255, 255, 0.98)'
    );
    root.style.setProperty(
      '--glass-highlight-bottom',
      theme.isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.07)'
    );
    root.style.setProperty(
      '--glass-specular',
      theme.isDark ? 'rgba(255, 255, 255, 0.36)' : 'rgba(255, 255, 255, 0.98)'
    );
    root.style.setProperty(
      '--glass-tint-sheen',
      theme.isDark
        ? 'linear-gradient(138deg, rgba(255, 255, 255, 0.14) 0%, rgba(255, 255, 255, 0.03) 34%, transparent 60%, rgba(255, 255, 255, 0.05) 100%)'
        : 'linear-gradient(138deg, rgba(255, 255, 255, 0.72) 0%, rgba(255, 255, 255, 0.22) 38%, rgba(255, 255, 255, 0.06) 64%, rgba(255, 255, 255, 0.38) 100%)'
    );
    root.style.setProperty(
      '--glass-shadow',
      theme.isDark
        ? '0 14px 36px -10px rgba(0, 0, 0, 0.56)'
        : '0 12px 32px -10px rgba(15, 23, 42, 0.14)'
    );
  } else {
    root.style.setProperty('--bg-surface', p.bgSurface);
    root.style.setProperty('--bg-elevated', p.bgElevated);
    root.style.removeProperty('--bg-popover');
    root.style.setProperty('--bg-hover', p.bgHover);
    root.style.setProperty('--bg-code', p.bgCode);
    root.style.setProperty('--border-subtle', p.borderSubtle);
    root.style.setProperty('--border-strong', p.borderStrong);
    root.style.removeProperty('--glass-highlight-top');
    root.style.removeProperty('--glass-highlight-bottom');
    root.style.removeProperty('--glass-specular');
    root.style.removeProperty('--glass-tint-sheen');
    root.style.removeProperty('--glass-shadow');
  }

  root.style.setProperty('--text-primary', p.textPrimary);
  root.style.setProperty('--text-secondary', p.textSecondary);
  root.style.setProperty('--text-muted', p.textMuted);
  root.style.setProperty('--accent', p.accent);
  root.style.setProperty('--accent-fg', p.accentFg || getContrastForeground(p.accent));
  root.style.setProperty('--accent-secondary', secondary);
  root.style.setProperty('--accent-tertiary', tertiary);
  root.style.setProperty(
    '--accent-soft',
    `rgba(${ar}, ${ag}, ${ab}, ${
      isGlass
        ? isColorful
          ? theme.isDark
            ? 0.24
            : 0.16
          : theme.isDark
          ? 0.13
          : 0.1
        : theme.isDark
        ? 0.16
        : 0.11
    })`
  );
  root.style.setProperty(
    '--accent-glow',
    `rgba(${ar}, ${ag}, ${ab}, ${
      isGlass
        ? isColorful
          ? theme.isDark
            ? 0.42
            : 0.28
          : theme.isDark
          ? 0.2
          : 0.16
        : theme.isDark
        ? 0.28
        : 0.18
    })`
  );
  root.style.setProperty(
    '--accent-secondary-soft',
    `rgba(${sr}, ${sg}, ${sb}, ${
      isGlass
        ? isColorful
          ? theme.isDark
            ? 0.28
            : 0.22
          : theme.isDark
          ? 0.11
          : 0.08
        : theme.isDark
        ? 0.15
        : 0.11
    })`
  );
  root.style.setProperty(
    '--accent-tertiary-soft',
    `rgba(${tr}, ${tg}, ${tb}, ${
      isGlass
        ? isColorful
          ? theme.isDark
            ? 0.24
            : 0.18
          : theme.isDark
          ? 0.09
          : 0.07
        : theme.isDark
        ? 0.13
        : 0.09
    })`
  );
  root.style.setProperty(
    '--accent-gradient',
    `linear-gradient(135deg, ${p.accent} 0%, ${secondary} 58%, ${tertiary} 100%)`
  );
  root.style.setProperty('--radius-base', rad.base);
  root.style.setProperty('--radius-sm', rad.sm);
  root.style.setProperty('--radius-lg', rad.lg);

  // Per-theme syntax palette (falls back cleanly to :root / .dark defaults when omitted)
  if (theme.syntax) {
    for (const [key, cssVar] of SYNTAX_VAR_KEYS) {
      root.style.setProperty(cssVar, theme.syntax[key]);
    }
  } else {
    for (const [, cssVar] of SYNTAX_VAR_KEYS) {
      root.style.removeProperty(cssVar);
    }
  }

  // Per-theme effects win over the Appearance pattern / icon style while the theme sets them.
  const fx = applyThemeFx(root, theme.fx, p, !isMonospaceChrome);
  if (fx.iconStyle === 'monochrome') root.dataset.iconStyle = 'monochrome';
  else if (fx.iconStyle) root.dataset.iconStyle = 'colorful';

  const sanitizeFontName = (raw?: string): string => {
    const trimmed = (raw || '').trim().replace(/[;{}<>]/g, '');
    if (!trimmed) return '';
    return trimmed.includes(',') ? trimmed : `"${trimmed.replace(/"/g, '')}"`;
  };

  const resolvedMonoFont =
    appearance.fontMonoOverride === 'custom' && appearance.customFontMono?.trim()
      ? sanitizeFontName(appearance.customFontMono)
      : appearance.fontMonoOverride && appearance.fontMonoOverride !== 'theme' && appearance.fontMonoOverride !== 'custom'
      ? `"${appearance.fontMonoOverride}"`
      : `"${theme.fontMono}"`;

  const resolvedUIFontName =
    appearance.fontUIOverride === 'custom' && appearance.customFontUI?.trim()
      ? appearance.customFontUI.trim()
      : appearance.fontUIOverride && appearance.fontUIOverride !== 'theme' && appearance.fontUIOverride !== 'custom'
      ? appearance.fontUIOverride
      : theme.fontUI;

  const isSerifUI = resolvedUIFontName === 'Lora';
  const uiFallback = isSerifUI
    ? 'Georgia, "Times New Roman", serif'
    : '-apple-system, BlinkMacSystemFont, sans-serif';

  const monoStack = `${resolvedMonoFont}, ui-monospace, SFMono-Regular, monospace`;
  const uiStack = isMonospaceChrome
    ? monoStack
    : `${sanitizeFontName(resolvedUIFontName) || `"${theme.fontUI}"`}, ${uiFallback}`;

  root.style.setProperty('--font-ui', uiStack);
  root.style.setProperty('--font-mono', monoStack);
}

export function saveBootPalette(theme: WorkspaceTheme): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const p = theme.palette;
    localStorage.setItem(
      'eay_workspace_boot_palette_v1',
      JSON.stringify({
        bg: p.bgCanvas,
        surface: p.bgSurface,
        borderSubtle: p.borderSubtle,
        border: p.borderStrong,
        text: p.textPrimary,
        muted: p.textMuted,
        accent: p.accent,
        dark: theme.isDark,
      })
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function loadCustomThemes(): WorkspaceTheme[] {
  try {
    const raw = localStorage.getItem(CUSTOM_THEMES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // fx feeds CSS, and custom themes arrive via sync and the assistant, so keep only the known shape.
    return parsed.map((t: WorkspaceTheme) => {
      const fx = sanitizeFx(t?.fx);
      const { fx: _drop, ...rest } = t || ({} as WorkspaceTheme);
      return fx ? { ...rest, fx } : (rest as WorkspaceTheme);
    });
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

const VALID_TOAST_POSITIONS = new Set([
  'top-left',
  'top-center',
  'top-right',
  'bottom-left',
  'bottom-center',
  'bottom-right',
]);
const VALID_TOAST_SURFACES = new Set(['glass', 'solid', 'minimal']);
const VALID_TOAST_ANIMATIONS = new Set(['slide-ease', 'spring-drop', 'scale-fade']);

function normalizeToastPreferences(
  raw?: Partial<AppearancePreferences['toast']>
): AppearancePreferences['toast'] {
  const base = DEFAULT_APPEARANCE.toast;
  if (!raw || typeof raw !== 'object') return { ...base };
  const blur =
    typeof raw.blurPx === 'number' && Number.isFinite(raw.blurPx)
      ? Math.max(0, Math.min(24, Math.round(raw.blurPx)))
      : base.blurPx;
  const duration =
    typeof raw.durationMs === 'number' && Number.isFinite(raw.durationMs)
      ? Math.max(1500, Math.min(9000, Math.round(raw.durationMs)))
      : base.durationMs;
  return {
    position:
      raw.position && VALID_TOAST_POSITIONS.has(raw.position)
        ? raw.position
        : base.position,
    surface:
      raw.surface && VALID_TOAST_SURFACES.has(raw.surface) ? raw.surface : base.surface,
    animation:
      raw.animation && VALID_TOAST_ANIMATIONS.has(raw.animation)
        ? raw.animation
        : base.animation,
    blurPx: blur,
    durationMs: duration,
    showProgressBar:
      typeof raw.showProgressBar === 'boolean'
        ? raw.showProgressBar
        : base.showProgressBar,
  };
}

function normalizeAppearance(raw: Partial<AppearancePreferences>): AppearancePreferences {
  const validCurve = TRANSITION_CURVE_PRESETS.some((p) => p.id === raw.transitionCurve)
    ? (raw.transitionCurve as ThemeTransitionCurvePreset)
    : DEFAULT_APPEARANCE.transitionCurve;
  const crtIntensity =
    typeof raw.crtScanlineIntensity === 'number' && Number.isFinite(raw.crtScanlineIntensity)
      ? Math.max(0, Math.min(100, Math.round(raw.crtScanlineIntensity)))
      : DEFAULT_APPEARANCE.crtScanlineIntensity;

  return {
    ...DEFAULT_APPEARANCE,
    ...raw,
    transitionDurationMs: clampTransitionDuration(raw.transitionDurationMs),
    transitionCurve: validCurve,
    customTransitionBezier: sanitizeBezierTuple(raw.customTransitionBezier),
    crtScanlineIntensity: crtIntensity,
    crtVignette:
      typeof raw.crtVignette === 'boolean' ? raw.crtVignette : DEFAULT_APPEARANCE.crtVignette,
    agentSoundOn:
      typeof raw.agentSoundOn === 'boolean'
        ? raw.agentSoundOn
        : DEFAULT_APPEARANCE.agentSoundOn,
    agentSoundStyle:
      raw.agentSoundStyle === 'click' || raw.agentSoundStyle === 'ping'
        ? raw.agentSoundStyle
        : DEFAULT_APPEARANCE.agentSoundStyle,
    stickmanWhipOn:
      typeof raw.stickmanWhipOn === 'boolean'
        ? raw.stickmanWhipOn
        : DEFAULT_APPEARANCE.stickmanWhipOn,
    stickmanWhipSettings: normalizeWhipSettings(raw.stickmanWhipSettings),
    toast: normalizeToastPreferences(raw.toast),
  };
}

function normalizeWhipSettings(raw?: Partial<StickmanWhipSettings>): StickmanWhipSettings {
  const validFreq: WhipFrequency[] = ['chill', 'steady', 'rapid', 'burst'];
  const validSound: WhipSoundEffect[] = ['crack', 'whoosh', 'thwack', 'boing', 'laser', 'none'];
  const speed =
    typeof raw?.speed === 'number' && Number.isFinite(raw.speed)
      ? Math.max(0.5, Math.min(2, Math.round(raw.speed * 10) / 10))
      : DEFAULT_WHIP_SETTINGS.speed;
  const frequency =
    raw?.frequency && validFreq.includes(raw.frequency)
      ? raw.frequency
      : DEFAULT_WHIP_SETTINGS.frequency;
  const sound =
    raw?.sound && validSound.includes(raw.sound)
      ? raw.sound
      : DEFAULT_WHIP_SETTINGS.sound;
  const smartMode =
    typeof raw?.smartMode === 'boolean'
      ? raw.smartMode
      : (DEFAULT_WHIP_SETTINGS.smartMode ?? true);
  return { speed, frequency, sound, smartMode };
}

export function loadAppearance(): AppearancePreferences {
  try {
    const raw = localStorage.getItem(APPEARANCE_KEY);
    if (raw) {
      return normalizeAppearance(JSON.parse(raw) as Partial<AppearancePreferences>);
    }
    const legacy = localStorage.getItem(LEGACY_APPEARANCE_KEY);
    if (legacy) {
      const parsed = JSON.parse(legacy) as Partial<AppearancePreferences>;
      const migrated = normalizeAppearance({
        ...parsed,
        themeTransition:
          !parsed.themeTransition || parsed.themeTransition === 'iris-grid'
            ? 'random'
            : parsed.themeTransition,
      });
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
