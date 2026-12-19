import { useEffect } from 'react';
import type { RefObject } from 'react';
import type { NavigateFunction } from 'react-router';
import type { QueryClient } from '@tanstack/react-query';
import type { GatewayConfig, GatewayProject } from '../../types/gateway';
import { gwKey } from '../gateway/gatewayQueries';
import { newUiActions, type UiAction } from '../../lib/workspace/uiAction';
import { hydrateWorkspacePrefs } from '../../lib/workspace/prefSync';
import { BUILTIN_THEMES } from '../../lib/theme/themePresets';
import type {
  AppGateway,
  AppNewSession,
  AppSetState,
  AppThemeState,
  AppWorkspaceSessions,
} from '../../lib/layout/appTypes';

interface UseAppUiActionsOptions {
  uiActionHandlerRef: RefObject<(action: UiAction) => void>;
  uiActionCursorRef: RefObject<number>;
  gw: AppGateway;
  ws: AppWorkspaceSessions;
  theme: AppThemeState;
  config: GatewayConfig;
  queryClient: QueryClient;
  navigate: NavigateFunction;
  projects: GatewayProject[];
  setActiveProjectId: AppSetState<string | null>;
  newSession: AppNewSession;
  openSession: (id: string) => void;
}

export function useAppUiActions({
  uiActionHandlerRef,
  uiActionCursorRef,
  gw,
  ws,
  theme,
  config,
  queryClient,
  navigate,
  projects,
  setActiveProjectId,
  newSession,
  openSession,
}: UseAppUiActionsOptions): void {
  // Workspace Assistant: apply the UI actions its eay_control tools send over /gateway/events.
  uiActionHandlerRef.current = (action: UiAction) => {
    switch (action.kind) {
      case 'set_theme': {
        const next = [...BUILTIN_THEMES, ...theme.customThemes].find((t) => t.id === action.theme);
        if (next) theme.selectTheme(next);
        break;
      }
      case 'navigate':
        navigate(action.path, { flushSync: true });
        break;
      case 'open_project':
        if (projects.some((p) => p.id === action.projectId)) {
          setActiveProjectId(action.projectId);
          newSession(undefined, { projectId: action.projectId });
        }
        break;
      case 'open_session':
        openSession(action.sessionId);
        break;
      case 'reload_prefs':
        void hydrateWorkspacePrefs(config).then((changed) => {
          if (changed.includes('eay_workspace_custom_themes_v1')) theme.reloadCustomThemes();
        });
        break;
      case 'reload_data': {
        const resource =
          action.what === 'projects'
            ? 'projects'
            : action.what === 'agents'
              ? 'agents'
              : action.what === 'teams'
                ? 'teams'
                : 'gatewaySessions';
        void queryClient.invalidateQueries({ queryKey: gwKey(config, resource) });
        if (action.what === 'sessions') void ws.refreshFromGateway();
        break;
      }
    }
  };
  useEffect(() => {
    const { actions, lastTs } = newUiActions(gw.liveEvents, uiActionCursorRef.current);
    uiActionCursorRef.current = lastTs;
    actions.forEach((a) => uiActionHandlerRef.current(a));
  }, [gw.liveEvents]);
}
