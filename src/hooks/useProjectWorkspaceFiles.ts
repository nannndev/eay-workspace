import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GatewayConfig, GatewayEvent, GatewayProject } from '../types/gateway';
import { inferStatusFromEvent, isFileMutationEvent, normalizeEventPath } from '../lib/fileEvents';
import {
  ProjectChangeRecord,
  ProjectFileEntry,
  ProjectGitActionType,
  ProjectGitBranch,
  ProjectGitCommit,
  ProjectSearchMatch,
  createProjectDir,
  deleteProjectEntry,
  fetchProjectBinaryDataUrl,
  generateAiCommitMessage,
  getProjectFileDiff,
  getProjectFiles,
  getProjectGitStatus,
  renameProjectEntry,
  runProjectGitAction,
  searchProjectFiles,
  writeProjectFile,
} from '../lib/gatewayClient';
import { computeLineDiff, formatUnifiedDiff, getDiffStats } from '../lib/diffEngine';
import { detectLanguage } from '../lib/codeHighlighter';
import {
  OpenEditorFile,
  getFileMimeType,
  isBinaryPreviewFile,
} from '../lib/fileIcons';

export type FileViewMode = 'code' | 'diff' | 'preview';

const IGNORED_LOCAL_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  '.next',
  'target',
  '__pycache__',
]);

const MAX_LOCAL_TEXT_BYTES = 512 * 1024;
const MAX_LOCAL_BINARY_BYTES = 15 * 1024 * 1024;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read binary file'));
    reader.readAsDataURL(file);
  });
}

