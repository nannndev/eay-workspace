import { GatewayEvent } from '../../types/gateway';
import { inferStatusFromEvent, isFileMutationEvent, normalizeEventPath } from '../../lib/files/fileEvents';
import { ProjectChangeRecord, ProjectFileEntry } from '../../lib/gateway';
import { computeLineDiff, formatUnifiedDiff, getDiffStats } from '../../lib/files/diffEngine';
import { detectLanguage } from '../../lib/files/codeHighlighter';
import { OpenEditorFile, isBinaryPreviewFile } from '../../lib/files/fileIcons';

export type FileViewMode = 'code' | 'diff' | 'preview';

export const IGNORED_LOCAL_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  '.next',
  'target',
  '__pycache__',
]);

export const MAX_LOCAL_TEXT_BYTES = 512 * 1024;
export const MAX_LOCAL_BINARY_BYTES = 15 * 1024 * 1024;

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read binary file'));
    reader.readAsDataURL(file);
  });
}

export function defaultViewModeForPath(path: string, preferDiff: boolean): FileViewMode {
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

export function parseLocalFolderSelection(list: FileList): {
  rootName: string;
  dirs: Record<string, ProjectFileEntry[]>;
  fileMap: Map<string, File>;
} {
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

  const dirs: Record<string, ProjectFileEntry[]> = {};
  dirMap.forEach((entriesMap, dirPath) => {
    dirs[dirPath] = Array.from(entriesMap.values()).sort((a, b) => {
      if (a.dir !== b.dir) return a.dir ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  });

  return { rootName, dirs, fileMap };
}

export function mergeProjectChanges(params: {
  gitChanges: ProjectChangeRecord[];
  isGitRepo: boolean;
  rootDirEntries: ProjectFileEntry[];
  liveEvents: GatewayEvent[];
  projectRoot?: string;
  baselines: Map<string, string>;
  diskCache: Map<string, string>;
  openFiles: OpenEditorFile[];
}): ProjectChangeRecord[] {
  const {
    gitChanges,
    isGitRepo,
    rootDirEntries,
    liveEvents,
    projectRoot,
    baselines,
    diskCache,
    openFiles,
  } = params;

  const map = new Map<string, ProjectChangeRecord>();

  for (const chg of gitChanges) {
    map.set(chg.path, { ...chg });
  }

  for (let i = liveEvents.length - 1; i >= 0; i--) {
    const ev = liveEvents[i];
    if (!isFileMutationEvent(ev)) continue;
    const rawFile = String(ev.meta?.file || '');
    let relPath = normalizeEventPath(rawFile, projectRoot);
    if (!relPath) continue;
    if (
      projectRoot &&
      (rawFile.startsWith('/') || /^[A-Za-z]:[\\/]/.test(rawFile)) &&
      !rawFile.replace(/\\/g, '/').startsWith(projectRoot.replace(/\\/g, '/').replace(/\/+$/, ''))
    ) {
      continue;
    }

    // Reconcile basename-only SSE events onto matching git paths when git status is active
    if (!relPath.includes('/') && !map.has(relPath)) {
      const gitMatch = gitChanges.find(
        (g) => g.path.split('/').pop()?.toLowerCase() === relPath.toLowerCase()
      );
      if (gitMatch) {
        relPath = gitMatch.path;
      } else if (isGitRepo) {
        const existsAtRoot = rootDirEntries.some(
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

  baselines.forEach((baseline, path) => {
    const latestDisk = diskCache.get(path);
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
}

export function buildCombinedDiffPatch(mergedChanges: ProjectChangeRecord[]): string {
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
}
