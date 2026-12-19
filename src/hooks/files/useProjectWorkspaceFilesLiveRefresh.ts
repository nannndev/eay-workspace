import { useCallback, useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import type { GatewayEvent, GatewayProject } from '../../types/gateway';
import { isFileMutationEvent, normalizeEventPath } from '../../lib/files/fileEvents';
import type { ProjectFilesLatestState } from '../../lib/files/projectWorkspaceFilesTypes';

interface UseProjectWorkspaceFilesLiveRefreshOptions {
  liveEvents: GatewayEvent[];
  project: GatewayProject | null;
  isLocalMode: boolean;
  loadDir: (path: string, options?: { silent?: boolean }) => Promise<void>;
  loadGitChanges: () => Promise<void>;
  reloadFile: (path: string) => Promise<void>;
  latestStateRef: RefObject<ProjectFilesLatestState>;
  baselinesRef: RefObject<Map<string, string>>;
}

export function useProjectWorkspaceFilesLiveRefresh({
  liveEvents,
  project,
  isLocalMode,
  loadDir,
  loadGitChanges,
  reloadFile,
  latestStateRef,
  baselinesRef,
}: UseProjectWorkspaceFilesLiveRefreshOptions): void {
  // Auto-refresh file tree, git changes, and open files when agent events arrive via SSE
  const lastEventIdRef = useRef<string | null>(null);
  const treeRefreshTimerRef = useRef<number | null>(null);

  const scheduleTreeRefresh = useCallback(() => {
    if (isLocalMode || !project?.id || !project?.root) return;
    if (treeRefreshTimerRef.current !== null) {
      window.clearTimeout(treeRefreshTimerRef.current);
    }
    treeRefreshTimerRef.current = window.setTimeout(() => {
      treeRefreshTimerRef.current = null;
      void loadDir('');
      latestStateRef.current.expanded.forEach((p) => {
        if (p) void loadDir(p);
      });
      void loadGitChanges();
    }, 350);
  }, [isLocalMode, project?.id, project?.root, loadDir, loadGitChanges]);

  useEffect(() => {
    return () => {
      if (treeRefreshTimerRef.current !== null) {
        window.clearTimeout(treeRefreshTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const latest = liveEvents[0];
    if (!latest) return;
    const key = `${latest.id || ''}_${latest.ts || ''}_${latest.phase || ''}_${latest.tool || ''}_${latest.meta?.file || ''}`;
    if (key === lastEventIdRef.current) return;
    lastEventIdRef.current = key;

    const toolLower = String(latest.tool || latest.meta?.action || '').toLowerCase();
    const phaseLower = String(latest.phase || '').toLowerCase();
    const isFileMut = isFileMutationEvent(latest);
    const isCommandOrFsTool =
      toolLower.includes('run_command') ||
      toolLower.includes('write') ||
      toolLower.includes('edit') ||
      toolLower.includes('create') ||
      toolLower.includes('delete') ||
      toolLower.includes('mkdir') ||
      toolLower.includes('rename') ||
      toolLower.includes('move') ||
      toolLower.includes('patch') ||
      toolLower.includes('shell') ||
      toolLower.includes('bash');
    const isRunDone =
      phaseLower === 'done' ||
      phaseLower === 'completed' ||
      phaseLower === 'complete' ||
      phaseLower === 'finish' ||
      phaseLower === 'tool_result';

    if (isFileMut && latest.meta?.file) {
      const rel = normalizeEventPath(String(latest.meta.file), project?.root);
      if (baselinesRef.current.has(rel)) {
        void reloadFile(rel);
      }
      scheduleTreeRefresh();
    } else if (isCommandOrFsTool || isRunDone) {
      scheduleTreeRefresh();
    }
  }, [liveEvents, project?.root, reloadFile, scheduleTreeRefresh]);
}
