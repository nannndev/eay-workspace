import { useCallback } from 'react';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import type { ProjectFileEntry } from '../../lib/gateway';
import type {
  FileQuickLookData,
  ProjectFilesLatestState,
} from '../../lib/files/projectWorkspaceFilesTypes';

interface UseProjectWorkspaceFilesTreeOptions {
  isLocalMode: boolean;
  dirs: Record<string, ProjectFileEntry[]>;
  expanded: Set<string>;
  loadDir: (path: string, options?: { silent?: boolean }) => Promise<void>;
  loadGitChanges: () => Promise<void>;
  updateExpanded: (updater: (prev: Set<string>) => Set<string>) => void;
  latestStateRef: RefObject<ProjectFilesLatestState>;
  quickLookCacheRef: RefObject<Map<string, FileQuickLookData>>;
  setDirs: Dispatch<SetStateAction<Record<string, ProjectFileEntry[]>>>;
}

/** Explorer tree expand/collapse/refresh actions. */
export function useProjectWorkspaceFilesTree({
  isLocalMode,
  dirs,
  expanded,
  loadDir,
  loadGitChanges,
  updateExpanded,
  latestStateRef,
  quickLookCacheRef,
  setDirs,
}: UseProjectWorkspaceFilesTreeOptions) {
  const toggleDir = useCallback(
    (path: string) => {
      const willExpand = !latestStateRef.current.expanded.has(path);
      updateExpanded((prev) => {
        const next = new Set(prev);
        if (next.has(path)) next.delete(path);
        else next.add(path);
        return next;
      });
      if (willExpand && !isLocalMode && !latestStateRef.current.dirs[path]) {
        void loadDir(path);
      }
    },
    [isLocalMode, loadDir, updateExpanded]
  );

  const expandDir = useCallback(
    (path: string) => {
      const willExpand = !latestStateRef.current.expanded.has(path);
      if (willExpand) {
        updateExpanded((prev) => {
          if (prev.has(path)) return prev;
          const next = new Set(prev);
          next.add(path);
          return next;
        });
      }
      if (!isLocalMode && !latestStateRef.current.dirs[path]) {
        void loadDir(path);
      }
    },
    [isLocalMode, loadDir, updateExpanded]
  );

  const ensureDirLoaded = useCallback(
    (path: string) => {
      if (!isLocalMode && !dirs[path]) {
        void loadDir(path);
      }
    },
    [isLocalMode, dirs, loadDir]
  );

  const collapseAllDirs = useCallback(() => {
    updateExpanded((prev) => (prev.size === 0 ? prev : new Set()));
  }, [updateExpanded]);

  const refreshAll = useCallback(() => {
    if (isLocalMode) return;
    quickLookCacheRef.current.clear();
    setDirs({});
    void loadDir('');
    expanded.forEach((p) => void loadDir(p));
    void loadGitChanges();
  }, [isLocalMode, loadDir, expanded, loadGitChanges]);

  return { toggleDir, expandDir, ensureDirLoaded, collapseAllDirs, refreshAll };
}
