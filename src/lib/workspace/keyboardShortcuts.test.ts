import { describe, expect, it } from 'vitest';
import {
  APP_SHORTCUTS,
  buildShortcutCatalog,
  filterShortcuts,
  formatShortcutInline,
  formatShortcutKeys,
  matchAppShortcut,
} from './keyboardShortcuts';

function makeEvent(overrides: Partial<KeyboardEvent> = {}) {
  return {
    key: '',
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    target: null,
    ...overrides,
  };
}

describe('keyboardShortcuts registry & matcher', () => {
  it('matches Cmd/Ctrl global shortcuts accurately including Shift disambiguation', () => {
    expect(matchAppShortcut(makeEvent({ key: 'k', ctrlKey: true }))?.appAction).toBe(
      'command-palette'
    );
    expect(matchAppShortcut(makeEvent({ key: 'K', metaKey: true, shiftKey: true }))?.appAction).toBe(
      'theme-studio'
    );
    expect(matchAppShortcut(makeEvent({ key: 'b', ctrlKey: true }))?.appAction).toBe(
      'toggle-sidebar'
    );
    expect(matchAppShortcut(makeEvent({ key: '.', metaKey: true }))?.appAction).toBe(
      'toggle-canvas'
    );
    expect(matchAppShortcut(makeEvent({ key: 't', ctrlKey: true, shiftKey: true }))?.appAction).toBe(
      'terminal-mode'
    );
    expect(matchAppShortcut(makeEvent({ key: '/', ctrlKey: true }))?.appAction).toBe(
      'shortcuts-help'
    );
  });

  it('matches ? for shortcuts help outside inputs, and ignores Alt-modified keys', () => {
    expect(matchAppShortcut(makeEvent({ key: '?' }))?.appAction).toBe('shortcuts-help');
    expect(matchAppShortcut(makeEvent({ key: 'k', ctrlKey: true, altKey: true }))).toBeNull();
    expect(matchAppShortcut(makeEvent({ key: 'b' }))).toBeNull();
  });

  it('formats keycaps dynamically for Mac vs Windows/Linux', () => {
    const themeShortcut = APP_SHORTCUTS.find((s) => s.appAction === 'theme-studio')!;
    expect(formatShortcutKeys(themeShortcut, true)).toEqual(['⌘', '⇧', 'K']);
    expect(formatShortcutKeys(themeShortcut, false)).toEqual(['Ctrl', 'Shift', 'K']);
    expect(formatShortcutInline(themeShortcut, true)).toBe('⌘⇧K');
    expect(formatShortcutInline(themeShortcut, false)).toBe('Ctrl+Shift+K');
  });

  it('filters catalog by query text, key notation, and category', () => {
    const catalog = buildShortcutCatalog();
    const canvasMatches = filterShortcuts(catalog, 'canvas', 'All', false);
    expect(canvasMatches.some((s) => s.appAction === 'toggle-canvas')).toBe(true);

    const filesOnly = filterShortcuts(catalog, '', 'Files & Editor', false);
    expect(filesOnly.length).toBeGreaterThan(0);
    expect(filesOnly.every((s) => s.category === 'Files & Editor')).toBe(true);
  });
});
