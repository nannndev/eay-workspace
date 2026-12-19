import {
  GatewayProject,
  GatewaySessionSummary,
  WorkspaceSession,
} from '../../../types/gateway';
import { OpenEditorFile } from '../../files/fileIcons';
import { ProjectFileEntry } from '../../gateway';

export type GlobalSearchScope = 'all' | 'files' | 'projects' | 'sessions';
export type GlobalSearchKind = 'file' | 'project' | 'session';
export type GlobalSearchCategory = 'Recent' | 'Files' | 'Projects' | 'Sessions';

export interface GlobalSearchScopeOption {
  id: GlobalSearchScope;
  label: string;
  prefix?: string;
}

export const GLOBAL_SEARCH_SCOPES: readonly GlobalSearchScopeOption[] = [
  { id: 'all', label: 'All' },
  { id: 'files', label: 'Files', prefix: '~' },
  { id: 'projects', label: 'Projects', prefix: '#' },
  { id: 'sessions', label: 'Sessions', prefix: '/' },
];

export interface RemoteProjectFileHit {
  projectId: string | null;
  projectName: string;
  path: string;
  snippet?: string;
  line?: number;
}

export interface GlobalSearchResultItem {
  id: string;
  kind: GlobalSearchKind;
  category: 'Files' | 'Projects' | 'Sessions';
  title: string;
  subtitle?: string;
  badge?: string;
  projectId?: string | null;
  projectName?: string;
  filePath?: string;
  sessionId?: string;
  gatewaySession?: GatewaySessionSummary;
  isOpenFile?: boolean;
  isDirty?: boolean;
  isActive?: boolean;
  isCurrentProject?: boolean;
  snippet?: string;
  matchLine?: number;
  keywords: string[];
  updatedAt?: number;
}

export interface HighlightSegment {
  text: string;
  match: boolean;
}

const RECENT_STORAGE_KEY = 'eay_global_search_recent_v1';
const MAX_RECENT = 8;

export function loadRecentGlobalSearchIds(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string').slice(0, MAX_RECENT)
      : [];
  } catch {
    return [];
  }
}

export function saveRecentGlobalSearchId(id: string): string[] {
  const prev = loadRecentGlobalSearchIds();
  const next = [id, ...prev.filter((item) => item !== id)].slice(0, MAX_RECENT);
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or restricted context errors
  }
  return next;
}

/**
 * Parses leading scope shortcut prefixes (~ files, # projects, / sessions)
 * when the active tab scope is 'all'.
 */
export function parseGlobalSearchInput(
  rawQuery: string,
  selectedScope: GlobalSearchScope
): { effectiveScope: GlobalSearchScope; effectiveQuery: string } {
  const trimmed = rawQuery.trimStart();
  if (selectedScope === 'all') {
    if (trimmed.startsWith('~')) {
      return { effectiveScope: 'files', effectiveQuery: trimmed.slice(1).trim() };
    }
    if (trimmed.startsWith('#')) {
      return { effectiveScope: 'projects', effectiveQuery: trimmed.slice(1).trim() };
    }
    if (trimmed.startsWith('/')) {
      return { effectiveScope: 'sessions', effectiveQuery: trimmed.slice(1).trim() };
    }
  }
  return { effectiveScope: selectedScope, effectiveQuery: trimmed.trim() };
}

function isWordBoundary(text: string, idx: number): boolean {
  if (idx <= 0) return true;
  const prev = text[idx - 1];
  return (
    prev === '/' ||
    prev === '\\' ||
    prev === '-' ||
    prev === '_' ||
    prev === '.' ||
    prev === ' ' ||
    prev === ':'
  );
}

