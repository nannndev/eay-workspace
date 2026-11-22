import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CustomSelect } from './CustomSelect';
import {
  Bot,
  Check,
  Copy,
  Download,
  FolderOpen,
  History,
  MessageSquare,
  Monitor,
  Palette,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Terminal,
  Trash2,
  Type,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  AppearancePreferences,
  BUILTIN_THEMES,
  ChatWidth,
  FontScale,
  IconStyle,
  InterfaceMode,
  MONO_FONT_OPTIONS,
  MotionPreset,
  SNAPSHOT_LAYOUT_OPTIONS,
  SurfacePattern,
  ThemeDensity,
  ThemeFontMono,
  ThemeFontUI,
  ThemePalette,
  ThemeRadius,
  ThemeTransitionPattern,
  UI_FONT_OPTIONS,
  WorkspaceTheme,
} from '../types/theme';
import {
  generateHarmoniousPalette,
  getContrastForeground,
  isDarkHex,
} from '../lib/themeEngine';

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
    origin?: { x: number; y: number }
  ) => void;
  onSaveCustomTheme: (theme: WorkspaceTheme) => void;
  onDeleteCustomTheme: (id: string) => void;
}

const COLOR_FIELDS: Array<{ key: keyof ThemePalette; label: string; hint: string }> = [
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

const QUICK_HARMONY_SEEDS: Array<{
  label: string;
  canvas: string;
  accent: string;
  secondary?: string;
  tertiary?: string;
}> = [
  { label: 'Aurora Synth', canvas: '#090D1A', accent: '#22D3EE', secondary: '#A78BFA', tertiary: '#FB7185' },
  { label: 'Tokyo Prism', canvas: '#0D0E1C', accent: '#F472B6', secondary: '#38BDF8', tertiary: '#FBBF24' },
  { label: 'Ember Sunset', canvas: '#140B13', accent: '#FB923C', secondary: '#F43F5E', tertiary: '#FACC15' },
  { label: 'Solaris Prism', canvas: '#F4F5FF', accent: '#4F46E5', secondary: '#0891B2', tertiary: '#E11D48' },
  { label: 'Citrus Breeze', canvas: '#F1F9FD', accent: '#0284C7', secondary: '#EA580C', tertiary: '#059669' },
  { label: 'Blossom Studio', canvas: '#FDF3F7', accent: '#DB2777', secondary: '#7C3AED', tertiary: '#D97706' },
];

const TRANSITION_OPTIONS: Array<{
  id: ThemeTransitionPattern;
  label: string;
  desc: string;
}> = [
  { id: 'random', label: 'Random Pattern', desc: 'Automatically shuffles a fresh whole-UI geometric pattern on every theme switch' },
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

const SURFACE_PATTERNS: Array<{ id: SurfacePattern; label: string }> = [
  { id: 'none', label: 'Clean' },
  { id: 'dots', label: 'Dot Matrix' },
  { id: 'grid', label: 'Tech Grid' },
  { id: 'mesh', label: 'Ambient Mesh' },
  { id: 'aurora', label: 'Chromatic Aura' },
  { id: 'scanlines', label: 'Scanlines' },
];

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
  const [presetFilter, setPresetFilter] = useState<
    'all' | 'colorful-dark' | 'colorful-light' | 'studio' | 'pastel-dark' | 'light' | 'terminal' | 'custom'
  >('all');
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

  const updateStyleField = <K extends 'density' | 'radius' | 'fontUI' | 'fontMono'>(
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
                {/* TAB 1: THEMES PRESETS */}
                {tab === 'presets' && (
                  <motion.div
                    key="presets"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16 }}
                    className="space-y-5"
                  >
                    {/* Category Filter Bar */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {(
                        [
                          { id: 'all', label: `All (${allPresets.length})` },
                          { id: 'colorful-dark', label: 'Colorful Dark' },
                          { id: 'colorful-light', label: 'Colorful Light' },
                          { id: 'studio', label: 'Deep Dark' },
                          { id: 'pastel-dark', label: 'Dark + Pastel' },
                          { id: 'light', label: 'Light Studio' },
                          { id: 'terminal', label: 'Terminal' },
                          ...(customThemes.length > 0
                            ? [{ id: 'custom' as const, label: `Custom (${customThemes.length})` }]
                            : []),
                        ] as const
                      ).map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setPresetFilter(cat.id)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border transition-colors whitespace-nowrap ${
                            presetFilter === cat.id
                              ? 'border-[var(--accent)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                      {visiblePresets.map((preset) => {
                        const isActive = activeTheme.id === preset.id;
                        const sec = preset.palette.accentSecondary;
                        const ter = preset.palette.accentTertiary;
                        const synKw = preset.syntax?.keyword || preset.palette.accent;
                        const synFn = preset.syntax?.function || sec || preset.palette.textPrimary;
                        const synStr = preset.syntax?.string || ter || preset.palette.textSecondary;
                        const synCom = preset.syntax?.comment || preset.palette.textMuted;
                        return (
                          <motion.div
                            key={preset.id}
                            whileHover={{ y: -2 }}
                            transition={{ duration: 0.15 }}
                            className={`group relative rounded-[var(--radius-base)] border transition-colors ${
                              isActive
                                ? 'border-[var(--accent)] bg-[var(--bg-elevated)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={(e) => handleSelectPreset(preset, e)}
                              className="w-full text-left p-3.5 focus-visible:outline-none"
                            >
                              {/* Multi-hue Swatch & Mini Code Syntax Preview */}
                              <div
                                className="h-[74px] rounded-[var(--radius-sm)] border mb-3 p-2 flex flex-col justify-between overflow-hidden"
                                style={{
                                  backgroundColor: preset.palette.bgCanvas,
                                  borderColor: preset.palette.borderStrong,
                                  backgroundImage:
                                    preset.category === 'terminal'
                                      ? `repeating-linear-gradient(0deg, transparent, transparent 2px, ${preset.palette.accent}14 2px, ${preset.palette.accent}14 3px)`
                                      : sec
                                      ? `radial-gradient(ellipse 75% 70% at 10% 0%, ${preset.palette.accent}33, transparent 70%), radial-gradient(ellipse 65% 65% at 92% 100%, ${sec}33, transparent 70%)${
                                          ter ? `, radial-gradient(ellipse 55% 55% at 85% 10%, ${ter}26, transparent 70%)` : ''
                                        }`
                                      : `radial-gradient(circle, ${preset.palette.borderSubtle} 1px, transparent 1px)`,
                                  backgroundSize:
                                    preset.category === 'terminal' || sec ? 'auto' : '10px 10px',
                                }}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div
                                    className="h-1.5 w-14 rounded-sm"
                                    style={{
                                      background: sec
                                        ? `linear-gradient(90deg, ${preset.palette.accent}, ${sec}${ter ? `, ${ter}` : ''})`
                                        : preset.palette.textPrimary,
                                      opacity: sec ? 0.95 : 0.75,
                                    }}
                                  />
                                  <div className="flex items-center gap-1">
                                    <span
                                      className="h-2 w-2 rounded-full"
                                      style={{ backgroundColor: preset.palette.accent }}
                                    />
                                    {sec && (
                                      <span
                                        className="h-2 w-2 rounded-full"
                                        style={{ backgroundColor: sec }}
                                      />
                                    )}
                                    {ter && (
                                      <span
                                        className="h-2 w-2 rounded-full"
                                        style={{ backgroundColor: ter }}
                                      />
                                    )}
                                  </div>
                                </div>

                                <div
                                  className="rounded-[3px] border px-2 py-1 font-mono text-[9.5px] leading-[1.35] truncate"
                                  style={{
                                    backgroundColor: preset.palette.bgCode,
                                    borderColor: preset.palette.borderSubtle,
                                  }}
                                >
                                  <div>
                                    <span style={{ color: synKw }}>fn </span>
                                    <span style={{ color: synFn }}>route</span>
                                    <span style={{ color: preset.palette.textMuted }}>(</span>
                                    <span style={{ color: synStr }}>&quot;/v1&quot;</span>
                                    <span style={{ color: preset.palette.textMuted }}>)</span>
                                  </div>
                                  <div style={{ color: synCom }}>
                                    ├── engine → 2xx
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                                  {preset.name}
                                </span>
                                {isActive && (
                                  <Check className="w-4 h-4 text-[var(--accent)] shrink-0" />
                                )}
                              </div>
                              <p className="mt-1 text-xs text-[var(--text-muted)] line-clamp-2 m-0">
                                {preset.description}
                              </p>
                              <div className="mt-2 text-[11px] text-[var(--text-muted)] font-mono">
                                {preset.category === 'colorful-dark'
                                  ? 'Colorful Dark'
                                  : preset.category === 'colorful-light'
                                  ? 'Colorful Light'
                                  : preset.category === 'terminal'
                                  ? 'Terminal'
                                  : preset.category === 'pastel-dark'
                                  ? 'Dark + Pastel'
                                  : preset.isDark
                                  ? 'Deep Dark'
                                  : 'Light'}{' '}
                                · {preset.fontUI.split(' ')[0]}
                              </div>
                            </button>

                            {preset.isCustom && (
                              <button
                                type="button"
                                onClick={() => onDeleteCustomTheme(preset.id)}
                                title="Delete custom theme"
                                className="absolute top-2.5 right-2.5 p-1 rounded-[var(--radius-sm)] bg-[var(--bg-surface)]/90 text-[var(--text-muted)] hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </motion.div>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--border-subtle)]">
                      <div className="text-xs text-[var(--text-muted)]">
                        Click any theme to preview with your active{' '}
                        <span className="font-mono text-[var(--text-secondary)]">
                          {appearance.themeTransition}
                        </span>{' '}
                        transition pattern.
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowImport((v) => !v)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap shrink-0"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>Import JSON</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setTab('customize')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Create Custom Theme</span>
                        </button>
                      </div>
                    </div>

                    {showImport && (
                      <div className="p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-2.5">
                        <label className="block text-xs font-medium text-[var(--text-secondary)]">
                          Paste exported theme JSON
                        </label>
                        <textarea
                          value={importText}
                          onChange={(e) => setImportText(e.target.value)}
                          rows={4}
                          placeholder='{"name":"My Theme","palette":{"bgCanvas":"#08080a","textPrimary":"#f4f4f6",...}}'
                          className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:border-[var(--accent)] outline-none"
                        />
                        {importError && <p className="text-xs text-red-400 m-0">{importError}</p>}
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowImport(false)}
                            className="px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={handleImportJson}
                            className="px-3.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)]"
                          >
                            Apply & Save
                          </button>
                        </div>
                      </div>
                    )}
                  </motion.div>
                )}

                {/* TAB 2: APPEARANCE, TERMINAL MODE & TRANSITION PATTERNS */}
                {tab === 'appearance' && (
                  <motion.div
                    key="appearance"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16 }}
                    className="space-y-6"
                  >
                    {/* Interface Mode: Studio vs Terminal */}
                    <section className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold text-[var(--text-primary)]">
                            Interface Mode
                          </div>
                          <div className="text-xs text-[var(--text-muted)]">
                            Switch between modern workspace chrome and full monospace Terminal / TUI mode (Cmd+Shift+T).
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {(
                          [
                            {
                              id: 'standard' as InterfaceMode,
                              title: 'Studio Mode',
                              desc: 'Balanced editorial UI sans typography, smooth radii, and airy contrast.',
                              icon: Monitor,
                            },
                            {
                              id: 'terminal' as InterfaceMode,
                              title: 'Terminal Mode (TUI)',
                              desc: 'Full monospace CLI workspace, sharp 1-2px frames, $ prompt bar, and subtle CRT scanlines.',
                              icon: Terminal,
                            },
                          ] as const
                        ).map((mode) => {
                          const Icon = mode.icon;
                          const active = appearance.interfaceMode === mode.id;
                          return (
                            <button
                              key={mode.id}
                              type="button"
                              onClick={(e) =>
                                onUpdateAppearance(
                                  { interfaceMode: mode.id },
                                  { x: e.clientX, y: e.clientY },
                                  true
                                )
                              }
                              className={`text-left p-4 rounded-[var(--radius-base)] border transition-colors flex items-start gap-3 ${
                                active
                                  ? 'border-[var(--accent)] bg-[var(--bg-elevated)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                              }`}
                            >
                              <Icon className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
                              <div className="min-w-0 space-y-1">
                                <div className="text-sm font-semibold text-[var(--text-primary)] flex items-center justify-between gap-2">
                                  <span>{mode.title}</span>
                                  {active && <Check className="w-3.5 h-3.5 text-[var(--accent)]" />}
                                </div>
                                <p className="text-xs text-[var(--text-muted)] m-0 leading-relaxed">
                                  {mode.desc}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {appearance.interfaceMode === 'terminal' && (
                        <label className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs cursor-pointer">
                          <span className="text-[var(--text-secondary)]">
                            Subtle CRT scanline texture overlay in Terminal Mode
                          </span>
                          <input
                            type="checkbox"
                            checked={appearance.terminalScanlines}
                            onChange={(e) =>
                              onUpdateAppearance({ terminalScanlines: e.target.checked })
                            }
                            className="accent-[var(--accent)]"
                          />
                        </label>
                      )}
                    </section>

                    {/* Theme Transition Pattern */}
                    <section className="pt-5 border-t border-[var(--border-subtle)] space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-semibold text-[var(--text-primary)]">
                            Theme Switch Transition Pattern
                          </div>
                          <div className="text-xs text-[var(--text-muted)]">
                            Smooth GPU-composited pattern wave played whenever you switch theme or mode.
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) =>
                            onPreviewTransition(appearance.themeTransition, {
                              x: e.clientX,
                              y: e.clientY,
                            })
                          }
                          disabled={appearance.themeTransition === 'none'}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-40 whitespace-nowrap shrink-0"
                        >
                          <Play className="w-3 h-3" />
                          <span>Preview Effect</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {TRANSITION_OPTIONS.map((opt) => {
                          const active = appearance.themeTransition === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={(e) => {
                                onUpdateAppearance({ themeTransition: opt.id });
                                if (opt.id !== 'none') {
                                  onPreviewTransition(opt.id, {
                                    x: e.clientX,
                                    y: e.clientY,
                                  });
                                }
                              }}
                              className={`text-left p-3 rounded-[var(--radius-sm)] border transition-colors ${
                                active
                                  ? 'border-[var(--accent)] bg-[var(--bg-elevated)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                              }`}
                            >
                              <div className="text-xs font-semibold text-[var(--text-primary)] flex items-center justify-between">
                                <span>{opt.label}</span>
                                {active && <Check className="w-3.5 h-3.5 text-[var(--accent)]" />}
                              </div>
                              <div className="text-[11px] text-[var(--text-muted)] mt-1">
                                {opt.desc}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </section>

                    {/* Canvas Surface Pattern */}
                    <section className="pt-5 border-t border-[var(--border-subtle)] space-y-3">
                      <div>
                        <div className="text-sm font-semibold text-[var(--text-primary)]">
                          Workspace Canvas Pattern
                        </div>
                        <div className="text-xs text-[var(--text-muted)]">
                          Subtle background surface texture synced to your active palette tokens.
                        </div>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                        {SURFACE_PATTERNS.map((pat) => {
                          const active = appearance.surfacePattern === pat.id;
                          return (
                            <button
                              key={pat.id}
                              type="button"
                              onClick={() => onUpdateAppearance({ surfacePattern: pat.id })}
                              className={`p-2.5 rounded-[var(--radius-sm)] border text-center transition-colors ${
                                active
                                  ? 'border-[var(--accent)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                              }`}
                            >
                              <div
                                className="h-9 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] mb-2 bg-[var(--bg-canvas)]"
                                style={{
                                  backgroundImage:
                                    pat.id === 'dots'
                                      ? 'radial-gradient(circle, var(--border-strong) 1px, transparent 1px)'
                                      : pat.id === 'grid'
                                      ? 'linear-gradient(to right, var(--border-strong) 1px, transparent 1px), linear-gradient(to bottom, var(--border-strong) 1px, transparent 1px)'
                                      : pat.id === 'mesh'
                                      ? 'radial-gradient(circle at 25% 25%, var(--accent-soft), transparent 70%)'
                                      : pat.id === 'aurora'
                                      ? 'radial-gradient(circle at 20% 20%, var(--accent-soft), transparent 65%), radial-gradient(circle at 82% 28%, var(--accent-secondary-soft), transparent 65%), radial-gradient(circle at 50% 95%, var(--accent-tertiary-soft), transparent 70%)'
                                      : pat.id === 'scanlines'
                                      ? 'repeating-linear-gradient(0deg, transparent, transparent 3px, var(--border-subtle) 3px, var(--border-subtle) 4px)'
                                      : 'none',
                                  backgroundSize:
                                    pat.id === 'dots'
                                      ? '8px 8px'
                                      : pat.id === 'grid'
                                      ? '12px 12px'
                                      : 'auto',
                                }}
                              />
                              <div className="text-[11px] font-medium whitespace-nowrap">
                                {pat.label}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </section>

                    {/* Icon Style: Colorful (Dark & Light adaptive) vs Monochrome */}
                    <section className="pt-5 border-t border-[var(--border-subtle)] space-y-3">
                      <div>
                        <div className="text-sm font-semibold text-[var(--text-primary)]">
                          Icon Color Style
                        </div>
                        <div className="text-xs text-[var(--text-muted)]">
                          Adaptive semantic icon colors tuned for both Dark and Light modes, or classic monochrome chrome.
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {(
                          [
                            {
                              id: 'colorful' as IconStyle,
                              title: 'Colorful Icons',
                              desc: 'Vivid theme-adaptive jewel & luminous icons across sidebar, files, and toolbar.',
                            },
                            {
                              id: 'monochrome' as IconStyle,
                              title: 'Monochrome Icons',
                              desc: 'Minimal neutral icons that blend quietly into the workspace chrome.',
                            },
                          ] as const
                        ).map((opt) => {
                          const active = (appearance.iconStyle || 'colorful') === opt.id;
                          const previewColors =
                            opt.id === 'colorful'
                              ? ['#3b82f6', '#a855f7', '#f59e0b', '#ec4899', '#14b8a6']
                              : [
                                  'var(--text-muted)',
                                  'var(--text-muted)',
                                  'var(--text-muted)',
                                  'var(--text-muted)',
                                  'var(--text-muted)',
                                ];
                          const previewIcons = [
                            MessageSquare,
                            Bot,
                            FolderOpen,
                            Palette,
                            Terminal,
                          ];
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => onUpdateAppearance({ iconStyle: opt.id })}
                              className={`text-left p-3.5 rounded-[var(--radius-base)] border transition-colors space-y-2 ${
                                active
                                  ? 'border-[var(--accent)] bg-[var(--bg-elevated)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-[var(--text-primary)]">
                                  {opt.title}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  {previewIcons.map((PreviewIcon, idx) => (
                                    <PreviewIcon
                                      key={idx}
                                      className="w-3.5 h-3.5"
                                      style={{ color: previewColors[idx] }}
                                    />
                                  ))}
                                  {active && (
                                    <Check className="w-3.5 h-3.5 text-[var(--accent)] ml-1" />
                                  )}
                                </div>
                              </div>
                              <p className="text-[11px] text-[var(--text-muted)] m-0 leading-relaxed">
                                {opt.desc}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </section>

                    {/* Typography & Custom Font Type */}
                    <section className="pt-5 border-t border-[var(--border-subtle)] space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                            <Type className="w-3.5 h-3.5" style={{ color: 'var(--icon-writing)' }} />
                            <span>Typography & Custom Fonts</span>
                          </div>
                          <div className="text-xs text-[var(--text-muted)]">
                            Override UI and code fonts globally or type any custom installed font family.
                          </div>
                        </div>
                        {(appearance.fontUIOverride !== 'theme' ||
                          appearance.fontMonoOverride !== 'theme') && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateAppearance({
                                fontUIOverride: 'theme',
                                fontMonoOverride: 'theme',
                              })
                            }
                            className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Use Theme Defaults</span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div className="space-y-2">
                          <label className="block text-xs font-medium text-[var(--text-secondary)]">
                            UI Font Type
                          </label>
                          <CustomSelect
                            value={appearance.fontUIOverride || 'theme'}
                            onChange={(val) =>
                              onUpdateAppearance({
                                fontUIOverride: val as AppearancePreferences['fontUIOverride'],
                              })
                            }
                            options={[
                              {
                                value: 'theme',
                                label: `Theme Default (${activeTheme.fontUI})`,
                              },
                              ...UI_FONT_OPTIONS.map((f) => ({
                                value: f.value,
                                label: `${f.label} · ${f.style}`,
                              })),
                              { value: 'custom', label: 'Custom Font Family...' },
                            ]}
                          />
                          {appearance.fontUIOverride === 'custom' && (
                            <input
                              type="text"
                              value={appearance.customFontUI || ''}
                              onChange={(e) =>
                                onUpdateAppearance({ customFontUI: e.target.value })
                              }
                              placeholder='e.g. Satoshi, "SF Pro Display", Nunito'
                              className="w-full px-3 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] outline-none"
                            />
                          )}
                        </div>

                        <div className="space-y-2">
                          <label className="block text-xs font-medium text-[var(--text-secondary)]">
                            Code / Monospace Font
                          </label>
                          <CustomSelect
                            mono
                            value={appearance.fontMonoOverride || 'theme'}
                            onChange={(val) =>
                              onUpdateAppearance({
                                fontMonoOverride: val as AppearancePreferences['fontMonoOverride'],
                              })
                            }
                            options={[
                              {
                                value: 'theme',
                                label: `Theme Default (${activeTheme.fontMono})`,
                              },
                              ...MONO_FONT_OPTIONS.map((f) => ({
                                value: f.value,
                                label: `${f.label} · ${f.style}`,
                              })),
                              { value: 'custom', label: 'Custom Mono Family...' },
                            ]}
                          />
                          {appearance.fontMonoOverride === 'custom' && (
                            <input
                              type="text"
                              value={appearance.customFontMono || ''}
                              onChange={(e) =>
                                onUpdateAppearance({ customFontMono: e.target.value })
                              }
                              placeholder='e.g. "Cascadia Code", "Victor Mono"'
                              className="w-full px-3 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] outline-none"
                            />
                          )}
                        </div>
                      </div>

                      {/* Live Typography Preview */}
                      <div className="px-3.5 py-2.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div className="text-xs text-[var(--text-primary)]">
                          The quick brown fox ships clean interfaces in{' '}
                          <span className="font-semibold text-[var(--accent)]">
                            {appearance.fontUIOverride === 'custom'
                              ? appearance.customFontUI || activeTheme.fontUI
                              : appearance.fontUIOverride === 'theme'
                              ? activeTheme.fontUI
                              : appearance.fontUIOverride}
                          </span>
                        </div>
                        <code className="text-[11px] font-mono px-2 py-0.5 rounded bg-[var(--bg-code)] border border-[var(--border-subtle)] text-[var(--syn-function)] shrink-0">
                          fn route(&quot;/v1&quot;) =&gt; 200
                        </code>
                      </div>
                    </section>

                    {/* Typography Scale, Layout & Motion Controls */}
                    <section className="pt-5 border-t border-[var(--border-subtle)] grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                          Text Scale
                        </span>
                        <div className="flex items-center gap-1 p-1 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                          {(
                            [
                              { id: 'sm', label: 'Small' },
                              { id: 'md', label: 'Default' },
                              { id: 'lg', label: 'Large' },
                            ] as Array<{ id: FontScale; label: string }>
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => onUpdateAppearance({ fontScale: opt.id })}
                              className={`flex-1 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] transition-colors ${
                                appearance.fontScale === opt.id
                                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                          Reading Width
                        </span>
                        <div className="flex items-center gap-1 p-1 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                          {(
                            [
                              { id: 'narrow', label: 'Focused' },
                              { id: 'standard', label: 'Balanced' },
                              { id: 'wide', label: 'Wide' },
                            ] as Array<{ id: ChatWidth; label: string }>
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => onUpdateAppearance({ chatWidth: opt.id })}
                              className={`flex-1 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] transition-colors ${
                                appearance.chatWidth === opt.id
                                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                          Motion Feel
                        </span>
                        <div className="flex items-center gap-1 p-1 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                          {(
                            [
                              { id: 'fluid', label: 'Fluid' },
                              { id: 'snappy', label: 'Snappy' },
                              { id: 'reduced', label: 'Reduced' },
                            ] as Array<{ id: MotionPreset; label: string }>
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => onUpdateAppearance({ motionPreset: opt.id })}
                              className={`flex-1 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] transition-colors ${
                                appearance.motionPreset === opt.id
                                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </section>

                    {/* Snapshot Timeline Layout Preference */}
                    <section className="pt-5 border-t border-[var(--border-subtle)] space-y-3">
                      <div>
                        <div className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                          <History className="w-3.5 h-3.5 text-[var(--accent)]" />
                          <span>Snapshot Timeline Layout</span>
                        </div>
                        <div className="text-xs text-[var(--text-muted)]">
                          Choose where conversation history snapshots live so they match your screen space and workflow.
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                        {SNAPSHOT_LAYOUT_OPTIONS.map((opt) => {
                          const active = (appearance.snapshotLayout || 'popover') === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => onUpdateAppearance({ snapshotLayout: opt.id })}
                              className={`text-left p-3 rounded-[var(--radius-sm)] border transition-colors flex flex-col gap-2 cursor-pointer ${
                                active
                                  ? 'border-[var(--accent)] bg-[var(--bg-elevated)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                              }`}
                            >
                              {/* Mini schematic diagram of each layout */}
                              <div className="h-12 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 flex flex-col gap-1 overflow-hidden">
                                {/* Mode utility bar */}
                                <div className="h-2 flex items-center justify-between gap-1 border-b border-[var(--border-subtle)] pb-1">
                                  <div className="h-1 w-7 rounded-full bg-[var(--border-strong)]" />
                                  {opt.id === 'popover' && (
                                    <div className="h-1.5 w-4 rounded-sm bg-[var(--accent)]" />
                                  )}
                                  {opt.id === 'inline' && (
                                    <div className="h-1 w-9 rounded-full bg-[var(--accent)]" />
                                  )}
                                </div>
                                {/* Top full bar */}
                                {opt.id === 'top' && (
                                  <div className="h-1.5 w-full rounded-sm bg-[var(--accent)]/85" />
                                )}
                                {/* Chat area (+ side rail or popover dropdown) */}
                                <div className="flex-1 flex gap-1 relative min-h-0">
                                  <div className="flex-1 flex flex-col justify-center gap-1 px-0.5">
                                    <div className="h-1 w-3/4 rounded-full bg-[var(--border-subtle)]" />
                                    <div className="h-1 w-1/2 rounded-full bg-[var(--border-subtle)]" />
                                  </div>
                                  {opt.id === 'popover' && (
                                    <div className="w-6 h-full rounded-[2px] border border-[var(--accent)]/70 bg-[var(--accent-soft)]" />
                                  )}
                                  {opt.id === 'rail' && (
                                    <div className="w-2 h-full border-l border-[var(--border-subtle)] flex flex-col items-center justify-center gap-0.5">
                                      <span className="w-1 h-1 rounded-full bg-[var(--accent)]" />
                                      <span className="w-1 h-1 rounded-full bg-[var(--accent)]" />
                                      <span className="w-1 h-1 rounded-full bg-[var(--border-strong)]" />
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div>
                                <div className="text-xs font-semibold text-[var(--text-primary)] flex items-center justify-between gap-1">
                                  <span className="truncate">{opt.label}</span>
                                  {active && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                                </div>
                                <p className="text-[10.5px] text-[var(--text-muted)] mt-0.5 m-0 leading-snug">
                                  {opt.desc}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  </motion.div>
                )}

                {/* TAB 3: CUSTOM THEME BUILDER */}
                {tab === 'customize' && (
                  <motion.div
                    key="customize"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16 }}
                    className="space-y-6"
                  >
                    {/* Theme name & fonts */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                          Theme Name
                        </label>
                        <input
                          type="text"
                          value={customName}
                          onChange={(e) => setCustomName(e.target.value)}
                          placeholder="My Deep Studio"
                          className="w-full px-3 py-2 text-sm rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:border-[var(--accent)] outline-none"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                            UI Font
                          </label>
                          <CustomSelect
                            value={draft.fontUI}
                            onChange={(val) =>
                              updateStyleField('fontUI', val as ThemeFontUI)
                            }
                            options={UI_FONT_OPTIONS.map((f) => ({
                              value: f.value,
                              label: f.label,
                            }))}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                            Code Font
                          </label>
                          <CustomSelect
                            mono
                            value={draft.fontMono}
                            onChange={(val) =>
                              updateStyleField('fontMono', val as ThemeFontMono)
                            }
                            options={MONO_FONT_OPTIONS.map((f) => ({
                              value: f.value,
                              label: f.label,
                            }))}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Quick Auto-Harmony Seeds */}
                    <div className="p-3.5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]">
                          <Wand2 className="w-3.5 h-3.5 text-[var(--accent)]" />
                          <span>1-Click Palette Harmonies</span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) =>
                            applyHarmonySeed(
                              draft.palette.bgCanvas,
                              draft.palette.accent,
                              undefined,
                              undefined,
                              e
                            )
                          }
                          className="text-[11px] font-mono text-[var(--accent)] hover:underline"
                        >
                          Auto-balance from Canvas + Accent
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {QUICK_HARMONY_SEEDS.map((seed) => (
                          <button
                            key={seed.label}
                            type="button"
                            onClick={(e) =>
                              applyHarmonySeed(
                                seed.canvas,
                                seed.accent,
                                seed.secondary,
                                seed.tertiary,
                                e
                              )
                            }
                            className="inline-flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
                          >
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-white/20 shrink-0"
                              style={{
                                background: seed.secondary
                                  ? `linear-gradient(135deg, ${seed.accent} 0%, ${seed.secondary} 55%, ${seed.tertiary || seed.canvas} 100%)`
                                  : `linear-gradient(135deg, ${seed.canvas} 45%, ${seed.accent} 55%)`,
                              }}
                            />
                            <span>{seed.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Density & Radius */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                          Corner Radius
                        </span>
                        <div className="flex items-center gap-1 p-1 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                          {(['sharp', 'balanced', 'soft'] as ThemeRadius[]).map((r) => (
                            <button
                              key={r}
                              type="button"
                              onClick={() => updateStyleField('radius', r)}
                              className={`flex-1 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] capitalize transition-colors ${
                                draft.radius === r
                                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              {r}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                          Interface Density
                        </span>
                        <div className="flex items-center gap-1 p-1 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                          {(['compact', 'comfortable'] as ThemeDensity[]).map((d) => (
                            <button
                              key={d}
                              type="button"
                              onClick={() => updateStyleField('density', d)}
                              className={`flex-1 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] capitalize transition-colors ${
                                draft.density === d
                                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              {d}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Palette tokens */}
                    <div>
                      <div className="flex items-center justify-between mb-2.5">
                        <span className="text-xs font-medium text-[var(--text-secondary)] flex items-center gap-1.5">
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          <span>Color Tokens (Live Preview)</span>
                        </span>
                        <button
                          type="button"
                          onClick={(e) =>
                            handleSelectPreset(
                              BUILTIN_THEMES.find((t) => t.id === 'aurora-synth') || BUILTIN_THEMES[0],
                              e
                            )
                          }
                          className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Reset to Aurora Synth</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {COLOR_FIELDS.map(({ key, label, hint }) => {
                          const fieldVal = draft.palette[key] || draft.palette.accent;
                          return (
                            <div
                              key={key}
                              className="flex items-center justify-between gap-3 px-3 py-2 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-medium text-[var(--text-primary)]">
                                  {label}
                                </div>
                                <div className="text-[11px] text-[var(--text-muted)] truncate">
                                  {hint}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <input
                                  type="color"
                                  value={fieldVal}
                                  onChange={(e) => updatePaletteField(key, e.target.value)}
                                  aria-label={`${label} color`}
                                  className="w-7 h-7 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-transparent cursor-pointer p-0"
                                />
                                <input
                                  type="text"
                                  value={fieldVal}
                                  onChange={(e) => updatePaletteField(key, e.target.value)}
                                  className="w-20 px-2 py-1 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] uppercase outline-none"
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Footer actions */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--border-subtle)]">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleCopyJson}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap shrink-0"
                        >
                          {copiedJson ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedJson ? 'Copied JSON' : 'Copy JSON'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleExportFile}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap shrink-0"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Export</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={handleSaveAsCustom}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Save Custom Theme</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
