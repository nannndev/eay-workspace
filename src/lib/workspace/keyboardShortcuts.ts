/**
 * Single source of truth for keyboard shortcuts across Eay Workspace.
 * App.tsx dispatches directly from APP_SHORTCUTS via matchAppShortcut(),
 * and KeyboardShortcutsModal renders dynamically from this registry so
 * displayed hotkeys can never drift out of sync with runtime bindings.
 */

export type ShortcutCategory =
  | 'Global'
  | 'Workspace & Chat'
  | 'Files & Editor'
  | 'Terminal & Navigation';

export type AppShortcutActionId =
  | 'global-search'
  | 'command-palette'
  | 'quick-open-file'
  | 'toggle-sidebar'
  | 'toggle-canvas'
  | 'theme-studio'
  | 'terminal-mode'
  | 'shortcuts-help'
  | 'assistant'
  | 'nav-1'
  | 'nav-2'
  | 'nav-3'
  | 'nav-4'
  | 'nav-5'
  | 'nav-6';

export interface ShortcutDefinition {
  id: string;
  category: ShortcutCategory;
  label: string;
  description: string;
  /** Primary key matched in KeyboardEvent.key (lowercased) */
  key: string;
  /** 'mod' maps to Cmd on macOS and Ctrl on Windows/Linux; 'ctrl' always requires Ctrl */
  mod?: 'mod' | 'ctrl';
  shift?: boolean;
  /** Optional alternate chord that also triggers this binding (e.g. '?' outside inputs) */
  altKey?: string;
  /** Optional explicit keycap tokens for non-standard display (e.g. ['#', '/', '@', '>']) */
  displayKeys?: string[];
  /** Present for global shortcuts dispatched directly by App.tsx */
  appAction?: AppShortcutActionId;
  /** Optional context badge shown beside the description */
  scope?: string;
  /** Additional search terms for filtering inside the modal */
  keywords?: string[];
}

/**
 * Global hotkeys actively bound by App.tsx's window keydown listener.
 * Updating a binding here updates both App.tsx behavior and the Shortcuts modal.
 */
