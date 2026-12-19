import {
  GatewayConfig,
  GatewayProject,
  GatewayProjectDetail,
  GatewayProjectUsage,
} from '../../types/gateway';
import { cleanBaseUrl, buildAdminHeaders, gwFetch } from './http';

export * from './projectsGit';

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
  /** Path relative to the owning Git repository (differs from `path` in multi-repo workspaces). */
  repoPath?: string;
  /** Owning Git repository folder relative to the project root (empty string for single-repo root). */
  repo?: string;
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

/** A folder's entries or a file's text/binary metadata inside a project's root. */
export async function getProjectFiles(
  config: GatewayConfig,
  projectId: string,
  path = ''
): Promise<{
  path: string;
  entries?: ProjectFileEntry[];
  content?: string;
  base64?: string;
  data_url?: string;
  mime_type?: string;
  encoding?: string;
  size?: number;
  truncated?: boolean;
}> {
  const q = path ? `?path=${encodeURIComponent(path)}` : '';
  return gwFetch(config, `/gateway/projects/${encodeURIComponent(projectId)}/files${q}`);
}

/**
 * Progressive fetch for binary project files (images, PDFs) from the gateway.
 * Checks JSON base64/data_url first, then tries raw endpoint variants cleanly without throwing.
 */
export async function fetchProjectBinaryDataUrl(
  config: GatewayConfig,
  projectId: string,
  path: string,
  fallbackMime: string
): Promise<{ dataUrl?: string; size?: number; error?: string }> {
  const base = cleanBaseUrl(config.baseUrl);
  const encodedProject = encodeURIComponent(projectId);
  const encodedPath = encodeURIComponent(path);

  const blobToDataUrl = (blob: Blob, mimeOverride?: string): Promise<string> =>
    new Promise((resolve, reject) => {
      const target =
        mimeOverride && (!blob.type || blob.type === 'application/octet-stream')
          ? new Blob([blob], { type: mimeOverride })
          : blob;
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to decode binary file'));
      reader.readAsDataURL(target);
    });

  // Try raw endpoints first so large images don't fail UTF-8 decoding on the gateway
  const rawUrls = [
    `${base}/gateway/projects/${encodedProject}/files/raw?path=${encodedPath}`,
    `${base}/gateway/projects/${encodedProject}/files?path=${encodedPath}&raw=1`,
  ];

  for (const url of rawUrls) {
    try {
      const res = await fetch(url, { headers: buildAdminHeaders(config) });
      if (!res.ok) continue;
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('application/json')) {
        const json = await res.json().catch(() => null);
        if (json?.data_url && typeof json.data_url === 'string') {
          return { dataUrl: json.data_url, size: json.size };
        }
        if (json?.base64 && typeof json.base64 === 'string') {
          const mime = json.mime_type || fallbackMime;
          return { dataUrl: `data:${mime};base64,${json.base64}`, size: json.size };
        }
        continue;
      }
      const blob = await res.blob();
      if (blob.size > 0) {
        const dataUrl = await blobToDataUrl(blob, fallbackMime);
        return { dataUrl, size: blob.size };
      }
    } catch {
      // try next fallback
    }
  }

  // Fallback to standard JSON endpoint in case it returns base64 / data_url
  try {
    const res = await getProjectFiles(config, projectId, path);
    if (res.data_url) return { dataUrl: res.data_url, size: res.size };
    if (res.base64) {
      const mime = res.mime_type || fallbackMime;
      return { dataUrl: `data:${mime};base64,${res.base64}`, size: res.size };
    }
    if (res.content && res.content.startsWith('data:')) {
      return { dataUrl: res.content, size: res.size };
    }
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : 'Binary preview not supported by gateway endpoint',
    };
  }

  return {
    error: 'Gateway did not return binary image/PDF payload for this file. Open a local folder to preview binary assets directly.',
  };
}

export interface ProjectTerminalResult {
  ok: boolean;
  command: string;
  cwd: string;
  stdout: string;
  stderr: string;
  exit_code: number;
  timed_out: boolean;
  duration_ms: number;
}

