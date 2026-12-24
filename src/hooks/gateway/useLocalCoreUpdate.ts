import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { checkLocalCoreUpdate, type LocalCoreUpdate } from '../../lib/tauri';
import { emitToast } from '../ui/useToast';
import { useGateway } from './useGatewayConnection';

const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;
const NOTICE_KEY = 'eay_core_update_notice';

/** The eay-core release that is newer than the installed one. Null while unknown, offline or remote. */
export function useLocalCoreUpdate(): LocalCoreUpdate | null {
  const { localCore } = useGateway();
  const installed = localCore?.state === 'running' ? localCore.installed_version : null;
  // Keyed by version, so an update from anywhere ends the notice.
  const { data } = useQuery({
    queryKey: ['local-core-update', installed],
    queryFn: checkLocalCoreUpdate,
    enabled: Boolean(installed),
    staleTime: CHECK_EVERY_MS,
    refetchInterval: CHECK_EVERY_MS,
    retry: false,
  });
  return data ?? null;
}

/** Mentions each new release once; the Connection tab keeps showing it. */
export function useLocalCoreUpdateNotice(): void {
  const version = useLocalCoreUpdate()?.version;
  useEffect(() => {
    if (!version || localStorage.getItem(NOTICE_KEY) === version) return;
    localStorage.setItem(NOTICE_KEY, version);
    emitToast(`eay-core ${version} is available. Update it under Gateway & Routing.`);
  }, [version]);
}
