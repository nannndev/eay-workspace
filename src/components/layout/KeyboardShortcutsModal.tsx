import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowBigUp,
  ChevronUp,
  Command,
  CornerDownLeft,
  Keyboard,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { MotionPreset } from '../../types/theme';
import {
  APP_SHORTCUTS,
  AppShortcutActionId,
  CONTEXTUAL_SHORTCUTS,
  SHORTCUT_CATEGORIES,
  ShortcutCategory,
  ShortcutDefinition,
  UserOS,
  buildShortcutCatalog,
  detectUserOS,
  filterShortcuts,
  formatShortcutKeys,
  getUserOSLabel,
} from '../../lib/workspace/keyboardShortcuts';

export interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Dynamic list of global hotkeys currently active in App.tsx */
  appShortcuts?: readonly ShortcutDefinition[];
  /** Optional contextual hotkeys from workspace views/editors */
  contextualShortcuts?: readonly ShortcutDefinition[];
  /** Optional callback to run an App-level shortcut directly from the modal */
  onRunAction?: (actionId: AppShortcutActionId) => void;
  motionPreset?: MotionPreset;
}

const ALL_TABS: readonly (ShortcutCategory | 'All')[] = ['All', ...SHORTCUT_CATEGORIES];

const KBD_BASE_CLASS =
  'inline-flex items-center justify-center gap-0.5 min-w-[22px] h-5 px-1.5 text-[11px] font-mono font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-primary)] shadow-[0_1px_0_var(--border-subtle)]';

function KeycapToken({ token, isMac }: { token: string; isMac: boolean }) {
  if (token === '⌘') {
    return (
      <kbd
        title="Command (⌘)"
        data-key-token="cmd"
        className={`${KBD_BASE_CLASS} text-[var(--text-primary)]`}
      >
        <Command
          className="w-3 h-3 shrink-0"
          style={{ color: 'var(--icon-command)' }}
          aria-hidden="true"
        />
        <span className="sr-only">⌘</span>
      </kbd>
    );
  }

  if (token === '⌃') {
    return (
      <kbd title="Control (⌃)" data-key-token="ctrl" className={KBD_BASE_CLASS}>
        <ChevronUp className="w-3 h-3 shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
        <span className="sr-only">⌃</span>
      </kbd>
    );
  }

  if (token === 'Ctrl') {
    return (
      <kbd title="Control (Ctrl)" data-key-token="ctrl" className={KBD_BASE_CLASS}>
        <ChevronUp className="w-2.5 h-2.5 shrink-0 opacity-70" aria-hidden="true" />
        <span>Ctrl</span>
      </kbd>
    );
  }

  if (token === '⇧') {
    return (
      <kbd title="Shift (⇧)" data-key-token="shift" className={KBD_BASE_CLASS}>
        <ArrowBigUp className="w-3 h-3 shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
        <span className="sr-only">⇧</span>
      </kbd>
    );
  }

  if (token === 'Shift') {
    return (
      <kbd title="Shift" data-key-token="shift" className={KBD_BASE_CLASS}>
        <ArrowBigUp className="w-2.5 h-2.5 shrink-0 opacity-70" aria-hidden="true" />
        <span>Shift</span>
      </kbd>
    );
  }

  if (token === 'Enter') {
    return (
      <kbd title={isMac ? 'Return' : 'Enter'} data-key-token="enter" className={KBD_BASE_CLASS}>
        <CornerDownLeft className="w-2.5 h-2.5 shrink-0 opacity-75" aria-hidden="true" />
        {isMac ? <span className="sr-only">Enter</span> : <span>Enter</span>}
      </kbd>
    );
  }

  return <kbd className={KBD_BASE_CLASS}>{token}</kbd>;
}

function KeycapCombo({
  shortcut,
  isMac,
}: {
  shortcut: ShortcutDefinition;
  isMac: boolean;
}) {
  const keys = formatShortcutKeys(shortcut, isMac);
  // Show '+' between chord keys on Windows/Linux (but not for display-only symbol lists or 'or' alternatives)
  const isChord = !shortcut.displayKeys && keys.length > 1;

  return (
    <div className="inline-flex items-center gap-1 shrink-0">
      {keys.map((token, idx) =>
        token === 'or' ? (
          <span
            key={`${token}-${idx}`}
            className="text-[10px] text-[var(--text-muted)] px-0.5 font-sans"
          >
            or
          </span>
        ) : (
          <React.Fragment key={`${token}-${idx}`}>
            {!isMac && isChord && idx > 0 && (
              <span
                aria-hidden="true"
                className="text-[10px] font-mono text-[var(--text-muted)] select-none"
              >
                +
              </span>
            )}
            <KeycapToken token={token} isMac={isMac} />
          </React.Fragment>
        )
      )}
      {shortcut.altKey && (
        <>
          <span className="text-[10px] text-[var(--text-muted)] px-0.5">or</span>
          <KeycapToken token={shortcut.altKey} isMac={isMac} />
        </>
      )}
    </div>
  );
}

