import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GatewayConfig, GatewayEvent, GatewayProject } from '../../types/gateway';
import { isFileMutationEvent, normalizeEventPath } from '../../lib/files/fileEvents';
import {
  ProjectChangeRecord,
  ProjectFileEntry,
  ProjectGitActionType,
  ProjectGitBranch,
  ProjectGitCommit,
  ProjectSearchMatch,
  fetchProjectBinaryDataUrl,
  getProjectFileDiff,
  getProjectFiles,
  writeProjectFile,
} from '../../lib/gateway';
import {
  OpenEditorFile,
  getFileMimeType,
  isBinaryPreviewFile,
} from '../../lib/files/fileIcons';
import {
  FileViewMode,
  MAX_LOCAL_BINARY_BYTES,
  MAX_LOCAL_TEXT_BYTES,
  buildCombinedDiffPatch,
  defaultViewModeForPath,
  mergeProjectChanges,
  parseLocalFolderSelection,
  readFileAsDataUrl,
} from './workspaceFileHelpers';
import { ProjectGitMeta, useProjectGitOps } from './useProjectGitOps';
import { useProjectFsOps } from './useProjectFsOps';
import { reorderByPath } from '../../lib/files/dndTypes';
import {
  buildTreeScopeKey,
  collectDirectoriesToHydrate,
  loadPersistedExpandedDirs,
  pruneDeletedExpandedPaths,
  remapExpandedPaths,
  savePersistedExpandedDirs,
} from '../../lib/files/treeStateStorage';

export type { FileViewMode };

