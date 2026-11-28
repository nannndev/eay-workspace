import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Shuffle,
  SlidersHorizontal,
  Terminal,
} from 'lucide-react';
import {
  AppearancePreferences,
  BUILTIN_THEMES,
  ThemeTransitionPattern,
  WorkspaceTheme,
} from '../../types/theme';
import { TRANSITION_PATTERN_LABELS } from '../../lib/theme/themeTransition';

type DropdownFilter = 'all' | 'glass' | 'dark' | 'cozy' | 'light';

const QUICK_TRANSITIONS: ThemeTransitionPattern[] = [
  'random',
  'diamond-burst',
  'hex-portal',
  'star-burst',
  'stepped-cascade',
  'split-curtain',
  'diagonal-weave',
  'pixel-curtain',
  'iris-grid',
  'radial-ripple',
  'none',
];

interface ThemeSwitcherDropdownProps {
  activeTheme: WorkspaceTheme;
  customThemes: WorkspaceTheme[];
  appearance: AppearancePreferences;
  onSelectTheme: (
    theme: WorkspaceTheme,
    origin?: { x: number; y: number },
    skipPattern?: boolean,
    appearancePatch?: Partial<AppearancePreferences>
  ) => void;
  onToggleTerminalMode: (origin?: { x: number; y: number }) => void;
  onSelectTransitionPattern: (pattern: ThemeTransitionPattern) => void;
  onOpenAppearanceStudio: () => void;
}

