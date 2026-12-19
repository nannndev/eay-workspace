import {
  AppearancePreferences,
  BUILTIN_THEMES,
  DEFAULT_APPEARANCE,
  DEFAULT_WHIP_SETTINGS,
  StickmanWhipSettings,
  ThemeTransitionCurvePreset,
  TRANSITION_CURVE_PRESETS,
  WhipFrequency,
  WhipSoundEffect,
  WorkspaceTheme,
} from '../../types/theme';
import { sanitizeFx } from './themeFx';
import {
  clampTransitionDuration,
  sanitizeBezierTuple,
} from './themeTransition';

const ACTIVE_THEME_KEY = 'eay_workspace_active_theme_v1';
const CUSTOM_THEMES_KEY = 'eay_workspace_custom_themes_v1';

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
