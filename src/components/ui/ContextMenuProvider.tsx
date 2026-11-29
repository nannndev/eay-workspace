import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckSquare,
  Clipboard,
  Copy,
  Scissors,
} from 'lucide-react';

export interface ContextMenuActionItem {
  type?: 'item';
  id: string;
  label: string;
  icon?: React.ReactNode;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void | Promise<void>;
}

export interface ContextMenuSeparatorItem {
  type: 'separator';
  id: string;
}

export type ContextMenuEntry = ContextMenuActionItem | ContextMenuSeparatorItem;

export interface ContextMenuPayload {
  title?: string;
  subtitle?: string;
  headerIcon?: React.ReactNode;
  items: ContextMenuEntry[];
}

interface ActiveContextMenu extends ContextMenuPayload {
  id: number;
  anchorX: number;
  anchorY: number;
}

interface ContextMenuContextValue {
  openContextMenu: (
    ev: React.MouseEvent | MouseEvent,
    payload: ContextMenuPayload
  ) => void;
  closeContextMenu: () => void;
  isOpen: boolean;
}

const ContextMenuContext = createContext<ContextMenuContextValue | null>(null);

const HANDLED_EVENT_FLAG = '__eayCustomContextMenuHandled';

export function markContextMenuHandled(ev: React.MouseEvent | MouseEvent) {
  const nativeEv = ('nativeEvent' in ev ? ev.nativeEvent : ev) as MouseEvent & {
    [HANDLED_EVENT_FLAG]?: boolean;
  };
  nativeEv[HANDLED_EVENT_FLAG] = true;
}

function isEventHandled(ev: MouseEvent): boolean {
  return Boolean(
    (ev as MouseEvent & { [HANDLED_EVENT_FLAG]?: boolean })[HANDLED_EVENT_FLAG]
  );
}

function cleanSeparators(items: ContextMenuEntry[]): ContextMenuEntry[] {
  const result: ContextMenuEntry[] = [];
  for (const item of items) {
    if (item.type === 'separator') {
      if (result.length === 0 || result[result.length - 1].type === 'separator') {
        continue;
      }
      result.push(item);
    } else {
      result.push(item);
    }
  }
  while (result.length > 0 && result[result.length - 1].type === 'separator') {
    result.pop();
  }
  return result;
}

function buildEditableAndSelectionItems(target: EventTarget | null): ContextMenuEntry[] {
  const items: ContextMenuEntry[] = [];
  const el = target instanceof HTMLElement ? target : null;
  const editable =
    el &&
    (el instanceof HTMLInputElement ||
      el instanceof HTMLTextAreaElement ||
      el.isContentEditable)
      ? el
      : null;

  const selectionText = window.getSelection()?.toString() || '';

  if (editable instanceof HTMLInputElement || editable instanceof HTMLTextAreaElement) {
    const start = editable.selectionStart ?? 0;
    const end = editable.selectionEnd ?? 0;
    const hasSel = end > start;
    const selectedSlice = hasSel ? editable.value.slice(start, end) : '';

    if (hasSel && !editable.readOnly && !editable.disabled) {
      items.push({
        id: 'edit-cut',
        label: 'Cut',
        shortcut: 'Ctrl+X',
        icon: <Scissors className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
        onSelect: () => {
          void navigator.clipboard?.writeText(selectedSlice).catch(() => {});
          const next = editable.value.slice(0, start) + editable.value.slice(end);
          const proto =
            editable instanceof HTMLTextAreaElement
              ? HTMLTextAreaElement.prototype
              : HTMLInputElement.prototype;
          const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
          setter?.call(editable, next);
          editable.dispatchEvent(new Event('input', { bubbles: true }));
          editable.focus();
          editable.setSelectionRange(start, start);
        },
      });
    }

    if (hasSel) {
      items.push({
        id: 'edit-copy',
        label: 'Copy',
        shortcut: 'Ctrl+C',
        icon: <Copy className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
        onSelect: () => {
          void navigator.clipboard?.writeText(selectedSlice).catch(() => {});
        },
      });
    }

    if (!editable.readOnly && !editable.disabled) {
      items.push({
        id: 'edit-paste',
        label: 'Paste',
        shortcut: 'Ctrl+V',
        icon: <Clipboard className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
        onSelect: async () => {
          try {
            const pasted = await navigator.clipboard?.readText();
            if (!pasted) return;
            const next =
              editable.value.slice(0, start) + pasted + editable.value.slice(end);
            const proto =
              editable instanceof HTMLTextAreaElement
                ? HTMLTextAreaElement.prototype
                : HTMLInputElement.prototype;
            const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
            setter?.call(editable, next);
            editable.dispatchEvent(new Event('input', { bubbles: true }));
            editable.focus();
            const pos = start + pasted.length;
            editable.setSelectionRange(pos, pos);
          } catch {
            // Clipboard read permission may be unavailable in restricted contexts
          }
        },
      });
    }

    if (editable.value.length > 0) {
      items.push({
        id: 'edit-select-all',
        label: 'Select All',
        shortcut: 'Ctrl+A',
        icon: <CheckSquare className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
        onSelect: () => {
          editable.focus();
          editable.select();
        },
      });
    }
  } else if (selectionText.trim().length > 0) {
    items.push({
      id: 'selection-copy',
      label: 'Copy Selected Text',
      shortcut: 'Ctrl+C',
      icon: <Copy className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
      onSelect: () => {
        void navigator.clipboard?.writeText(selectionText).catch(() => {});
      },
    });
  }

  return items;
}

