import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Palette, X } from 'lucide-react';
import {
  AppearancePreferences,
  BUILTIN_THEMES,
  ThemePalette,
  ThemeTransitionPattern,
  WorkspaceTheme,
} from '../../types/theme';
import {
  generateHarmoniousPalette,
  getContrastForeground,
  isDarkHex,
} from '../../lib/theme/themeEngine';
import { PresetFilter, ThemePresetsTab } from './ThemePresetsTab';
import { ThemeAppearanceTab } from './ThemeAppearanceTab';
import { ThemeCustomBuilderTab } from './ThemeCustomBuilderTab';

interface ThemeStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeTheme: WorkspaceTheme;
  customThemes: WorkspaceTheme[];
  appearance: AppearancePreferences;
  onSelectTheme: (
    theme: WorkspaceTheme,
    origin?: { x: number; y: number },
    skipPattern?: boolean,
    appearancePatch?: Partial<AppearancePreferences>
  ) => void;
  onUpdateAppearance: (
    patch: Partial<AppearancePreferences>,
    origin?: { x: number; y: number },
    triggerPattern?: boolean
  ) => void;
  onPreviewTransition: (
    pattern: ThemeTransitionPattern,
    origin?: { x: number; y: number },
    overrides?: Partial<
      Pick<
        AppearancePreferences,
        'transitionDurationMs' | 'transitionCurve' | 'customTransitionBezier'
      >
    >
  ) => void;
  onSaveCustomTheme: (theme: WorkspaceTheme) => void;
  onDeleteCustomTheme: (id: string) => void;
}

