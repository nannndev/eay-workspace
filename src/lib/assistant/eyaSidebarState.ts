import type { GatewayHealth } from '../../types/gateway';
import type { EyaReaction } from '../workspace/eyaReactions';
import type { EyaMood } from './eyaCharacterData';
import type { AssistantLiveState } from '../../components/assistant/Eya';

export interface ResolvedEyaSidebarState {
  mood: EyaMood;
  isActiveGlow: boolean;
  statusLabel: string;
}

/**
 * Pure state resolver combining AssistantPanel chat streams, workspace agent activity,
 * gateway health, system events, and idle sleep timing into a single Eya mood + status line.
 */
export function resolveEyaSidebarState(params: {
  health: GatewayHealth;
  assistantState?: AssistantLiveState | null;
  approvalsCount: number;
  activeRunsCount: number;
  hasSessionError: boolean;
  isSleeping: boolean;
  assistantOpen: boolean;
  activeReaction?: EyaReaction | null;
}): ResolvedEyaSidebarState {
  const {
    health,
    assistantState,
    approvalsCount,
    activeRunsCount,
    hasSessionError,
    isSleeping,
    assistantOpen,
    activeReaction = null,
  } = params;

  const isOnline = health.status === 'ok';
  if (!isOnline) {
    return {
      mood: 'offline',
      isActiveGlow: false,
      statusLabel: 'Offline · zzz',
    };
  }

  const totalApprovals = Math.max(approvalsCount, assistantState?.pendingApprovalsCount ?? 0);
  if (totalApprovals > 0) {
    return {
      mood: 'approval',
      isActiveGlow: true,
      statusLabel:
        totalApprovals === 1 ? 'Needs approval' : `${totalApprovals} approvals waiting`,
    };
  }

  if (assistantState?.error) {
    return {
      mood: 'error',
      isActiveGlow: false,
      statusLabel: 'Hit a snag · check chat',
    };
  }

  if (assistantState?.streaming) {
    return {
      mood: 'thinking',
      isActiveGlow: true,
      statusLabel:
        activeReaction === 'wince'
          ? 'Spotted an error…'
          : assistantState.activeToolLabel
          ? `Running ${assistantState.activeToolLabel}…`
          : 'Streaming reply…',
    };
  }

  if (activeRunsCount > 0) {
    return {
      mood: 'thinking',
      isActiveGlow: true,
      statusLabel:
        activeReaction === 'wince'
          ? 'Stream error noticed'
          : activeRunsCount === 1
          ? '1 active stream'
          : `${activeRunsCount} active streams`,
    };
  }

  if (hasSessionError) {
    return {
      mood: 'error',
      isActiveGlow: false,
      statusLabel: 'Session error detected',
    };
  }

  if (activeReaction === 'nod') {
    return {
      mood: 'happy',
      isActiveGlow: true,
      statusLabel: 'Approved · got it!',
    };
  }

  if (activeReaction === 'wince') {
    return {
      mood: 'error',
      isActiveGlow: false,
      statusLabel: 'Oof · hit a snag',
    };
  }

  if (activeReaction === 'celebrate' || assistantState?.justCompleted) {
    return {
      mood: 'happy',
      isActiveGlow: true,
      statusLabel: 'All set!',
    };
  }

  if (activeReaction === 'curious') {
    return {
      mood: 'listening',
      isActiveGlow: true,
      statusLabel: 'Waiting for your input',
    };
  }

  if (assistantState?.listening) {
    return {
      mood: 'listening',
      isActiveGlow: true,
      statusLabel: 'Listening…',
    };
  }

  if (isSleeping && !assistantOpen) {
    return {
      mood: 'sleeping',
      isActiveGlow: false,
      statusLabel: 'Sleeping · click to wake',
    };
  }

  return {
    mood: 'idle',
    isActiveGlow: false,
    statusLabel: assistantOpen ? 'Chatting with you' : 'Cozy & ready',
  };
}
