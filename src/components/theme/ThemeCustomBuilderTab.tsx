import React from 'react';
import { motion } from 'motion/react';
import {
  Check,
  Copy,
  Download,
  RotateCcw,
  SlidersHorizontal,
  Wand2,
} from 'lucide-react';
import { CustomSelect } from '../ui/CustomSelect';
import {
  BUILTIN_THEMES,
  MONO_FONT_OPTIONS,
  ThemeDensity,
  ThemeFontMono,
  ThemeFontUI,
  ThemePalette,
  ThemeRadius,
  UI_FONT_OPTIONS,
  WorkspaceTheme,
} from '../../types/theme';
import { COLOR_FIELDS, QUICK_HARMONY_SEEDS } from './themeStudioConstants';
import { ThemeFxSection } from './ThemeFxSection';

interface ThemeCustomBuilderTabProps {
  draft: WorkspaceTheme;
  customName: string;
  onCustomNameChange: (next: string) => void;
  copiedJson: boolean;
  onUpdateStyleField: <K extends 'density' | 'radius' | 'fontUI' | 'fontMono' | 'glass'>(
    key: K,
    value: WorkspaceTheme[K]
  ) => void;
  onApplyHarmonySeed: (
    canvas: string,
    accent: string,
    secondary?: string,
    tertiary?: string,
    e?: React.MouseEvent<HTMLButtonElement>
  ) => void;
  onUpdatePaletteField: (key: keyof ThemePalette, value: string) => void;
  onSelectPreset: (theme: WorkspaceTheme, e?: React.MouseEvent<HTMLButtonElement>) => void;
  onCopyJson: () => void;
  onExportFile: () => void;
  onSaveAsCustom: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onSaveAsNew: (e: React.MouseEvent<HTMLButtonElement>) => void;
  /** The draft is an existing saved preset, so the main button updates it in place. */
  isEditingSaved: boolean;
  fxSection: React.ComponentProps<typeof ThemeFxSection>;
}

const TOKEN_GROUPS: Array<{
  title: string;
  keys: Array<keyof ThemePalette>;
}> = [
  {
    title: 'Surfaces & Borders',
    keys: [
      'bgCanvas',
      'bgSurface',
      'bgElevated',
      'bgHover',
      'bgCode',
      'borderSubtle',
      'borderStrong',
    ],
  },
  {
    title: 'Typography',
    keys: ['textPrimary', 'textSecondary', 'textMuted'],
  },
  {
    title: 'Accents & Ambient Glow',
    keys: ['accent', 'accentSecondary', 'accentTertiary'],
  },
];

export const ThemeCustomBuilderTab: React.FC<ThemeCustomBuilderTabProps> = ({
  draft,
  customName,
  onCustomNameChange,
  copiedJson,
  onUpdateStyleField,
  onApplyHarmonySeed,
  onUpdatePaletteField,
  onSelectPreset,
  onCopyJson,
  onExportFile,
  onSaveAsCustom,
  onSaveAsNew,
  isEditingSaved,
  fxSection,
}) => {
  const fieldByKey = new Map(COLOR_FIELDS.map((f) => [f.key, f]));

  return (
    <motion.div
      key="customize"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.16 }}
      className="space-y-6"
    >
      {/* Identity & Typography */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
            Theme Name
          </label>
          <input
            type="text"
            value={customName}
            onChange={(e) => onCustomNameChange(e.target.value)}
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
              onChange={(val) => onUpdateStyleField('fontUI', val as ThemeFontUI)}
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
              onChange={(val) => onUpdateStyleField('fontMono', val as ThemeFontMono)}
              options={MONO_FONT_OPTIONS.map((f) => ({
                value: f.value,
                label: f.label,
              }))}
            />
          </div>
        </div>
      </section>

      {/* Quick Auto-Harmony Seeds */}
      <section className="pt-5 border-t border-[var(--border-subtle)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
              <Wand2 className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>1-Click Palette Harmonies</span>
            </div>
            <div className="text-xs text-[var(--text-muted)]">
              Seed balanced canvas, surface, border, and accent contrast instantly.
            </div>
          </div>
          <button
            type="button"
            onClick={(e) =>
              onApplyHarmonySeed(
                draft.palette.bgCanvas,
                draft.palette.accent,
                undefined,
                undefined,
                e
              )
            }
            className="text-[11.5px] font-mono text-[var(--accent)] hover:underline cursor-pointer"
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
                onApplyHarmonySeed(
                  seed.canvas,
                  seed.accent,
                  seed.secondary,
                  seed.tertiary,
                  e
                )
              }
              className="inline-flex items-center gap-2 px-3 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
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
      </section>

      {/* Geometry & Surface Material */}
      <section className="pt-5 border-t border-[var(--border-subtle)] grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
            Corner Radius
          </span>
          <div className="flex items-center gap-1 p-1 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
            {(['sharp', 'balanced', 'soft'] as ThemeRadius[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onUpdateStyleField('radius', r)}
                className={`flex-1 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] capitalize transition-colors cursor-pointer ${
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
                onClick={() => onUpdateStyleField('density', d)}
                className={`flex-1 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] capitalize transition-colors cursor-pointer ${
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

        <div>
          <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
            Surface Material
          </span>
          <div className="flex items-center gap-1 p-1 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
            {(
              [
                { glass: false, label: 'Solid' },
                { glass: true, label: 'Liquid Glass' },
              ] as const
            ).map((opt) => {
              const active = Boolean(draft.glass) === opt.glass;
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => onUpdateStyleField('glass', opt.glass)}
                  aria-pressed={active}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Grouped Palette Color Tokens */}
      <section className="pt-5 border-t border-[var(--border-subtle)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Color Tokens</span>
          </div>
          <button
            type="button"
            onClick={(e) =>
              onSelectPreset(
                BUILTIN_THEMES.find((t) => t.id === 'deep-obsidian') || BUILTIN_THEMES[0],
                e
              )
            }
            className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset to Deep Obsidian</span>
          </button>
        </div>

        <div className="space-y-4">
          {TOKEN_GROUPS.map((group) => (
            <div key={group.title} className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {group.title}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {group.keys.map((key) => {
                  const meta = fieldByKey.get(key);
                  if (!meta) return null;
                  const fieldVal = draft.palette[key] || draft.palette.accent;
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-3 px-3 py-2 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[var(--text-primary)]">
                          {meta.label}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] truncate">
                          {meta.hint}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <input
                          type="color"
                          value={fieldVal}
                          onChange={(e) => onUpdatePaletteField(key, e.target.value)}
                          aria-label={`${meta.label} color`}
                          className="w-7 h-7 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-transparent cursor-pointer p-0"
                        />
                        <input
                          type="text"
                          value={fieldVal}
                          onChange={(e) => onUpdatePaletteField(key, e.target.value)}
                          aria-label={`${meta.label} hex value`}
                          className="w-20 px-2 py-1 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] uppercase focus:border-[var(--accent)] outline-none"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      <ThemeFxSection {...fxSection} />

      {/* Footer actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--border-subtle)]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCopyJson}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
            onClick={onExportFile}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
        </div>

        {isEditingSaved && (
          <button
            type="button"
            onClick={onSaveAsNew}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Save as New</span>
          </button>
        )}
        <button
          type="button"
          onClick={onSaveAsCustom}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" />
          <span>{isEditingSaved ? 'Update Preset' : 'Save as Preset'}</span>
        </button>
      </div>
    </motion.div>
  );
};