export const ThemeSwitcherDropdown: React.FC<ThemeSwitcherDropdownProps> = ({
  activeTheme,
  customThemes,
  appearance,
  onSelectTheme,
  onToggleTerminalMode,
  onSelectTransitionPattern,
  onOpenAppearanceStudio,
}) => {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<DropdownFilter>('all');
  const containerRef = useRef<HTMLDivElement>(null);
  const skipExitAnimRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const liquidGlassThemes = BUILTIN_THEMES.filter((t) => t.category === 'liquid-glass');
  const studioThemes = BUILTIN_THEMES.filter((t) => t.category === 'studio');
  const cozyDarkThemes = BUILTIN_THEMES.filter((t) => t.category === 'pastel-dark');
  const lightThemes = BUILTIN_THEMES.filter((t) => t.category === 'light');
  const terminalThemes = BUILTIN_THEMES.filter((t) => t.category === 'terminal');

  const handlePickTheme = (
    theme: WorkspaceTheme,
    e: React.MouseEvent<HTMLButtonElement>
  ) => {
    const origin = { x: e.clientX, y: e.clientY };
    const appearancePatch: Partial<AppearancePreferences> | undefined =
      theme.category === 'terminal' && appearance.interfaceMode !== 'terminal'
        ? { interfaceMode: 'terminal' }
        : theme.category !== 'terminal' &&
          activeTheme.category === 'terminal' &&
          appearance.interfaceMode === 'terminal'
        ? { interfaceMode: 'standard' }
        : undefined;

    skipExitAnimRef.current = true;
    setOpen(false);
    // Let the dropdown unmount cleanly before capturing the View Transition snapshot
    requestAnimationFrame(() => {
      skipExitAnimRef.current = false;
      onSelectTheme(theme, origin, false, appearancePatch);
    });
  };

  const handleCycleTransition = () => {
    const idx = QUICK_TRANSITIONS.indexOf(appearance.themeTransition);
    const next = QUICK_TRANSITIONS[(idx + 1) % QUICK_TRANSITIONS.length];
    onSelectTransitionPattern(next);
  };

  const renderGroup = (label: string, items: WorkspaceTheme[]) => {
    if (items.length === 0) return null;
    return (
      <div className="py-1">
        <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          {label}
        </div>
        <div className="space-y-0.5">
          {items.map((theme) => {
            const isActive = activeTheme.id === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={(e) => handlePickTheme(theme, e)}
                className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-1.5 text-left rounded-[var(--radius-sm)] transition-colors ${
                  isActive
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-5 h-5 rounded-[var(--radius-sm)] border flex items-center justify-center shrink-0 overflow-hidden"
                    style={{
                      backgroundColor: theme.palette.bgCanvas,
                      backgroundImage: theme.palette.accentSecondary
                        ? `radial-gradient(circle at 20% 20%, ${theme.palette.accent}55, transparent 65%), radial-gradient(circle at 85% 85%, ${theme.palette.accentSecondary}55, transparent 65%)`
                        : undefined,
                      borderColor: theme.palette.borderStrong,
                    }}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{
                        background: theme.palette.accentSecondary
                          ? `linear-gradient(135deg, ${theme.palette.accent}, ${theme.palette.accentSecondary})`
                          : theme.palette.accent,
                      }}
                    />
                  </span>
                  <span className="text-xs font-medium truncate">{theme.name}</span>
                </span>
                <span className="flex items-center gap-1 shrink-0">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: theme.palette.accent }}
                  />
                  {theme.palette.accentSecondary && (
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: theme.palette.accentSecondary }}
                    />
                  )}
                  {theme.palette.accentTertiary ? (
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: theme.palette.accentTertiary }}
                    />
                  ) : (
                    <span
                      className="w-2 h-2 rounded-full border border-black/15"
                      style={{ backgroundColor: theme.palette.bgSurface }}
                    />
                  )}
                  {isActive && <Check className="w-3.5 h-3.5 text-[var(--accent)] ml-0.5" />}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const dropdownTransition =
    appearance.motionPreset === 'reduced'
      ? { duration: 0.01 }
      : { type: 'spring' as const, stiffness: 460, damping: 34, mass: 0.75 };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`Switch workspace theme (${activeTheme.name})`}
        title={`Theme: ${activeTheme.name}`}
        className={`inline-flex items-center justify-center p-1.5 rounded-[var(--radius-sm)] border transition-colors shrink-0 cursor-pointer ${
          open
            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
        }`}
      >
        <span
          className="w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0"
          style={{
            backgroundColor: activeTheme.palette.bgCanvas,
            borderColor: activeTheme.palette.borderStrong,
          }}
        >
          <span
            className="w-2 h-2 rounded-full"
            style={{
              background: activeTheme.palette.accentSecondary
                ? `linear-gradient(135deg, ${activeTheme.palette.accent}, ${activeTheme.palette.accentSecondary})`
                : activeTheme.palette.accent,
            }}
          />
        </span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            aria-label="Theme Switcher"
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              skipExitAnimRef.current
                ? { opacity: 0, transition: { duration: 0 } }
                : { opacity: 0, y: -5, scale: 0.97 }
            }
            transition={dropdownTransition}
            className="absolute right-0 mt-1.5 w-72 rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-popover,var(--bg-surface))] shadow-2xl z-[80] overflow-hidden origin-top-right"
          >
            {/* Compact Category Filter Strip */}
            <div className="p-1.5 border-b border-[var(--border-subtle)] bg-transparent flex items-center gap-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'glass', label: 'Glass' },
                  { id: 'dark', label: 'Dark' },
                  { id: 'cozy', label: 'Cozy' },
                  { id: 'light', label: 'Light' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`flex-1 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] transition-colors whitespace-nowrap ${
                    filter === tab.id
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="max-h-[360px] overflow-y-auto p-1.5 divide-y divide-[var(--border-subtle)]">
              {(filter === 'all' || filter === 'glass') &&
                renderGroup('Liquid Glass', liquidGlassThemes)}
              {filter === 'dark' &&
                renderGroup(
                  'Liquid Glass (Dark)',
                  liquidGlassThemes.filter((t) => t.isDark)
                )}
              {(filter === 'light' || filter === 'cozy') &&
                renderGroup(
                  'Liquid Glass (Light)',
                  liquidGlassThemes.filter((t) => !t.isDark)
                )}
              {(filter === 'all' || filter === 'dark') &&
                renderGroup('Deep Dark & Mono', studioThemes)}
              {(filter === 'all' || filter === 'dark' || filter === 'cozy') &&
                renderGroup('Cozy Dark', cozyDarkThemes)}
              {(filter === 'all' || filter === 'light' || filter === 'cozy') &&
                renderGroup('Light Cozy', lightThemes)}
              {(filter === 'all' || filter === 'dark') &&
                renderGroup('Terminal', terminalThemes)}
              {filter === 'all' &&
                customThemes.length > 0 &&
                renderGroup('Custom Themes', customThemes)}
            </div>

            <div className="p-1.5 border-t border-[var(--border-subtle)] bg-transparent space-y-0.5">
              <button
                type="button"
                onClick={handleCycleTransition}
                title="Cycle theme transition motion pattern"
                className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <Shuffle className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--icon-canvas)' }} />
                  <span className="truncate">Transition</span>
                </span>
                <span className="text-[11px] font-mono tabular-nums text-[var(--accent)] truncate max-w-[145px]">
                  {TRANSITION_PATTERN_LABELS[appearance.themeTransition]}
                  {appearance.themeTransition !== 'none' &&
                    ` · ${((appearance.transitionDurationMs ?? 1250) / 1000).toFixed(2)}s`}
                </span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  const origin = { x: e.clientX, y: e.clientY };
                  setOpen(false);
                  onToggleTerminalMode(origin);
                }}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <Terminal className="w-3.5 h-3.5" style={{ color: 'var(--icon-terminal)' }} />
                  <span>Terminal Mode</span>
                </span>
                <span
                  className={`text-[11px] font-mono ${
                    appearance.interfaceMode === 'terminal'
                      ? 'text-[var(--accent)]'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {appearance.interfaceMode === 'terminal' ? 'On' : 'Off'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenAppearanceStudio();
                }}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <SlidersHorizontal className="w-3.5 h-3.5" style={{ color: 'var(--icon-palette)' }} />
                  <span>Customize & Studio...</span>
                </span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
