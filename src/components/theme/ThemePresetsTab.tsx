import React from 'react';
import { motion } from 'motion/react';
import { Check, Plus, Trash2, Upload } from 'lucide-react';
import { AppearancePreferences, WorkspaceTheme } from '../../types/theme';

export type PresetFilter =
  | 'all'
  | 'liquid-glass'
  | 'studio'
  | 'pastel-dark'
  | 'light'
  | 'terminal'
  | 'custom';

interface ThemePresetsTabProps {
  activeTheme: WorkspaceTheme;
  allPresets: WorkspaceTheme[];
  visiblePresets: WorkspaceTheme[];
  customThemesCount: number;
  presetFilter: PresetFilter;
  onPresetFilterChange: (next: PresetFilter) => void;
  appearance: AppearancePreferences;
  showImport: boolean;
  onToggleImport: () => void;
  onCloseImport: () => void;
  importText: string;
  onImportTextChange: (next: string) => void;
  importError: string;
  onImportJson: () => void;
  onSelectPreset: (theme: WorkspaceTheme, e?: React.MouseEvent<HTMLButtonElement>) => void;
  onDeleteCustomTheme: (id: string) => void;
  onOpenCustomizeTab: () => void;
}

export const ThemePresetsTab: React.FC<ThemePresetsTabProps> = ({
  activeTheme,
  allPresets,
  visiblePresets,
  customThemesCount,
  presetFilter,
  onPresetFilterChange,
  appearance,
  showImport,
  onToggleImport,
  onCloseImport,
  importText,
  onImportTextChange,
  importError,
  onImportJson,
  onSelectPreset,
  onDeleteCustomTheme,
  onOpenCustomizeTab,
}) => {
  return (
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
            { id: 'liquid-glass', label: 'Liquid Glass' },
            { id: 'studio', label: 'Deep Dark' },
            { id: 'pastel-dark', label: 'Cozy Dark' },
            { id: 'light', label: 'Light Cozy' },
            { id: 'terminal', label: 'Terminal' },
            ...(customThemesCount > 0
              ? [{ id: 'custom' as const, label: `Custom (${customThemesCount})` }]
              : []),
          ] as const
        ).map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => onPresetFilterChange(cat.id)}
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
                onClick={(e) => onSelectPreset(preset, e)}
                className="w-full text-left p-3.5 focus-visible:outline-none"
              >
                {/* Multi-hue Swatch & Mini Code Syntax Preview */}
                <div
                  className="h-[74px] rounded-[var(--radius-sm)] border mb-3 p-2 flex flex-col justify-between overflow-hidden"
                  style={{
                    backgroundColor: preset.palette.bgCanvas,
                    borderColor: preset.glass ? `${preset.palette.accent}66` : preset.palette.borderStrong,
                    boxShadow: preset.glass
                      ? `inset 0 1px 0 ${preset.isDark ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.9)'}`
                      : undefined,
                    backgroundImage:
                      preset.category === 'terminal'
                        ? `repeating-linear-gradient(0deg, transparent, transparent 2px, ${preset.palette.accent}14 2px, ${preset.palette.accent}14 3px)`
                        : preset.glass
                        ? `linear-gradient(155deg, ${preset.isDark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.55)'} 0%, transparent 45%), radial-gradient(ellipse 75% 70% at 12% 0%, ${preset.palette.accent}44, transparent 70%), radial-gradient(ellipse 65% 65% at 92% 100%, ${sec || preset.palette.accent}40, transparent 70%)`
                        : sec
                        ? `radial-gradient(ellipse 75% 70% at 10% 0%, ${preset.palette.accent}33, transparent 70%), radial-gradient(ellipse 65% 65% at 92% 100%, ${sec}33, transparent 70%)${
                            ter ? `, radial-gradient(ellipse 55% 55% at 85% 10%, ${ter}26, transparent 70%)` : ''
                          }`
                        : `radial-gradient(circle, ${preset.palette.borderSubtle} 1px, transparent 1px)`,
                    backgroundSize:
                      preset.category === 'terminal' || sec || preset.glass ? 'auto' : '10px 10px',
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
                  {preset.category === 'liquid-glass'
                    ? 'Liquid Glass'
                    : preset.category === 'terminal'
                    ? 'Terminal'
                    : preset.category === 'pastel-dark'
                    ? 'Cozy Dark'
                    : preset.isDark
                    ? 'Deep Dark'
                    : 'Light Cozy'}{' '}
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
            onClick={onToggleImport}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import JSON</span>
          </button>
          <button
            type="button"
            onClick={onOpenCustomizeTab}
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
            onChange={(e) => onImportTextChange(e.target.value)}
            rows={4}
            placeholder='{"name":"My Theme","palette":{"bgCanvas":"#08080a","textPrimary":"#f4f4f6",...}}'
            className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:border-[var(--accent)] outline-none"
          />
          {importError && <p className="text-xs text-red-400 m-0">{importError}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onCloseImport}
              className="px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onImportJson}
              className="px-3.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)]"
            >
              Apply & Save
            </button>
          </div>
        </div>
      )}
    </motion.div>
  );
};