/**
 * Interactive Keyboard Shortcuts reference modal that renders dynamically from
 * the active App.tsx shortcut bindings plus contextual editor/workspace hotkeys.
 */
export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({
  isOpen,
  onClose,
  appShortcuts = APP_SHORTCUTS,
  contextualShortcuts = CONTEXTUAL_SHORTCUTS,
  onRunAction,
  motionPreset = 'fluid',
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ShortcutCategory | 'All'>('All');
  const [detectedOS, setDetectedOS] = useState<UserOS>(() => detectUserOS());
  const [macStyle, setMacStyle] = useState<boolean>(() => detectUserOS() === 'mac');
  const hasManualOverrideRef = useRef(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const os = detectUserOS();
    setDetectedOS(os);
    if (!hasManualOverrideRef.current) {
      setMacStyle(os === 'mac');
    }
    setQuery('');
    setCategory('All');
    const raf = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isOpen]);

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

  const allShortcuts = useMemo(
    () => buildShortcutCatalog(appShortcuts, contextualShortcuts),
    [appShortcuts, contextualShortcuts]
  );

  const filtered = useMemo(
    () => filterShortcuts(allShortcuts, query, category, macStyle),
    [allShortcuts, query, category, macStyle]
  );

  const grouped = useMemo(() => {
    const map = new Map<ShortcutCategory, ShortcutDefinition[]>();
    for (const cat of SHORTCUT_CATEGORIES) {
      const items = filtered.filter((s) => s.category === cat);
      if (items.length > 0) map.set(cat, items);
    }
    return map;
  }, [filtered]);

  const transition =
    motionPreset === 'reduced'
      ? { duration: 0.01 }
      : motionPreset === 'snappy'
      ? { duration: 0.12, ease: [0.16, 1, 0.3, 1] as const }
      : { duration: 0.18, ease: [0.16, 1, 0.3, 1] as const };

  const detectedOSLabel = getUserOSLabel(detectedOS);
  const nonMacToggleLabel = detectedOS === 'linux' ? 'Ctrl · Linux' : 'Ctrl · Win';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="keyboard-shortcuts-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={transition}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-start justify-center pt-[8vh] px-4 bg-black/60 backdrop-blur-[3px]"
        >
          <motion.div
            key="keyboard-shortcuts-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="keyboard-shortcuts-title"
            data-detected-os={detectedOS}
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={transition}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[80vh] flex flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl"
          >
            {/* Header */}
            <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-[var(--radius-sm)] bg-[var(--accent-soft)] border border-[var(--accent)]/30 flex items-center justify-center shrink-0">
                  <Keyboard className="w-4 h-4 text-[var(--accent)]" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="keyboard-shortcuts-title"
                    className="text-sm font-semibold text-[var(--text-primary)] truncate"
                  >
                    Keyboard Shortcuts
                  </h2>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">
                    Live hotkeys bound in Eay Workspace · {allShortcuts.length} shortcuts · Detected:{' '}
                    <span className="text-[var(--text-secondary)] font-medium">
                      {detectedOSLabel}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div
                  role="group"
                  aria-label="Modifier key style"
                  className="inline-flex items-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-[11px] font-mono"
                >
                  <button
                    type="button"
                    onClick={() => {
                      hasManualOverrideRef.current = true;
                      setMacStyle(true);
                    }}
                    aria-pressed={macStyle}
                    title="Show macOS Command (⌘) keycaps"
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                      macStyle
                        ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] font-semibold'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Command
                      className="w-3 h-3 shrink-0"
                      style={{ color: macStyle ? 'var(--icon-command)' : undefined }}
                      aria-hidden="true"
                    />
                    <span>macOS</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      hasManualOverrideRef.current = true;
                      setMacStyle(false);
                    }}
                    aria-pressed={!macStyle}
                    title="Show Windows / Linux Ctrl keycaps"
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                      !macStyle
                        ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] font-semibold'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <ChevronUp className="w-3 h-3 shrink-0 opacity-75" aria-hidden="true" />
                    <span>{nonMacToggleLabel}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close keyboard shortcuts"
                  className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Search & Category Filter Bar */}
            <div className="px-5 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 space-y-2.5 shrink-0">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] focus-within:border-[var(--accent)]/60 transition-colors">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={`Filter shortcuts by action, feature, or key (e.g. canvas, sidebar, ${
                    macStyle ? '⌘K' : 'Ctrl+K'
                  })...`}
                  aria-label="Filter keyboard shortcuts"
                  className="w-full bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear filter"
                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {ALL_TABS.map((tab) => {
                  const active = category === tab;
                  const count =
                    tab === 'All'
                      ? allShortcuts.length
                      : allShortcuts.filter((s) => s.category === tab).length;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setCategory(tab)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <span>{tab}</span>
                      <span className="font-mono text-[10px] text-[var(--text-muted)]">{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Shortcut Groups List */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 min-h-0">
              {grouped.size === 0 ? (
                <div className="py-10 text-center space-y-1.5">
                  <p className="text-xs font-medium text-[var(--text-secondary)]">
                    No shortcuts match &ldquo;{query}&rdquo;
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Try searching for &ldquo;canvas&rdquo;, &ldquo;sidebar&rdquo;, &ldquo;terminal&rdquo;, or &ldquo;save&rdquo;.
                  </p>
                </div>
              ) : (
                Array.from(grouped.entries()).map(([groupName, items]) => (
                  <section key={groupName} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                        {groupName}
                      </h3>
                      {groupName === 'Global' && onRunAction && (
                        <span className="inline-flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
                          <Sparkles className="w-3 h-3 text-[var(--accent)]" />
                          <span>Click any global shortcut to trigger it</span>
                        </span>
                      )}
                    </div>

                    <div className="divide-y divide-[var(--border-subtle)]/70 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/45 overflow-hidden">
                      {items.map((sc) => {
                        const runnable =
                          Boolean(sc.appAction) &&
                          sc.appAction !== 'shortcuts-help' &&
                          Boolean(onRunAction);

                        const rowBody = (
                          <>
                            <div className="min-w-0 flex-1 pr-3">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                                  {sc.label}
                                </span>
                                {sc.scope && (
                                  <span className="px-1.5 py-0.25 text-[10px] font-mono rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] shrink-0">
                                    {sc.scope}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                                {sc.description}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <KeycapCombo shortcut={sc} isMac={macStyle} />
                              {runnable && (
                                <CornerDownLeft
                                  className="w-3.5 h-3.5 text-[var(--text-muted)] opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                                  aria-hidden="true"
                                />
                              )}
                            </div>
                          </>
                        );

                        if (runnable && sc.appAction) {
                          const actionId = sc.appAction;
                          return (
                            <button
                              key={sc.id}
                              type="button"
                              onClick={() => {
                                onClose();
                                onRunAction?.(actionId);
                              }}
                              className="group w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                            >
                              {rowBody}
                            </button>
                          );
                        }

                        return (
                          <div
                            key={sc.id}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                          >
                            {rowBody}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-center justify-between gap-4 text-[11px] text-[var(--text-muted)] shrink-0">
              <span className="inline-flex items-center gap-1 flex-wrap">
                <span>Press</span>
                <kbd className="inline-flex items-center gap-0.5 px-1.5 py-0.5 font-mono text-[10px] border border-[var(--border-subtle)] rounded-[var(--radius-sm)] bg-[var(--bg-surface)] text-[var(--text-primary)]">
                  {macStyle ? (
                    <>
                      <Command
                        className="w-2.5 h-2.5 shrink-0"
                        style={{ color: 'var(--icon-command)' }}
                        aria-hidden="true"
                      />
                      <span className="sr-only">⌘</span>
                      <span>/</span>
                    </>
                  ) : (
                    <span>Ctrl+/</span>
                  )}
                </kbd>
                <span>or</span>
                <kbd className="px-1.5 py-0.5 font-mono text-[10px] border border-[var(--border-subtle)] rounded-[var(--radius-sm)] bg-[var(--bg-surface)] text-[var(--text-primary)]">
                  ?
                </kbd>
                <span>anytime to toggle this cheatsheet</span>
              </span>
              <span className="inline-flex items-center gap-1 shrink-0">
                <kbd className="px-1.5 py-0.5 font-mono text-[10px] border border-[var(--border-subtle)] rounded-[var(--radius-sm)] bg-[var(--bg-surface)] text-[var(--text-primary)]">
                  Esc
                </kbd>
                <span>Close</span>
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