interface ContextMenuProviderProps {
  children: React.ReactNode;
  getDefaultPayload?: (target: EventTarget | null) => ContextMenuPayload;
}

export const ContextMenuProvider: React.FC<ContextMenuProviderProps> = ({
  children,
  getDefaultPayload,
}) => {
  const [menu, setMenu] = useState<ActiveContextMenu | null>(null);
  const [coords, setCoords] = useState<{
    left: number;
    top: number;
    originX: 'left' | 'right';
    originY: 'top' | 'bottom';
  }>({ left: 0, top: 0, originX: 'left', originY: 'top' });
  const [focusedIndex, setFocusedIndex] = useState<number>(-1);
  const menuRef = useRef<HTMLDivElement>(null);
  const anchorNodeRef = useRef<Node | null>(null);
  const seqRef = useRef(0);
  const defaultPayloadRef = useRef(getDefaultPayload);
  defaultPayloadRef.current = getDefaultPayload;

  const closeContextMenu = useCallback(() => {
    anchorNodeRef.current = null;
    setMenu(null);
    setFocusedIndex(-1);
  }, []);

  const openContextMenu = useCallback(
    (ev: React.MouseEvent | MouseEvent, payload: ContextMenuPayload) => {
      ev.preventDefault();
      ev.stopPropagation();
      markContextMenuHandled(ev);
      anchorNodeRef.current = ev.target instanceof Node ? ev.target : null;

      const cleaned = cleanSeparators(payload.items);
      if (cleaned.length === 0) {
        setMenu(null);
        return;
      }

      const id = ++seqRef.current;
      const anchorX = ev.clientX;
      const anchorY = ev.clientY;
      const estWidth = 236;
      const estHeight = Math.min(420, cleaned.length * 30 + (payload.title ? 44 : 16));
      const flipX = anchorX + estWidth + 12 > window.innerWidth;
      const flipY = anchorY + estHeight + 12 > window.innerHeight;

      setCoords({
        left: Math.max(8, Math.min(anchorX, window.innerWidth - estWidth - 8)),
        top: Math.max(8, Math.min(anchorY, window.innerHeight - estHeight - 8)),
        originX: flipX ? 'right' : 'left',
        originY: flipY ? 'bottom' : 'top',
      });
      setFocusedIndex(-1);
      setMenu({
        ...payload,
        items: cleaned,
        id,
        anchorX,
        anchorY,
      });
    },
    []
  );

  // Globally block native browser context menu & provide contextual fallback anywhere in the app
  useEffect(() => {
    const onGlobalContextMenu = (ev: MouseEvent) => {
      ev.preventDefault();
      if (isEventHandled(ev)) return;

      const editItems = buildEditableAndSelectionItems(ev.target);
      const fallback = defaultPayloadRef.current?.(ev.target);
      const combinedItems: ContextMenuEntry[] = [
        ...editItems,
        ...(editItems.length > 0 && fallback && fallback.items.length > 0
          ? [{ type: 'separator' as const, id: 'sep-edit-fallback' }]
          : []),
        ...(fallback?.items || []),
      ];

      if (combinedItems.length === 0) {
        setMenu(null);
        return;
      }

      openContextMenu(ev, {
        title: fallback?.title || 'Workspace',
        subtitle: fallback?.subtitle,
        headerIcon: fallback?.headerIcon,
        items: combinedItems,
      });
    };

    window.addEventListener('contextmenu', onGlobalContextMenu);
    return () => window.removeEventListener('contextmenu', onGlobalContextMenu);
  }, [openContextMenu]);

  // Refine menu position after DOM measurement so it never clips off viewport edges
  useLayoutEffect(() => {
    if (!menu || !menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    const pad = 10;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = menu.anchorX;
    let originX: 'left' | 'right' = 'left';
    if (left + rect.width + pad > vw) {
      left = Math.max(pad, menu.anchorX - rect.width);
      originX = 'right';
    }
    if (left + rect.width + pad > vw) {
      left = Math.max(pad, vw - rect.width - pad);
    }

    let top = menu.anchorY;
    let originY: 'top' | 'bottom' = 'top';
    if (top + rect.height + pad > vh) {
      top = Math.max(pad, menu.anchorY - rect.height);
      originY = 'bottom';
    }
    if (top + rect.height + pad > vh) {
      top = Math.max(pad, vh - rect.height - pad);
    }

    setCoords({ left, top, originX, originY });
  }, [menu]);

  const actionableIndices = useMemo(() => {
    if (!menu) return [];
    const list: number[] = [];
    menu.items.forEach((item, idx) => {
      if (item.type !== 'separator' && !item.disabled) {
        list.push(idx);
      }
    });
    return list;
  }, [menu]);

  // Outside click, Escape, keyboard navigation, resize & scroll dismissal
  useEffect(() => {
    if (!menu) return;

    const handleMouseDown = (ev: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(ev.target as Node)) {
        closeContextMenu();
      }
    };

    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        closeContextMenu();
        return;
      }
      if (actionableIndices.length === 0) return;
      if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        setFocusedIndex((prev) => {
          const curPos = actionableIndices.indexOf(prev);
          return actionableIndices[(curPos + 1) % actionableIndices.length];
        });
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        setFocusedIndex((prev) => {
          const curPos = actionableIndices.indexOf(prev);
          return actionableIndices[
            curPos <= 0 ? actionableIndices.length - 1 : curPos - 1
          ];
        });
      } else if (ev.key === 'Enter' && focusedIndex >= 0) {
        const target = menu.items[focusedIndex];
        if (target && target.type !== 'separator' && !target.disabled) {
          ev.preventDefault();
          closeContextMenu();
          void target.onSelect();
        }
      }
    };

    const handleScroll = (ev: Event) => {
      const scrollTarget = ev.target;
      if (menuRef.current && scrollTarget instanceof Node && menuRef.current.contains(scrollTarget)) {
        return;
      }
      // Only dismiss if the document itself or an ancestor scroll container of the right-clicked target scrolled.
      // Unrelated auto-scrolling regions (e.g. footer quota ticker or streaming chat in another pane) must not kill open menus.
      const isDocScroll =
        scrollTarget === document ||
        scrollTarget === document.documentElement ||
        scrollTarget === document.body;
      const isAnchorAncestorScroll =
        scrollTarget instanceof Node &&
        anchorNodeRef.current !== null &&
        scrollTarget.contains(anchorNodeRef.current);
      if (isDocScroll || isAnchorAncestorScroll) {
        closeContextMenu();
      }
    };

    const handleResize = () => closeContextMenu();

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleScroll, true);

    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [menu, actionableIndices, focusedIndex, closeContextMenu]);

  const contextValue = useMemo<ContextMenuContextValue>(
    () => ({
      openContextMenu,
      closeContextMenu,
      isOpen: Boolean(menu),
    }),
    [openContextMenu, closeContextMenu, menu]
  );

  const portalTarget = typeof document !== 'undefined' ? document.body : null;

  return (
    <ContextMenuContext.Provider value={contextValue}>
      {children}
      {portalTarget &&
        createPortal(
          <AnimatePresence>
            {menu && (
              <motion.div
                key={menu.id}
                ref={menuRef}
                role="menu"
                aria-label={
                  menu.subtitle
                    ? `Actions for ${menu.subtitle}`
                    : menu.title
                    ? `Actions for ${menu.title}`
                    : 'Context menu'
                }
                initial={{
                  opacity: 0,
                  scale: 0.94,
                  y: coords.originY === 'top' ? -4 : 4,
                }}
                animate={{
                  opacity: 1,
                  scale: 1,
                  y: 0,
                }}
                exit={{
                  opacity: 0,
                  scale: 0.96,
                  y: coords.originY === 'top' ? -3 : 3,
                }}
                transition={{
                  duration: 0.15,
                  ease: [0.16, 1, 0.3, 1],
                }}
                style={{
                  left: coords.left,
                  top: coords.top,
                  transformOrigin: `${coords.originY} ${coords.originX}`,
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                className="custom-context-menu fixed z-[100] min-w-[216px] max-w-[272px] max-h-[80vh] flex flex-col rounded-[var(--radius-base)] bg-[var(--bg-surface)]/95 backdrop-blur-md border border-[var(--border-strong)] text-[12px] text-[var(--text-primary)] overflow-hidden select-none"
              >
                {(menu.title || menu.subtitle) && (
                  <div className="shrink-0 px-3 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/55 flex items-center gap-2 min-w-0">
                    {menu.headerIcon && <span className="shrink-0">{menu.headerIcon}</span>}
                    <div className="min-w-0 flex-1">
                      {menu.title && (
                        <div className="text-[11px] font-semibold text-[var(--text-primary)] truncate leading-tight">
                          {menu.title}
                        </div>
                      )}
                      {menu.subtitle && (
                        <div
                          className="text-[10px] font-mono text-[var(--text-muted)] truncate leading-tight mt-0.5"
                          title={menu.subtitle}
                        >
                          {menu.subtitle}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="py-1 px-1 overflow-y-auto">
                  {menu.items.map((item, idx) => {
                    if (item.type === 'separator') {
                      return (
                        <div
                          key={item.id}
                          role="separator"
                          className="my-1 mx-1.5 border-t border-[var(--border-subtle)]"
                        />
                      );
                    }

                    const isFocused = focusedIndex === idx;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        disabled={item.disabled}
                        onMouseEnter={() => setFocusedIndex(idx)}
                        onClick={() => {
                          if (item.disabled) return;
                          closeContextMenu();
                          void item.onSelect();
                        }}
                        className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-[var(--radius-sm)] text-left transition-colors duration-100 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                          item.danger
                            ? isFocused
                              ? 'bg-red-500/15 text-red-500 dark:text-red-400'
                              : 'text-red-600 dark:text-red-400 hover:bg-red-500/12'
                            : isFocused
                            ? 'bg-[var(--bg-hover)] text-[var(--text-primary)]'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0 flex-1">
                          {item.icon && <span className="shrink-0">{item.icon}</span>}
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.shortcut && (
                          <kbd className="shrink-0 text-[9.5px] font-mono text-[var(--text-muted)] px-1 py-0.5 rounded bg-[var(--bg-canvas)]/80 border border-[var(--border-subtle)]">
                            {item.shortcut}
                          </kbd>
                        )}
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          portalTarget
        )}
    </ContextMenuContext.Provider>
  );
};

export function useContextMenu(): ContextMenuContextValue {
  const ctx = useContext(ContextMenuContext);
  if (ctx) return ctx;
  // Safe no-op fallback for isolated unit tests rendered without ContextMenuProvider
  return {
    openContextMenu: (ev) => {
      ev.preventDefault();
    },
    closeContextMenu: () => {},
    isOpen: false,
  };
}