/** Ordered character subsequence matcher with tightness bonus. */
function subsequenceScore(target: string, query: string): number {
  if (!query || !target) return 0;
  let ti = 0;
  let qi = 0;
  let consecutive = 0;
  let maxConsecutive = 0;
  let boundaryHits = 0;

  while (ti < target.length && qi < query.length) {
    if (target[ti] === query[qi]) {
      consecutive += 1;
      if (consecutive > maxConsecutive) maxConsecutive = consecutive;
      if (isWordBoundary(target, ti)) boundaryHits += 1;
      qi += 1;
    } else {
      consecutive = 0;
    }
    ti += 1;
  }

  if (qi !== query.length) return 0;
  const compactness = Math.max(0, 14 - Math.floor((target.length - query.length) / 4));
  return 24 + maxConsecutive * 4 + boundaryHits * 3 + compactness;
}

/**
 * Scores how strongly a GlobalSearchResultItem matches a query string.
 * Returns 0 when the item does not match.
 */
export function scoreGlobalSearchItem(
  item: GlobalSearchResultItem,
  rawQuery: string
): number {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return 1;

  const title = item.title.toLowerCase();
  const subtitle = (item.subtitle || '').toLowerCase();
  const filePath = (item.filePath || '').toLowerCase();
  const projectName = (item.projectName || '').toLowerCase();
  const snippet = (item.snippet || '').toLowerCase();
  const keywords = item.keywords.join(' ').toLowerCase();

  let base = 0;

  if (title === q) {
    base = 180;
  } else if (title.startsWith(q)) {
    base = 145;
  } else {
    const titleIdx = title.indexOf(q);
    if (titleIdx >= 0) {
      base = isWordBoundary(title, titleIdx) ? 125 : 108;
    }
  }

  if (base === 0 && filePath) {
    const pathIdx = filePath.indexOf(q);
    if (pathIdx >= 0) {
      base = isWordBoundary(filePath, pathIdx) ? 98 : 86;
    }
  }

  if (base === 0 && subtitle) {
    const subIdx = subtitle.indexOf(q);
    if (subIdx >= 0) {
      base = isWordBoundary(subtitle, subIdx) ? 84 : 74;
    }
  }

  if (base === 0 && projectName && projectName.includes(q)) {
    base = 70;
  }

  if (base === 0 && snippet && snippet.includes(q)) {
    base = 66;
  }

  if (base === 0 && keywords.includes(q)) {
    base = 58;
  }

  if (base === 0) {
    const tokens = q.split(/\s+/).filter(Boolean);
    const combined = `${title} ${filePath} ${subtitle} ${projectName} ${snippet} ${keywords}`;
    if (tokens.length > 1 && tokens.every((t) => combined.includes(t))) {
      base = 72;
    } else {
      const titleSub = subsequenceScore(title, q);
      const pathSub = filePath ? Math.round(subsequenceScore(filePath, q) * 0.85) : 0;
      const subSub = subtitle ? Math.round(subsequenceScore(subtitle, q) * 0.7) : 0;
      base = Math.max(titleSub, pathSub, subSub);
    }
  }

  if (base <= 0) return 0;

  // Contextual relevance boosts
  let boost = 0;
  if (item.isActive) boost += 8;
  if (item.isOpenFile) boost += 12;
  if (item.isCurrentProject) boost += 6;
  if (item.kind === 'file' && item.filePath) {
    // Prefer shallower paths when scores tie
    boost += Math.max(0, 6 - item.filePath.split('/').length);
  }

  return base + boost;
}

/**
 * Splits a label/path into highlighted vs plain segments for crisp visual feedback.
 */
