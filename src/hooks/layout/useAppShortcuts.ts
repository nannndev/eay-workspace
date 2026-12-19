import { useCallback, useEffect } from 'react';
import {
  APP_SHORTCUTS,
  AppShortcutActionId,
  matchAppShortcut,
} from '../../lib/workspace/keyboardShortcuts';
import type { AppSetNavSection, AppSetState, AppThemeState } from '../../lib/layout/appTypes';

interface UseAppShortcutsOptions {
  theme: AppThemeState;
  setNavSection: AppSetNavSection;
  setCommandPaletteOpen: AppSetState<boolean>;
  setQuickOpenOpen: AppSetState<boolean>;
  setGlobalSearchOpen: AppSetState<boolean>;
  setSidebarOpen: AppSetState<boolean>;
  setShowCanvas: AppSetState<boolean>;
  setThemeModalOpen: AppSetState<boolean>;
  setShortcutsModalOpen: AppSetState<boolean>;
  setAssistantOpen: AppSetState<boolean>;
}

export function useAppShortcuts({
  theme,
  setNavSection,
  setCommandPaletteOpen,
  setQuickOpenOpen,
  setGlobalSearchOpen,
  setSidebarOpen,
  setShowCanvas,
  setThemeModalOpen,
  setShortcutsModalOpen,
  setAssistantOpen,
}: UseAppShortcutsOptions) {
  // Global keyboard shortcuts (single source of truth shared with KeyboardShortcutsModal)
  const { toggleTerminalMode } = theme;
  const runAppShortcutAction = useCallback(
    (actionId: AppShortcutActionId) => {
      switch (actionId) {
        case 'global-search':
          setCommandPaletteOpen(false);
          setQuickOpenOpen(false);
          setGlobalSearchOpen((v) => !v);
          break;
        case 'command-palette':
          setGlobalSearchOpen(false);
          setQuickOpenOpen(false);
          setCommandPaletteOpen((v) => !v);
          break;
        case 'quick-open-file':
          setGlobalSearchOpen(false);
          setCommandPaletteOpen(false);
          setQuickOpenOpen((v) => !v);
          break;
        case 'toggle-sidebar':
          setSidebarOpen((v) => !v);
          break;
        case 'toggle-canvas':
          setShowCanvas((v) => !v);
          break;
        case 'theme-studio':
          setThemeModalOpen((v) => !v);
          break;
        case 'terminal-mode':
          toggleTerminalMode();
          break;
        case 'shortcuts-help':
          setShortcutsModalOpen((v) => !v);
          break;
        case 'assistant':
          setAssistantOpen((v) => !v);
          break;
        case 'nav-1':
          setNavSection('workspace');
          break;
        case 'nav-2':
          setNavSection('agents');
          break;
        case 'nav-3':
          setNavSection('activity');
          break;
        case 'nav-4':
          setNavSection('skills');
          break;
        case 'nav-5':
          setNavSection('mcp');
          break;
        case 'nav-6':
          setNavSection('gateway');
          break;
      }
    },
    [toggleTerminalMode, setNavSection]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const matched = matchAppShortcut(e, APP_SHORTCUTS);
      if (!matched?.appAction) return;
      e.preventDefault();
      runAppShortcutAction(matched.appAction);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [runAppShortcutAction]);

  return { runAppShortcutAction };
}
