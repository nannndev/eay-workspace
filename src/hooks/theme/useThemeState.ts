import { startTransition, useCallback, useEffect, useRef, useState } from 'react';
import { AppearancePreferences, ThemeTransitionPattern, WorkspaceTheme } from '../../types/theme';
import {
  applyThemeToDocument,
  loadActiveThemeId,
  loadAppearance,
  loadCustomThemes,
  resolveThemeById,
  saveActiveThemeId,
  saveAppearance,
  saveBootPalette,
  saveCustomThemes,
} from '../../lib/theme/themeEngine';
import { runWholeUiThemeTransition } from '../../lib/theme/themeTransition';

type Origin = { x: number; y: number };

/** Active theme, custom themes and appearance prefs, persisted to localStorage and applied as CSS vars. */
export function useThemeState() {
  const [customThemes, setCustomThemes] = useState<WorkspaceTheme[]>(() => loadCustomThemes());
  const [activeTheme, setActiveTheme] = useState<WorkspaceTheme>(() =>
    resolveThemeById(loadActiveThemeId(), loadCustomThemes())
  );
  const [appearance, setAppearance] = useState<AppearancePreferences>(() => loadAppearance());
  const lastAppliedRef = useRef<{ theme: WorkspaceTheme; appearance: AppearancePreferences } | null>(
    null
  );

  useEffect(() => {
    const prev = lastAppliedRef.current;
    if (!prev || prev.theme !== activeTheme || prev.appearance !== appearance) {
      applyThemeToDocument(activeTheme, appearance);
      lastAppliedRef.current = { theme: activeTheme, appearance };
    }
    const timer = window.setTimeout(() => {
      saveActiveThemeId(activeTheme.id);
      saveAppearance(appearance);
      saveBootPalette(activeTheme);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [activeTheme, appearance]);

  const selectTheme = useCallback(
    (
      nextTheme: WorkspaceTheme,
      origin?: Origin,
      skipPattern = false,
      appearancePatch?: Partial<AppearancePreferences>
    ) => {
      const nextAppearance = appearancePatch ? { ...appearance, ...appearancePatch } : appearance;
      const modeChanged =
        Boolean(appearancePatch?.interfaceMode) &&
        appearancePatch?.interfaceMode !== appearance.interfaceMode;

      runWholeUiThemeTransition({
        pattern: skipPattern ? 'none' : nextAppearance.themeTransition,
        motionPreset: nextAppearance.motionPreset,
        durationMs: nextAppearance.transitionDurationMs,
        transitionCurve: nextAppearance.transitionCurve,
        customTransitionBezier: nextAppearance.customTransitionBezier,
        origin,
        accentColor: nextTheme.palette.accent,
        syncReactCommit: modeChanged,
        onCommit: () => {
          applyThemeToDocument(nextTheme, nextAppearance);
          lastAppliedRef.current = { theme: nextTheme, appearance: nextAppearance };
          if (modeChanged) {
            setActiveTheme(nextTheme);
            setAppearance(nextAppearance);
          }
        },
        onAfterCapture: modeChanged
          ? undefined
          : () => {
              startTransition(() => {
                setActiveTheme(nextTheme);
                if (appearancePatch) setAppearance(nextAppearance);
              });
            },
      });
    },
    [appearance]
  );

  const updateAppearance = useCallback(
    (patch: Partial<AppearancePreferences>, origin?: Origin, triggerPattern = false) => {
      const nextAppearance: AppearancePreferences = { ...appearance, ...patch };
      const modeChanged =
        Boolean(patch.interfaceMode) && patch.interfaceMode !== appearance.interfaceMode;

      runWholeUiThemeTransition({
        pattern: triggerPattern ? nextAppearance.themeTransition : 'none',
        motionPreset: nextAppearance.motionPreset,
        durationMs: nextAppearance.transitionDurationMs,
        transitionCurve: nextAppearance.transitionCurve,
        customTransitionBezier: nextAppearance.customTransitionBezier,
        origin,
        accentColor: activeTheme.palette.accent,
        syncReactCommit: modeChanged,
        onCommit: () => {
          applyThemeToDocument(activeTheme, nextAppearance);
          lastAppliedRef.current = { theme: activeTheme, appearance: nextAppearance };
          if (modeChanged || !triggerPattern) {
            setAppearance(nextAppearance);
          }
        },
        onAfterCapture:
          modeChanged || !triggerPattern
            ? undefined
            : () => {
                startTransition(() => {
                  setAppearance(nextAppearance);
                });
              },
      });
    },
    [appearance, activeTheme]
  );

  const previewTransition = useCallback(
    (
      pattern: ThemeTransitionPattern,
      origin?: Origin,
      overrides?: Partial<
        Pick<
          AppearancePreferences,
          'transitionDurationMs' | 'transitionCurve' | 'customTransitionBezier'
        >
      >
    ) => {
      const merged = overrides ? { ...appearance, ...overrides } : appearance;
      runWholeUiThemeTransition({
        pattern,
        motionPreset: merged.motionPreset === 'reduced' ? 'fluid' : merged.motionPreset,
        durationMs: merged.transitionDurationMs,
        transitionCurve: merged.transitionCurve,
        customTransitionBezier: merged.customTransitionBezier,
        origin,
        accentColor: activeTheme.palette.accent,
        onCommit: () => applyThemeToDocument(activeTheme, merged),
      });
    },
    [activeTheme, appearance]
  );

  const toggleTerminalMode = useCallback(
    (origin?: Origin) =>
      updateAppearance(
        { interfaceMode: appearance.interfaceMode === 'terminal' ? 'standard' : 'terminal' },
        origin,
        true
      ),
    [appearance.interfaceMode, updateAppearance]
  );

  const toggleAsciiMode = useCallback(
    (origin?: Origin) =>
      updateAppearance(
        { interfaceMode: appearance.interfaceMode === 'ascii' ? 'standard' : 'ascii' },
        origin,
        true
      ),
    [appearance.interfaceMode, updateAppearance]
  );

  const saveCustomTheme = useCallback((theme: WorkspaceTheme) => {
    setCustomThemes((prev) => {
      const next = prev.some((t) => t.id === theme.id)
        ? prev.map((t) => (t.id === theme.id ? theme : t))
        : [...prev, theme];
      saveCustomThemes(next);
      return next;
    });
  }, []);

  const deleteCustomTheme = useCallback(
    (id: string) => {
      setCustomThemes((prev) => {
        const next = prev.filter((t) => t.id !== id);
        saveCustomThemes(next);
        return next;
      });
      if (activeTheme.id === id) setActiveTheme(resolveThemeById('deep-obsidian', []));
    },
    [activeTheme.id]
  );

  /** Re-read custom themes after something outside this hook (gateway sync) changed them. */
  const reloadCustomThemes = useCallback(() => setCustomThemes(loadCustomThemes()), []);

  return {
    activeTheme,
    customThemes,
    reloadCustomThemes,
    appearance,
    isTerminal: appearance.interfaceMode === 'terminal',
    isAscii: appearance.interfaceMode === 'ascii',
    selectTheme,
    updateAppearance,
    previewTransition,
    toggleTerminalMode,
    toggleAsciiMode,
    saveCustomTheme,
    deleteCustomTheme,
  };
}