export const APP_SHORTCUTS: readonly ShortcutDefinition[] = [
  {
    id: 'global:workspace-search',
    category: 'Global',
    label: 'Global Workspace Search',
    description: 'Find and navigate to any file, project, or session across the workspace',
    key: 'p',
    mod: 'mod',
    shift: true,
    appAction: 'global-search',
    keywords: ['global', 'search', 'find', 'file', 'project', 'session', 'jump', 'navigate'],
  },
  {
    id: 'global:command-palette',
    category: 'Global',
    label: 'Command Palette',
    description: 'Search projects, sessions, agents, themes, and quick actions',
    key: 'k',
    mod: 'mod',
    appAction: 'command-palette',
    keywords: ['search', 'jump', 'quick', 'palette', 'find'],
  },
  {
    id: 'global:quick-open-file',
    category: 'Files & Editor',
    label: 'Quick Open File',
    description: 'Jump directly to any open or project file (VS Code style)',
    key: 'p',
    mod: 'mod',
    appAction: 'quick-open-file',
    keywords: ['file', 'open', 'fuzzy', 'jump', 'editor'],
  },
  {
    id: 'global:nav-1',
    category: 'Terminal & Navigation',
    label: 'Go to Workspace',
    description: 'Switch directly to the Workspace chat & editor view',
    key: '1',
    mod: 'mod',
    appAction: 'nav-1',
    keywords: ['workspace', 'chat', 'nav'],
  },
  {
    id: 'global:nav-2',
    category: 'Terminal & Navigation',
    label: 'Go to Agents & Teams',
    description: 'Switch directly to Agents & Teams',
    key: '2',
    mod: 'mod',
    appAction: 'nav-2',
    keywords: ['agents', 'teams', 'nav'],
  },
  {
    id: 'global:nav-3',
    category: 'Terminal & Navigation',
    label: 'Go to Agent Tree',
    description: 'Switch directly to Agent Tree & live activity',
    key: '3',
    mod: 'mod',
    appAction: 'nav-3',
    keywords: ['tree', 'activity', 'nav'],
  },
  {
    id: 'global:nav-4',
    category: 'Terminal & Navigation',
    label: 'Go to Skills',
    description: 'Switch directly to Skills & Marketplace',
    key: '4',
    mod: 'mod',
    appAction: 'nav-4',
    keywords: ['skills', 'marketplace', 'nav'],
  },
  {
    id: 'global:nav-5',
    category: 'Terminal & Navigation',
    label: 'Go to MCP',
    description: 'Switch directly to MCP Servers & Marketplace',
    key: '5',
    mod: 'mod',
    appAction: 'nav-5',
    keywords: ['mcp', 'servers', 'nav'],
  },
  {
    id: 'global:nav-6',
    category: 'Terminal & Navigation',
    label: 'Go to Gateway & Routing',
    description: 'Switch directly to Gateway, Providers & Usage',
    key: '6',
    mod: 'mod',
    appAction: 'nav-6',
    keywords: ['gateway', 'providers', 'usage', 'nav'],
  },
  {
    id: 'global:toggle-sidebar',
    category: 'Global',
    label: 'Toggle Sidebar',
    description: 'Show or collapse the project & session navigation sidebar',
    key: 'b',
    mod: 'mod',
    appAction: 'toggle-sidebar',
    keywords: ['panel', 'nav', 'left', 'collapse', 'expand'],
  },
  {
    id: 'global:toggle-canvas',
    category: 'Global',
    label: 'Toggle Split Canvas',
    description: 'Open or hide the live HTML, code, and diff canvas panel',
    key: '.',
    mod: 'mod',
    appAction: 'toggle-canvas',
    keywords: ['preview', 'artifact', 'split', 'right', 'panel'],
  },
  {
    id: 'global:theme-studio',
    category: 'Global',
    label: 'Theme & Appearance Studio',
    description: 'Customize color palettes, fonts, surface patterns, and transitions',
    key: 'k',
    mod: 'mod',
    shift: true,
    appAction: 'theme-studio',
    keywords: ['appearance', 'colors', 'dark', 'light', 'ascii', 'studio'],
  },
  {
    id: 'global:terminal-mode',
    category: 'Global',
    label: 'Toggle Terminal UI Mode',
    description: 'Switch between standard workspace chrome and monospace TUI mode',
    key: 't',
    mod: 'mod',
    shift: true,
    appAction: 'terminal-mode',
    keywords: ['tui', 'monospace', 'crt', 'interface', 'ascii'],
  },
  {
    id: 'global:shortcuts-help',
    category: 'Global',
    label: 'Keyboard Shortcuts',
    description: 'Open or close this interactive keyboard shortcuts reference',
    key: '/',
    mod: 'mod',
    altKey: '?',
    appAction: 'shortcuts-help',
    keywords: ['help', 'hotkeys', 'keybindings', 'cheatsheet', 'reference'],
  },
  {
    id: 'global:assistant',
    category: 'Global',
    label: 'Workspace Assistant',
    description: 'Open or close the assistant panel',
    key: 'j',
    mod: 'mod',
    appAction: 'assistant',
    keywords: ['assistant', 'ai', 'ask', 'help', 'voice', 'agent'],
  },
];

/**
 * Contextual hotkeys bound inside specific workspace views, editors, and drawers.
 */