export function splitHighlightSegments(text: string, rawQuery: string): HighlightSegment[] {
  if (!text) return [];
  const q = rawQuery.trim();
  if (!q) return [{ text, match: false }];

  const lower = text.toLowerCase();
  const lowerQ = q.toLowerCase();

  // Direct substring match first
  const directIdx = lower.indexOf(lowerQ);
  if (directIdx >= 0) {
    const segments: HighlightSegment[] = [];
    if (directIdx > 0) {
      segments.push({ text: text.slice(0, directIdx), match: false });
    }
    segments.push({ text: text.slice(directIdx, directIdx + q.length), match: true });
    if (directIdx + q.length < text.length) {
      segments.push({ text: text.slice(directIdx + q.length), match: false });
    }
    return segments;
  }

  // Multi-token highlighting
  const tokens = lowerQ.split(/\s+/).filter((t) => t.length >= 2);
  if (tokens.length > 1) {
    const flags = new Array<boolean>(text.length).fill(false);
    let any = false;
    for (const token of tokens) {
      const idx = lower.indexOf(token);
      if (idx >= 0) {
        any = true;
        for (let i = idx; i < idx + token.length; i += 1) {
          flags[i] = true;
        }
      }
    }
    if (any) {
      return collapseHighlightFlags(text, flags);
    }
  }

  // Ordered subsequence character highlights for single-token fuzzy matches
  if (!/\s/.test(lowerQ) && lowerQ.length >= 2) {
    const flags = new Array<boolean>(text.length).fill(false);
    let ti = 0;
    let qi = 0;
    while (ti < lower.length && qi < lowerQ.length) {
      if (lower[ti] === lowerQ[qi]) {
        flags[ti] = true;
        qi += 1;
      }
      ti += 1;
    }
    if (qi === lowerQ.length) {
      return collapseHighlightFlags(text, flags);
    }
  }

  return [{ text, match: false }];
}

function collapseHighlightFlags(text: string, flags: boolean[]): HighlightSegment[] {
  const result: HighlightSegment[] = [];
  let start = 0;
  let current = flags[0] ?? false;

  for (let i = 1; i < text.length; i += 1) {
    if (flags[i] !== current) {
      result.push({ text: text.slice(start, i), match: current });
      start = i;
      current = flags[i];
    }
  }
  result.push({ text: text.slice(start), match: current });
  return result;
}

function extractMatchingSnippet(session: WorkspaceSession, query: string): string | undefined {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return undefined;
  for (let i = session.messages.length - 1; i >= 0; i -= 1) {
    const content = session.messages[i]?.content;
    if (!content) continue;
    const idx = content.toLowerCase().indexOf(q);
    if (idx >= 0) {
      const start = Math.max(0, idx - 32);
      const end = Math.min(content.length, idx + q.length + 56);
      const raw = content.slice(start, end).replace(/\s+/g, ' ').trim();
      return `${start > 0 ? '…' : ''}${raw}${end < content.length ? '…' : ''}`;
    }
  }
  return undefined;
}

function parentDirOf(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx > 0 ? path.slice(0, idx) : '';
}

function baseNameOf(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx >= 0 ? path.slice(idx + 1) : path;
}

export interface BuildGlobalSearchCatalogInput {
  projects: GatewayProject[];
  activeProjectId: string | null;
  sessions: WorkspaceSession[];
  activeSessionId: string;
  gatewaySessions: GatewaySessionSummary[];
  openFiles: OpenEditorFile[];
  activeProjectDirs: Record<string, ProjectFileEntry[]>;
  activeFilesTitle: string;
  isLocalFilesMode: boolean;
  remoteFileHits: RemoteProjectFileHit[];
  query: string;
}

