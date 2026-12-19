import {
  ProjectChangeRecord,
  ProjectChangeStatus,
  ProjectFileEntry,
} from '../../../lib/gateway';

export interface GitStatusVisual {
  code: ProjectChangeStatus;
  label: string;
  fileTextClass: string;
  folderTextClass: string;
  badgeClass: string;
  dotClass: string;
  priority: number;
}

export interface ExplorerContextMenuState {
  x: number;
  y: number;
  path: string;
  name: string;
  isDir: boolean;
  hasChange: boolean;
}

export interface ExplorerFsActionState {
  kind: 'new_file' | 'new_folder' | 'rename' | 'delete';
  basePath: string;
  value: string;
  isDir?: boolean;
}

const GIT_STATUS_VISUALS: Record<ProjectChangeStatus, GitStatusVisual> = {
  A: {
    code: 'A',
    label: 'Added',
    fileTextClass: 'text-emerald-600 dark:text-emerald-400',
    folderTextClass: 'text-emerald-600 dark:text-emerald-400',
    badgeClass: 'text-emerald-600 dark:text-emerald-400',
    dotClass: 'bg-emerald-500 dark:bg-emerald-400',
    priority: 2,
  },
  U: {
    code: 'U',
    label: 'Untracked',
    fileTextClass: 'text-emerald-600 dark:text-emerald-400',
    folderTextClass: 'text-emerald-600 dark:text-emerald-400',
    badgeClass: 'text-emerald-600 dark:text-emerald-400',
    dotClass: 'bg-emerald-500 dark:bg-emerald-400',
    priority: 1,
  },
  M: {
    code: 'M',
    label: 'Modified',
    fileTextClass: 'text-amber-600 dark:text-amber-400',
    folderTextClass: 'text-amber-600 dark:text-amber-400',
    badgeClass: 'text-amber-600 dark:text-amber-400',
    dotClass: 'bg-amber-500 dark:bg-amber-400',
    priority: 3,
  },
  D: {
    code: 'D',
    label: 'Deleted',
    fileTextClass: 'text-red-600 dark:text-red-400 line-through opacity-75',
    folderTextClass: 'text-red-600 dark:text-red-400',
    badgeClass: 'text-red-600 dark:text-red-400',
    dotClass: 'bg-red-500 dark:bg-red-400',
    priority: 4,
  },
  R: {
    code: 'R',
    label: 'Renamed',
    fileTextClass: 'text-sky-600 dark:text-sky-400',
    folderTextClass: 'text-sky-600 dark:text-sky-400',
    badgeClass: 'text-sky-600 dark:text-sky-400',
    dotClass: 'bg-sky-500 dark:bg-sky-400',
    priority: 2,
  },
};

export function getGitStatusVisual(status: ProjectChangeStatus): GitStatusVisual {
  return GIT_STATUS_VISUALS[status] || GIT_STATUS_VISUALS.M;
}

export function formatGitStatusTooltip(
  chg: ProjectChangeRecord,
  visual: GitStatusVisual
): string {
  const parts = [`Git status: ${visual.label}`];
  if (chg.staged) parts.push('staged');
  if (typeof chg.added === 'number' && chg.added > 0) parts.push(`+${chg.added}`);
  if (typeof chg.removed === 'number' && chg.removed > 0) parts.push(`-${chg.removed}`);
  return parts.join(' · ');
}

/** Include deleted files from git status in loaded directories so they stay visible in the tree. */
export function buildEffectiveDirsWithDeleted(
  dirs: Record<string, ProjectFileEntry[]>,
  mergedChanges: ProjectChangeRecord[]
): Record<string, ProjectFileEntry[]> {
  const deleted = mergedChanges.filter((c) => c.status === 'D');
  if (deleted.length === 0) return dirs;

  let nextDirs: Record<string, ProjectFileEntry[]> | null = null;
  for (const chg of deleted) {
    const normalized = chg.path.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!normalized) continue;
    const slashIdx = normalized.lastIndexOf('/');
    const parentDir = slashIdx === -1 ? '' : normalized.slice(0, slashIdx);
    const name = slashIdx === -1 ? normalized : normalized.slice(slashIdx + 1);
    const baseList = (nextDirs || dirs)[parentDir];
    if (!baseList || baseList.some((entry) => entry.name === name)) continue;
    if (!nextDirs) nextDirs = { ...dirs };
    nextDirs[parentDir] = [...baseList, { name, dir: false }].sort((a, b) => {
      if (a.dir !== b.dir) return a.dir ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }
  return nextDirs || dirs;
}

/** Propagate git status up to parent directories so collapsed folders show change context. */
export function buildFolderStatusMap(
  mergedChanges: ProjectChangeRecord[]
): Map<string, { status: ProjectChangeStatus; count: number }> {
  const map = new Map<string, { status: ProjectChangeStatus; count: number }>();
  for (const chg of mergedChanges) {
    const parts = chg.path.replace(/\\/g, '/').split('/').filter(Boolean);
    const incomingVisual = getGitStatusVisual(chg.status);
    for (let i = 1; i < parts.length; i++) {
      const folderPath = parts.slice(0, i).join('/');
      const existing = map.get(folderPath);
      if (!existing) {
        map.set(folderPath, { status: chg.status, count: 1 });
      } else {
        const existingVisual = getGitStatusVisual(existing.status);
        map.set(folderPath, {
          status:
            incomingVisual.priority > existingVisual.priority
              ? chg.status
              : existing.status,
          count: existing.count + 1,
        });
      }
    }
  }
  return map;
}

export interface TreeFilterResults {
  visiblePaths: Set<string> | null;
  autoExpandPaths: Set<string>;
  directMatches: Set<string>;
  matchedFilePaths: string[];
}

export function buildTreeFilterResults(
  effectiveDirs: Record<string, ProjectFileEntry[]>,
  normalizedQuery: string
): TreeFilterResults {
  if (!normalizedQuery) {
    return {
      visiblePaths: null,
      autoExpandPaths: new Set<string>(),
      directMatches: new Set<string>(),
      matchedFilePaths: [],
    };
  }

  const visiblePaths = new Set<string>();
  const autoExpandPaths = new Set<string>();
  const directMatches = new Set<string>();
  const matchedFilePaths: string[] = [];
  const matchByPath = normalizedQuery.includes('/');

  const visit = (dirPath: string): boolean => {
    const entries = effectiveDirs[dirPath] || [];
    let anyMatchInSubtree = false;

    for (const entry of entries) {
      const childPath = dirPath ? `${dirPath}/${entry.name}` : entry.name;
      const target = matchByPath ? childPath.toLowerCase() : entry.name.toLowerCase();
      const isDirect = target.includes(normalizedQuery);
      const hasDescendantMatch = entry.dir ? visit(childPath) : false;

      if (isDirect) {
        directMatches.add(childPath);
        if (!entry.dir) matchedFilePaths.push(childPath);
      }

      if (isDirect || hasDescendantMatch) {
        visiblePaths.add(childPath);
        if (hasDescendantMatch) {
          autoExpandPaths.add(childPath);
        }
        anyMatchInSubtree = true;
      }
    }

    return anyMatchInSubtree;
  };

  visit('');

  return { visiblePaths, autoExpandPaths, directMatches, matchedFilePaths };
}
