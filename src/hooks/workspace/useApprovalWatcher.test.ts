// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useApprovalWatcher } from './useApprovalWatcher';
import { GatewayApproval } from '../../types/gateway';

describe('useApprovalWatcher', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('filters out expired approvals and triggers refetch when an active approval expires', () => {
    const refetch = vi.fn();
    const baseMs = Date.now();
    const rawApprovals: GatewayApproval[] = [
      {
        id: 'app-active',
        tool: 'eay_project/run_command',
        arguments: {},
        expires_at: baseMs + 3000,
      },
      {
        id: 'app-expired',
        tool: 'eay_project/write_file',
        arguments: {},
        expires_at: baseMs - 5000,
      },
    ];

    const { result } = renderHook(() => useApprovalWatcher(rawApprovals, refetch));

    expect(result.current.approvals.map((a) => a.id)).toEqual(['app-active']);

    act(() => {
      vi.advanceTimersByTime(4000);
    });

    expect(result.current.approvals).toHaveLength(0);
    expect(refetch).toHaveBeenCalled();
  });

  it('toggles approval sound preference cleanly', () => {
    const { result } = renderHook(() => useApprovalWatcher([], vi.fn()));
    expect(result.current.approvalSoundOn).toBe(true);

    act(() => {
      result.current.toggleApprovalSound();
    });
    expect(result.current.approvalSoundOn).toBe(false);
  });
});