export function buildGlobalSearchCatalog(
  input: BuildGlobalSearchCatalogInput
): GlobalSearchResultItem[] {
  const {
    projects,
    activeProjectId,
    sessions,
    activeSessionId,
    gatewaySessions,
    openFiles,
    activeProjectDirs,
    activeFilesTitle,
    isLocalFilesMode,
    remoteFileHits,
    query,
  } = input;

  const projectNameById = new Map<string, string>();
  projects.forEach((p) => projectNameById.set(p.id, p.name));

  const items: GlobalSearchResultItem[] = [];

  // 1. Files (deduped by projectId:path)
  const fileMap = new Map<string, GlobalSearchResultItem>();
  const currentProjectId = isLocalFilesMode ? null : activeProjectId;
  const currentProjectName = isLocalFilesMode
    ? activeFilesTitle || 'Local Folder'
    : (activeProjectId ? projectNameById.get(activeProjectId) : undefined) || activeFilesTitle || 'Workspace';

  const makeFileKey = (projectId: string | null, path: string) =>
    `${projectId ?? 'local'}::${path}`;

  for (const file of openFiles) {
    const key = makeFileKey(currentProjectId, file.path);
    const name = baseNameOf(file.path);
    const dir = parentDirOf(file.path);
    fileMap.set(key, {
      id: `file:${key}`,
      kind: 'file',
      category: 'Files',
      title: name,
      subtitle: dir || file.path,
      badge: currentProjectName,
      projectId: currentProjectId,
      projectName: currentProjectName,
      filePath: file.path,
      isOpenFile: true,
      isDirty: file.draftContent !== file.diskContent,
      isCurrentProject: true,
      keywords: [file.path, name, dir, currentProjectName, 'file', 'open', 'tab'].filter(Boolean),
    });
  }

  for (const [dirPath, entries] of Object.entries(activeProjectDirs)) {
    for (const entry of entries) {
      if (entry.dir) continue;
      const fullPath = dirPath ? `${dirPath}/${entry.name}` : entry.name;
      const key = makeFileKey(currentProjectId, fullPath);
      if (fileMap.has(key)) continue;
      fileMap.set(key, {
        id: `file:${key}`,
        kind: 'file',
        category: 'Files',
        title: entry.name,
        subtitle: dirPath || fullPath,
        badge: currentProjectName,
        projectId: currentProjectId,
        projectName: currentProjectName,
        filePath: fullPath,
        isOpenFile: false,
        isCurrentProject: true,
        keywords: [fullPath, entry.name, dirPath, currentProjectName, 'file'].filter(Boolean),
      });
    }
  }

  for (const hit of remoteFileHits) {
    const key = makeFileKey(hit.projectId, hit.path);
    const existing = fileMap.get(key);
    if (existing) {
      if (hit.snippet && !existing.snippet) {
        existing.snippet = hit.snippet;
        existing.matchLine = hit.line;
        existing.keywords.push(hit.snippet);
      }
      continue;
    }
    const name = baseNameOf(hit.path);
    const dir = parentDirOf(hit.path);
    fileMap.set(key, {
      id: `file:${key}`,
      kind: 'file',
      category: 'Files',
      title: name,
      subtitle: dir || hit.path,
      badge: hit.projectName,
      projectId: hit.projectId,
      projectName: hit.projectName,
      filePath: hit.path,
      isOpenFile: false,
      isCurrentProject: hit.projectId === activeProjectId,
      snippet: hit.snippet,
      matchLine: hit.line,
      keywords: [hit.path, name, dir, hit.projectName, hit.snippet || '', 'file'].filter(Boolean),
    });
  }

  items.push(...fileMap.values());

  // 2. Projects
  const sessionCountByProject = new Map<string, number>();
  for (const s of sessions) {
    if (s.projectId) {
      sessionCountByProject.set(s.projectId, (sessionCountByProject.get(s.projectId) || 0) + 1);
    }
  }

  for (const proj of projects) {
    const count = sessionCountByProject.get(proj.id) || 0;
    items.push({
      id: `project:${proj.id}`,
      kind: 'project',
      category: 'Projects',
      title: proj.name,
      subtitle: proj.root || proj.instructions?.slice(0, 72) || 'No linked directory',
      badge: `${count} session${count === 1 ? '' : 's'}`,
      projectId: proj.id,
      projectName: proj.name,
      isActive: proj.id === activeProjectId,
      isCurrentProject: proj.id === activeProjectId,
      keywords: [
        proj.name,
        proj.id,
        proj.root || '',
        proj.instructions || '',
        'project',
        'folder',
        'workspace',
      ].filter(Boolean),
      updatedAt: proj.created_at,
    });
  }

  // 3. Sessions (local + deduped gateway sessions)
  const localSessionIds = new Set<string>();
  const sortedLocalSessions = [...sessions].sort((a, b) => b.updatedAt - a.updatedAt);

  for (const s of sortedLocalSessions) {
    localSessionIds.add(s.id);
    const projName = s.projectId ? projectNameById.get(s.projectId) : undefined;
    const messageSnippet = extractMatchingSnippet(s, query);
    const metaParts = [projName, s.model, s.mode].filter(Boolean);
    items.push({
      id: `session:${s.id}`,
      kind: 'session',
      category: 'Sessions',
      title: s.title || 'Untitled session',
      subtitle: metaParts.join(' · '),
      badge: s.branchLabel ? `branch · ${s.branchLabel}` : `${s.messages.length} msg${s.messages.length === 1 ? '' : 's'}`,
      projectId: s.projectId,
      projectName: projName,
      sessionId: s.id,
      isActive: s.id === activeSessionId,
      isCurrentProject: Boolean(activeProjectId && s.projectId === activeProjectId),
      snippet: messageSnippet,
      keywords: [
        s.title,
        s.model,
        s.mode,
        s.branchLabel || '',
        projName || '',
        messageSnippet || '',
        'session',
        'chat',
      ].filter(Boolean),
      updatedAt: s.updatedAt,
    });
  }

  for (const gs of gatewaySessions) {
    if (localSessionIds.has(gs.id) || localSessionIds.has(gs.session)) continue;
    const projName = gs.project ? projectNameById.get(gs.project) : undefined;
    const msgCount = gs.message_count ?? gs.messages_count ?? gs.messages ?? 0;
    items.push({
      id: `gw-session:${gs.id}`,
      kind: 'session',
      category: 'Sessions',
      title: gs.title || gs.session || gs.id,
      subtitle: [projName || 'Gateway session', gs.team || gs.owner].filter(Boolean).join(' · '),
      badge: `${msgCount} msgs · remote`,
      projectId: gs.project ?? null,
      projectName: projName,
      gatewaySession: gs,
      isActive: false,
      isCurrentProject: Boolean(activeProjectId && gs.project === activeProjectId),
      keywords: [
        gs.title || '',
        gs.session || '',
        gs.id,
        gs.owner || '',
        gs.team || '',
        projName || '',
        'gateway',
        'session',
        'remote',
      ].filter(Boolean),
      updatedAt: gs.updated_at ? gs.updated_at * 1000 : undefined,
    });
  }

  return items;
}