export const CONTEXTUAL_SHORTCUTS: readonly ShortcutDefinition[] = [
  {
    id: 'chat:send-message',
    category: 'Workspace & Chat',
    label: 'Send Prompt',
    description: 'Submit the current message in the chat composer',
    key: 'Enter',
    displayKeys: ['Enter'],
    scope: 'Composer',
    keywords: ['submit', 'chat', 'prompt'],
  },
  {
    id: 'chat:newline',
    category: 'Workspace & Chat',
    label: 'Insert Newline',
    description: 'Add a line break in the prompt composer without sending',
    key: 'Enter',
    shift: true,
    scope: 'Composer',
    keywords: ['line', 'break', 'multiline', 'shift', 'enter', 'return'],
  },
  {
    id: 'chat:edit-resend',
    category: 'Workspace & Chat',
    label: 'Save & Resend Edited Message',
    description: 'Commit an inline message edit and re-run from that turn',
    key: 'Enter',
    mod: 'mod',
    scope: 'Message edit',
    keywords: ['edit', 'resend', 'retry', 'message'],
  },
  {
    id: 'chat:composer-powerups',
    category: 'Workspace & Chat',
    label: 'File Mentions & Slash Prompts',
    description: 'Type @ for fuzzy file/git-diff mentions or / for prompt templates',
    key: '@',
    displayKeys: ['@', 'or', '/'],
    scope: 'Composer',
    keywords: ['mention', 'file', 'slash', 'template', 'prompt'],
  },
  {
    id: 'files:find-in-files',
    category: 'Files & Editor',
    label: 'Find in Project Files',
    description: 'Open global project-wide search in the Files Explorer',
    key: 'f',
    mod: 'mod',
    shift: true,
    scope: 'Files Explorer',
    keywords: ['grep', 'search', 'project', 'explorer'],
  },
  {
    id: 'files:find-in-file',
    category: 'Files & Editor',
    label: 'Find in Active File',
    description: 'Search text within the currently open code file',
    key: 'f',
    mod: 'mod',
    scope: 'Code Editor',
    keywords: ['search', 'code', 'editor'],
  },
  {
    id: 'files:save-file',
    category: 'Files & Editor',
    label: 'Save Active File',
    description: 'Write edits in the file editor back to the project workspace',
    key: 's',
    mod: 'mod',
    scope: 'Code Editor',
    keywords: ['write', 'save', 'editor'],
  },
  {
    id: 'terminal:toggle',
    category: 'Terminal & Navigation',
    label: 'Toggle Integrated Terminal',
    description: 'Show or hide the project-scoped bottom terminal drawer',
    key: '`',
    mod: 'ctrl',
    scope: 'Workspace',
    keywords: ['shell', 'console', 'drawer', 'command'],
  },
  {
    id: 'terminal:clear',
    category: 'Terminal & Navigation',
    label: 'Clear Terminal Output',
    description: 'Clear the active integrated terminal tab buffer',
    key: 'l',
    mod: 'ctrl',
    scope: 'Terminal',
    keywords: ['clear', 'reset', 'console'],
  },
  {
    id: 'nav:palette-scopes',
    category: 'Terminal & Navigation',
    label: 'Scope Command Palette',
    description: 'Prefix with # projects, / sessions, @ agents, or > settings',
    key: '#',
    displayKeys: ['#', '/', '@', '>'],
    scope: 'Command Palette',
    keywords: ['filter', 'prefix', 'projects', 'sessions', 'agents'],
  },
  {
    id: 'nav:dismiss',
    category: 'Terminal & Navigation',
    label: 'Close Modal or Popover',
    description: 'Dismiss the active dialog, context menu, or dropdown',
    key: 'Escape',
    displayKeys: ['Esc'],
    scope: 'Anywhere',
    keywords: ['cancel', 'close', 'escape', 'dismiss'],
  },
];

export const SHORTCUT_CATEGORIES: readonly ShortcutCategory[] = [
  'Global',
  'Workspace & Chat',
  'Files & Editor',
  'Terminal & Navigation',
];

export type UserOS = 'mac' | 'windows' | 'linux';

/** Detect the user's operating system from modern userAgentData, platform, or userAgent. */
export function detectUserOS(): UserOS {
  if (typeof navigator === 'undefined') return 'linux';
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const raw = (nav.userAgentData?.platform || navigator.platform || navigator.userAgent || '').toLowerCase();
  if (/mac|iphone|ipad|ipod/.test(raw)) return 'mac';
  if (/win/.test(raw)) return 'windows';
  return 'linux';
}

export function getUserOSLabel(os: UserOS): string {
  if (os === 'mac') return 'macOS';
  if (os === 'windows') return 'Windows';
  return 'Linux';
}

/** Detect macOS/iOS platforms so keycaps render ⌘ instead of Ctrl automatically. */
export function isMacPlatform(): boolean {
  return detectUserOS() === 'mac';
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof HTMLElement === 'undefined') return false;
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
}

/**
 * Matches a browser KeyboardEvent against the registered global App shortcuts.
 * Used directly by App.tsx so runtime bindings and displayed hotkeys share one source of truth.
 */
