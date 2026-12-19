import { useEffect } from 'react';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import type { GatewayProject } from '../../types/gateway';
import type { ProjectFileEntry } from '../../lib/gateway';
import type { OpenEditorFile } from '../../lib/files/fileIcons';
import type { FileViewMode } from './workspaceFileHelpers';
import {
  buildTreeScopeKey,
  collectDirectoriesToHydrate,
  loadPersistedExpandedDirs,
} from '../../lib/files/treeStateStorage';
import type {
  FileQuickLookData,
  ProjectFilesLatestState,
  ProjectFilesSnapshot,
} from '../../lib/files/projectWorkspaceFilesTypes';

interface UseProjectWorkspaceFilesSwitchOptions {
  project: GatewayProject | null;
  localFolderName: string | null;
  loadDir: (path: string, options?: { silent?: boolean }) => Promise<void>;
  loadGitChanges: () => Promise<void>;
  resetGitState: () => void;
  projectSnapshotsRef: RefObject<Map<string, ProjectFilesSnapshot>>;
  activeProjectKeyRef: RefObject<string | null>;
  activeTreeScopeKeyRef: RefObject<string | null>;
  latestStateRef: RefObject<ProjectFilesLatestState>;
  baselinesRef: RefObject<Map<string, string>>;
  diskCacheRef: RefObject<Map<string, string>>;
  quickLookCacheRef: RefObject<Map<string, FileQuickLookData>>;
  localFilesMapRef: RefObject<Map<string, File>>;
  setDirs: Dispatch<SetStateAction<Record<string, ProjectFileEntry[]>>>;
  setExpanded: Dispatch<SetStateAction<Set<string>>>;
  setError: Dispatch<SetStateAction<string>>;
  setGatewayFilesUnsupported: Dispatch<SetStateAction<boolean>>;
  setLocalFolderName: Dispatch<SetStateAction<string | null>>;
  setOpenFiles: Dispatch<SetStateAction<OpenEditorFile[]>>;
  setActiveWorkspaceTab: Dispatch<SetStateAction<'chat' | string>>;
  setSplitFilePath: Dispatch<SetStateAction<string | null>>;
  setPeekFilePath: Dispatch<SetStateAction<string | null>>;
  setFileViewModes: Dispatch<SetStateAction<Record<string, FileViewMode>>>;
  setDiskSnapshotVersion: Dispatch<SetStateAction<number>>;
}

/** Saves the outgoing project's explorer/editor state and restores (or initialises) the incoming one. */
export function useProjectWorkspaceFilesSwitch({
  project,
  localFolderName,
  loadDir,
  loadGitChanges,
  resetGitState,
  projectSnapshotsRef,
  activeProjectKeyRef,
  activeTreeScopeKeyRef,
  latestStateRef,
  baselinesRef,
  diskCacheRef,
  quickLookCacheRef,
  localFilesMapRef,
  setDirs,
  setExpanded,
  setError,
  setGatewayFilesUnsupported,
  setLocalFolderName,
  setOpenFiles,
  setActiveWorkspaceTab,
  setSplitFilePath,
  setPeekFilePath,
  setFileViewModes,
  setDiskSnapshotVersion,
}: UseProjectWorkspaceFilesSwitchOptions): void {
  // Preserve & restore per-project editor tabs and explorer state when switching gateway projects.
  const projectKey = project?.id && project?.root ? `${project.id}:${project.root}` : null;
  useEffect(() => {
    if (localFolderName && !project?.root) return;
    const prevKey = activeProjectKeyRef.current;
    const nextScopeKey = buildTreeScopeKey({
      projectId: project?.id,
      projectRoot: project?.root,
    });
    if (prevKey === projectKey) {
      activeTreeScopeKeyRef.current = nextScopeKey;
      // Same project (e.g. callback identity refresh): keep open files untouched.
      if (projectKey && Object.keys(latestStateRef.current.dirs).length === 0) {
        const persisted = loadPersistedExpandedDirs(nextScopeKey);
        if (persisted.size > 0 && latestStateRef.current.expanded.size === 0) {
          setExpanded(persisted);
          for (const dirPath of collectDirectoriesToHydrate(persisted)) {
            void loadDir(dirPath, { silent: true });
          }
        }
        void loadDir('');
        void loadGitChanges();
      }
      return;
    }

    // Save outgoing project's open tabs, unsaved drafts, and explorer state.
    if (prevKey) {
      const cur = latestStateRef.current;
      projectSnapshotsRef.current.set(prevKey, {
        dirs: cur.dirs,
        expanded: new Set(cur.expanded),
        openFiles: cur.openFiles,
        activeWorkspaceTab: cur.activeWorkspaceTab,
        splitFilePath: cur.splitFilePath,
        peekFilePath: cur.peekFilePath,
        fileViewModes: cur.fileViewModes,
        baselines: new Map(baselinesRef.current),
        diskCache: new Map(diskCacheRef.current),
      });
    }

    activeProjectKeyRef.current = projectKey;
    activeTreeScopeKeyRef.current = nextScopeKey;
    quickLookCacheRef.current.clear();
    resetGitState();
    setError('');
    setGatewayFilesUnsupported(false);

    const saved = projectKey ? projectSnapshotsRef.current.get(projectKey) : undefined;
    let expandedToHydrate: Set<string>;
    if (saved) {
      expandedToHydrate = new Set(saved.expanded);
      setDirs(saved.dirs);
      setExpanded(expandedToHydrate);
      setOpenFiles(saved.openFiles);
      setActiveWorkspaceTab(saved.activeWorkspaceTab);
      setSplitFilePath(saved.splitFilePath);
      setPeekFilePath(saved.peekFilePath);
      setFileViewModes(saved.fileViewModes);
      baselinesRef.current = new Map(saved.baselines);
      diskCacheRef.current = new Map(saved.diskCache);
      setDiskSnapshotVersion((v) => v + 1);
    } else {
      expandedToHydrate = loadPersistedExpandedDirs(nextScopeKey);
      setDirs({});
      setExpanded(expandedToHydrate);
      setOpenFiles([]);
      setActiveWorkspaceTab('chat');
      setSplitFilePath(null);
      setPeekFilePath(null);
      setFileViewModes({});
      baselinesRef.current.clear();
      diskCacheRef.current.clear();
      setDiskSnapshotVersion(0);
    }

    if (project?.id && project?.root) {
      setLocalFolderName(null);
      localFilesMapRef.current.clear();
      void loadDir('');
      for (const dirPath of collectDirectoriesToHydrate(expandedToHydrate)) {
        if (!saved || !saved.dirs[dirPath]) {
          void loadDir(dirPath, { silent: true });
        }
      }
      void loadGitChanges();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectKey, loadDir, loadGitChanges, resetGitState]);
}
