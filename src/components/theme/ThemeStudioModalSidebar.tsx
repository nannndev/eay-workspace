import React from 'react';
import { Bell, Palette, X } from 'lucide-react';
import { AppearancePreferences, WorkspaceTheme } from '../../types/theme';
import { emitToast } from '../ui/ToastProvider';
import { ThemeMiniPreview } from './ThemeMiniPreview';

export type StudioTab = 'presets' | 'appearance' | 'terminal' | 'customize';

interface ThemeStudioModalSidebarProps {
  tab: StudioTab;
  setTab: React.Dispatch<React.SetStateAction<StudioTab>>;
  setDraft: React.Dispatch<React.SetStateAction<WorkspaceTheme>>;
  setCustomName: React.Dispatch<React.SetStateAction<string>>;
  activeTheme: WorkspaceTheme;
  previewTheme: WorkspaceTheme;
  appearance: AppearancePreferences;
  navItems: Array<{
    id: StudioTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }>;
  onClose: () => void;
}

export const ThemeStudioModalSidebar: React.FC<ThemeStudioModalSidebarProps> = ({
  tab,
  setTab,
  setDraft,
  setCustomName,
  activeTheme,
  previewTheme,
  appearance,
  navItems,
  onClose,
}) => {
  return (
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
  );
};
