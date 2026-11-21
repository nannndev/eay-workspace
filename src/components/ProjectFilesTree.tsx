import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  FileDiff,
  Folder,
  FolderOpen,
  FolderUp,
  GitCompare,
  Maximize2,
  Minimize2,
  RefreshCw,
  Search,
  SendHorizontal,
  X,
} from 'lucide-react';
import { CanvasArtifact, GatewayConfig, GatewayEvent, GatewayProject } from '../types/gateway';
import {
  ProjectChangeRecord,
  ProjectChangeStatus,
  ProjectFileEntry,
  getProjectChanges,
  getProjectFileDiff,
  getProjectFiles,
  writeProjectFile,
} from '../lib/gatewayClient';
import {
  TokenType,
  detectLanguage,
  isCodeLanguage,
  tokenizeCodeLines,
} from '../lib/codeHighlighter';
import { computeLineDiff, formatUnifiedDiff, getDiffStats } from '../lib/diffEngine';
import { FileEditorModal, OpenEditorFile, renderFileIcon } from './FileEditorModal';

interface Props {
  config: GatewayConfig;
  project: GatewayProject | null;
  liveEvents?: GatewayEvent[];
  onOpenInCanvas?: (artifact: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
  onSendToChat?: (payload: { prompt: string; title?: string }) => void;
  onChangesCountChange?: (count: number) => void;
  onOpenProjectModal?: () => void;
}

const IGNORED_LOCAL_DIRS = new Set(['node_modules', '.git', 'dist', '.next', 'target', '__pycache__']);
const INLINE_PREVIEW_MAX_LINES = 100;

const PREVIEW_TOKEN_CLASSES: Record<TokenType, string> = {
  plain: 'text-[var(--text-primary)]',
  keyword: 'text-[var(--syn-keyword)]',
  string: 'text-[var(--syn-string)]',
  comment: 'text-[var(--syn-comment)] italic',
  number: 'text-[var(--syn-number)]',
  type: 'text-[var(--syn-type)]',
  function: 'text-[var(--syn-function)]',
  property: 'text-[var(--syn-property)]',
  tag: 'text-[var(--syn-tag)]',
  attr: 'text-[var(--syn-attr)]',
  operator: 'text-[var(--syn-operator)]',
};

/** Normalize an event file path to a project-relative path when possible */
function normalizeEventPath(rawFile: string, projectRoot?: string): string {
  const clean = rawFile.trim().replace(/\\/g, '/');
  if (!projectRoot) return clean.replace(/^\.\//, '');
  const rootClean = projectRoot.trim().replace(/\\/g, '/').replace(/\/+$/, '');
  if (clean.startsWith(`${rootClean}/`)) {
    return clean.slice(rootClean.length + 1);
  }
  return clean.replace(/^\.\//, '');
}

function isFileMutationEvent(ev: GatewayEvent): boolean {
  const meta = ev.meta;
  if (!meta?.file || typeof meta.file !== 'string') return false;
  const action = String(meta.action || '').toLowerCase();
  const tool = String(meta.tool || '').toLowerCase();
  if (typeof meta.added === 'number' || typeof meta.removed === 'number') return true;
  if (typeof meta.diff === 'string' || typeof meta.patch === 'string') return true;
  if (
    ['edit', 'write', 'create', 'delete', 'remove', 'patch', 'update', 'modify', 'save'].some((k) =>
      action.includes(k)
    )
  ) {
    return true;
  }
  if (
    ['write', 'edit', 'patch', 'replace', 'create', 'delete', 'save'].some((k) =>
      tool.includes(k)
    )
  ) {
    return true;
  }
  return false;
}

function inferStatusFromEvent(ev: GatewayEvent): ProjectChangeStatus {
  const action = String(ev.meta?.action || '').toLowerCase();
  const tool = String(ev.meta?.tool || '').toLowerCase();
  if (action.includes('create') || action.includes('add') || tool.includes('create')) return 'A';
  if (action.includes('delete') || action.includes('remove') || tool.includes('delete')) return 'D';
  return 'M';
}

/** IDE-grade Project Explorer & Changes sidebar with multi-tab code editor & diff viewer. */
export const ProjectFilesTree: React.FC<Props> = ({
  config,
  project,
  liveEvents = [],
  onOpenInCanvas,
  onSendToChat,
  onChangesCountChange,
  onOpenProjectModal,
}) => {
  const [sidebarTab, setSidebarTab] = useState<'files' | 'changes'>('files');
  const [dirs, setDirs] = useState<Record<string, ProjectFileEntry[]>>({});
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [filterQuery, setFilterQuery] = useState('');
  const [error, setError] = useState('');
  const [gatewayFilesUnsupported, setGatewayFilesUnsupported] = useState(false);
  const [loadingRoot, setLoadingRoot] = useState(false);

  // Local browser folder fallback (works even when gateway doesn't expose /files)
  const [localFolderName, setLocalFolderName] = useState<string | null>(null);
  const localFilesMapRef = useRef<Map<string, File>>(new Map());
  const folderInputRef = useRef<HTMLInputElement>(null);

  // Gateway git changes (if supported by gateway)
  const [gitChanges, setGitChanges] = useState<ProjectChangeRecord[]>([]);
  const [refreshingChanges, setRefreshingChanges] = useState(false);

  // Open editor tabs & baseline snapshots for real diff tracking
  const [openFiles, setOpenFiles] = useState<OpenEditorFile[]>([]);
  const [activePath, setActivePath] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorInitialMode, setEditorInitialMode] = useState<'code' | 'diff' | 'preview'>('code');
  const [inlinePreviewExpanded, setInlinePreviewExpanded] = useState(true);
  const [copiedAllDiff, setCopiedAllDiff] = useState(false);

  // Persist first-seen baseline per file path across tab closes within this project session
  const baselinesRef = useRef<Map<string, string>>(new Map());
  const diskCacheRef = useRef<Map<string, string>>(new Map());
  const [diskSnapshotVersion, setDiskSnapshotVersion] = useState(0);

  const isLocalMode = Boolean(localFolderName);
  const hasGatewayRoot = Boolean(project?.id && project?.root);

  // Set non-standard webkitdirectory attribute cleanly on file input
  useEffect(() => {
    const el = folderInputRef.current;
    if (el) {
      el.setAttribute('webkitdirectory', '');
      el.setAttribute('directory', '');
    }
  }, []);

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
      const res = await getProjectChanges(config, project.id);
      if (res) setGitChanges(res);
    } finally {
      setRefreshingChanges(false);
    }
  }, [config, project?.id, project?.root]);

  // Reset state when switching gateway projects
  useEffect(() => {
    if (localFolderName && !project?.root) return;
    setDirs({});
    setExpanded(new Set());
    setOpenFiles([]);
    setActivePath(null);
    setEditorOpen(false);
    setGitChanges([]);
    setFilterQuery('');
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
  }, [project?.id, project?.root, loadDir, loadGitChanges]);

  // Load a folder directly from the user's machine via browser directory picker
  const handlePickLocalFolder = (e: React.ChangeEvent<HTMLInputElement>) => {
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
    setActivePath(null);
    setEditorOpen(false);
    setError('');
    setGatewayFilesUnsupported(false);
    setDiskSnapshotVersion((v) => v + 1);
    e.target.value = '';
  };

  // Aggregate changes from: (1) gateway git changes, (2) live SSE agent edit events, (3) disk diffs, (4) local editor drafts
  const mergedChanges = useMemo<ProjectChangeRecord[]>(() => {
    const map = new Map<string, ProjectChangeRecord>();

    // 1. Gateway git/working-tree changes
    for (const chg of gitChanges) {
      map.set(chg.path, { ...chg });
    }

    // 2. Live SSE agent file edit events
    for (let i = liveEvents.length - 1; i >= 0; i--) {
      const ev = liveEvents[i];
      if (!isFileMutationEvent(ev)) continue;
      const rawFile = String(ev.meta?.file || '');
      const relPath = normalizeEventPath(rawFile, project?.root);
      if (!relPath) continue;
      if (
        project?.root &&
        (rawFile.startsWith('/') || /^[A-Za-z]:[\\/]/.test(rawFile)) &&
        !rawFile.replace(/\\/g, '/').startsWith(project.root.replace(/\\/g, '/').replace(/\/+$/, ''))
      ) {
        continue;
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

    // 3. Disk snapshot diffs (baseline vs latest disk read)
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

    // 4. Local in-editor draft edits
    for (const f of openFiles) {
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
  }, [gitChanges, liveEvents, project?.root, openFiles, diskSnapshotVersion]);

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

  // Open a file into the inline preview and optionally the multi-tab IDE editor modal
  const openFileInEditor = useCallback(
    async (path: string, preferDiff = false, showModal = true) => {
      setActivePath(path);
      setEditorInitialMode(preferDiff ? 'diff' : 'code');
      setInlinePreviewExpanded(true);
      if (showModal) {
        setEditorOpen(true);
      }

      const existing = openFiles.find((f) => f.path === path);
      if (existing && !existing.error) {
        if (!isLocalMode && project?.id && preferDiff && !existing.patch) {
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

      // Insert loading placeholder tab immediately
      setOpenFiles((prev) => {
        if (prev.some((f) => f.path === path)) {
          return prev.map((f) => (f.path === path ? { ...f, loading: true, error: undefined } : f));
        }
        return [
          ...prev,
          {
            path,
            baselineContent: changeRec?.original ?? '',
            diskContent: '',
            draftContent: '',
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
          const maxBytes = 256 * 1024;
          const truncated = localFile.size > maxBytes;
          const content = truncated
            ? await localFile.slice(0, maxBytes).text()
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

      // Gateway project file mode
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
                  error: changeRec?.diff || changeRec?.modified ? undefined : 'No gateway project active',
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
    [config, project?.id, isLocalMode, openFiles, changeByPath]
  );

  const handleReloadFile = useCallback(
    async (path: string) => {
      if (isLocalMode) {
        const localFile = localFilesMapRef.current.get(path);
        if (!localFile) return;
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

  // Auto-refresh cached files when a matching agent mutation event arrives via SSE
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
        handleReloadFile(rel);
      } else {
        loadGitChanges();
      }
    }
  }, [liveEvents, project?.root, handleReloadFile, loadGitChanges]);

  const handleUpdateDraft = useCallback((path: string, nextContent: string) => {
    setOpenFiles((prev) =>
      prev.map((f) => (f.path === path ? { ...f, draftContent: nextContent } : f))
    );
  }, []);

  const handleRevertDraft = useCallback((path: string) => {
    setOpenFiles((prev) =>
      prev.map((f) => (f.path === path ? { ...f, draftContent: f.diskContent } : f))
    );
  }, []);

  const handleSaveFile = useCallback(
    async (path: string, content: string) => {
      if (isLocalMode || !project?.id) {
        return { saved: false, unsupported: true };
      }
      const res = await writeProjectFile(config, project.id, path, content);
      if (res.saved) {
        diskCacheRef.current.set(path, content);
        setDiskSnapshotVersion((v) => v + 1);
        setOpenFiles((prev) =>
          prev.map((f) => (f.path === path ? { ...f, diskContent: content, draftContent: content } : f))
        );
        loadGitChanges();
      }
      return res;
    },
    [config, project?.id, isLocalMode, loadGitChanges]
  );

  const handleCloseTab = useCallback(
    (path: string) => {
      setOpenFiles((prev) => {
        const next = prev.filter((f) => f.path !== path);
        if (activePath === path) {
          setActivePath(next[next.length - 1]?.path ?? null);
          if (next.length === 0) setEditorOpen(false);
        }
        return next;
      });
    },
    [activePath]
  );

  const toggleDir = (path: string) => {
    const next = new Set(expanded);
    if (next.has(path)) next.delete(path);
    else {
      next.add(path);
      if (!isLocalMode && !dirs[path]) loadDir(path);
    }
    setExpanded(next);
  };

  const handleRefreshAll = () => {
    if (isLocalMode) {
      folderInputRef.current?.click();
      return;
    }
    setDirs({});
    loadDir('');
    expanded.forEach((p) => loadDir(p));
    loadGitChanges();
  };

  const buildCombinedPatch = () => {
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
  };

  const handleCopyAllDiffs = () => {
    const text = buildCombinedPatch();
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedAllDiff(true);
    window.setTimeout(() => setCopiedAllDiff(false), 1600);
  };

  const handleReviewAllWithAi = () => {
    if (!onSendToChat || mergedChanges.length === 0) return;
    const summary = mergedChanges
      .map((c) => `- ${c.status} \`${c.path}\` (+${c.added ?? 0} -${c.removed ?? 0})`)
      .join('\n');
    const patch = buildCombinedPatch().slice(0, 12000);
    onSendToChat({
      title: `${displayTitle} changes`,
      prompt: `Review the current changes in **${displayTitle}**:\n\n${summary}\n\n\`\`\`diff\n${patch}\n\`\`\`\n\nSummarize the changes and highlight any potential bugs or edge cases.`,
    });
  };

  const q = filterQuery.trim().toLowerCase();

  const matchesFilter = (entryPath: string, isDir: boolean): boolean => {
    if (!q) return true;
    if (entryPath.toLowerCase().includes(q)) return true;
    if (!isDir) return false;
    const children = dirs[entryPath];
    if (!children) return false;
    return children.some((c) => matchesFilter(`${entryPath}/${c.name}`, c.dir));
  };

  const renderDir = (path: string, depth: number): React.ReactNode =>
    (dirs[path] || [])
      .filter((e) => {
        const child = path ? `${path}/${e.name}` : e.name;
        return matchesFilter(child, e.dir);
      })
      .map((e) => {
        const child = path ? `${path}/${e.name}` : e.name;
        const isOpen = expanded.has(child);
        const isActiveInEditor = activePath === child;
        const openTab = openFiles.find((f) => f.path === child);
        const isDirty = openTab ? openTab.draftContent !== openTab.diskContent : false;
        const chg = changeByPath.get(child);

        return (
          <React.Fragment key={child}>
            <div
              style={{ paddingLeft: 6 + depth * 12 }}
              className={`group w-full flex items-center gap-1 pr-1.5 py-[3px] text-[11.5px] rounded-[var(--radius-sm)] transition-colors ${
                isActiveInEditor
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              }`}
              title={child}
            >
              <button
                type="button"
                onClick={() => (e.dir ? toggleDir(child) : openFileInEditor(child, false, true))}
                className="flex-1 min-w-0 flex items-center gap-1.5 py-[1px] text-left"
              >
                {e.dir ? (
                  isOpen ? (
                    <ChevronDown className="w-3 h-3 shrink-0 text-[var(--text-muted)]" />
                  ) : (
                    <ChevronRight className="w-3 h-3 shrink-0 text-[var(--text-muted)]" />
                  )
                ) : (
                  <span className="w-3 shrink-0" />
                )}
                {e.dir ? (
                  isOpen ? (
                    <FolderOpen className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                  ) : (
                    <Folder className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                  )
                ) : (
                  renderFileIcon(child, 'w-3.5 h-3.5 shrink-0')
                )}
                <span
                  className={`truncate flex-1 min-w-0 ${
                    chg?.status === 'D' ? 'line-through opacity-60' : ''
                  }`}
                >
                  {e.name}
                </span>
              </button>
              {!e.dir && (
                <button
                  type="button"
                  onClick={() => openFileInEditor(child, false, false)}
                  title={`Quick preview ${e.name}`}
                  aria-label={`Quick preview ${e.name}`}
                  className={`p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-opacity shrink-0 ${
                    isActiveInEditor && !editorOpen
                      ? 'opacity-100 text-[var(--text-primary)]'
                      : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
                  }`}
                >
                  <Eye className="w-3 h-3" />
                </button>
              )}
              {!e.dir && (isDirty || chg) && (
                <span
                  className={`font-mono text-[10px] font-semibold shrink-0 pr-0.5 ${
                    isDirty
                      ? 'text-amber-400'
                      : chg?.status === 'A'
                      ? 'text-emerald-400'
                      : chg?.status === 'D'
                      ? 'text-red-400'
                      : 'text-amber-400'
                  }`}
                >
                  {isDirty ? '●' : chg?.status}
                </span>
              )}
            </div>
            {e.dir && isOpen && renderDir(child, depth + 1)}
          </React.Fragment>
        );
      });

  const filteredChanges = useMemo(() => {
    if (!q) return mergedChanges;
    return mergedChanges.filter((c) => c.path.toLowerCase().includes(q));
  }, [mergedChanges, q]);

  const activePreviewFile = useMemo(
    () => openFiles.find((f) => f.path === activePath) || openFiles[openFiles.length - 1] || null,
    [openFiles, activePath]
  );

  const previewLangInfo = useMemo(
    () => detectLanguage(activePreviewFile?.path || ''),
    [activePreviewFile?.path]
  );

  const previewIsCode = isCodeLanguage(previewLangInfo.id);

  const previewData = useMemo(() => {
    if (!activePreviewFile || activePreviewFile.loading || activePreviewFile.error) {
      return { totalLines: 0, visibleLines: [] as string[], tokenized: [] as ReturnType<typeof tokenizeCodeLines> };
    }
    const allLines = activePreviewFile.draftContent.replace(/\r\n/g, '\n').split('\n');
    const visibleLines = allLines.slice(0, INLINE_PREVIEW_MAX_LINES);
    const tokenized = previewIsCode ? tokenizeCodeLines(visibleLines, previewLangInfo.id) : [];
    return { totalLines: allLines.length, visibleLines, tokenized };
  }, [activePreviewFile, previewIsCode, previewLangInfo.id]);

  const displayTitle =
    localFolderName ||
    project?.root?.split(/[\\/]/).filter(Boolean).pop() ||
    project?.name ||
    'Explorer';

  const hasLoadedTree = Boolean(dirs[''] && dirs[''].length > 0);

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Hidden browser folder picker input */}
      <input
        ref={folderInputRef}
        type="file"
        multiple
        onChange={handlePickLocalFolder}
        className="hidden"
      />

      {/* Header: Project folder & quick actions */}
      <div className="flex items-center justify-between gap-1.5 px-1 pb-2">
        <span
          className="text-[11px] font-medium text-[var(--text-primary)] truncate"
          title={localFolderName ? `Local folder: ${localFolderName}` : project?.root || 'Explorer'}
        >
          {displayTitle}
        </span>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => folderInputRef.current?.click()}
            title="Open a local folder in browser"
            aria-label="Open local folder"
            className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
          >
            <FolderUp className="w-3 h-3" />
          </button>
          {openFiles.length > 0 && (
            <button
              type="button"
              onClick={() => setEditorOpen(true)}
              title={`Re-open editor (${openFiles.length} open)`}
              className="p-1 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <Maximize2 className="w-3 h-3" />
            </button>
          )}
          {sidebarTab === 'files' && expanded.size > 0 && (
            <button
              type="button"
              onClick={() => setExpanded(new Set())}
              title="Collapse all folders"
              aria-label="Collapse all folders"
              className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <Minimize2 className="w-3 h-3" />
            </button>
          )}
          {hasGatewayRoot && !isLocalMode && (
            <button
              type="button"
              onClick={handleRefreshAll}
              title="Refresh files & changes"
              aria-label="Refresh files and changes"
              className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <RefreshCw
                className={`w-3 h-3 ${loadingRoot || refreshingChanges ? 'animate-spin' : ''}`}
              />
            </button>
          )}
        </div>
      </div>

      {/* Segmented Switcher: Files | Changes */}
      <div className="flex items-center gap-0.5 p-0.5 mb-2 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={() => setSidebarTab('files')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1 text-[11px] font-medium rounded-[calc(var(--radius-sm)-2px)] transition-colors whitespace-nowrap ${
            sidebarTab === 'files'
              ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Folder className="w-3 h-3" />
          <span>Files</span>
        </button>
        <button
          type="button"
          onClick={() => setSidebarTab('changes')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-1 text-[11px] font-medium rounded-[calc(var(--radius-sm)-2px)] transition-colors whitespace-nowrap ${
            sidebarTab === 'changes'
              ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <GitCompare className="w-3 h-3" />
          <span>Changes</span>
          {mergedChanges.length > 0 && (
            <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
              {mergedChanges.length}
            </span>
          )}
        </button>
      </div>

      {/* Quick Filter Input */}
      {(hasLoadedTree || mergedChanges.length > 0) && (
        <div className="relative mb-2">
          <Search className="w-3 h-3 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder={sidebarTab === 'files' ? 'Filter files...' : 'Filter changes...'}
            className="w-full pl-7 pr-6 py-1 text-[11px] rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--border-strong)]"
          />
          {filterQuery && (
            <button
              type="button"
              onClick={() => setFilterQuery('')}
              aria-label="Clear filter"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      )}

      {/* Tab Body */}
      {sidebarTab === 'files' ? (
        <div className="flex-1 min-h-0 overflow-y-auto space-y-[1px]">
          {error && <p className="px-1.5 py-1 text-[11px] text-red-400 m-0">{error}</p>}

          {!isLocalMode && (!hasGatewayRoot || gatewayFilesUnsupported) ? (
            <div className="px-2 py-5 text-center space-y-3">
              <div className="w-9 h-9 mx-auto rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-center justify-center">
                <FolderOpen className="w-4 h-4 text-[var(--text-muted)]" />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-medium text-[var(--text-primary)] m-0">
                  {gatewayFilesUnsupported ? 'Gateway file API unavailable' : 'No folder open'}
                </p>
                <p className="text-[11px] text-[var(--text-muted)] m-0 leading-relaxed">
                  {gatewayFilesUnsupported
                    ? 'Connected gateway does not expose /projects/:id/files yet. Open a local folder in your browser to preview & diff files.'
                    : 'Open a local folder in your browser or link a project folder via eay-gateway to preview code & review changes.'}
                </p>
              </div>
              <div className="flex flex-col gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => folderInputRef.current?.click()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity"
                >
                  <FolderUp className="w-3.5 h-3.5" />
                  <span>Open Local Folder</span>
                </button>
                {onOpenProjectModal && !hasGatewayRoot && (
                  <button
                    type="button"
                    onClick={onOpenProjectModal}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    <span>Link Gateway Project</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {!error && loadingRoot && !dirs[''] && (
                <div className="px-2 py-3 space-y-1.5">
                  <div className="h-3.5 w-3/4 rounded bg-[var(--bg-hover)] animate-pulse" />
                  <div className="h-3.5 w-1/2 rounded bg-[var(--bg-hover)] animate-pulse" />
                  <div className="h-3.5 w-2/3 rounded bg-[var(--bg-hover)] animate-pulse" />
                </div>
              )}
              {!error && dirs[''] && dirs[''].length === 0 && (
                <p className="px-1.5 text-[11px] text-[var(--text-muted)] m-0">Empty folder</p>
              )}
              {renderDir('', 0)}
            </>
          )}
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col">
          {/* Aggregate Changes Summary Bar */}
          {mergedChanges.length > 0 && (
            <div className="shrink-0 mb-2 px-2 py-1.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                <span className="text-[var(--text-secondary)]">
                  {mergedChanges.length} {mergedChanges.length === 1 ? 'file' : 'files'}
                </span>
                <span className="flex items-center gap-1.5">
                  <span style={{ color: 'var(--diff-add-text)' }}>+{totals.added}</span>
                  <span style={{ color: 'var(--diff-del-text)' }}>-{totals.removed}</span>
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => openFileInEditor(mergedChanges[0].path, true)}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap"
                >
                  <FileDiff className="w-3 h-3" />
                  <span>Review Diffs</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyAllDiffs}
                  title="Copy combined patch"
                  className="p-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                >
                  {copiedAllDiff ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                </button>
                {onSendToChat && (
                  <button
                    type="button"
                    onClick={handleReviewAllWithAi}
                    title="Send changes to AI chat for review"
                    className="p-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    <SendHorizontal className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Changed Files List */}
          <div className="flex-1 min-h-0 overflow-y-auto space-y-0.5">
            {filteredChanges.length === 0 ? (
              <div className="px-2 py-6 text-center space-y-1.5">
                <p className="text-xs font-medium text-[var(--text-secondary)] m-0">
                  {mergedChanges.length === 0 ? 'Working tree clean' : 'No matching changes'}
                </p>
                <p className="text-[11px] text-[var(--text-muted)] m-0 leading-relaxed">
                  {mergedChanges.length === 0
                    ? 'Edits made by agents, git diffs, or in-editor changes appear here with unified and split diff review.'
                    : 'Clear the filter to see all changed files.'}
                </p>
              </div>
            ) : (
              filteredChanges.map((chg) => {
                const fileName = chg.path.split('/').pop() || chg.path;
                const dirPath = chg.path.includes('/')
                  ? chg.path.slice(0, chg.path.lastIndexOf('/'))
                  : '';
                const isSelected = editorOpen && activePath === chg.path;
                return (
                  <button
                    key={chg.path}
                    type="button"
                    onClick={() => openFileInEditor(chg.path, true)}
                    title={`Inspect diff for ${chg.path}`}
                    className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-[var(--radius-sm)] text-left transition-colors ${
                      isSelected
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {renderFileIcon(chg.path, 'w-3.5 h-3.5 shrink-0')}
                        <span className="text-[11.5px] font-medium truncate">{fileName}</span>
                      </div>
                      <div className="pl-5 text-[10px] font-mono text-[var(--text-muted)] truncate">
                        {dirPath || '.'}
                        {chg.agent ? ` · ${chg.agent}` : chg.source === 'local' ? ' · draft' : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10px] tabular-nums">
                      {typeof chg.added === 'number' && chg.added > 0 && (
                        <span style={{ color: 'var(--diff-add-text)' }}>+{chg.added}</span>
                      )}
                      {typeof chg.removed === 'number' && chg.removed > 0 && (
                        <span style={{ color: 'var(--diff-del-text)' }}>-{chg.removed}</span>
                      )}
                      <span
                        className={`font-semibold w-3 text-center ${
                          chg.status === 'A'
                            ? 'text-emerald-400'
                            : chg.status === 'D'
                            ? 'text-red-400'
                            : 'text-amber-400'
                        }`}
                      >
                        {chg.status}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Inline Syntax-Highlighted File Preview Dock */}
      {activePreviewFile && (
        <div className="shrink-0 mt-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] overflow-hidden flex flex-col">
          <div className="flex items-center justify-between gap-1.5 px-2 py-1.5 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setInlinePreviewExpanded((v) => !v)}
              className="flex items-center gap-1.5 min-w-0 flex-1 text-left"
              title={activePreviewFile.path}
            >
              {inlinePreviewExpanded ? (
                <ChevronDown className="w-3 h-3 shrink-0 text-[var(--text-muted)]" />
              ) : (
                <ChevronRight className="w-3 h-3 shrink-0 text-[var(--text-muted)]" />
              )}
              {renderFileIcon(activePreviewFile.path, 'w-3 h-3 shrink-0')}
              <span className="text-[11px] font-medium text-[var(--text-primary)] truncate">
                {activePreviewFile.path.split('/').pop() || activePreviewFile.path}
              </span>
            </button>
            <div className="flex items-center gap-1 shrink-0">
              <span className="text-[9.5px] font-mono text-[var(--text-muted)] px-1">
                {previewLangInfo.label}
              </span>
              <button
                type="button"
                onClick={() => setEditorOpen(true)}
                title="Open in full editor"
                aria-label="Open in full editor"
                className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                <Maximize2 className="w-3 h-3" />
              </button>
            </div>
          </div>

          {inlinePreviewExpanded && (
            <div className="max-h-52 overflow-auto bg-[var(--bg-code)] font-mono text-[10.5px] leading-[1.55]">
              {activePreviewFile.loading ? (
                <div className="px-2.5 py-4 text-center text-[11px] text-[var(--text-muted)]">
                  Loading preview...
                </div>
              ) : activePreviewFile.error ? (
                <div className="px-2.5 py-3 text-[11px] text-red-400">
                  {activePreviewFile.error}
                </div>
              ) : (
                <div className="min-w-max py-1.5">
                  {previewData.visibleLines.map((line, idx) => {
                    const lineTokens = previewIsCode ? previewData.tokenized[idx] : undefined;
                    return (
                      <div
                        key={idx}
                        className="flex items-start hover:bg-[var(--editor-line-highlight)] px-1"
                      >
                        <span className="w-7 shrink-0 pr-2 text-right text-[10px] text-[var(--text-muted)] select-none tabular-nums">
                          {idx + 1}
                        </span>
                        <code className="whitespace-pre pr-3 text-[var(--text-primary)]">
                          {previewIsCode && lineTokens && lineTokens.length > 0
                            ? lineTokens.map((tok, tokIdx) => (
                                <span
                                  key={tokIdx}
                                  className={PREVIEW_TOKEN_CLASSES[tok.type]}
                                >
                                  {tok.value}
                                </span>
                              ))
                            : line || '\u00A0'}
                        </code>
                      </div>
                    );
                  })}
                  {previewData.totalLines > INLINE_PREVIEW_MAX_LINES && (
                    <button
                      type="button"
                      onClick={() => setEditorOpen(true)}
                      className="w-full mt-1 px-2.5 py-1.5 text-left text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)] border-t border-[var(--border-subtle)] transition-colors"
                    >
                      Showing {INLINE_PREVIEW_MAX_LINES} of {previewData.totalLines} lines · Open full editor
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Open Tabs Quick Strip at Bottom of Explorer */}
      {openFiles.length > 0 && (
        <div className="shrink-0 mt-2 pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-[11px]">
          <button
            type="button"
            onClick={() => setEditorOpen(true)}
            className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] truncate text-left transition-colors"
          >
            Editor · {openFiles.length} {openFiles.length === 1 ? 'tab' : 'tabs'} open
          </button>
          <button
            type="button"
            onClick={() => {
              setOpenFiles([]);
              setActivePath(null);
              setEditorOpen(false);
            }}
            className="text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
          >
            Close all
          </button>
        </div>
      )}

      {/* Full IDE-Grade File Editor & Diff Modal */}
      <FileEditorModal
        isOpen={editorOpen}
        projectName={displayTitle}
        openFiles={openFiles}
        activePath={activePath}
        changes={mergedChanges}
        initialTabMode={editorInitialMode}
        onSelectTab={(path) => setActivePath(path)}
        onCloseTab={handleCloseTab}
        onCloseModal={() => setEditorOpen(false)}
        onOpenFilePath={openFileInEditor}
        onReloadFile={handleReloadFile}
        onUpdateDraft={handleUpdateDraft}
        onRevertDraft={handleRevertDraft}
        onSaveFile={handleSaveFile}
        onOpenInCanvas={onOpenInCanvas}
        onSendToChat={onSendToChat}
      />
    </div>
  );
};
