import { useEffect, useRef } from 'react';
import type { AppGateway, AppWorkspaceSessions } from '../../lib/layout/appTypes';

interface UseAppTaskSessionSyncOptions {
  gw: AppGateway;
  ws: AppWorkspaceSessions;
}

export function useAppTaskSessionSync({ gw, ws }: UseAppTaskSessionSyncOptions): void {
  // Mirror server-created task chat sessions into the sidebar & chat UI whenever a task starts/finishes.
  const lastTaskSessionSyncRef = useRef<number>(0);
  useEffect(() => {
    const latest = gw.liveEvents[0];
    if (!latest) return;
    if (latest.phase === 'task_run_started' || latest.phase === 'task_run_finished') {
      const evTs = latest.ts ?? 0;
      if (evTs !== lastTaskSessionSyncRef.current) {
        lastTaskSessionSyncRef.current = evTs;
        void ws.refreshFromGateway();
      }
    }
  }, [gw.liveEvents, ws.refreshFromGateway]);
}
