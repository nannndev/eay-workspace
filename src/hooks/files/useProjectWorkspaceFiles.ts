import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GatewayConfig, GatewayEvent, GatewayProject } from '../../types/gateway';
import {
  ProjectChangeRecord,
  ProjectFileEntry,
  ProjectGitActionType,
  ProjectGitBranch,
  ProjectGitCommit,
  ProjectSearchMatch,
  getProjectFiles,
} from '../../lib/gateway';
import { OpenEditorFile } from '../../lib/files/fileIcons';
import {
  FileViewMode,
  buildCombinedDiffPatch,
  mergeProjectChanges,
  parseLocalFolderSelection,
} from './workspaceFileHelpers';
import { ProjectGitMeta, useProjectGitOps } from './useProjectGitOps';
import { useProjectFsOps } from './useProjectFsOps';
import {
  buildTreeScopeKey,
  collectDirectoriesToHydrate,
  loadPersistedExpandedDirs,
  pruneDeletedExpandedPaths,
  remapExpandedPaths,
  savePersistedExpandedDirs,
} from '../../lib/files/treeStateStorage';
import type {
  FileQuickLookData,
  ProjectFilesSnapshot,
} from '../../lib/files/projectWorkspaceFilesTypes';
import { useProjectWorkspaceFilesSwitch } from './useProjectWorkspaceFilesSwitch';
import { useProjectWorkspaceFilesOpen } from './useProjectWorkspaceFilesOpen';
import { useProjectWorkspaceFilesLiveRefresh } from './useProjectWorkspaceFilesLiveRefresh';
import { useProjectWorkspaceFilesTabs } from './useProjectWorkspaceFilesTabs';
import { useProjectWorkspaceFilesTree } from './useProjectWorkspaceFilesTree';
import { useProjectWorkspaceFilesPreview } from './useProjectWorkspaceFilesPreview';

export type { FileViewMode };
export type { FileQuickLookData };


export interface ProjectWorkspaceFilesController {
  dirs: Record<string, ProjectFileEntry[]>;
  expanded: Set<string>;
  error: string;
  gatewayFilesUnsupported: boolean;
  loadingRoot: boolean;
  localFolderName: string | null;
  isLocalMode: boolean;
  hasGatewayRoot: boolean;
  displayTitle: string;
  refreshingChanges: boolean;
  gitMeta: ProjectGitMeta;
  gitBusy: boolean;
  gitNotice: string;
  clearGitNotice: () => void;
  runGitAction: (payload: {
    action: ProjectGitActionType;
    paths?: string[];
    message?: string;
    stage_all?: boolean;
    branch?: string;
    commit?: string;
    limit?: number;
    repo?: string;
  }) => Promise<boolean>;
  loadGitBranches?: (repo?: string) => Promise<ProjectGitBranch[]>;
  loadGitLog?: (limit?: number, repo?: string) => Promise<ProjectGitCommit[]>;
  showGitCommit?: (hash: string, repo?: string) => Promise<string>;
  generateCommitMessage?: (repo?: string) => Promise<string | null>;
  createFile?: (path: string) => Promise<boolean>;
  createFolder?: (path: string) => Promise<boolean>;
  renameEntry?: (from: string, to: string) => Promise<boolean>;
  deleteEntry?: (path: string, isDir: boolean) => Promise<boolean>;
  searchFiles?: (
    query: string,
    caseInsensitive?: boolean
  ) => Promise<{ matches: ProjectSearchMatch[]; truncated: boolean }>;
  mergedChanges: ProjectChangeRecord[];
  changeByPath: Map<string, ProjectChangeRecord>;
  totals: { added: number; removed: number };
  openFiles: OpenEditorFile[];
  /** 'chat' when viewing conversation, or the file path of the active file tab */
  activeWorkspaceTab: 'chat' | string;
  /** Optional file path docked side-by-side beside Chat (live project file, not a detached copy) */
  splitFilePath?: string | null;
  peekFilePath: string | null;
  fileViewModes: Record<string, FileViewMode>;
  handlePickLocalFolder: (e: React.ChangeEvent<HTMLInputElement>) => void;
  toggleDir: (path: string) => void;
  expandDir?: (path: string) => void;
  ensureDirLoaded?: (path: string) => void;
  collapseAllDirs: () => void;
  refreshAll: () => void;
  openFile: (path: string, options?: { preferDiff?: boolean; activateTab?: boolean }) => Promise<void>;
  openFileInSplit?: (path: string, options?: { preferDiff?: boolean }) => Promise<void>;
  closeSplitFile?: () => void;
  dismissPeek?: () => void;
  selectWorkspaceTab: (tab: 'chat' | string) => void;
  closeFileTab: (path: string) => void;
  closeAllFileTabs: () => void;
  reorderFileTabs?: (fromPath: string, toPath: string, edge?: 'before' | 'after') => void;
  setFileViewMode: (path: string, mode: FileViewMode) => void;
  reloadFile: (path: string) => Promise<void>;
  updateDraft: (path: string, nextContent: string) => void;
  revertDraft: (path: string) => void;
  saveFile: (path: string, content: string) => Promise<{ saved: boolean; unsupported?: boolean; error?: string }>;
  readFilePreview?: (path: string) => Promise<FileQuickLookData>;
  buildCombinedPatch: () => string;
}

