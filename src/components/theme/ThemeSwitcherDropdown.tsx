import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Search,
  Shuffle,
  SlidersHorizontal,
  Terminal,
  X,
} from 'lucide-react';
import {
  AppearancePreferences,
  BUILTIN_THEMES,
  ThemeTransitionPattern,
  WorkspaceTheme,
} from '../../types/theme';
import { TRANSITION_PATTERN_LABELS } from '../../lib/theme/themeTransition';
import { ThemeMiniPreview } from './ThemeMiniPreview';

type DropdownFilter = 'all' | 'glass' | 'dark' | 'cozy' | 'light' | 'ascii';

const QUICK_TRANSITIONS: ThemeTransitionPattern[] = [
  'random',
  'cross-fade',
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
  onToggleAsciiMode?: (origin?: { x: number; y: number }) => void;
  onSelectTransitionPattern: (pattern: ThemeTransitionPattern) => void;
  onOpenAppearanceStudio: () => void;
}

export const ThemeSwitcherDropdown: React.FC<ThemeSwitcherDropdownProps> = ({
  activeTheme,
  customThemes,
  appearance,
  onSelectTheme,
  onToggleTerminalMode,
  onToggleAsciiMode,
  onSelectTransitionPattern,
  onOpenAppearanceStudio,
}) => {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<DropdownFilter>('all');
  const [query, setQuery] = useState('');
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

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  const liquidGlassThemes = useMemo(
    () => BUILTIN_THEMES.filter((t) => t.category === 'liquid-glass'),
    []
  );
  const studioThemes = useMemo(
    () => BUILTIN_THEMES.filter((t) => t.category === 'studio'),
    []
  );
  const cozyDarkThemes = useMemo(
    () => BUILTIN_THEMES.filter((t) => t.category === 'pastel-dark'),
    []
  );
  const lightThemes = useMemo(
    () => BUILTIN_THEMES.filter((t) => t.category === 'light'),
    []
  );
  const terminalThemes = useMemo(
    () => BUILTIN_THEMES.filter((t) => t.category === 'terminal'),
    []
  );
  const asciiThemes = useMemo(
    () => BUILTIN_THEMES.filter((t) => t.category === 'ascii'),
    []
  );

  const normalizedQuery = query.trim().toLowerCase();

  const matchesQuery = (theme: WorkspaceTheme) => {
    if (!normalizedQuery) return true;
    return (
      theme.name.toLowerCase().includes(normalizedQuery) ||
      theme.description.toLowerCase().includes(normalizedQuery) ||
      theme.fontUI.toLowerCase().includes(normalizedQuery)
    );
  };

  const groups = useMemo(() => {
    const rawGroups: Array<{ label: string; items: WorkspaceTheme[] }> = [];

    if (filter === 'ascii') {
      rawGroups.push({ label: 'Fully ASCII Mode', items: asciiThemes });
    }
    if (filter === 'all' || filter === 'glass') {
      rawGroups.push({ label: 'Liquid Glass', items: liquidGlassThemes });
    }
    if (filter === 'dark') {
      rawGroups.push({
        label: 'Liquid Glass · Dark',
        items: liquidGlassThemes.filter((t) => t.isDark),
      });
    }
    if (filter === 'light' || filter === 'cozy') {
      rawGroups.push({
        label: 'Liquid Glass · Light',
        items: liquidGlassThemes.filter((t) => !t.isDark),
      });
    }
    if (filter === 'all' || filter === 'dark') {
      rawGroups.push({ label: 'Deep Dark & Mono', items: studioThemes });
    }
    if (filter === 'all' || filter === 'dark' || filter === 'cozy') {
      rawGroups.push({ label: 'Cozy Dark', items: cozyDarkThemes });
    }
    if (filter === 'all' || filter === 'light' || filter === 'cozy') {
      rawGroups.push({ label: 'Light Cozy', items: lightThemes });
    }
    if (filter === 'all' || filter === 'dark') {
      rawGroups.push({ label: 'Terminal', items: terminalThemes });
    }
    if (filter === 'all') {
      rawGroups.push({ label: 'Fully ASCII Mode', items: asciiThemes });
    }
    if (filter === 'dark') {
      rawGroups.push({
        label: 'ASCII · Dark',
        items: asciiThemes.filter((t) => t.isDark),
      });
    }
    if (filter === 'light') {
      rawGroups.push({
        label: 'ASCII · Light',
        items: asciiThemes.filter((t) => !t.isDark),
      });
    }
    if (filter === 'all' && customThemes.length > 0) {
      rawGroups.push({ label: 'Custom Themes', items: customThemes });
    }

    return rawGroups
      .map((g) => ({ ...g, items: g.items.filter(matchesQuery) }))
      .filter((g) => g.items.length > 0);
  }, [
    filter,
    normalizedQuery,
    liquidGlassThemes,
    studioThemes,
    cozyDarkThemes,
    lightThemes,
    terminalThemes,
    asciiThemes,
    customThemes,
  ]);

  const handlePickTheme = (
    theme: WorkspaceTheme,
    e: React.MouseEvent<HTMLButtonElement>
  ) => {
    const origin = { x: e.clientX, y: e.clientY };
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
            style={{ willChange: 'transform, opacity' }}
            className="absolute right-0 mt-1.5 w-[356px] max-w-[calc(100vw-24px)] rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-popover,var(--bg-surface))] shadow-2xl z-[80] overflow-hidden origin-top-right"
          >
            {/* Active Theme Header */}
            <div className="px-3 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-[var(--text-muted)]">
                  Active Theme
                </div>
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    {activeTheme.name}
                  </span>
                  <span className="text-[10.5px] font-mono text-[var(--text-muted)] shrink-0">
                    · {activeTheme.isDark ? 'Dark' : 'Light'}
                    {activeTheme.glass ? ' · Glass' : ''}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenAppearanceStudio();
                }}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors shrink-0 cursor-pointer"
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>Studio</span>
              </button>
            </div>

            {/* Search + Category Filter Strip */}
            <div className="p-2 border-b border-[var(--border-subtle)] space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter themes..."
                  aria-label="Filter themes"
                  className="w-full pl-8 pr-7 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear theme search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'glass', label: 'Glass' },
                    { id: 'dark', label: 'Dark' },
                    { id: 'cozy', label: 'Cozy' },
                    { id: 'light', label: 'Light' },
                    { id: 'ascii', label: 'ASCII' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`flex-1 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] transition-colors whitespace-nowrap cursor-pointer ${
                      filter === tab.id
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 2-Column Visual Palette Grid */}
            <div className="max-h-[340px] overflow-y-auto p-2.5 space-y-3">
              {groups.length === 0 ? (
                <div className="py-8 text-center space-y-2">
                  <div className="text-xs text-[var(--text-muted)]">
                    No themes match &quot;{query}&quot;
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setFilter('all');
                    }}
                    className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    Reset filter
                  </button>
                </div>
              ) : (
                groups.map((group) => (
                  <div key={group.label} className="space-y-1.5">
                    <div className="flex items-center justify-between px-0.5">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        {group.label}
                      </span>
                      <span className="text-[10px] font-mono tabular-nums text-[var(--text-muted)]">
                        {group.items.length}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      {group.items.map((theme) => {
                        const isActive = activeTheme.id === theme.id;
                        return (
                          <button
                            key={theme.id}
                            type="button"
                            onClick={(e) => handlePickTheme(theme, e)}
                            className={`group text-left p-1.5 rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                              isActive
                                ? 'border-[var(--accent)] bg-[var(--bg-elevated)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]'
                            }`}
                          >
                            <ThemeMiniPreview theme={theme} compact />
                            <div className="mt-1.5 px-0.5 flex items-center justify-between gap-1">
                              <span
                                className={`text-[11.5px] font-medium truncate ${
                                  isActive
                                    ? 'text-[var(--text-primary)]'
                                    : 'text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]'
                                }`}
                              >
                                {theme.name}
                              </span>
                              {isActive && (
                                <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Compact Quick Actions + Studio Footer */}
            <div className="p-2 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 space-y-1.5">
              <div className={`grid ${onToggleAsciiMode ? 'grid-cols-3' : 'grid-cols-2'} gap-1.5`}>
                <button
                  type="button"
                  onClick={handleCycleTransition}
                  title="Cycle theme transition motion pattern"
                  className="flex flex-col items-start gap-0.5 px-2 py-1.5 text-left rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] transition-colors cursor-pointer min-w-0"
                >
                  <span className="inline-flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
                    <Shuffle className="w-3 h-3 shrink-0" style={{ color: 'var(--icon-canvas)' }} />
                    <span className="truncate">Motion</span>
                  </span>
                  <span className="text-[10.5px] font-mono tabular-nums text-[var(--accent)] truncate w-full">
                    {TRANSITION_PATTERN_LABELS[appearance.themeTransition]}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    const origin = { x: e.clientX, y: e.clientY };
                    setOpen(false);
                    onToggleTerminalMode(origin);
                  }}
                  className={`flex flex-col items-start gap-0.5 px-2 py-1.5 text-left rounded-[var(--radius-sm)] border transition-colors cursor-pointer min-w-0 ${
                    appearance.interfaceMode === 'terminal'
                      ? 'border-[var(--accent)] bg-[var(--bg-elevated)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
                    <Terminal className="w-3 h-3 shrink-0" style={{ color: 'var(--icon-terminal)' }} />
                    <span className="truncate">Terminal</span>
                  </span>
                  <span
                    className={`text-[10.5px] font-mono ${
                      appearance.interfaceMode === 'terminal'
                        ? 'text-[var(--accent)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {appearance.interfaceMode === 'terminal' ? 'On' : 'Off'}
                  </span>
                </button>

                {onToggleAsciiMode && (
                  <button
                    type="button"
                    onClick={(e) => {
                      const origin = { x: e.clientX, y: e.clientY };
                      setOpen(false);
                      onToggleAsciiMode(origin);
                    }}
                    className={`flex flex-col items-start gap-0.5 px-2 py-1.5 text-left rounded-[var(--radius-sm)] border transition-colors cursor-pointer min-w-0 ${
                      appearance.interfaceMode === 'ascii'
                        ? 'border-[var(--accent)] bg-[var(--bg-elevated)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono text-[var(--text-muted)]">
                      <span className="text-[var(--accent)]">[#]</span>
                      <span className="truncate">ASCII</span>
                    </span>
                    <span
                      className={`text-[10.5px] font-mono ${
                        appearance.interfaceMode === 'ascii'
                          ? 'text-[var(--accent)]'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {appearance.interfaceMode === 'ascii' ? '100%' : 'Off'}
                    </span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenAppearanceStudio();
                }}
                className="w-full flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" style={{ color: 'var(--icon-palette)' }} />
                <span>Open Appearance & Theme Studio</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
