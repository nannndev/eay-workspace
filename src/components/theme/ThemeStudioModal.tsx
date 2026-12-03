import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  Palette,
  SlidersHorizontal,
  Sparkles,
  SwatchBook,
  Terminal,
  X,
} from 'lucide-react';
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
import { emitToast } from '../ui/ToastProvider';
import { ThemeMiniPreview } from './ThemeMiniPreview';
import { PresetFilter, ThemePresetsTab } from './ThemePresetsTab';
import { ThemeAppearanceTab } from './ThemeAppearanceTab';
import { ThemeTerminalTab } from './ThemeTerminalTab';
import { ThemeCustomBuilderTab } from './ThemeCustomBuilderTab';
import { randomizeTheme, type RandomizeLocks } from '../../lib/theme/themeRandom';
import { sanitizeFx } from '../../lib/theme/themeFx';

type StudioTab = 'presets' | 'appearance' | 'terminal' | 'customize';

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

const TAB_META: Record<StudioTab, { title: string; subtitle: string }> = {
  presets: {
    title: 'Workspace Themes',
    subtitle: 'Switch palettes with live transitions or import a custom theme JSON.',
  },
  appearance: {
    title: 'Appearance & Motion',
    subtitle: 'Tune interface chrome, transitions, typography, canvas texture, and feedback cues.',
  },
  terminal: {
    title: 'Terminal & CRT Display',
    subtitle: 'Dial retro-monitor CRT scanline intensity, screen vignette depth, and ASCII wireframe controls.',
  },
  customize: {
    title: 'Custom Theme Builder',
    subtitle: 'Craft a custom palette with harmony seeds and real-time workspace preview.',
  },
};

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
  const [tab, setTab] = useState<StudioTab>('presets');
  const [presetFilter, setPresetFilter] = useState<PresetFilter>('all');
  const [presetSearch, setPresetSearch] = useState('');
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
  const [locks, setLocks] = useState<RandomizeLocks>({ palette: false, fx: false, fonts: false });

  useEffect(() => {
    if (!isOpen) return;
    setDraft({ ...activeTheme, palette: { ...activeTheme.palette } });
    setCustomName(activeTheme.isCustom ? activeTheme.name : `${activeTheme.name} Custom`);
  }, [isOpen, activeTheme]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const allPresets = [...BUILTIN_THEMES, ...customThemes];
  const normalizedSearch = presetSearch.trim().toLowerCase();
  const visiblePresets = allPresets.filter((p) => {
    const matchesCat =
      presetFilter === 'all'
        ? true
        : presetFilter === 'custom'
        ? Boolean(p.isCustom)
        : p.category === presetFilter;
    if (!matchesCat) return false;
    if (!normalizedSearch) return true;
    return (
      p.name.toLowerCase().includes(normalizedSearch) ||
      p.description.toLowerCase().includes(normalizedSearch) ||
      p.fontUI.toLowerCase().includes(normalizedSearch)
    );
  });

  const handleSelectPreset = (
    theme: WorkspaceTheme,
    e?: React.MouseEvent<HTMLButtonElement>
  ) => {
    const origin = e ? { x: e.clientX, y: e.clientY } : undefined;
    const appearancePatch: Partial<AppearancePreferences> | undefined =
      theme.category === 'ascii' && appearance.interfaceMode !== 'ascii'
        ? { interfaceMode: 'ascii' }
        : theme.category === 'terminal' && appearance.interfaceMode !== 'terminal'
        ? { interfaceMode: 'terminal' }
        : theme.category !== 'terminal' &&
          theme.category !== 'ascii' &&
          (activeTheme.category === 'terminal' || activeTheme.category === 'ascii') &&
          appearance.interfaceMode !== 'standard'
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

  const previewDraft = (nextTheme: WorkspaceTheme, e?: React.MouseEvent<HTMLButtonElement>) => {
    setDraft(nextTheme);
    onSelectTheme(nextTheme, e ? { x: e.clientX, y: e.clientY } : undefined, !e);
  };

  const fxSection = {
    fx: draft.fx || {},
    onChange: (patch: Partial<NonNullable<WorkspaceTheme['fx']>>) => previewDraft({ ...draft, fx: sanitizeFx({ ...draft.fx, ...patch }) }),
    onReset: () => previewDraft({ ...draft, fx: undefined }),
    locks,
    onToggleLock: (k: keyof RandomizeLocks) => setLocks((l) => ({ ...l, [k]: !l[k] })),
    onRandomize: (e: React.MouseEvent<HTMLButtonElement>) => previewDraft(randomizeTheme(draft, locks), e),
  };

  /** Saves the draft over the preset it was opened from, or as a new preset when `asNew`. */
  const handleSaveAsCustom = (e: React.MouseEvent<HTMLButtonElement>, asNew = false) => {
    const name = customName.trim() || 'Custom Theme';
    const id =
      !asNew && draft.isCustom && customThemes.some((t) => t.id === draft.id)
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
    emitToast(`Saved "${saved.name}" theme`, 'success');
  };

  const openInBuilder = (theme: WorkspaceTheme, asCopy: boolean) => {
    const base = asCopy ? { ...theme, id: `${theme.id}-copy`, isCustom: false } : theme;
    setDraft({ ...base, palette: { ...theme.palette } });
    setCustomName(asCopy || !theme.isCustom ? `${theme.name} Copy` : theme.name);
    if (!asCopy) onSelectTheme(theme, undefined, true);
    setTab('customize');
  };

  const handleDeleteCustom = (id: string) => {
    const target = customThemes.find((t) => t.id === id);
    onDeleteCustomTheme(id);
    emitToast(
      target ? `Deleted "${target.name}" custom theme` : 'Deleted custom theme',
      'info'
    );
  };

  const handleCopyJson = () => {
    navigator.clipboard?.writeText(JSON.stringify(draft, null, 2));
    setCopiedJson(true);
    emitToast('Theme JSON copied to clipboard', 'success');
    window.setTimeout(() => setCopiedJson(false), 1800);
  };

  const handleExportFile = () => {
    const filename = `${(customName || draft.name).toLowerCase().replace(/\s+/g, '-')}.theme.json`;
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    emitToast(`Exported ${filename}`, 'info');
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
      emitToast(`Imported "${merged.name}" theme`, 'success');
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Invalid JSON');
      emitToast('Could not import theme JSON', 'error');
    }
  };

  const previewTheme = tab === 'customize' ? draft : activeTheme;
  const activeMeta = TAB_META[tab];

  const navItems: Array<{
    id: StudioTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }> = [
    { id: 'presets', label: 'Themes', icon: SwatchBook, count: allPresets.length },
    { id: 'appearance', label: 'Appearance & Motion', icon: SlidersHorizontal },
    { id: 'terminal', label: 'Terminal', icon: Terminal },
    { id: 'customize', label: 'Custom Builder', icon: Sparkles },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[3px] p-3 sm:p-5"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Appearance & Theme Studio"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 400, damping: 32 }}
            style={{ willChange: 'transform, opacity' }}
            className="w-full max-w-5xl h-[min(86vh,760px)] flex flex-col md:flex-row rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Left Studio Navigation & Live Preview Rail */}
            <aside className="w-full md:w-[256px] shrink-0 border-b md:border-b-0 md:border-r border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 flex flex-col justify-between">
              <div>
                {/* Brand Lockup */}
                <div className="px-4 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-7 h-7 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] flex items-center justify-center shrink-0">
                      <Palette
                        className="w-3.5 h-3.5"
                        style={{ color: 'var(--icon-palette)' }}
                      />
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold tracking-tight text-[var(--text-primary)] truncate m-0">
                        Theme Studio
                      </h2>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">
                        {previewTheme.name}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close appearance studio"
                    className="md:hidden p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Section Navigation */}
                <nav
                  aria-label="Theme studio sections"
                  className="p-2 flex md:flex-col gap-1 overflow-x-auto md:overflow-visible"
                >
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    const active = tab === item.id;
                    return (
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
                        className={`flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium rounded-[var(--radius-sm)] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-strong)]'
                            : 'text-[var(--text-secondary)] border border-transparent hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <Icon
                            className={`w-3.5 h-3.5 shrink-0 ${
                              active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                            }`}
                          />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.count !== undefined && (
                          <span className="text-[10.5px] font-mono tabular-nums text-[var(--text-muted)]">
                            {item.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </nav>
              </div>

              {/* Live Workspace Preview Card (Desktop Rail) */}
              <div className="hidden md:flex flex-col gap-3 p-3.5 border-t border-[var(--border-subtle)]">
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Live Preview
                  </span>
                  <span className="text-[10.5px] font-mono text-[var(--text-muted)]">
                    {previewTheme.isDark ? 'Dark' : 'Light'}
                  </span>
                </div>

                <ThemeMiniPreview
                  theme={previewTheme}
                  surfacePattern={appearance.surfacePattern}
                  forceAscii={appearance.interfaceMode === 'ascii'}
                />

                <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] m-0">
                  <div>
                    <dt className="text-[var(--text-muted)]">Material</dt>
                    <dd className="font-medium text-[var(--text-primary)] m-0 truncate">
                      {appearance.interfaceMode === 'ascii'
                        ? 'ASCII Wire'
                        : previewTheme.glass
                        ? 'Liquid Glass'
                        : 'Solid'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)]">Radius</dt>
                    <dd className="font-medium text-[var(--text-primary)] m-0 capitalize">
                      {appearance.interfaceMode === 'ascii' ? '0px' : previewTheme.radius}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)]">UI Font</dt>
                    <dd className="font-medium text-[var(--text-primary)] m-0 truncate">
                      {appearance.fontUIOverride === 'theme'
                        ? previewTheme.fontUI
                        : appearance.fontUIOverride === 'custom'
                        ? appearance.customFontUI || previewTheme.fontUI
                        : appearance.fontUIOverride}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)]">Interface</dt>
                    <dd className="font-medium text-[var(--text-primary)] m-0 capitalize">
                      {appearance.interfaceMode}
                    </dd>
                  </div>
                </dl>

                <button
                  type="button"
                  onClick={() =>
                    emitToast(
                      `Previewing "${previewTheme.name}" notification style`,
                      'success'
                    )
                  }
                  className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                >
                  <Bell className="w-3 h-3 text-[var(--accent)]" />
                  <span>Preview Toast</span>
                </button>
              </div>
            </aside>

            {/* Right Main Studio Workspace */}
            <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-[var(--bg-surface)]">
              {/* Contextual Workspace Header */}
              <div className="px-5 sm:px-6 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-4 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)] m-0 truncate">
                    {activeMeta.title}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] m-0 mt-0.5 truncate">
                    {activeMeta.subtitle}
                  </p>
                </div>

                <div className="hidden md:flex items-center gap-2 shrink-0">
                  <kbd className="px-1.5 py-0.5 text-[10px] font-mono rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]">
                    ESC
                  </kbd>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close appearance studio"
                    className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Scrollable Tab Workspace */}
              <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-5">
                <AnimatePresence mode="wait">
                  {tab === 'presets' && (
                    <ThemePresetsTab
                      activeTheme={activeTheme}
                      allPresets={allPresets}
                      visiblePresets={visiblePresets}
                      customThemesCount={customThemes.length}
                      presetFilter={presetFilter}
                      onPresetFilterChange={setPresetFilter}
                      presetSearch={presetSearch}
                      onPresetSearchChange={setPresetSearch}
                      appearance={appearance}
                      showImport={showImport}
                      onToggleImport={() => setShowImport((v) => !v)}
                      onCloseImport={() => setShowImport(false)}
                      importText={importText}
                      onImportTextChange={setImportText}
                      importError={importError}
                      onImportJson={handleImportJson}
                      onSelectPreset={handleSelectPreset}
                      onDeleteCustomTheme={handleDeleteCustom}
                      onEditPreset={(t) => openInBuilder(t, false)}
                      onDuplicatePreset={(t) => openInBuilder(t, true)}
                      onOpenCustomizeTab={() => {
                        setDraft({ ...activeTheme, palette: { ...activeTheme.palette } });
                        setCustomName(
                          activeTheme.isCustom
                            ? activeTheme.name
                            : `${activeTheme.name} Custom`
                        );
                        setTab('customize');
                      }}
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

                  {tab === 'terminal' && (
                    <ThemeTerminalTab
                      activeTheme={activeTheme}
                      appearance={appearance}
                      onUpdateAppearance={onUpdateAppearance}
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
                      onSaveAsNew={(e) => handleSaveAsCustom(e, true)}
                      fxSection={fxSection}
                      isEditingSaved={Boolean(draft.isCustom && customThemes.some((t) => t.id === draft.id))}
                    />
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
