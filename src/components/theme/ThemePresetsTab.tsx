import React from 'react';
import { motion } from 'motion/react';
import { Check, Copy, Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { AppearancePreferences, WorkspaceTheme } from '../../types/theme';
import { ThemeMiniPreview } from './ThemeMiniPreview';

export type PresetFilter =
  | 'all'
  | 'liquid-glass'
  | 'studio'
  | 'pastel-dark'
  | 'light'
  | 'terminal'
  | 'ascii'
  | 'custom';

interface ThemePresetsTabProps {
  activeTheme: WorkspaceTheme;
  allPresets: WorkspaceTheme[];
  visiblePresets: WorkspaceTheme[];
  customThemesCount: number;
  presetFilter: PresetFilter;
  onPresetFilterChange: (next: PresetFilter) => void;
  presetSearch: string;
  onPresetSearchChange: (next: string) => void;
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
  onEditPreset: (theme: WorkspaceTheme) => void;
  onDuplicatePreset: (theme: WorkspaceTheme) => void;
  onOpenCustomizeTab: () => void;
}

export const ThemePresetsTab: React.FC<ThemePresetsTabProps> = ({
  activeTheme,
  allPresets,
  visiblePresets,
  customThemesCount,
  presetFilter,
  onPresetFilterChange,
  presetSearch,
  onPresetSearchChange,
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
  onEditPreset,
  onDuplicatePreset,
  onOpenCustomizeTab,
}) => {
  const categoryItems = [
    { id: 'all' as const, label: 'All', count: allPresets.length },
    {
      id: 'liquid-glass' as const,
      label: 'Liquid Glass',
      count: allPresets.filter((p) => p.category === 'liquid-glass').length,
    },
    {
      id: 'studio' as const,
      label: 'Deep Dark',
      count: allPresets.filter((p) => p.category === 'studio').length,
    },
    {
      id: 'pastel-dark' as const,
      label: 'Cozy Dark',
      count: allPresets.filter((p) => p.category === 'pastel-dark').length,
    },
    {
      id: 'light' as const,
      label: 'Light Cozy',
      count: allPresets.filter((p) => p.category === 'light').length,
    },
    {
      id: 'terminal' as const,
      label: 'Terminal',
      count: allPresets.filter((p) => p.category === 'terminal').length,
    },
    {
      id: 'ascii' as const,
      label: 'ASCII',
      count: allPresets.filter((p) => p.category === 'ascii').length,
    },
    ...(customThemesCount > 0
      ? [{ id: 'custom' as const, label: 'Custom', count: customThemesCount }]
      : []),
  ];

  return (
    <motion.div
      key="presets"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.16 }}
      className="space-y-4"
    >
      {/* Search + Quick Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={presetSearch}
            onChange={(e) => onPresetSearchChange(e.target.value)}
            placeholder="Search themes by name or font..."
            aria-label="Search workspace themes"
            className="w-full pl-8.5 pr-8 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] outline-none"
          />
          {presetSearch && (
            <button
              type="button"
              onClick={() => onPresetSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleImport}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import JSON</span>
          </button>
          <button
            type="button"
            onClick={onOpenCustomizeTab}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Custom</span>
          </button>
        </div>
      </div>

      {/* Inline JSON Importer */}
      {showImport && (
        <div className="p-4 rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] space-y-2.5">
          <label className="block text-xs font-medium text-[var(--text-primary)]">
            Paste exported theme JSON
          </label>
          <textarea
            value={importText}
            onChange={(e) => onImportTextChange(e.target.value)}
            rows={4}
            placeholder='{"name":"My Theme","palette":{"bgCanvas":"#08080a","textPrimary":"#f4f4f6",...}}'
            className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:border-[var(--accent)] outline-none"
          />
          {importError && (
            <p className="text-xs m-0" style={{ color: 'var(--status-err)' }}>
              {importError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onCloseImport}
              className="px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onImportJson}
              className="px-3.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
            >
              Apply & Save
            </button>
          </div>
        </div>
      )}

      {/* Category Filter Strip */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {categoryItems.map((cat) => {
          const active = presetFilter === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onPresetFilterChange(cat.id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-[var(--radius-sm)] border transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'border-[var(--accent)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
              }`}
            >
              <span>{cat.label}</span>
              <span className="text-[10.5px] font-mono tabular-nums text-[var(--text-muted)]">
                {cat.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Theme Preset Grid */}
      {visiblePresets.length === 0 ? (
        <div className="py-12 px-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-center space-y-2.5">
          <div className="text-sm font-medium text-[var(--text-primary)]">
            No matching themes found
          </div>
          <p className="text-xs text-[var(--text-muted)] m-0">
            Try another keyword or clear your active category filter.
          </p>
          <button
            type="button"
            onClick={() => {
              onPresetSearchChange('');
              onPresetFilterChange('all');
            }}
            className="inline-flex items-center px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent)] cursor-pointer"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {visiblePresets.map((preset) => {
            const isActive = activeTheme.id === preset.id;
            const categoryLabel =
              preset.category === 'ascii'
                ? 'ASCII 100%'
                : preset.category === 'liquid-glass'
                ? 'Liquid Glass'
                : preset.category === 'terminal'
                ? 'Terminal'
                : preset.category === 'pastel-dark'
                ? 'Cozy Dark'
                : preset.isDark
                ? 'Deep Dark'
                : 'Light Cozy';

            return (
              <motion.div
                key={preset.id}
                whileHover={{ y: -2 }}
                transition={{ duration: 0.14 }}
                className={`group relative rounded-[var(--radius-base)] border transition-colors ${
                  isActive
                    ? 'border-[var(--accent)] bg-[var(--bg-elevated)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                }`}
              >
                <button
                  type="button"
                  onClick={(e) => onSelectPreset(preset, e)}
                  className="w-full text-left p-3 focus-visible:outline-none cursor-pointer"
                >
                  <div className="mb-2.5">
                    <ThemeMiniPreview theme={preset} />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                      {preset.name}
                    </span>
                    {isActive && (
                      <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                    )}
                  </div>

                  <p className="mt-1 text-[11.5px] text-[var(--text-muted)] line-clamp-2 m-0 leading-relaxed">
                    {preset.description}
                  </p>

                  <div className="mt-2 flex items-center justify-between gap-2 text-[10.5px] text-[var(--text-muted)] font-mono">
                    <span className="truncate">
                      {categoryLabel} · {preset.fontUI.split(' ')[0]}
                    </span>
                    <span className="shrink-0">
                      {preset.isDark ? 'Dark' : 'Light'}
                    </span>
                  </div>
                </button>

                <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                  {preset.isCustom && (
                    <button
                      type="button"
                      onClick={() => onEditPreset(preset)}
                      title="Edit preset"
                      aria-label={`Edit ${preset.name}`}
                      className="p-1 rounded-[var(--radius-sm)] bg-[var(--bg-surface)]/90 border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDuplicatePreset(preset)}
                    title="Duplicate as new preset"
                    aria-label={`Duplicate ${preset.name}`}
                    className="p-1 rounded-[var(--radius-sm)] bg-[var(--bg-surface)]/90 border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  {preset.isCustom && (
                    <button
                      type="button"
                      onClick={() => onDeleteCustomTheme(preset.id)}
                      title="Delete custom theme"
                      aria-label={`Delete ${preset.name}`}
                      className="p-1 rounded-[var(--radius-sm)] bg-[var(--bg-surface)]/90 border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--status-err)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Subtle Footer Hint */}
      <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-[11.5px] text-[var(--text-muted)]">
        <span>
          Active transition:{' '}
          <span className="font-mono text-[var(--text-secondary)]">
            {appearance.themeTransition}
          </span>
        </span>
        <span className="font-mono tabular-nums">
          {visiblePresets.length} / {allPresets.length} shown
        </span>
      </div>
    </motion.div>
  );
};