export async function execProjectTerminal(
  config: GatewayConfig,
  projectId: string,
  payload: {
    command: string;
    cwd?: string;
    timeout_secs?: number;
  }
): Promise<ProjectTerminalResult> {
  return gwFetch<ProjectTerminalResult>(
    config,
    `/gateway/projects/${encodeURIComponent(projectId)}/terminal`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export interface ProjectSearchMatch {
  path: string;
  line: number;
  column: number;
  text: string;
}

export async function createProjectDir(
  config: GatewayConfig,
  projectId: string,
  path: string
): Promise<{ path: string; created: boolean }> {
  return gwFetch(config, `/gateway/projects/${encodeURIComponent(projectId)}/mkdir`, {
    method: 'POST',
    body: JSON.stringify({ path }),
  });
}

export async function renameProjectEntry(
  config: GatewayConfig,
  projectId: string,
  from: string,
  to: string
): Promise<{ from: string; to: string; renamed: boolean }> {
  return gwFetch(config, `/gateway/projects/${encodeURIComponent(projectId)}/files`, {
    method: 'PATCH',
    body: JSON.stringify({ from, to }),
  });
}

export async function deleteProjectEntry(
  config: GatewayConfig,
  projectId: string,
  path: string,
  recursive = false
): Promise<{ path: string; deleted: boolean }> {
  const qs = `path=${encodeURIComponent(path)}${recursive ? '&recursive=true' : ''}`;
  return gwFetch(config, `/gateway/projects/${encodeURIComponent(projectId)}/files?${qs}`, {
    method: 'DELETE',
  });
}

export async function searchProjectFiles(
  config: GatewayConfig,
  projectId: string,
  params: { q: string; path?: string; caseInsensitive?: boolean; limit?: number }
): Promise<{ query: string; matches: ProjectSearchMatch[]; truncated: boolean }> {
  const sp = new URLSearchParams({ q: params.q });
  if (params.path) sp.set('path', params.path);
  if (params.caseInsensitive) sp.set('case_insensitive', 'true');
  if (params.limit) sp.set('limit', String(params.limit));
  return gwFetch(
    config,
    `/gateway/projects/${encodeURIComponent(projectId)}/search?${sp.toString()}`
  );
}

/** Recursively lists all non-ignored relative file paths inside a project (for `@file` mentions). */
export async function getProjectFileIndex(
  config: GatewayConfig,
  projectId: string,
  query?: string
): Promise<string[]> {
  try {
    const sp = new URLSearchParams({ limit: '1500' });
    if (query?.trim()) sp.set('q', query.trim());
    const res = await gwFetch<{ files?: string[] }>(
      config,
      `/gateway/projects/${encodeURIComponent(projectId)}/files/index?${sp.toString()}`
    );
    return Array.isArray(res?.files) ? res.files : [];
  } catch {
    return [];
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

export async function getProjectFootprint(
  config: GatewayConfig,
  projectId: string
): Promise<import('../../types/gateway').GatewayProjectFootprint> {
  return gwFetch(config, `/gateway/projects/${encodeURIComponent(projectId)}/footprint`);
}

export async function syncProjectFootprint(
  config: GatewayConfig,
  projectId: string
): Promise<{ status: string; synced_sessions: number; footprint: import('../../types/gateway').GatewayProjectFootprint }> {
  return gwFetch(config, `/gateway/projects/${encodeURIComponent(projectId)}/footprint/sync`, {
    method: 'POST',
  });
}

export async function getProjectMemory(
  config: GatewayConfig,
  projectId: string
): Promise<{ exists: boolean; path: string; bytes: number; content: string }> {
  return gwFetch(config, `/gateway/projects/${encodeURIComponent(projectId)}/memory`);
}

export async function saveProjectMemory(
  config: GatewayConfig,
  projectId: string,
  content: string
): Promise<{ status: string; bytes: number; content: string }> {
  return gwFetch(config, `/gateway/projects/${encodeURIComponent(projectId)}/memory`, {
    method: 'PUT',
    body: JSON.stringify({ content }),
  });
}

export async function appendProjectMemory(
  config: GatewayConfig,
  projectId: string,
  note: string,
  title?: string
): Promise<{ status: string; bytes: number; content: string }> {
  return gwFetch(config, `/gateway/projects/${encodeURIComponent(projectId)}/memory/append`, {
    method: 'POST',
    body: JSON.stringify({ note, title }),
  });
}

export async function listProjectCheckpoints(
  config: GatewayConfig,
  projectId: string,
  opts?: { session_id?: string; limit?: number }
): Promise<import('../../types/gateway').ProjectFileCheckpoint[]> {
  const qs = new URLSearchParams();
  if (opts?.session_id) qs.set('session_id', opts.session_id);
  if (opts?.limit) qs.set('limit', String(opts.limit));
  const q = qs.toString() ? `?${qs.toString()}` : '';
  const data = await gwFetch<{ checkpoints?: import('../../types/gateway').ProjectFileCheckpoint[] }>(
    config,
    `/gateway/projects/${encodeURIComponent(projectId)}/checkpoints${q}`
  );
  return data.checkpoints || [];
}

export async function createProjectCheckpoint(
  config: GatewayConfig,
  projectId: string,
  payload: { label?: string; session_id?: string; message_id?: string }
): Promise<import('../../types/gateway').ProjectFileCheckpoint> {
  const data = await gwFetch<{ checkpoint: import('../../types/gateway').ProjectFileCheckpoint }>(
    config,
    `/gateway/projects/${encodeURIComponent(projectId)}/checkpoints`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  return data.checkpoint;
}

export async function restoreProjectCheckpoint(
  config: GatewayConfig,
  projectId: string,
  checkpointId: string
): Promise<{ status: string; checkpoint: import('../../types/gateway').ProjectFileCheckpoint }> {
  return gwFetch(
    config,
    `/gateway/projects/${encodeURIComponent(projectId)}/checkpoints/${encodeURIComponent(checkpointId)}/restore`,
    { method: 'POST' }
  );
}
