import { useCallback } from 'react';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import type { GatewayConfig, GatewayProject } from '../../types/gateway';
import { writeProjectFile } from '../../lib/gateway';
import type { OpenEditorFile } from '../../lib/files/fileIcons';
import { reorderByPath } from '../../lib/files/dndTypes';

interface UseProjectWorkspaceFilesTabsOptions {
  config: GatewayConfig;
  project: GatewayProject | null;
  isLocalMode: boolean;
  activeWorkspaceTab: 'chat' | string;
  splitFilePath: string | null;
  peekFilePath: string | null;
  openFile: (path: string, options?: { preferDiff?: boolean; activateTab?: boolean }) => Promise<void>;
  onActivateFileTab?: () => void;
  loadGitChanges: () => Promise<void>;
  diskCacheRef: RefObject<Map<string, string>>;
  setOpenFiles: Dispatch<SetStateAction<OpenEditorFile[]>>;
  setActiveWorkspaceTab: Dispatch<SetStateAction<'chat' | string>>;
  setSplitFilePath: Dispatch<SetStateAction<string | null>>;
  setPeekFilePath: Dispatch<SetStateAction<string | null>>;
  setDiskSnapshotVersion: Dispatch<SetStateAction<number>>;
}

/** Drafts, saving, and editor tab / split / peek management. */
export function useProjectWorkspaceFilesTabs({
  config,
  project,
  isLocalMode,
  activeWorkspaceTab,
  splitFilePath,
  peekFilePath,
  openFile,
  onActivateFileTab,
  loadGitChanges,
  diskCacheRef,
  setOpenFiles,
  setActiveWorkspaceTab,
  setSplitFilePath,
  setPeekFilePath,
  setDiskSnapshotVersion,
}: UseProjectWorkspaceFilesTabsOptions) {
  const updateDraft = useCallback((path: string, nextContent: string) => {
    setOpenFiles((prev) =>
      prev.map((f) => (f.path === path ? { ...f, draftContent: nextContent } : f))
    );
  }, []);

  const revertDraft = useCallback((path: string) => {
    setOpenFiles((prev) =>
      prev.map((f) => (f.path === path ? { ...f, draftContent: f.diskContent } : f))
    );
  }, []);

  const saveFile = useCallback(
    async (path: string, content: string) => {
      if (isLocalMode || !project?.id) {
        return { saved: false, unsupported: true };
      }
      const res = await writeProjectFile(config, project.id, path, content);
      if (res.saved) {
        diskCacheRef.current.set(path, content);
        setDiskSnapshotVersion((v) => v + 1);
        setOpenFiles((prev) =>
          prev.map((f) =>
            f.path === path ? { ...f, diskContent: content, draftContent: content } : f
          )
        );
        void loadGitChanges();
      }
      return res;
    },
    [config, project?.id, isLocalMode, loadGitChanges]
  );

  const openFileInSplit = useCallback(
    async (path: string, options?: { preferDiff?: boolean }) => {
      setActiveWorkspaceTab('chat');
      setSplitFilePath(path);
      setPeekFilePath((prev) => (prev === path ? null : prev));
      onActivateFileTab?.();
      await openFile(path, { preferDiff: options?.preferDiff, activateTab: false });
      // openFile with activateTab: false sets peekFilePath; clear it immediately because it is docked in split
      setPeekFilePath((prev) => (prev === path ? null : prev));
    },
    [openFile, onActivateFileTab]
  );

  const closeSplitFile = useCallback(() => {
    setSplitFilePath(null);
  }, []);

  const dismissPeek = useCallback(() => {
    setPeekFilePath(null);
  }, []);

  const selectWorkspaceTab = useCallback((tab: 'chat' | string) => {
    setActiveWorkspaceTab(tab);
    if (tab !== 'chat') {
      setPeekFilePath((prev) => (prev === tab ? null : prev));
      setSplitFilePath((prev) => (prev === tab ? null : prev));
    }
  }, []);

  const closeFileTab = useCallback(
    (path: string) => {
      setOpenFiles((prev) => {
        const idx = prev.findIndex((f) => f.path === path);
        const next = prev.filter((f) => f.path !== path);
        if (activeWorkspaceTab === path) {
          const fallback = next[Math.min(idx, next.length - 1)]?.path ?? 'chat';
          setActiveWorkspaceTab(fallback);
        }
        if (splitFilePath === path) {
          setSplitFilePath(null);
        }
        if (peekFilePath === path) {
          setPeekFilePath(null);
        }
        return next;
      });
    },
    [activeWorkspaceTab, splitFilePath, peekFilePath]
  );

  const closeAllFileTabs = useCallback(() => {
    setOpenFiles([]);
    setActiveWorkspaceTab('chat');
    setSplitFilePath(null);
    setPeekFilePath(null);
  }, []);

  const reorderFileTabs = useCallback(
    (fromPath: string, toPath: string, edge: 'before' | 'after' = 'before') => {
      setOpenFiles((prev) => reorderByPath(prev, fromPath, toPath, edge));
    },
    []
  );

  return {
    updateDraft,
    revertDraft,
    saveFile,
    openFileInSplit,
    closeSplitFile,
    dismissPeek,
    selectWorkspaceTab,
    closeFileTab,
    closeAllFileTabs,
    reorderFileTabs,
  };
}
