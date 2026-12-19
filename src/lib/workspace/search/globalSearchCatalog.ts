import {
  GatewayProject,
  GatewaySessionSummary,
  WorkspaceSession,
} from '../../../types/gateway';
import { OpenEditorFile } from '../../files/fileIcons';
import { ProjectFileEntry } from '../../gateway';
import type { GlobalSearchResultItem, RemoteProjectFileHit } from './globalSearch';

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