function defaultViewModeForPath(path: string, preferDiff: boolean): FileViewMode {
  if (isBinaryPreviewFile(path)) return 'preview';
  if (preferDiff) return 'diff';
  const lang = detectLanguage(path);
  if (
    lang.previewKind === 'svg' ||
    lang.previewKind === 'csv' ||
    lang.previewKind === 'image' ||
    lang.previewKind === 'pdf' ||
    lang.previewKind === 'markdown'
  ) {
    return 'preview';
  }
  return 'code';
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
  gitMeta: { isGit: boolean; branch: string | null; ahead: number; behind: number };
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
  }) => Promise<boolean>;
  loadGitBranches?: () => Promise<ProjectGitBranch[]>;
  loadGitLog?: (limit?: number) => Promise<ProjectGitCommit[]>;
  showGitCommit?: (hash: string) => Promise<string>;
  generateCommitMessage?: () => Promise<string | null>;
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
  peekFilePath: string | null;
  fileViewModes: Record<string, FileViewMode>;
  handlePickLocalFolder: (e: React.ChangeEvent<HTMLInputElement>) => void;
  toggleDir: (path: string) => void;
  ensureDirLoaded?: (path: string) => void;
  collapseAllDirs: () => void;
  refreshAll: () => void;
  openFile: (path: string, options?: { preferDiff?: boolean; activateTab?: boolean }) => Promise<void>;
  selectWorkspaceTab: (tab: 'chat' | string) => void;
  closeFileTab: (path: string) => void;
  closeAllFileTabs: () => void;
  setFileViewMode: (path: string, mode: FileViewMode) => void;
  reloadFile: (path: string) => Promise<void>;
  updateDraft: (path: string, nextContent: string) => void;
  revertDraft: (path: string) => void;
  saveFile: (path: string, content: string) => Promise<{ saved: boolean; unsupported?: boolean; error?: string }>;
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

  const [gitChanges, setGitChanges] = useState<ProjectChangeRecord[]>([]);
  const [gitMeta, setGitMeta] = useState<{
    isGit: boolean;
    branch: string | null;
    ahead: number;
    behind: number;
  }>({ isGit: false, branch: null, ahead: 0, behind: 0 });
  const [gitBusy, setGitBusy] = useState(false);
  const [gitNotice, setGitNotice] = useState('');
  const [refreshingChanges, setRefreshingChanges] = useState(false);

  const [openFiles, setOpenFiles] = useState<OpenEditorFile[]>([]);
  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState<'chat' | string>('chat');
  const [peekFilePath, setPeekFilePath] = useState<string | null>(null);
  const [fileViewModes, setFileViewModes] = useState<Record<string, FileViewMode>>({});

  const baselinesRef = useRef<Map<string, string>>(new Map());
  const diskCacheRef = useRef<Map<string, string>>(new Map());
  const [diskSnapshotVersion, setDiskSnapshotVersion] = useState(0);

  const isLocalMode = Boolean(localFolderName);
  const hasGatewayRoot = Boolean(project?.id && project?.root);

  const loadDir = useCallback(
    async (path: string) => {
      if (!project?.id || !project?.root) return;
      if (path === '') setLoadingRoot(true);
      try {
        const res = await getProjectFiles(config, project.id, path);
        const sorted = [...(res.entries || [])].sort((a, b) => {
          if (a.dir !== b.dir) return a.dir ? -1 : 1;
          return a.name.localeCompare(b.name);
        });
        setDirs((d) => ({ ...d, [path]: sorted }));
        setError('');
        setGatewayFilesUnsupported(false);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Cannot read folder';
        if (msg.includes('404') || msg.includes('405')) {
          setGatewayFilesUnsupported(true);
          setError('');
        } else {
          setError(msg);
        }
      } finally {
        if (path === '') setLoadingRoot(false);
      }
    },
    [config, project?.id, project?.root]
  );

  const loadGitChanges = useCallback(async () => {
    if (!project?.id || !project?.root) return;
    setRefreshingChanges(true);
    try {
      const res = await getProjectGitStatus(config, project.id);
      if (res) {
        setGitChanges(res.changes);
        setGitMeta({
          isGit: res.isGit,
          branch: res.branch,
          ahead: res.ahead,
          behind: res.behind,
        });
      }
    } finally {
      setRefreshingChanges(false);
    }
  }, [config, project?.id, project?.root]);

  const runGitAction = useCallback(
    async (payload: {
      action: ProjectGitActionType;
      paths?: string[];
      message?: string;
      stage_all?: boolean;
      branch?: string;
      commit?: string;
      limit?: number;
    }): Promise<boolean> => {
      if (!project?.id || !project?.root) return false;
      setGitBusy(true);
      setGitNotice('');
      try {
        const res = await runProjectGitAction(config, project.id, payload);
        await loadGitChanges();
        if (
          payload.action === 'discard' ||
          payload.action === 'pull' ||
          payload.action === 'checkout' ||
          payload.action === 'create_branch' ||
          payload.action === 'stash' ||
          payload.action === 'stash_pop'
        ) {
          void loadDir('');
        }
        const summary = res.output ? res.output.split('\n')[0] : `${payload.action} succeeded`;
        setGitNotice(summary);
        return true;
      } catch (err) {
        setGitNotice(err instanceof Error ? err.message : `git ${payload.action} failed`);
        return false;
      } finally {
        setGitBusy(false);
      }
    },
    [config, project?.id, project?.root, loadGitChanges, loadDir]
  );

  const loadGitBranches = useCallback(async (): Promise<ProjectGitBranch[]> => {
    if (!project?.id || !project?.root) return [];
    try {
      const res = await runProjectGitAction(config, project.id, { action: 'branches' });
      return res.branches || [];
    } catch {
      return [];
    }
  }, [config, project?.id, project?.root]);

  const loadGitLog = useCallback(
    async (limit = 20): Promise<ProjectGitCommit[]> => {
      if (!project?.id || !project?.root) return [];
      try {
        const res = await runProjectGitAction(config, project.id, { action: 'log', limit });
        return res.commits || [];
      } catch {
        return [];
      }
    },
    [config, project?.id, project?.root]
  );

  const showGitCommit = useCallback(
    async (hash: string): Promise<string> => {
      if (!project?.id || !project?.root) return '';
      const res = await runProjectGitAction(config, project.id, {
        action: 'show_commit',
        commit: hash,
      });
      return res.output || '';
    },
    [config, project?.id, project?.root]
  );

  const generateCommitMessage = useCallback(async (): Promise<string | null> => {
    if (!project?.id || !project?.root) return null;
    setGitBusy(true);
    setGitNotice('');
    try {
      const diffRes = await runProjectGitAction(config, project.id, { action: 'diff_summary' });
      const diffText = (diffRes.output || '').trim();
      if (!diffText) {
        setGitNotice('No diff available to generate commit message');
        return null;
      }
      const msg = await generateAiCommitMessage(config, diffText);
      return msg;
    } catch (err) {
      setGitNotice(err instanceof Error ? err.message : 'Failed to generate commit message');
      return null;
    } finally {
      setGitBusy(false);
    }
  }, [config, project?.id, project?.root]);

  const reloadParentOf = useCallback(
    async (relPath: string) => {
      const norm = relPath.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
      const idx = norm.lastIndexOf('/');
      const parent = idx === -1 ? '' : norm.slice(0, idx);
      await loadDir(parent);
      if (parent !== '') void loadDir('');
    },
    [loadDir]
  );

  const createFile = useCallback(
    async (relPath: string): Promise<boolean> => {
      if (!project?.id || !project?.root) return false;
      const clean = relPath.trim().replace(/^\/+/, '');
      if (!clean) return false;
      try {
        await writeProjectFile(config, project.id, clean, '');
        await reloadParentOf(clean);
        void loadGitChanges();
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to create file');
        return false;
      }
    },
    [config, project?.id, project?.root, reloadParentOf, loadGitChanges]
  );

  const createFolder = useCallback(
    async (relPath: string): Promise<boolean> => {
      if (!project?.id || !project?.root) return false;
      const clean = relPath.trim().replace(/^\/+/, '');
      if (!clean) return false;
      try {
        await createProjectDir(config, project.id, clean);
        await reloadParentOf(clean);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to create folder');
        return false;
      }
    },
    [config, project?.id, project?.root, reloadParentOf]
  );

  const renameEntry = useCallback(
    async (fromPath: string, toPath: string): Promise<boolean> => {
      if (!project?.id || !project?.root) return false;
      const from = fromPath.trim().replace(/^\/+/, '');
      const to = toPath.trim().replace(/^\/+/, '');
      if (!from || !to || from === to) return false;
      try {
        await renameProjectEntry(config, project.id, from, to);
        setOpenFiles((prev) =>
          prev.map((f) => (f.path === from ? { ...f, path: to } : f))
        );
        setActiveWorkspaceTab((prev) => (prev === from ? to : prev));
        await reloadParentOf(from);
        await reloadParentOf(to);
        void loadGitChanges();
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to rename');
        return false;
      }
    },
    [config, project?.id, project?.root, reloadParentOf, loadGitChanges]
  );

  const deleteEntry = useCallback(
    async (relPath: string, isDir: boolean): Promise<boolean> => {
      if (!project?.id || !project?.root) return false;
      const clean = relPath.trim().replace(/^\/+/, '');
      if (!clean) return false;
      try {
        await deleteProjectEntry(config, project.id, clean, isDir);
        setOpenFiles((prev) =>
          prev.filter((f) => f.path !== clean && !f.path.startsWith(`${clean}/`))
        );
        setActiveWorkspaceTab((prev) =>
          prev === clean || prev.startsWith(`${clean}/`) ? 'chat' : prev
        );
        await reloadParentOf(clean);
        void loadGitChanges();
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to delete');
        return false;
      }
    },
    [config, project?.id, project?.root, reloadParentOf, loadGitChanges]
  );

  const searchFiles = useCallback(
    async (
      query: string,
      caseInsensitive = true
    ): Promise<{ matches: ProjectSearchMatch[]; truncated: boolean }> => {
      if (!project?.id || !project?.root || !query.trim()) {
        return { matches: [], truncated: false };
      }
      const res = await searchProjectFiles(config, project.id, {
        q: query.trim(),
        caseInsensitive,
        limit: 150,
      });
      return { matches: res.matches || [], truncated: Boolean(res.truncated) };
    },
    [config, project?.id, project?.root]
  );

  // Reset state when switching gateway projects
  useEffect(() => {
    if (localFolderName && !project?.root) return;
    setDirs({});
    setExpanded(new Set());
    setOpenFiles([]);
    setActiveWorkspaceTab('chat');
    setPeekFilePath(null);
    setFileViewModes({});
    setGitChanges([]);
    setGitMeta({ isGit: false, branch: null, ahead: 0, behind: 0 });
    setGitNotice('');
    setError('');
    setGatewayFilesUnsupported(false);
    baselinesRef.current.clear();
    diskCacheRef.current.clear();
    setDiskSnapshotVersion(0);
    if (project?.id && project?.root) {
      setLocalFolderName(null);
      localFilesMapRef.current.clear();
      loadDir('');
      loadGitChanges();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.id, project?.root, loadDir, loadGitChanges]);

  // Keep git status fresh while a gateway project is open and tab is visible
  useEffect(() => {
    if (!project?.id || !project?.root || isLocalMode) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadGitChanges();
      }
    }, 12_000);
    return () => window.clearInterval(id);
  }, [project?.id, project?.root, isLocalMode, loadGitChanges]);

  const handlePickLocalFolder = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files;
    if (!list || list.length === 0) return;

    const dirMap = new Map<string, Map<string, ProjectFileEntry>>();
    const fileMap = new Map<string, File>();
    let rootName = 'Local Folder';

    const ensureEntry = (parent: string, name: string, dir: boolean) => {
      if (!dirMap.has(parent)) dirMap.set(parent, new Map());
      const bucket = dirMap.get(parent)!;
      if (!bucket.has(name)) bucket.set(name, { name, dir });
    };

    for (let i = 0; i < list.length; i++) {
      const file = list[i];
      const relRaw = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
      const parts = relRaw.split('/').filter(Boolean);
      if (parts.length === 0) continue;

      if (i === 0 && parts.length > 1) {
        rootName = parts[0];
      }
      const trimmed = parts.length > 1 ? parts.slice(1) : parts;
      if (trimmed.some((seg) => IGNORED_LOCAL_DIRS.has(seg))) continue;

      const relPath = trimmed.join('/');
      fileMap.set(relPath, file);

      let parent = '';
      for (let p = 0; p < trimmed.length; p++) {
        const seg = trimmed[p];
        const isDir = p < trimmed.length - 1;
        ensureEntry(parent, seg, isDir);
        parent = parent ? `${parent}/${seg}` : seg;
      }
    }

    const nextDirs: Record<string, ProjectFileEntry[]> = {};
    dirMap.forEach((entriesMap, dirPath) => {
      nextDirs[dirPath] = Array.from(entriesMap.values()).sort((a, b) => {
        if (a.dir !== b.dir) return a.dir ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
    });

    localFilesMapRef.current = fileMap;
    baselinesRef.current.clear();
    diskCacheRef.current.clear();
    setLocalFolderName(rootName);
    setDirs(nextDirs);
    setExpanded(new Set());
    setOpenFiles([]);
    setActiveWorkspaceTab('chat');
    setPeekFilePath(null);
    setFileViewModes({});
    setError('');
    setGatewayFilesUnsupported(false);
    setDiskSnapshotVersion((v) => v + 1);
    e.target.value = '';
  }, []);

  const mergedChanges = useMemo<ProjectChangeRecord[]>(() => {
    const map = new Map<string, ProjectChangeRecord>();

    for (const chg of gitChanges) {
      map.set(chg.path, { ...chg });
    }

    for (let i = liveEvents.length - 1; i >= 0; i--) {
      const ev = liveEvents[i];
      if (!isFileMutationEvent(ev)) continue;
      const rawFile = String(ev.meta?.file || '');
      let relPath = normalizeEventPath(rawFile, project?.root);
      if (!relPath) continue;
      if (
        project?.root &&
        (rawFile.startsWith('/') || /^[A-Za-z]:[\\/]/.test(rawFile)) &&
        !rawFile.replace(/\\/g, '/').startsWith(project.root.replace(/\\/g, '/').replace(/\/+$/, ''))
      ) {
        continue;
      }

      // Gateway SSE tool events often emit basename-only paths (e.g. "PlayerInteraction.tsx"
      // instead of "components/PlayerInteraction.tsx"). When real git status is active,
      // reconcile basename-only events onto the matching git path and skip phantom root duplicates.
      if (!relPath.includes('/') && !map.has(relPath)) {
        const gitMatch = gitChanges.find(
          (g) => g.path.split('/').pop()?.toLowerCase() === relPath.toLowerCase()
        );
        if (gitMatch) {
          relPath = gitMatch.path;
        } else if (gitMeta.isGit) {
          const existsAtRoot = (dirs[''] || []).some(
            (e) => !e.dir && e.name.toLowerCase() === relPath.toLowerCase()
          );
          if (!existsAtRoot) continue;
        }
      }

      const prev = map.get(relPath);
      const added = typeof ev.meta?.added === 'number' ? ev.meta.added : prev?.added;
      const removed = typeof ev.meta?.removed === 'number' ? ev.meta.removed : prev?.removed;
      const diff =
        typeof ev.meta?.diff === 'string'
          ? ev.meta.diff
          : typeof ev.meta?.patch === 'string'
          ? ev.meta.patch
          : prev?.diff;
      const original =
        typeof ev.meta?.old_content === 'string' ? ev.meta.old_content : prev?.original;
      const modified =
        typeof ev.meta?.new_content === 'string' ? ev.meta.new_content : prev?.modified;

      map.set(relPath, {
        path: relPath,
        status: prev?.status || inferStatusFromEvent(ev),
        added,
        removed,
        diff,
        original,
        modified,
        updatedAt: ev.ts ? ev.ts * 1000 : Date.now(),
        source: prev?.source === 'git' ? 'git' : 'agent',
        agent: ev.agent || prev?.agent,
      });
    }

    void diskSnapshotVersion;
    baselinesRef.current.forEach((baseline, path) => {
      const latestDisk = diskCacheRef.current.get(path);
      if (latestDisk !== undefined && latestDisk !== baseline) {
        const stats = getDiffStats(computeLineDiff(baseline, latestDisk));
        const prev = map.get(path);
        map.set(path, {
          path,
          status: prev?.status || 'M',
          added: stats.added,
          removed: stats.removed,
          original: baseline,
          modified: latestDisk,
          diff: prev?.diff,
          updatedAt: Date.now(),
          source: prev?.source || 'disk',
          agent: prev?.agent,
        });
      }
    });

    for (const f of openFiles) {
      if (f.isBinary) continue;
      if (f.draftContent !== f.diskContent || f.draftContent !== f.baselineContent) {
        const base = f.baselineContent;
        const stats = getDiffStats(computeLineDiff(base, f.draftContent));
        if (stats.changed) {
          const prev = map.get(f.path);
          map.set(f.path, {
            path: f.path,
            status: prev?.status || 'M',
            added: stats.added,
            removed: stats.removed,
            original: base,
            modified: f.draftContent,
            updatedAt: Date.now(),
            source: f.draftContent !== f.diskContent ? 'local' : prev?.source || 'disk',
            agent: prev?.agent,
          });
        }
      }
    }

    return Array.from(map.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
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

      setPeekFilePath(path);
      setFileViewModes((prev) => ({
        ...prev,
        [path]: preferDiff && !isBinary ? 'diff' : prev[path] || defaultViewModeForPath(path, preferDiff),
      }));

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

      // Local browser folder mode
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

      // Gateway mode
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
        loadGitChanges();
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

  // Auto-refresh open files when a matching agent mutation event arrives via SSE
  const lastEventIdRef = useRef<string | null>(null);
  useEffect(() => {
    const latest = liveEvents[0];
    if (!latest) return;
    const key = `${latest.id || ''}_${latest.ts || ''}_${latest.meta?.file || ''}`;
    if (key === lastEventIdRef.current) return;
    lastEventIdRef.current = key;

    if (isFileMutationEvent(latest) && latest.meta?.file) {
      const rel = normalizeEventPath(String(latest.meta.file), project?.root);
      if (baselinesRef.current.has(rel)) {
        void reloadFile(rel);
      } else {
        void loadGitChanges();
      }
    }
  }, [liveEvents, project?.root, reloadFile, loadGitChanges]);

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
        loadGitChanges();
      }
      return res;
    },
    [config, project?.id, isLocalMode, loadGitChanges]
  );

  const closeFileTab = useCallback(
    (path: string) => {
      setOpenFiles((prev) => {
        const idx = prev.findIndex((f) => f.path === path);
        const next = prev.filter((f) => f.path !== path);
        if (activeWorkspaceTab === path) {
          const fallback = next[Math.min(idx, next.length - 1)]?.path ?? 'chat';
          setActiveWorkspaceTab(fallback);
        }
        if (peekFilePath === path) {
          setPeekFilePath(next[next.length - 1]?.path ?? null);
        }
        return next;
      });
    },
    [activeWorkspaceTab, peekFilePath]
  );

  const closeAllFileTabs = useCallback(() => {
    setOpenFiles([]);
    setActiveWorkspaceTab('chat');
    setPeekFilePath(null);
  }, []);

  const toggleDir = useCallback(
    (path: string) => {
      setExpanded((prev) => {
        const next = new Set(prev);
        if (next.has(path)) next.delete(path);
        else {
          next.add(path);
          if (!isLocalMode && !dirs[path]) void loadDir(path);
        }
        return next;
      });
    },
    [isLocalMode, dirs, loadDir]
  );

  const ensureDirLoaded = useCallback(
    (path: string) => {
      if (!isLocalMode && !dirs[path]) {
        void loadDir(path);
      }
    },
    [isLocalMode, dirs, loadDir]
  );

  const collapseAllDirs = useCallback(() => setExpanded(new Set()), []);

  const refreshAll = useCallback(() => {
    if (isLocalMode) return;
    setDirs({});
    void loadDir('');
    expanded.forEach((p) => void loadDir(p));
    void loadGitChanges();
  }, [isLocalMode, loadDir, expanded, loadGitChanges]);

  const buildCombinedPatch = useCallback(() => {
    const patches: string[] = [];
    for (const chg of mergedChanges) {
      if (chg.diff) {
        patches.push(chg.diff);
      } else if (chg.original !== undefined && chg.modified !== undefined) {
        patches.push(formatUnifiedDiff(chg.path, chg.original, chg.modified));
      } else {
        patches.push(`# ${chg.status} ${chg.path} (+${chg.added ?? 0} -${chg.removed ?? 0})`);
      }
    }
    return patches.join('\n\n');
  }, [mergedChanges]);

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
    clearGitNotice: () => setGitNotice(''),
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
    peekFilePath,
    fileViewModes,
    handlePickLocalFolder,
    toggleDir,
    ensureDirLoaded,
    collapseAllDirs,
    refreshAll,
    openFile,
    selectWorkspaceTab: setActiveWorkspaceTab,
    closeFileTab,
    closeAllFileTabs,
    setFileViewMode,
    reloadFile,
    updateDraft,
    revertDraft,
    saveFile,
    buildCombinedPatch,
  };
}
