import { useEffect, useMemo, useRef, useState } from 'react';
import { GatewayApproval } from '../../types/gateway';
import { isApprovalActive, playApprovalChime } from '../../lib/agents/approvalTimer';

export interface ApprovalWatcherState {
  approvals: GatewayApproval[];
  nowMs: number;
  approvalSoundOn: boolean;
  toggleApprovalSound: () => void;
}

/**
 * Tracks active (unexpired) gateway tool-approval requests with a 1-second tick,
 * automatically refetches when any gate expires, and plays an optional chime for new gates.
 */
export function useApprovalWatcher(
  rawApprovals: GatewayApproval[],
  refetchApprovals: () => Promise<unknown> | unknown
): ApprovalWatcherState {
  const [approvalSoundOn, setApprovalSoundOn] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const seenApprovalIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (rawApprovals.length === 0) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      if (rawApprovals.some((a) => !isApprovalActive(a, t))) {
        void refetchApprovals();
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [rawApprovals, refetchApprovals]);

  const approvals = useMemo(
    () => rawApprovals.filter((a) => isApprovalActive(a, nowMs)),
    [rawApprovals, nowMs]
  );

  useEffect(() => {
    let hasNew = false;
    for (const app of approvals) {
      if (!seenApprovalIdsRef.current.has(app.id)) {
        seenApprovalIdsRef.current.add(app.id);
        hasNew = true;
      }
    }
    if (hasNew && approvalSoundOn) {
      playApprovalChime();
    }
  }, [approvals, approvalSoundOn]);

  return {
    approvals,
    nowMs,
    approvalSoundOn,
    toggleApprovalSound: () => setApprovalSoundOn((v) => !v),
  };
}