interface UseProjectWorkspaceFilesOptions {
  config: GatewayConfig;
  project: GatewayProject | null;
  liveEvents?: GatewayEvent[];
  onChangesCountChange?: (count: number) => void;
  onActivateFileTab?: () => void;
}

export function useProjectWorkspaceFiles({
  config,
  project,
  liveEvents = [],
  onChangesCountChange,
  onActivateFileTab,
}: UseProjectWorkspaceFilesOptions): ProjectWorkspaceFilesController {
  const [dirs, setDirs] = useState<Record<string, ProjectFileEntry[]>>({});
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [error, setError] = useState('');
  const [gatewayFilesUnsupported, setGatewayFilesUnsupported] = useState(false);
  const [loadingRoot, setLoadingRoot] = useState(false);

  const [localFolderName, setLocalFolderName] = useState<string | null>(null);
  const localFilesMapRef = useRef<Map<string, File>>(new Map());

  const [openFiles, setOpenFiles] = useState<OpenEditorFile[]>([]);
  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState<'chat' | string>('chat');
  const [splitFilePath, setSplitFilePath] = useState<string | null>(null);
  const [peekFilePath, setPeekFilePath] = useState<string | null>(null);
  const [fileViewModes, setFileViewModes] = useState<Record<string, FileViewMode>>({});

  const baselinesRef = useRef<Map<string, string>>(new Map());
  const diskCacheRef = useRef<Map<string, string>>(new Map());
  const quickLookCacheRef = useRef<Map<string, FileQuickLookData>>(new Map());
  const [diskSnapshotVersion, setDiskSnapshotVersion] = useState(0);

  // Per-project workspace state cache so switching Project A → Project B → Project A
  // restores open editor tabs, unsaved drafts, split/peek panes, view modes, and expanded folders.
  const projectSnapshotsRef = useRef<Map<string, ProjectFilesSnapshot>>(new Map());
  const activeProjectKeyRef = useRef<string | null>(null);
  const activeTreeScopeKeyRef = useRef<string | null>(null);
  const latestStateRef = useRef({
    dirs,
    expanded,
    openFiles,
    activeWorkspaceTab,
    splitFilePath,
    peekFilePath,
    fileViewModes,
  });
  latestStateRef.current = {
    dirs,
    expanded,
    openFiles,
    activeWorkspaceTab,
    splitFilePath,
    peekFilePath,
    fileViewModes,
  };

  const isLocalMode = Boolean(localFolderName);
  const hasGatewayRoot = Boolean(project?.id && project?.root);

  const updateExpanded = useCallback((updater: (prev: Set<string>) => Set<string>) => {
    setExpanded((prev) => {
      const next = updater(prev);
      if (next !== prev) {
        savePersistedExpandedDirs(activeTreeScopeKeyRef.current, next);
      }
      return next;
    });
  }, []);

  const loadDir = useCallback(
    async (path: string, options?: { silent?: boolean }) => {
      if (!project?.id || !project?.root) return;
      const reqProjectKey = `${project.id}:${project.root}`;
      if (path === '') setLoadingRoot(true);
      try {
        const res = await getProjectFiles(config, project.id, path);
        if (activeProjectKeyRef.current !== reqProjectKey) return;
        const sorted = [...(res.entries || [])].sort((a, b) => {
          if (a.dir !== b.dir) return a.dir ? -1 : 1;
          return a.name.localeCompare(b.name);
        });
        setDirs((d) => ({ ...d, [path]: sorted }));
        if (!options?.silent) {
          setError('');
          setGatewayFilesUnsupported(false);
        }
      } catch (err) {
        if (activeProjectKeyRef.current !== reqProjectKey) return;
        if (options?.silent && path !== '') {
          updateExpanded((prev) => pruneDeletedExpandedPaths(prev, path));
          return;
        }
        const msg = err instanceof Error ? err.message : 'Cannot read folder';
        if (msg.includes('404') || msg.includes('405')) {
          setGatewayFilesUnsupported(true);
          setError('');
        } else {
          setError(msg);
        }
      } finally {
        if (path === '' && activeProjectKeyRef.current === reqProjectKey) {
          setLoadingRoot(false);
        }
      }
    },
    [config, project?.id, project?.root, updateExpanded]
  );

  const reloadRootDir = useCallback(() => {
    void loadDir('');
  }, [loadDir]);

  const {
    gitChanges,
    gitMeta,
    gitBusy,
    gitNotice,
    refreshingChanges,
    clearGitNotice,
    resetGitState,
    loadGitChanges,
    runGitAction,
    loadGitBranches,
    loadGitLog,
    showGitCommit,
    generateCommitMessage,
  } = useProjectGitOps({
    config,
    project,
    isLocalMode,
    onReloadRootDir: reloadRootDir,
  });

  const handleRenameExpanded = useCallback(
    (fromPath: string, toPath: string) => {
      const remapped = remapExpandedPaths(latestStateRef.current.expanded, fromPath, toPath);
      if (remapped !== latestStateRef.current.expanded) {
        updateExpanded((prev) => remapExpandedPaths(prev, fromPath, toPath));
        for (const p of collectDirectoriesToHydrate(remapped)) {
          if (p === toPath || p.startsWith(`${toPath}/`)) {
            void loadDir(p, { silent: true });
          }
        }
      }
    },
    [updateExpanded, loadDir]
  );

  const handleDeleteExpanded = useCallback(
    (deletedPath: string) => {
      updateExpanded((prev) => pruneDeletedExpandedPaths(prev, deletedPath));
    },
    [updateExpanded]
  );

  const { createFile, createFolder, renameEntry, deleteEntry, searchFiles } = useProjectFsOps({
    config,
    project,
    loadDir,
    loadGitChanges,
    setOpenFiles,
    setActiveWorkspaceTab,
    setError,
    onRenameExpanded: handleRenameExpanded,
    onDeleteExpanded: handleDeleteExpanded,
  });

  useProjectWorkspaceFilesSwitch({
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
  });

  const handlePickLocalFolder = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files;
    if (!list || list.length === 0) return;

    const { rootName, dirs: nextDirs, fileMap } = parseLocalFolderSelection(list);
    const localScopeKey = buildTreeScopeKey({ localFolderName: rootName });
    activeTreeScopeKeyRef.current = localScopeKey;

    const persisted = loadPersistedExpandedDirs(localScopeKey);
    const restored = new Set(Array.from(persisted).filter((p) => Boolean(nextDirs[p])));
    if (restored.size !== persisted.size) {
      savePersistedExpandedDirs(localScopeKey, restored);
    }

    localFilesMapRef.current = fileMap;
    baselinesRef.current.clear();
    diskCacheRef.current.clear();
    quickLookCacheRef.current.clear();
    setLocalFolderName(rootName);
    setDirs(nextDirs);
    setExpanded(restored);
    setOpenFiles([]);
    setActiveWorkspaceTab('chat');
    setSplitFilePath(null);
    setPeekFilePath(null);
    setFileViewModes({});
    setError('');
    setGatewayFilesUnsupported(false);
    setDiskSnapshotVersion((v) => v + 1);
    e.target.value = '';
  }, []);

  const mergedChanges = useMemo<ProjectChangeRecord[]>(() => {
    void diskSnapshotVersion;
    return mergeProjectChanges({
      gitChanges,
      isGitRepo: gitMeta.isGit,
      rootDirEntries: dirs[''] || [],
      liveEvents,
      projectRoot: project?.root,
      baselines: baselinesRef.current,
      diskCache: diskCacheRef.current,
      openFiles,
    });
  }, [gitChanges, gitMeta.isGit, dirs, liveEvents, project?.root, openFiles, diskSnapshotVersion]);

  useEffect(() => {
    onChangesCountChange?.(mergedChanges.length);
  }, [mergedChanges.length, onChangesCountChange]);

  const changeByPath = useMemo(() => {
    const m = new Map<string, ProjectChangeRecord>();
    for (const c of mergedChanges) m.set(c.path, c);
    return m;
  }, [mergedChanges]);

  const totals = useMemo(() => {
    let added = 0;
    let removed = 0;
    for (const c of mergedChanges) {
      added += c.added || 0;
      removed += c.removed || 0;
    }
    return { added, removed };
  }, [mergedChanges]);

  const { setFileViewMode, openFile, reloadFile } = useProjectWorkspaceFilesOpen({
    config,
    project,
    isLocalMode,
    openFiles,
    changeByPath,
    onActivateFileTab,
    loadGitChanges,
    localFilesMapRef,
    baselinesRef,
    diskCacheRef,
    setOpenFiles,
    setActiveWorkspaceTab,
    setSplitFilePath,
    setPeekFilePath,
    setFileViewModes,
    setDiskSnapshotVersion,
  });

  useProjectWorkspaceFilesLiveRefresh({
    liveEvents,
    project,
    isLocalMode,
    loadDir,
    loadGitChanges,
    reloadFile,
    latestStateRef,
    baselinesRef,
  });

  const {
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
  } = useProjectWorkspaceFilesTabs({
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
  });

  const { toggleDir, expandDir, ensureDirLoaded, collapseAllDirs, refreshAll } =
    useProjectWorkspaceFilesTree({
      isLocalMode,
      dirs,
      expanded,
      loadDir,
      loadGitChanges,
      updateExpanded,
      latestStateRef,
      quickLookCacheRef,
      setDirs,
    });

  const { readFilePreview } = useProjectWorkspaceFilesPreview({
    config,
    project,
    isLocalMode,
    changeByPath,
    latestStateRef,
    quickLookCacheRef,
    localFilesMapRef,
  });

  const buildCombinedPatch = useCallback(
    () => buildCombinedDiffPatch(mergedChanges),
    [mergedChanges]
  );

  const displayTitle =
    localFolderName ||
    project?.root?.split(/[\\/]/).filter(Boolean).pop() ||
    project?.name ||
    'Explorer';

  return {
    dirs,
    expanded,
    error,
    gatewayFilesUnsupported,
    loadingRoot,
    localFolderName,
    isLocalMode,
    hasGatewayRoot,
    displayTitle,
    refreshingChanges,
    gitMeta,
    gitBusy,
    gitNotice,
    clearGitNotice,
    runGitAction,
    loadGitBranches,
    loadGitLog,
    showGitCommit,
    generateCommitMessage,
    createFile,
    createFolder,
    renameEntry,
    deleteEntry,
    searchFiles,
    mergedChanges,
    changeByPath,
    totals,
    openFiles,
    activeWorkspaceTab,
    splitFilePath,
    peekFilePath,
    fileViewModes,
    handlePickLocalFolder,
    toggleDir,
    expandDir,
    ensureDirLoaded,
    collapseAllDirs,
    refreshAll,
    openFile,
    openFileInSplit,
    closeSplitFile,
    dismissPeek,
    selectWorkspaceTab,
    closeFileTab,
    closeAllFileTabs,
    reorderFileTabs,
    setFileViewMode,
    reloadFile,
    updateDraft,
    revertDraft,
    saveFile,
    readFilePreview,
    buildCombinedPatch,
  };
}
