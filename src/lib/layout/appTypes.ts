import type { Dispatch, SetStateAction } from 'react';
import type { GatewaySessionSummary, NavSection, WorkspaceMode, WorkspaceSession } from '../../types/gateway';
import type { useGateway } from '../../hooks/gateway/useGatewayConnection';
import type { useThemeState } from '../../hooks/theme/useThemeState';
import type { useWorkspaceSessions } from '../../hooks/workspace/useWorkspaceSessions';
import type { useChatStream } from '../../hooks/workspace/useChatStream';
import type { useApprovalWatcher } from '../../hooks/workspace/useApprovalWatcher';
import type { useEyaSessionNotice } from '../../hooks/workspace/useEyaSessionNotice';
import type { useDesktopUpdater } from '../../hooks/useDesktopUpdater';

/** Types for values the App shell (src/App.tsx) passes to its hooks and child pieces. */
export type AppSetState<T> = Dispatch<SetStateAction<T>>;
export type AppGateway = ReturnType<typeof useGateway>;
export type AppThemeState = ReturnType<typeof useThemeState>;
export type AppWorkspaceSessions = ReturnType<typeof useWorkspaceSessions>;
export type AppChatStream = ReturnType<typeof useChatStream>;
export type AppApprovals = ReturnType<typeof useApprovalWatcher>['approvals'];
export type AppEyaSessionNotice = ReturnType<typeof useEyaSessionNotice>;
export type AppUpdater = ReturnType<typeof useDesktopUpdater>;
export type AppSetNavSection = (section: NavSection) => void;
export type AppNewSession = (mode?: WorkspaceMode, overrides?: Partial<WorkspaceSession>) => string;
export type AppOpenGatewaySession = (summary: GatewaySessionSummary) => Promise<void>;
export type AppPendingPrompt = { id: number; prompt: string } | null;
export type AppPendingGlobalFile = {
  projectId: string | null;
  path: string;
  split?: boolean;
} | null;