export interface FileQuickLookData {
  path: string;
  content: string;
  dataUrl?: string;
  mimeType?: string;
  isBinary: boolean;
  size?: number;
  truncated?: boolean;
  error?: string;
}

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
  interface ProjectFilesSnapshot {
    dirs: Record<string, ProjectFileEntry[]>;
    expanded: Set<string>;
    openFiles: OpenEditorFile[];
    activeWorkspaceTab: 'chat' | string;
    splitFilePath: string | null;
    peekFilePath: string | null;
    fileViewModes: Record<string, FileViewMode>;
    baselines: Map<string, string>;
    diskCache: Map<string, string>;
  }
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

  const setFileViewMode = useCallback((path: string, mode: FileViewMode) => {
    setFileViewModes((prev) => ({ ...prev, [path]: mode }));
  }, []);

  const openFile = useCallback(
    async (path: string, options?: { preferDiff?: boolean; activateTab?: boolean }) => {
      const preferDiff = Boolean(options?.preferDiff);
      const activateTab = options?.activateTab !== false;
      const isBinary = isBinaryPreviewFile(path);
      const mimeType = getFileMimeType(path);

      if (!activateTab) {
        setPeekFilePath(path);
      } else {
        setPeekFilePath((prev) => (prev === path ? null : prev));
        setSplitFilePath((prev) => (prev === path ? null : prev));
      }
      setFileViewModes((prev) => {
        const nextMode: FileViewMode =
          preferDiff && !isBinary
            ? 'diff'
            : options?.preferDiff === false
              ? prev[path] && prev[path] !== 'diff'
                ? prev[path]
                : defaultViewModeForPath(path, false)
              : prev[path] || defaultViewModeForPath(path, false);
        return {
          ...prev,
          [path]: nextMode,
        };
      });

      if (activateTab) {
        setActiveWorkspaceTab(path);
        onActivateFileTab?.();
      }

      const existing = openFiles.find((f) => f.path === path);
      if (existing && !existing.error) {
        if (!isBinary && !isLocalMode && project?.id && preferDiff && !existing.patch) {
          const diffData = await getProjectFileDiff(config, project.id, path);
          if (diffData) {
            setOpenFiles((prev) =>
              prev.map((f) =>
                f.path === path
                  ? {
                      ...f,
                      patch: diffData.diff ?? f.patch,
                      baselineContent: diffData.original ?? f.baselineContent,
                    }
                  : f
              )
            );
          }
        }
        return;
      }

      const changeRec = changeByPath.get(path);

      setOpenFiles((prev) => {
        if (prev.some((f) => f.path === path)) {
          return prev.map((f) =>
            f.path === path ? { ...f, loading: true, error: undefined, isBinary, mimeType } : f
          );
        }
        return [
          ...prev,
          {
            path,
            baselineContent: changeRec?.original ?? '',
            diskContent: '',
            draftContent: '',
            isBinary,
            mimeType,
            loading: true,
            patch: changeRec?.diff,
            changeSource: changeRec?.source,
            agentName: changeRec?.agent,
          },
        ];
      });

      if (isLocalMode) {
        const localFile = localFilesMapRef.current.get(path);
        if (!localFile) {
          setOpenFiles((prev) =>
            prev.map((f) =>
              f.path === path ? { ...f, loading: false, error: 'File not found in selected folder' } : f
            )
          );
          return;
        }
        try {
          if (isBinary) {
            if (localFile.size > MAX_LOCAL_BINARY_BYTES) {
              setOpenFiles((prev) =>
                prev.map((f) =>
                  f.path === path
                    ? {
                        ...f,
                        loading: false,
                        size: localFile.size,
                        error: `File is too large for inline preview (${(localFile.size / (1024 * 1024)).toFixed(1)} MB, limit 15 MB).`,
                      }
                    : f
                )
              );
              return;
            }
            const dataUrl = await readFileAsDataUrl(localFile);
            setOpenFiles((prev) =>
              prev.map((f) =>
                f.path === path
                  ? {
                      ...f,
                      dataUrl,
                      mimeType: localFile.type || mimeType,
                      isBinary: true,
                      size: localFile.size,
                      loading: false,
                      error: undefined,
                    }
                  : f
              )
            );
            return;
          }

          const truncated = localFile.size > MAX_LOCAL_TEXT_BYTES;
          const content = truncated
            ? await localFile.slice(0, MAX_LOCAL_TEXT_BYTES).text()
            : await localFile.text();
          if (!baselinesRef.current.has(path)) {
            baselinesRef.current.set(path, content);
          }
          diskCacheRef.current.set(path, content);
          setDiskSnapshotVersion((v) => v + 1);

          setOpenFiles((prev) =>
            prev.map((f) =>
              f.path === path
                ? {
                    ...f,
                    baselineContent: baselinesRef.current.get(path) ?? content,
                    diskContent: content,
                    draftContent: content,
                    mimeType: localFile.type || mimeType,
                    isBinary: false,
                    size: localFile.size,
                    truncated,
                    loading: false,
                    error: undefined,
                  }
                : f
            )
          );
        } catch (err) {
          setOpenFiles((prev) =>
            prev.map((f) =>
              f.path === path
                ? { ...f, loading: false, error: err instanceof Error ? err.message : 'Read error' }
                : f
            )
          );
        }
        return;
      }

      if (!project?.id) {
        setOpenFiles((prev) =>
          prev.map((f) =>
            f.path === path
              ? {
                  ...f,
                  baselineContent: changeRec?.original ?? '',
                  diskContent: changeRec?.modified ?? '',
                  draftContent: changeRec?.modified ?? '',
                  patch: changeRec?.diff,
                  loading: false,
                  error:
                    changeRec?.diff || changeRec?.modified
                      ? undefined
                      : 'No gateway project active',
                }
              : f
          )
        );
        return;
      }

      if (isBinary) {
        const bin = await fetchProjectBinaryDataUrl(config, project.id, path, mimeType);
        setOpenFiles((prev) =>
          prev.map((f) =>
            f.path === path
              ? {
                  ...f,
                  dataUrl: bin.dataUrl,
                  size: bin.size,
                  mimeType,
                  isBinary: true,
                  loading: false,
                  error: bin.dataUrl ? undefined : bin.error,
                }
              : f
          )
        );
        return;
      }

      try {
        const [fileRes, diffRes] = await Promise.all([
          getProjectFiles(config, project.id, path),
          preferDiff || changeRec?.source === 'git'
            ? getProjectFileDiff(config, project.id, path)
            : Promise.resolve(null),
        ]);

        const content = fileRes.content ?? '';
        if (!baselinesRef.current.has(path)) {
          baselinesRef.current.set(path, diffRes?.original ?? changeRec?.original ?? content);
        }
        diskCacheRef.current.set(path, content);
        setDiskSnapshotVersion((v) => v + 1);

        const baseline =
          diffRes?.original ??
          changeRec?.original ??
          baselinesRef.current.get(path) ??
          content;

        setOpenFiles((prev) =>
          prev.map((f) =>
            f.path === path
              ? {
                  ...f,
                  baselineContent: baseline,
                  diskContent: content,
                  draftContent: content,
                  dataUrl: fileRes.data_url,
                  mimeType: fileRes.mime_type || mimeType,
                  isBinary: false,
                  size: fileRes.size,
                  truncated: fileRes.truncated,
                  loading: false,
                  error: undefined,
                  patch: diffRes?.diff ?? changeRec?.diff ?? f.patch,
                  changeSource: changeRec?.source ?? f.changeSource,
                  agentName: changeRec?.agent ?? f.agentName,
                }
              : f
          )
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Cannot read file';
        if (changeRec?.diff || changeRec?.original) {
          setOpenFiles((prev) =>
            prev.map((f) =>
              f.path === path
                ? {
                    ...f,
                    baselineContent: changeRec.original ?? '',
                    diskContent: changeRec.modified ?? '',
                    draftContent: changeRec.modified ?? '',
                    loading: false,
                    error: undefined,
                    patch: changeRec.diff,
                  }
                : f
            )
          );
          return;
        }
        setOpenFiles((prev) =>
          prev.map((f) => (f.path === path ? { ...f, loading: false, error: msg } : f))
        );
      }
    },
    [config, project?.id, isLocalMode, openFiles, changeByPath, onActivateFileTab]
  );

  const reloadFile = useCallback(
    async (path: string) => {
      const isBinary = isBinaryPreviewFile(path);
      const mimeType = getFileMimeType(path);

      if (isLocalMode) {
        const localFile = localFilesMapRef.current.get(path);
        if (!localFile) return;
        if (isBinary) {
          const dataUrl = await readFileAsDataUrl(localFile);
          setOpenFiles((prev) =>
            prev.map((f) =>
              f.path === path ? { ...f, dataUrl, size: localFile.size, error: undefined } : f
            )
          );
          return;
        }
        const content = await localFile.text();
        diskCacheRef.current.set(path, content);
        setDiskSnapshotVersion((v) => v + 1);
        setOpenFiles((prev) =>
          prev.map((f) => {
            if (f.path !== path) return f;
            const wasClean = f.draftContent === f.diskContent;
            return {
              ...f,
              diskContent: content,
              draftContent: wasClean ? content : f.draftContent,
              error: undefined,
            };
          })
        );
        return;
      }

      if (!project?.id) return;
      if (isBinary) {
        const bin = await fetchProjectBinaryDataUrl(config, project.id, path, mimeType);
        setOpenFiles((prev) =>
          prev.map((f) =>
            f.path === path
              ? { ...f, dataUrl: bin.dataUrl, size: bin.size, error: bin.dataUrl ? undefined : bin.error }
              : f
          )
        );
        return;
      }

      try {
        const [fileRes, diffRes] = await Promise.all([
          getProjectFiles(config, project.id, path),
          getProjectFileDiff(config, project.id, path),
        ]);
        const content = fileRes.content ?? '';
        if (!baselinesRef.current.has(path)) {
          baselinesRef.current.set(path, diffRes?.original ?? content);
        }
        diskCacheRef.current.set(path, content);
        setDiskSnapshotVersion((v) => v + 1);

        setOpenFiles((prev) =>
          prev.map((f) => {
            if (f.path !== path) return f;
            const wasClean = f.draftContent === f.diskContent;
            return {
              ...f,
              baselineContent: diffRes?.original ?? f.baselineContent,
              diskContent: content,
              draftContent: wasClean ? content : f.draftContent,
              size: fileRes.size,
              truncated: fileRes.truncated,
              loading: false,
              error: undefined,
              patch: diffRes?.diff ?? f.patch,
            };
          })
        );
        void loadGitChanges();
      } catch (err) {
        setOpenFiles((prev) =>
          prev.map((f) =>
            f.path === path
              ? { ...f, error: err instanceof Error ? err.message : 'Reload failed' }
              : f
          )
        );
      }
    },
    [config, project?.id, isLocalMode, loadGitChanges]
  );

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

  const readFilePreview = useCallback(
    async (path: string): Promise<FileQuickLookData> => {
      const isBinary = isBinaryPreviewFile(path);
      const mimeType = getFileMimeType(path);

      // 1. Prefer an already-open tab so unsaved edits appear live without extra I/O
      const openTab = latestStateRef.current.openFiles.find((f) => f.path === path);
      if (openTab && !openTab.loading && (!openTab.error || openTab.dataUrl)) {
        return {
          path,
          content: openTab.draftContent,
          dataUrl: openTab.dataUrl,
          mimeType: openTab.mimeType || mimeType,
          isBinary: Boolean(openTab.isBinary),
          size: openTab.size,
          truncated: openTab.truncated,
          error: openTab.error,
        };
      }

      // 2. Return cached preview if available
      const cached = quickLookCacheRef.current.get(path);
      if (cached) return cached;

      const storeCache = (entry: FileQuickLookData): FileQuickLookData => {
        if (quickLookCacheRef.current.size >= 40) {
          const oldestKey = quickLookCacheRef.current.keys().next().value;
          if (oldestKey !== undefined) quickLookCacheRef.current.delete(oldestKey);
        }
        quickLookCacheRef.current.set(path, entry);
        return entry;
      };

      const changeRec = changeByPath.get(path);
      const MAX_QUICK_LOOK_BYTES = 32 * 1024;

      // 3. Local browser folder mode
      if (isLocalMode) {
        const localFile = localFilesMapRef.current.get(path);
        if (!localFile) {
          return {
            path,
            content: changeRec?.diff || changeRec?.original || '',
            mimeType,
            isBinary,
            error: changeRec?.diff || changeRec?.original ? undefined : 'File not found in selected folder',
          };
        }
        try {
          if (isBinary) {
            if (localFile.size > MAX_LOCAL_BINARY_BYTES) {
              return storeCache({
                path,
                content: '',
                mimeType: localFile.type || mimeType,
                isBinary: true,
                size: localFile.size,
                error: `File too large for quick preview (${(localFile.size / (1024 * 1024)).toFixed(1)} MB)`,
              });
            }
            const dataUrl = await readFileAsDataUrl(localFile);
            return storeCache({
              path,
              content: '',
              dataUrl,
              mimeType: localFile.type || mimeType,
              isBinary: true,
              size: localFile.size,
            });
          }
          const truncated = localFile.size > MAX_QUICK_LOOK_BYTES;
          const content = truncated
            ? await localFile.slice(0, MAX_QUICK_LOOK_BYTES).text()
            : await localFile.text();
          return storeCache({
            path,
            content,
            mimeType: localFile.type || mimeType,
            isBinary: false,
            size: localFile.size,
            truncated,
          });
        } catch (err) {
          return {
            path,
            content: '',
            mimeType,
            isBinary,
            error: err instanceof Error ? err.message : 'Unable to read file',
          };
        }
      }

      // 4. Gateway project mode
      if (!project?.id) {
        return {
          path,
          content: changeRec?.modified || changeRec?.original || changeRec?.diff || '',
          mimeType,
          isBinary,
          error:
            changeRec?.modified || changeRec?.original || changeRec?.diff
              ? undefined
              : 'No gateway project active',
        };
      }

      if (isBinary) {
        const bin = await fetchProjectBinaryDataUrl(config, project.id, path, mimeType);
        return storeCache({
          path,
          content: '',
          dataUrl: bin.dataUrl,
          mimeType,
          isBinary: true,
          size: bin.size,
          error: bin.dataUrl ? undefined : bin.error,
        });
      }

      try {
        const fileRes = await getProjectFiles(config, project.id, path);
        return storeCache({
          path,
          content: fileRes.content ?? '',
          dataUrl: fileRes.data_url,
          mimeType: fileRes.mime_type || mimeType,
          isBinary: false,
          size: fileRes.size,
          truncated: fileRes.truncated,
        });
      } catch (err) {
        if (changeRec?.diff || changeRec?.original) {
          return {
            path,
            content: changeRec.original || changeRec.diff || '',
            mimeType,
            isBinary: false,
          };
        }
        return {
          path,
          content: '',
          mimeType,
          isBinary: false,
          error: err instanceof Error ? err.message : 'Unable to preview file',
        };
      }
    },
    [config, project?.id, isLocalMode, changeByPath]
  );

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
