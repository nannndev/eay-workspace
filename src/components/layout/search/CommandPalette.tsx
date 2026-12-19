import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, CornerDownLeft, Search } from 'lucide-react';
import { loadRecentIds, saveRecentId, scoreMatch } from '../../../lib/workspace/search/commandSearch';
import {
  buildCommandCatalog,
  CommandCategory,
  CommandItem,
  CommandPaletteProps,
  CommandScope,
  SCOPES,
} from './buildCommandItems';
import { NAME_PRIVACY_CLASS } from '../../../lib/ui/privacy';

export type { CommandScope } from './buildCommandItems';

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  navSection,
  sidebarOpen,
  showCanvas,
  activeProjectId,
  projects,
  sessions,
  activeSession,
  gatewaySessions,
  agents,
  teams,
  subagentTree,
  activeTheme,
  customThemes,
  appearance,
  onSelectProject,
  onCreateProject,
  onSelectSession,
  onOpenGatewaySession,
  onNewSession,
  onNavigate,
  onToggleSidebar,
  onToggleCanvas,
  onOpenThemeStudio,
  onOpenGlobalSearch,
  onOpenShortcutsModal,
  onOpenWelcome,
  onSelectTheme,
  onUpdateAppearance,
  onUpdateActiveSession,
  onRefreshGateway,
}) => {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<CommandScope>('all');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [recentIds, setRecentIds] = useState<string[]>(() => loadRecentIds());

  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const ignoreMouseUntilMoveRef = useRef(false);

  // Reset search state on open and focus input
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setScope('all');
      setSelectedIndex(0);
      setRecentIds(loadRecentIds());
      requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    }
  }, [isOpen]);

  // Parse optional prefix shortcuts (# projects, / sessions, @ agents, > settings)
  const { effectiveScope, effectiveQuery } = useMemo(() => {
    const trimmed = query.trimStart();
    if (scope === 'all') {
      if (trimmed.startsWith('#')) {
        return {
          effectiveScope: 'projects' as CommandScope,
          effectiveQuery: trimmed.slice(1).trim(),
        };
      }
      if (trimmed.startsWith('/')) {
        return {
          effectiveScope: 'sessions' as CommandScope,
          effectiveQuery: trimmed.slice(1).trim(),
        };
      }
      if (trimmed.startsWith('@')) {
        return {
          effectiveScope: 'agents' as CommandScope,
          effectiveQuery: trimmed.slice(1).trim(),
        };
      }
      if (trimmed.startsWith('>')) {
        return {
          effectiveScope: 'settings' as CommandScope,
          effectiveQuery: trimmed.slice(1).trim(),
        };
      }
    }
    return { effectiveScope: scope, effectiveQuery: trimmed };
  }, [query, scope]);

  // Build complete command catalog from live app state
  const allCommands = useMemo<CommandItem[]>(
    () =>
      buildCommandCatalog({
        navSection,
        sidebarOpen,
        showCanvas,
        activeProjectId,
        projects,
        sessions,
        activeSession,
        gatewaySessions,
        agents,
        teams,
        subagentTree,
        activeTheme,
        customThemes,
        appearance,
        onSelectProject,
        onCreateProject,
        onSelectSession,
        onOpenGatewaySession,
        onNewSession,
        onNavigate,
        onToggleSidebar,
        onToggleCanvas,
        onOpenThemeStudio,
        onOpenGlobalSearch,
        onOpenShortcutsModal,
        onOpenWelcome,
        onSelectTheme,
        onUpdateAppearance,
        onUpdateActiveSession,
        onRefreshGateway,
      }),
    [
      activeProjectId,
      projects,
      sessions,
      navSection,
      activeSession,
      gatewaySessions,
      agents,
      teams,
      subagentTree,
      appearance,
      sidebarOpen,
      showCanvas,
      customThemes,
      activeTheme,
      onSelectProject,
      onCreateProject,
      onSelectSession,
      onOpenGatewaySession,
      onNewSession,
      onNavigate,
      onToggleSidebar,
      onToggleCanvas,
      onOpenThemeStudio,
      onOpenGlobalSearch,
      onOpenShortcutsModal,
      onOpenWelcome,
      onSelectTheme,
      onUpdateAppearance,
      onUpdateActiveSession,
      onRefreshGateway,
    ]
  );

  // Filter, score, and group commands
  const { grouped, flatList } = useMemo(() => {
    const scoped =
      effectiveScope === 'all'
        ? allCommands
        : allCommands.filter((item) => item.scope === effectiveScope);

    if (!effectiveQuery) {
      const groups: Array<{ label: CommandCategory; items: CommandItem[] }> = [];

      // Surface Recent items first when viewing All with empty query
      if (effectiveScope === 'all' && recentIds.length > 0) {
        const recents = recentIds
          .map((id) => scoped.find((c) => c.id === id))
          .filter((x): x is CommandItem => Boolean(x));
        if (recents.length > 0) {
          groups.push({ label: 'Recent', items: recents });
        }
      }

      const categoryOrder: CommandCategory[] = [
        'Projects',
        'Sessions',
        'Agents & Teams',
        'Quick Settings',
        'Navigation & Actions',
        'Themes',
      ];

      const recentSet = new Set(effectiveScope === 'all' ? recentIds : []);
      categoryOrder.forEach((cat) => {
        const catItems = scoped.filter((c) => c.category === cat && !recentSet.has(c.id));
        if (catItems.length > 0) {
          // Keep default browse crisp without drowning the list in 20+ items per group
          const limit = effectiveScope === 'all' ? (cat === 'Themes' ? 4 : 6) : 30;
          groups.push({ label: cat, items: catItems.slice(0, limit) });
        }
      });

      const flat = groups.flatMap((g) => g.items);
      return { grouped: groups, flatList: flat };
    }

    const scored = scoped
      .map((item) => ({ item, score: scoreMatch(item, effectiveQuery) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score);

    const byCategory = new Map<CommandCategory, CommandItem[]>();
    scored.forEach(({ item }) => {
      const existing = byCategory.get(item.category) || [];
      existing.push(item);
      byCategory.set(item.category, existing);
    });

    const groups = Array.from(byCategory.entries()).map(([label, items]) => ({
      label,
      items,
    }));
    const flat = groups.flatMap((g) => g.items);
    return { grouped: groups, flatList: flat };
  }, [allCommands, effectiveScope, effectiveQuery, recentIds]);

  // Clamp selected index whenever result length changes
  useEffect(() => {
    setSelectedIndex((prev) => {
      if (flatList.length === 0) return 0;
      return Math.min(prev, flatList.length - 1);
    });
  }, [flatList.length]);

  // Keep active item visible during keyboard navigation
  useEffect(() => {
    if (!isOpen) return;
    const node = itemRefs.current.get(selectedIndex);
    if (node) {
      node.scrollIntoView?.({ block: 'nearest' });
    }
  }, [selectedIndex, isOpen]);

  const executeItem = (item: CommandItem, el?: HTMLElement | null) => {
    const rect = el?.getBoundingClientRect();
    const origin = rect
      ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
      : { x: window.innerWidth / 2, y: window.innerHeight * 0.25 };
    setRecentIds(saveRecentId(item.id));
    onClose();
    item.onSelect(origin);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      ignoreMouseUntilMoveRef.current = true;
      setSelectedIndex((prev) => (flatList.length === 0 ? 0 : (prev + 1) % flatList.length));
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      ignoreMouseUntilMoveRef.current = true;
      setSelectedIndex((prev) =>
        flatList.length === 0 ? 0 : (prev - 1 + flatList.length) % flatList.length
      );
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      const idx = SCOPES.findIndex((s) => s.id === scope);
      const next = e.shiftKey
        ? SCOPES[(idx - 1 + SCOPES.length) % SCOPES.length]
        : SCOPES[(idx + 1) % SCOPES.length];
      setScope(next.id);
      setSelectedIndex(0);
      return;
    }

    if (e.key === 'Backspace' && query === '' && scope !== 'all') {
      e.preventDefault();
      setScope('all');
      setSelectedIndex(0);
      return;
    }

    if (e.key === 'Enter' && flatList[selectedIndex]) {
      e.preventDefault();
      const el = itemRefs.current.get(selectedIndex);
      executeItem(flatList[selectedIndex], el);
    }
  };

  const modalTransition =
    appearance.motionPreset === 'reduced'
      ? { duration: 0.01 }
      : appearance.motionPreset === 'snappy'
      ? { type: 'spring' as const, stiffness: 520, damping: 38, mass: 0.75 }
      : { type: 'spring' as const, stiffness: 400, damping: 32, mass: 0.85 };

  let runningIndex = 0;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="command-palette-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: appearance.motionPreset === 'reduced' ? 0.01 : 0.14 }}
          onClick={onClose}
          onMouseMove={() => {
            ignoreMouseUntilMoveRef.current = false;
          }}
          className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-black/60 backdrop-blur-[3px]"
        >
          <motion.div
            key="command-palette-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Global Command Palette"
            initial={{ opacity: 0, scale: 0.97, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={modalTransition}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleKeyDown}
            className="w-full max-w-[640px] rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Search Input Header */}
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
              {appearance.interfaceMode === 'terminal' ? (
                <span className="font-mono text-sm font-semibold text-[var(--accent)] shrink-0 select-none">
                  $
                </span>
              ) : (
                <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
              )}
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedIndex(0);
                }}
                placeholder="Search projects, agent sessions, settings, or themes... (# / @ >)"
                className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setSelectedIndex(0);
                    inputRef.current?.focus();
                  }}
                  className="text-[11px] font-mono text-[var(--text-muted)] hover:text-[var(--text-primary)] px-1.5 py-0.5 rounded-[var(--radius-sm)] hover:bg-[var(--bg-hover)] transition-colors"
                >
                  Clear
                </button>
              )}
              <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono text-[var(--text-muted)] border border-[var(--border-subtle)] rounded-[var(--radius-sm)] bg-[var(--bg-surface)]">
                ESC
              </kbd>
            </div>

            {/* Scope Filter Bar */}
            <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div className="flex items-center gap-1 overflow-x-auto">
                {SCOPES.map((s) => {
                  const active = effectiveScope === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setScope(s.id);
                        setSelectedIndex(0);
                        inputRef.current?.focus();
                      }}
                      className={`relative px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] transition-colors whitespace-nowrap ${
                        active
                          ? 'text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="cmd-scope-active"
                          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                          className="absolute inset-0 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-strong)]"
                        />
                      )}
                      <span className="relative z-10 inline-flex items-center gap-1">
                        {s.prefix && (
                          <span className="font-mono text-[10px] opacity-60">{s.prefix}</span>
                        )}
                        <span>{s.label}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums shrink-0 pr-1">
                {flatList.length} result{flatList.length === 1 ? '' : 's'}
              </span>
            </div>

            {/* Results List */}
            <div className="max-h-[54vh] overflow-y-auto p-2 space-y-3">
              {grouped.length === 0 ? (
                <div className="py-12 px-4 text-center space-y-1.5">
                  <div className="text-sm font-medium text-[var(--text-secondary)]">
                    No matching commands
                  </div>
                  <div className="text-xs text-[var(--text-muted)]">
                    Try searching for a project name, agent, session title, theme, or toggle.
                  </div>
                </div>
              ) : (
                grouped.map((group) => (
                  <div key={group.label} className="space-y-0.5">
                    <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      {group.label}
                    </div>
                    {group.items.map((item) => {
                      const itemIndex = runningIndex++;
                      const isSelected = itemIndex === selectedIndex;
                      return (
                        <button
                          key={`${group.label}-${item.id}`}
                          ref={(el) => {
                            if (el) {
                              itemRefs.current.set(itemIndex, el);
                            } else {
                              itemRefs.current.delete(itemIndex);
                            }
                          }}
                          type="button"
                          onMouseEnter={() => {
                            if (!ignoreMouseUntilMoveRef.current) {
                              setSelectedIndex(itemIndex);
                            }
                          }}
                          onClick={(e) => executeItem(item, e.currentTarget)}
                          className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-[var(--radius-sm)] text-left transition-colors ${
                            isSelected
                              ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`shrink-0 ${
                                isSelected ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                              }`}
                            >
                              {item.icon}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-[var(--text-primary)] truncate flex items-center gap-2">
                                <span className={`truncate ${item.sensitive ? NAME_PRIVACY_CLASS : ''}`}>{item.title}</span>
                                {item.isActive && (
                                  <Check className="w-3 h-3 text-[var(--accent)] shrink-0" />
                                )}
                              </div>
                              {item.subtitle && (
                                <div className={`text-[11px] text-[var(--text-muted)] truncate mt-0.5 ${item.sensitive ? NAME_PRIVACY_CLASS : ''}`}>
                                  {item.subtitle}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {item.swatches && (
                              <span className="inline-flex items-center gap-1" aria-hidden="true">
                                {item.swatches.map((hex, i) => (
                                  <span
                                    key={i}
                                    className="w-2.5 h-2.5 rounded-full border border-[var(--border-strong)]"
                                    style={{ backgroundColor: hex }}
                                  />
                                ))}
                              </span>
                            )}
                            {item.rightText && (
                              <span
                                className={`text-[11px] font-mono tabular-nums ${
                                  item.isActive
                                    ? 'text-[var(--accent)]'
                                    : 'text-[var(--text-muted)]'
                                }`}
                              >
                                {item.rightText}
                              </span>
                            )}
                            {item.shortcut && (
                              <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono text-[var(--text-muted)] border border-[var(--border-subtle)] rounded-[var(--radius-sm)] bg-[var(--bg-canvas)]">
                                {item.shortcut}
                              </kbd>
                            )}
                            {isSelected && (
                              <CornerDownLeft className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>

            {/* Footer Keyboard Hints */}
            <div className="px-4 py-2 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-center justify-between gap-4 text-[11px] text-[var(--text-muted)]">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="inline-flex items-center gap-1">
                  <kbd className="px-1 py-0.5 font-mono text-[10px] border border-[var(--border-subtle)] rounded-[var(--radius-sm)] bg-[var(--bg-surface)]">
                    ↑↓
                  </kbd>
                  <span>Navigate</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <kbd className="px-1 py-0.5 font-mono text-[10px] border border-[var(--border-subtle)] rounded-[var(--radius-sm)] bg-[var(--bg-surface)]">
                    ↵
                  </kbd>
                  <span>Run</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <kbd className="px-1 py-0.5 font-mono text-[10px] border border-[var(--border-subtle)] rounded-[var(--radius-sm)] bg-[var(--bg-surface)]">
                    Tab
                  </kbd>
                  <span>Scope</span>
                </span>
              </div>
              <span className="font-mono text-[10px] hidden sm:inline">
                # projects · / sessions · @ agents · &gt; settings
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
