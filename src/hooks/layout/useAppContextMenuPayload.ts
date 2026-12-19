import { useCallback } from 'react';
import type { GatewayProject, WorkspaceSession } from '../../types/gateway';
import { buildGlobalContextMenu } from '../../components/layout/buildGlobalContextMenu';
import type {
  AppGateway,
  AppNewSession,
  AppSetState,
  AppThemeState,
} from '../../lib/layout/appTypes';

interface UseAppContextMenuPayloadOptions {
  theme: AppThemeState;
  activeProject: GatewayProject | null;
  activeProjectId: string | null;
  activeSession: WorkspaceSession;
  newSession: AppNewSession;
  refreshAll: AppGateway['refresh'];
  sidebarOpen: boolean;
  setSidebarOpen: AppSetState<boolean>;
  showFiles: boolean;
  setShowFiles: AppSetState<boolean>;
  showCanvas: boolean;
  setShowCanvas: AppSetState<boolean>;
  sidebarsSwapped: boolean;
  toggleSwapSidebars: () => void;
  setGlobalSearchOpen: AppSetState<boolean>;
  setCommandPaletteOpen: AppSetState<boolean>;
  setThemeModalOpen: AppSetState<boolean>;
  setShortcutsModalOpen: AppSetState<boolean>;
}

/** Default right-click menu payload for the App shell's ContextMenuProvider. */
export function useAppContextMenuPayload({
  theme,
  activeProject,
  activeProjectId,
  activeSession,
  newSession,
  refreshAll,
  sidebarOpen,
  setSidebarOpen,
  showFiles,
  setShowFiles,
  showCanvas,
  setShowCanvas,
  sidebarsSwapped,
  toggleSwapSidebars,
  setGlobalSearchOpen,
  setCommandPaletteOpen,
  setThemeModalOpen,
  setShortcutsModalOpen,
}: UseAppContextMenuPayloadOptions) {
  const getDefaultContextMenuPayload = useCallback(
    () =>
      buildGlobalContextMenu({
        subtitle: activeProject?.name || activeSession.title,
        sidebarOpen,
        showFiles,
        showCanvas,
        sidebarsSwapped,
        isTerminal: theme.isTerminal,
        onOpenGlobalSearch: () => setGlobalSearchOpen(true),
        onOpenCommandPalette: () => setCommandPaletteOpen(true),
        onNewChat: () => newSession(activeSession?.mode || 'vibe', { projectId: activeProjectId }),
        onToggleSidebar: () => setSidebarOpen((v) => !v),
        onToggleFiles: () => setShowFiles((v) => !v),
        onSwapSidebars: toggleSwapSidebars,
        onToggleCanvas: () => setShowCanvas((v) => !v),
        onOpenThemeStudio: () => setThemeModalOpen(true),
        onOpenShortcutsModal: () => setShortcutsModalOpen(true),
        onToggleTerminalMode: () => theme.toggleTerminalMode(),
        onRefreshGateway: () => void refreshAll(),
      }),
    [
      activeProject?.name,
      activeProjectId,
      activeSession.mode,
      activeSession.title,
      refreshAll,
      showCanvas,
      showFiles,
      sidebarOpen,
      sidebarsSwapped,
      theme,
      toggleSwapSidebars,
    ]
  );

  return getDefaultContextMenuPayload;
}
