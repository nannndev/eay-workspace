import { useCallback, useEffect, useState } from 'react';
import { AppearancePreferences, ThemeTransitionPattern, WorkspaceTheme } from '../../types/theme';
import {
  applyThemeToDocument,
  loadActiveThemeId,
  loadAppearance,
  loadCustomThemes,
  resolveThemeById,
  saveActiveThemeId,
  saveAppearance,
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

  useEffect(() => {
    applyThemeToDocument(activeTheme, appearance);
    saveActiveThemeId(activeTheme.id);
    saveAppearance(appearance);
  }, [activeTheme, appearance]);

  const selectTheme = useCallback(
    (
      nextTheme: WorkspaceTheme,
      origin?: Origin,
      skipPattern = false,
      appearancePatch?: Partial<AppearancePreferences>
    ) => {
      const nextAppearance = appearancePatch ? { ...appearance, ...appearancePatch } : appearance;
      runWholeUiThemeTransition({
        pattern: skipPattern ? 'none' : nextAppearance.themeTransition,
        motionPreset: nextAppearance.motionPreset,
        origin,
        accentColor: nextTheme.palette.accent,
        onCommit: () => {
          applyThemeToDocument(nextTheme, nextAppearance);
          setActiveTheme(nextTheme);
          if (appearancePatch) setAppearance(nextAppearance);
        },
      });
    },
    [appearance]
  );

  const updateAppearance = useCallback(
    (patch: Partial<AppearancePreferences>, origin?: Origin, triggerPattern = false) => {
      const nextAppearance: AppearancePreferences = { ...appearance, ...patch };
      runWholeUiThemeTransition({
        pattern: triggerPattern ? nextAppearance.themeTransition : 'none',
        motionPreset: nextAppearance.motionPreset,
        origin,
        accentColor: activeTheme.palette.accent,
        onCommit: () => {
          applyThemeToDocument(activeTheme, nextAppearance);
          setAppearance(nextAppearance);
        },
      });
    },
    [appearance, activeTheme]
  );

  const previewTransition = useCallback(
    (pattern: ThemeTransitionPattern, origin?: Origin) => {
      runWholeUiThemeTransition({
        pattern,
        motionPreset: appearance.motionPreset === 'reduced' ? 'fluid' : appearance.motionPreset,
        origin,
        accentColor: activeTheme.palette.accent,
        onCommit: () => applyThemeToDocument(activeTheme, appearance),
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

  return {
    activeTheme,
    customThemes,
    appearance,
    isTerminal: appearance.interfaceMode === 'terminal',
    selectTheme,
    updateAppearance,
    previewTransition,
    toggleTerminalMode,
    saveCustomTheme,
    deleteCustomTheme,
  };
}
