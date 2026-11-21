import {
  GatewayConfig,
  GatewayProject,
  GatewayProjectDetail,
  GatewayProjectUsage,
} from '../../types/gateway';
import { cleanBaseUrl, buildAdminHeaders, gwFetch } from './http';

// Projects
export interface GatewayDirListing {
  path: string;
  parent?: string | null;
  home?: string | null;
  dirs: string[];
}

export interface ProjectFileEntry {
  name: string;
  dir: boolean;
}

export type ProjectChangeStatus = 'M' | 'A' | 'D' | 'R' | 'U';

export interface ProjectChangeRecord {
  path: string;
  status: ProjectChangeStatus;
  added?: number;
  removed?: number;
  staged?: boolean;
  diff?: string;
  original?: string;
  modified?: string;
  updatedAt?: number;
  source: 'git' | 'agent' | 'local' | 'disk';
  agent?: string;
}

/** A folder's entries or a file's text inside a project's root. */
export async function getProjectFiles(
  config: GatewayConfig,
  projectId: string,
  path = ''
): Promise<{ path: string; entries?: ProjectFileEntry[]; content?: string; size?: number; truncated?: boolean }> {
  const q = path ? `?path=${encodeURIComponent(path)}` : '';
  return gwFetch(config, `/gateway/projects/${encodeURIComponent(projectId)}/files${q}`);
}

/**
 * Progressive fetch for project git/working-tree changes if exposed by the gateway.
 * Returns null cleanly if the gateway version does not implement /changes.
 */
export async function getProjectChanges(
  config: GatewayConfig,
  projectId: string
): Promise<ProjectChangeRecord[] | null> {
  const base = cleanBaseUrl(config.baseUrl);
  try {
    const res = await fetch(
      `${base}/gateway/projects/${encodeURIComponent(projectId)}/changes`,
      { headers: buildAdminHeaders(config) }
    );
    if (res.status === 404 || res.status === 405 || res.status === 501) return null;
    if (!res.ok) return null;
    const data = await res.json();
    const rawList: Array<Record<string, unknown>> = Array.isArray(data)
      ? data
      : Array.isArray(data?.changes)
      ? data.changes
      : Array.isArray(data?.files)
      ? data.files
      : [];
    return rawList
      .filter((item) => typeof item?.path === 'string' && item.path.trim().length > 0)
      .map((item) => {
        const rawStatus = String(item.status || 'M').toUpperCase();
        const status: ProjectChangeStatus =
          rawStatus.startsWith('A') || rawStatus === '??'
            ? 'A'
            : rawStatus.startsWith('D')
            ? 'D'
            : rawStatus.startsWith('R')
            ? 'R'
            : rawStatus.startsWith('U')
            ? 'U'
            : 'M';
        return {
          path: String(item.path),
          status,
          added: typeof item.added === 'number' ? item.added : undefined,
          removed: typeof item.removed === 'number' ? item.removed : undefined,
          staged: Boolean(item.staged),
          diff: typeof item.diff === 'string' ? item.diff : typeof item.patch === 'string' ? item.patch : undefined,
          original: typeof item.original === 'string' ? item.original : undefined,
          modified: typeof item.modified === 'string' ? item.modified : undefined,
          updatedAt: typeof item.updated_at === 'number' ? item.updated_at * 1000 : Date.now(),
          source: 'git' as const,
        };
      });
  } catch {
    return null;
  }
}

/** Progressive fetch for a single file's unified diff or before/after snapshot if exposed by the gateway. */
export async function getProjectFileDiff(
  config: GatewayConfig,
  projectId: string,
  path: string
): Promise<{ diff?: string; original?: string; modified?: string } | null> {
  const base = cleanBaseUrl(config.baseUrl);
  try {
    const res = await fetch(
      `${base}/gateway/projects/${encodeURIComponent(projectId)}/diff?path=${encodeURIComponent(path)}`,
      { headers: buildAdminHeaders(config) }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return {
      diff: typeof data?.diff === 'string' ? data.diff : typeof data?.patch === 'string' ? data.patch : undefined,
      original: typeof data?.original === 'string' ? data.original : undefined,
      modified: typeof data?.modified === 'string' ? data.modified : undefined,
    };
  } catch {
    return null;
  }
}

/** Progressive write of a project file if the gateway supports PUT /gateway/projects/:id/files. */
export async function writeProjectFile(
  config: GatewayConfig,
  projectId: string,
  path: string,
  content: string
): Promise<{ saved: boolean; unsupported?: boolean; error?: string }> {
  const base = cleanBaseUrl(config.baseUrl);
  try {
    const res = await fetch(
      `${base}/gateway/projects/${encodeURIComponent(projectId)}/files?path=${encodeURIComponent(path)}`,
      {
        method: 'PUT',
        headers: buildAdminHeaders(config),
        body: JSON.stringify({ path, content }),
      }
    );
    if (res.status === 404 || res.status === 405 || res.status === 501) {
      return { saved: false, unsupported: true };
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return {
        saved: false,
        error: err?.error?.message || err?.detail || `Save failed (${res.status})`,
      };
    }
    return { saved: true };
  } catch (err) {
    return {
      saved: false,
      error: err instanceof Error ? err.message : 'Unable to reach gateway',
    };
  }
}

/** Subfolders of `path` on the gateway's machine (default: home), for picking a project folder. */
export async function listGatewayDirs(config: GatewayConfig, path?: string): Promise<GatewayDirListing> {
  const q = path ? `?path=${encodeURIComponent(path)}` : '';
  return gwFetch<GatewayDirListing>(config, `/gateway/fs/dirs${q}`);
}

export async function listProjects(config: GatewayConfig): Promise<GatewayProject[]> {
  const data = await gwFetch<{ projects?: GatewayProject[] } | GatewayProject[]>(
    config,
    '/gateway/projects'
  );
  return Array.isArray(data) ? data : data.projects || [];
}

export async function createProject(
  config: GatewayConfig,
  payload: { name: string; instructions?: string; metadata?: Record<string, unknown>; root?: string; create?: boolean }
): Promise<GatewayProject> {
  const data = await gwFetch<{ project: GatewayProject }>(config, '/gateway/projects', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.project;
}

export async function updateProject(
  config: GatewayConfig,
  id: string,
  payload: { name: string; instructions?: string; metadata?: Record<string, unknown>; root?: string; create?: boolean }
): Promise<GatewayProject> {
  const data = await gwFetch<{ project: GatewayProject }>(
    config,
    `/gateway/projects/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    }
  );
  return data.project;
}

export async function deleteProject(config: GatewayConfig, id: string): Promise<void> {
  await gwFetch(config, `/gateway/projects/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function getProjectDetail(
  config: GatewayConfig,
  id: string
): Promise<GatewayProjectDetail> {
  return gwFetch<GatewayProjectDetail>(config, `/gateway/projects/${encodeURIComponent(id)}`);
}

export async function getProjectUsage(
  config: GatewayConfig,
  id: string,
  days = 7
): Promise<GatewayProjectUsage> {
  return gwFetch<GatewayProjectUsage>(
    config,
    `/gateway/projects/${encodeURIComponent(id)}/usage?days=${days}`
  );
}

export async function linkTeamToProject(
  config: GatewayConfig,
  teamId: string,
  projectId: string | null
): Promise<void> {
  await gwFetch(config, `/gateway/teams/${encodeURIComponent(teamId)}/project`, {
    method: 'PUT',
    body: JSON.stringify({ project: projectId }),
  });
}