export interface GlobalSearchGroup {
  label: GlobalSearchCategory;
  items: GlobalSearchResultItem[];
}

export interface GlobalSearchCounts {
  all: number;
  files: number;
  projects: number;
  sessions: number;
}

export function filterAndGroupGlobalSearch(
  items: GlobalSearchResultItem[],
  options: {
    scope: GlobalSearchScope;
    query: string;
    recentIds: string[];
  }
): {
  grouped: GlobalSearchGroup[];
  flatList: GlobalSearchResultItem[];
  counts: GlobalSearchCounts;
} {
  const { scope, query, recentIds } = options;
  const trimmed = query.trim();

  if (!trimmed) {
    const fileItems = items
      .filter((i) => i.kind === 'file')
      .sort(
        (a, b) =>
          Number(Boolean(b.isOpenFile)) - Number(Boolean(a.isOpenFile)) ||
          Number(Boolean(b.isCurrentProject)) - Number(Boolean(a.isCurrentProject)) ||
          a.title.localeCompare(b.title)
      );
    const projectItems = items
      .filter((i) => i.kind === 'project')
      .sort(
        (a, b) =>
          Number(Boolean(b.isActive)) - Number(Boolean(a.isActive)) ||
          a.title.localeCompare(b.title)
      );
    const sessionItems = items
      .filter((i) => i.kind === 'session')
      .sort(
        (a, b) =>
          Number(Boolean(b.isActive)) - Number(Boolean(a.isActive)) ||
          (b.updatedAt || 0) - (a.updatedAt || 0)
      );

    const counts: GlobalSearchCounts = {
      all: fileItems.length + projectItems.length + sessionItems.length,
      files: fileItems.length,
      projects: projectItems.length,
      sessions: sessionItems.length,
    };

    const groups: GlobalSearchGroup[] = [];
    const recentSet = new Set<string>();

    if (scope === 'all' && recentIds.length > 0) {
      const recents = recentIds
        .map((id) => items.find((item) => item.id === id))
        .filter((x): x is GlobalSearchResultItem => Boolean(x))
        .slice(0, 5);
      if (recents.length > 0) {
        recents.forEach((r) => recentSet.add(r.id));
        groups.push({ label: 'Recent', items: recents });
      }
    }

    const pushCategory = (
      label: 'Files' | 'Projects' | 'Sessions',
      source: GlobalSearchResultItem[],
      allLimit: number,
      scopedLimit: number
    ) => {
      if (scope !== 'all' && scope !== label.toLowerCase()) return;
      const filtered = source.filter((item) => !recentSet.has(item.id));
      const sliced = filtered.slice(0, scope === 'all' ? allLimit : scopedLimit);
      if (sliced.length > 0) {
        groups.push({ label, items: sliced });
      }
    };

    pushCategory('Files', fileItems, 6, 40);
    pushCategory('Projects', projectItems, 5, 30);
    pushCategory('Sessions', sessionItems, 6, 30);

    return {
      grouped: groups,
      flatList: groups.flatMap((g) => g.items),
      counts,
    };
  }

  // Scored search across all items first so tab badges reflect live matches in every scope
  const scoredAll = items
    .map((item) => ({ item, score: scoreGlobalSearchItem(item, trimmed) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title));

  const matchedFiles = scoredAll.filter((e) => e.item.kind === 'file').map((e) => e.item);
  const matchedProjects = scoredAll.filter((e) => e.item.kind === 'project').map((e) => e.item);
  const matchedSessions = scoredAll.filter((e) => e.item.kind === 'session').map((e) => e.item);

  const counts: GlobalSearchCounts = {
    all: scoredAll.length,
    files: matchedFiles.length,
    projects: matchedProjects.length,
    sessions: matchedSessions.length,
  };

  const groups: GlobalSearchGroup[] = [];

  if (scope === 'all') {
    // Order groups by highest-scoring match in each category
    const buckets: Array<{
      label: 'Files' | 'Projects' | 'Sessions';
      items: GlobalSearchResultItem[];
      topScore: number;
    }> = [];
    const topScoreOf = (kind: GlobalSearchKind) =>
      scoredAll.find((e) => e.item.kind === kind)?.score ?? 0;

    if (matchedFiles.length > 0) {
      buckets.push({ label: 'Files', items: matchedFiles.slice(0, 14), topScore: topScoreOf('file') });
    }
    if (matchedProjects.length > 0) {
      buckets.push({ label: 'Projects', items: matchedProjects.slice(0, 8), topScore: topScoreOf('project') });
    }
    if (matchedSessions.length > 0) {
      buckets.push({ label: 'Sessions', items: matchedSessions.slice(0, 10), topScore: topScoreOf('session') });
    }

    buckets
      .sort((a, b) => b.topScore - a.topScore)
      .forEach((b) => groups.push({ label: b.label, items: b.items }));
  } else if (scope === 'files' && matchedFiles.length > 0) {
    groups.push({ label: 'Files', items: matchedFiles.slice(0, 45) });
  } else if (scope === 'projects' && matchedProjects.length > 0) {
    groups.push({ label: 'Projects', items: matchedProjects.slice(0, 30) });
  } else if (scope === 'sessions' && matchedSessions.length > 0) {
    groups.push({ label: 'Sessions', items: matchedSessions.slice(0, 30) });
  }

  return {
    grouped: groups,
    flatList: groups.flatMap((g) => g.items),
    counts,
  };
}