export function matchAppShortcut(
  e: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'target'>,
  shortcuts: readonly ShortcutDefinition[] = APP_SHORTCUTS
): ShortcutDefinition | null {
  if (e.altKey) return null;
  const pressed = e.key.toLowerCase();
  const hasMod = Boolean(e.metaKey || e.ctrlKey);

  // First check modifier-based bindings (e.g. Cmd/Ctrl + K, Cmd/Ctrl + Shift + K)
  if (hasMod) {
    for (const sc of shortcuts) {
      if (!sc.appAction) continue;
      if (sc.mod === 'ctrl' && !e.ctrlKey) continue;
      if (sc.mod === 'mod' && !hasMod) continue;
      if (!sc.mod) continue;
      if (Boolean(sc.shift) !== Boolean(e.shiftKey)) continue;
      if (sc.key.toLowerCase() === pressed) return sc;
    }
    return null;
  }

  // Non-modifier alternate keys (like '?' for shortcuts help) only fire outside editable fields
  if (!isEditableTarget(e.target)) {
    for (const sc of shortcuts) {
      if (!sc.appAction || !sc.altKey) continue;
      if (e.key === sc.altKey) return sc;
    }
  }

  return null;
}

const KEY_LABELS: Record<string, string> = {
  ' ': 'Space',
  enter: 'Enter',
  escape: 'Esc',
  arrowup: '↑',
  arrowdown: '↓',
  arrowleft: '←',
  arrowright: '→',
  '`': '`',
  '.': '.',
  '/': '/',
};

function formatSingleKey(key: string): string {
  const lower = key.toLowerCase();
  if (KEY_LABELS[lower]) return KEY_LABELS[lower];
  return key.length === 1 ? key.toUpperCase() : key;
}

/** Format a ShortcutDefinition into ordered keycap tokens for display. */
export function formatShortcutKeys(shortcut: ShortcutDefinition, isMac: boolean): string[] {
  if (shortcut.displayKeys) return shortcut.displayKeys;
  const keys: string[] = [];
  if (shortcut.mod === 'mod') {
    keys.push(isMac ? '⌘' : 'Ctrl');
  } else if (shortcut.mod === 'ctrl') {
    keys.push(isMac ? '⌃' : 'Ctrl');
  }
  if (shortcut.shift) {
    keys.push(isMac ? '⇧' : 'Shift');
  }
  keys.push(formatSingleKey(shortcut.key));
  return keys;
}

/** Format a ShortcutDefinition into a compact inline hint string (e.g. "⌘K" or "Ctrl+K"). */
export function formatShortcutInline(shortcut: ShortcutDefinition, isMac: boolean): string {
  const parts = formatShortcutKeys(shortcut, isMac);
  return isMac ? parts.join('') : parts.join('+');
}

/** Combine global App shortcuts with contextual shortcuts for the modal. */
export function buildShortcutCatalog(
  appShortcuts: readonly ShortcutDefinition[] = APP_SHORTCUTS,
  contextualShortcuts: readonly ShortcutDefinition[] = CONTEXTUAL_SHORTCUTS
): ShortcutDefinition[] {
  return [...appShortcuts, ...contextualShortcuts];
}

/** Filter shortcuts by search query and optional category. */
export function filterShortcuts(
  shortcuts: readonly ShortcutDefinition[],
  query: string,
  category: ShortcutCategory | 'All' = 'All',
  isMac = false
): ShortcutDefinition[] {
  const q = query.trim().toLowerCase();
  return shortcuts.filter((sc) => {
    if (category !== 'All' && sc.category !== category) return false;
    if (!q) return true;
    const modAliases =
      sc.mod === 'mod'
        ? ['cmd', 'command', 'meta', 'ctrl', 'control']
        : sc.mod === 'ctrl'
          ? ['ctrl', 'control']
          : [];
    const keyText = [
      ...formatShortcutKeys(sc, isMac),
      ...formatShortcutKeys(sc, !isMac),
      formatShortcutInline(sc, true),
      formatShortcutInline(sc, false),
      ...modAliases,
      sc.key,
      sc.altKey || '',
    ]
      .join(' ')
      .toLowerCase();
    const haystack = [
      sc.label,
      sc.description,
      sc.category,
      sc.scope || '',
      ...(sc.keywords || []),
      keyText,
    ]
      .join(' ')
      .toLowerCase();
    return q.split(/\s+/).every((token) => haystack.includes(token));
  });
}
