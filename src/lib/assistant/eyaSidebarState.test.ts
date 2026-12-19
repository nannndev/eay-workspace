import { describe, expect, it } from 'vitest';
import { resolveEyaSidebarState } from './eyaSidebarState';

const base = {
  health: { status: 'ok' as const },
  approvalsCount: 0,
  activeRunsCount: 0,
  hasSessionError: false,
  isSleeping: false,
  assistantOpen: false,
};

describe('resolveEyaSidebarState', () => {
  it('goes offline when the gateway is unreachable', () => {
    expect(resolveEyaSidebarState({ ...base, health: { status: 'offline' } }).mood).toBe('offline');
  });

  it('prioritizes approvals over active runs', () => {
    const resolved = resolveEyaSidebarState({ ...base, approvalsCount: 2, activeRunsCount: 1 });
    expect(resolved).toEqual({ mood: 'approval', isActiveGlow: true, statusLabel: '2 approvals waiting' });
  });

  it('sleeps only while the assistant is closed', () => {
    expect(resolveEyaSidebarState({ ...base, isSleeping: true }).mood).toBe('sleeping');
    expect(resolveEyaSidebarState({ ...base, isSleeping: true, assistantOpen: true }).statusLabel).toBe(
      'Chatting with you'
    );
  });
});