export const ThemeStudioModal: React.FC<ThemeStudioModalProps> = ({
  isOpen,
  onClose,
  activeTheme,
  customThemes,
  appearance,
  onSelectTheme,
  onUpdateAppearance,
  onPreviewTransition,
  onSaveCustomTheme,
  onDeleteCustomTheme,
}) => {
  const [tab, setTab] = useState<'presets' | 'appearance' | 'customize'>('presets');
  const [presetFilter, setPresetFilter] = useState<PresetFilter>('all');
  const [draft, setDraft] = useState<WorkspaceTheme>(() => ({
    ...activeTheme,
    palette: { ...activeTheme.palette },
  }));
  const [customName, setCustomName] = useState(
    activeTheme.isCustom ? activeTheme.name : `${activeTheme.name} Custom`
  );
  const [importText, setImportText] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [importError, setImportError] = useState('');
  const [copiedJson, setCopiedJson] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setDraft({ ...activeTheme, palette: { ...activeTheme.palette } });
    setCustomName(activeTheme.isCustom ? activeTheme.name : `${activeTheme.name} Custom`);
  }, [isOpen, activeTheme]);

  const allPresets = [...BUILTIN_THEMES, ...customThemes];
  const visiblePresets = allPresets.filter((p) => {
    if (presetFilter === 'all') return true;
    if (presetFilter === 'custom') return Boolean(p.isCustom);
    return p.category === presetFilter;
  });

  const handleSelectPreset = (
    theme: WorkspaceTheme,
    e?: React.MouseEvent<HTMLButtonElement>
  ) => {
    const origin = e ? { x: e.clientX, y: e.clientY } : undefined;
    const appearancePatch: Partial<AppearancePreferences> | undefined =
      theme.category === 'terminal' && appearance.interfaceMode !== 'terminal'
        ? { interfaceMode: 'terminal' }
        : theme.category !== 'terminal' &&
          activeTheme.category === 'terminal' &&
          appearance.interfaceMode === 'terminal'
        ? { interfaceMode: 'standard' }
        : undefined;
    onSelectTheme(theme, origin, false, appearancePatch);
    setDraft({ ...theme, palette: { ...theme.palette } });
    setCustomName(theme.isCustom ? theme.name : `${theme.name} Custom`);
  };

  const updatePaletteField = (key: keyof ThemePalette, value: string) => {
    const nextPalette = { ...draft.palette, [key]: value };
    if (key === 'accent') {
      nextPalette.accentFg = getContrastForeground(value);
    }
    const nextTheme: WorkspaceTheme = {
      ...draft,
      isDark: key === 'bgCanvas' ? isDarkHex(value) : draft.isDark,
      palette: nextPalette,
    };
    setDraft(nextTheme);
    onSelectTheme(nextTheme, undefined, true);
  };

  const applyHarmonySeed = (
    canvas: string,
    accent: string,
    secondary?: string,
    tertiary?: string,
    e?: React.MouseEvent<HTMLButtonElement>
  ) => {
    const nextPalette = generateHarmoniousPalette(canvas, accent, secondary, tertiary);
    const nextTheme: WorkspaceTheme = {
      ...draft,
      colorful: Boolean(secondary),
      isDark: isDarkHex(canvas),
      palette: nextPalette,
    };
    setDraft(nextTheme);
    onSelectTheme(
      nextTheme,
      e ? { x: e.clientX, y: e.clientY } : undefined,
      false
    );
  };

  const updateStyleField = <K extends 'density' | 'radius' | 'fontUI' | 'fontMono' | 'glass'>(
    key: K,
    value: WorkspaceTheme[K]
  ) => {
    const nextTheme: WorkspaceTheme = { ...draft, [key]: value };
    setDraft(nextTheme);
    onSelectTheme(nextTheme, undefined, true);
  };

  const handleSaveAsCustom = (e: React.MouseEvent<HTMLButtonElement>) => {
    const name = customName.trim() || 'Custom Theme';
    const id =
      draft.isCustom && draft.name === name
        ? draft.id
        : `custom-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36).slice(-4)}`;

    const saved: WorkspaceTheme = {
      ...draft,
      id,
      name,
      description: 'Custom workspace theme',
      isCustom: true,
      isDark: isDarkHex(draft.palette.bgCanvas),
      palette: {
        ...draft.palette,
        accentFg: getContrastForeground(draft.palette.accent),
      },
    };
    onSaveCustomTheme(saved);
    onSelectTheme(saved, { x: e.clientX, y: e.clientY }, false);
    setDraft(saved);
    setTab('presets');
  };

  const handleCopyJson = () => {
    navigator.clipboard.writeText(JSON.stringify(draft, null, 2));
    setCopiedJson(true);
    window.setTimeout(() => setCopiedJson(false), 1800);
  };

  const handleExportFile = () => {
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(customName || draft.name).toLowerCase().replace(/\s+/g, '-')}.theme.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = () => {
    setImportError('');
    try {
      const parsed = JSON.parse(importText) as Partial<WorkspaceTheme>;
      if (!parsed.palette || !parsed.palette.bgCanvas || !parsed.palette.textPrimary) {
        throw new Error('Missing required palette keys (bgCanvas, textPrimary)');
      }
      const merged: WorkspaceTheme = {
        ...BUILTIN_THEMES[0],
        ...parsed,
        id: `custom-import-${Date.now().toString(36)}`,
        name: parsed.name || 'Imported Theme',
        description: parsed.description || 'Imported custom theme',
        isCustom: true,
        isDark: isDarkHex(parsed.palette.bgCanvas),
        palette: {
          ...BUILTIN_THEMES[0].palette,
          ...parsed.palette,
          accentFg: getContrastForeground(
            parsed.palette.accent || BUILTIN_THEMES[0].palette.accent
          ),
        },
      };
      onSaveCustomTheme(merged);
      onSelectTheme(merged, undefined, false);
      setDraft(merged);
      setCustomName(merged.name);
      setImportText('');
      setShowImport(false);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Invalid JSON');
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[3px] p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-2.5 min-w-0">
                <Palette
                  className="w-4 h-4 shrink-0"
                  style={{ color: 'var(--icon-palette)' }}
                />
                <h2 className="text-base font-semibold tracking-tight truncate m-0">
                  Appearance & Theme Studio
                </h2>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="flex items-center gap-1 p-1 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                  {(
                    [
                      { id: 'presets', label: `Themes (${allPresets.length})` },
                      { id: 'appearance', label: 'Appearance & Terminal' },
                      { id: 'customize', label: 'Custom Builder' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (item.id === 'customize') {
                          setDraft({ ...activeTheme, palette: { ...activeTheme.palette } });
                          setCustomName(
                            activeTheme.isCustom
                              ? activeTheme.name
                              : `${activeTheme.name} Custom`
                          );
                        }
                        setTab(item.id);
                      }}
                      className={`relative px-3 py-1 text-xs font-medium rounded-[var(--radius-sm)] transition-colors whitespace-nowrap shrink-0 ${
                        tab === item.id
                          ? 'text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {tab === item.id && (
                        <motion.span
                          layoutId="appearance-modal-tab"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)]"
                        />
                      )}
                      <span className="relative z-10">{item.label}</span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close appearance studio"
                  className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5">
              <AnimatePresence mode="wait">
                {tab === 'presets' && (
                  <ThemePresetsTab
                    activeTheme={activeTheme}
                    allPresets={allPresets}
                    visiblePresets={visiblePresets}
                    customThemesCount={customThemes.length}
                    presetFilter={presetFilter}
                    onPresetFilterChange={setPresetFilter}
                    appearance={appearance}
                    showImport={showImport}
                    onToggleImport={() => setShowImport((v) => !v)}
                    onCloseImport={() => setShowImport(false)}
                    importText={importText}
                    onImportTextChange={setImportText}
                    importError={importError}
                    onImportJson={handleImportJson}
                    onSelectPreset={handleSelectPreset}
                    onDeleteCustomTheme={onDeleteCustomTheme}
                    onOpenCustomizeTab={() => setTab('customize')}
                  />
                )}

                {tab === 'appearance' && (
                  <ThemeAppearanceTab
                    activeTheme={activeTheme}
                    appearance={appearance}
                    onUpdateAppearance={onUpdateAppearance}
                    onPreviewTransition={onPreviewTransition}
                  />
                )}

                {tab === 'customize' && (
                  <ThemeCustomBuilderTab
                    draft={draft}
                    customName={customName}
                    onCustomNameChange={setCustomName}
                    copiedJson={copiedJson}
                    onUpdateStyleField={updateStyleField}
                    onApplyHarmonySeed={applyHarmonySeed}
                    onUpdatePaletteField={updatePaletteField}
                    onSelectPreset={handleSelectPreset}
                    onCopyJson={handleCopyJson}
                    onExportFile={handleExportFile}
                    onSaveAsCustom={handleSaveAsCustom}
                  />
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
