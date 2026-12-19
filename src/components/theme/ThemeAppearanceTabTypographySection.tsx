import React from 'react';
import { RotateCcw, Type } from 'lucide-react';
import { CustomSelect } from '../ui/CustomSelect';
import {
  AppearancePreferences,
  ChatWidth,
  FontScale,
  MONO_FONT_OPTIONS,
  MotionPreset,
  UI_FONT_OPTIONS,
  WorkspaceTheme,
} from '../../types/theme';

interface ThemeAppearanceTabTypographySectionProps {
  activeTheme: WorkspaceTheme;
  appearance: AppearancePreferences;
  onUpdateAppearance: (
    patch: Partial<AppearancePreferences>,
    origin?: { x: number; y: number },
    triggerPattern?: boolean
  ) => void;
}

export const ThemeAppearanceTabTypographySection: React.FC<ThemeAppearanceTabTypographySectionProps> = ({
  activeTheme,
  appearance,
  onUpdateAppearance,
}) => {
  return (
    <>
      {/* Typography & Custom Font Type */}
      <section id="appearance-typography" className="pt-5 border-t border-[var(--border-subtle)] space-y-3 scroll-mt-4">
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
    </>
  );
};
