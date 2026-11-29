import {
  GatewayConfig,
  GatewayProject,
  GatewayProjectDetail,
  GatewayProjectUsage,
} from '../../types/gateway';
import { cleanBaseUrl, buildAdminHeaders, gwFetch } from './http';
import { loadWorkspaceAiSettings } from '../workspace/aiSettings';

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

export interface ProjectGitRepoStatus {
  path: string;
  name: string;
  branch: string | null;
  ahead: number;
  behind: number;
  changes: ProjectChangeRecord[];
}

export interface ProjectGitStatusResponse {
  isGit: boolean;
  multiRepo: boolean;
  branch: string | null;
  ahead: number;
  behind: number;
  changes: ProjectChangeRecord[];
  repos: ProjectGitRepoStatus[];
}

export type ProjectGitActionType =
  | 'stage'
  | 'unstage'
  | 'discard'
  | 'commit'
  | 'push'
  | 'pull'
  | 'branches'
  | 'checkout'
  | 'create_branch'
  | 'log'
  | 'show_commit'
  | 'stash'
  | 'stash_pop'
  | 'stash_list'
  | 'diff_summary';

export interface ProjectGitBranch {
  name: string;
  current: boolean;
  upstream?: string | null;
}

export interface ProjectGitCommit {
  hash: string;
  short_hash: string;
  subject: string;
  author: string;
  date_relative: string;
}

export interface ProjectGitStash {
  ref: string;
  message: string;
}

/**
 * Progressive fetch for project git/working-tree status, branch info, and changes.
 * Returns null cleanly if the gateway version does not implement /changes.
 */
export async function getProjectGitStatus(
  config: GatewayConfig,
  projectId: string
): Promise<ProjectGitStatusResponse | null> {
  const base = cleanBaseUrl(config.baseUrl);
  try {
    const res = await fetch(
      `${base}/gateway/projects/${encodeURIComponent(projectId)}/changes`,
      { headers: buildAdminHeaders(config) }
    );
    if (res.status === 404 || res.status === 405 || res.status === 501) return null;
    if (!res.ok) return null;
    const data = await res.json();
    const parseChangesList = (items: Array<Record<string, unknown>>): ProjectChangeRecord[] =>
      items
        .filter((item) => typeof item?.path === 'string' && item.path.trim().length > 0)
        .map((item) => {
          const rawStatus = String(item.status || 'M').toUpperCase();
          const status: ProjectChangeStatus =
            rawStatus.startsWith('A')
              ? 'A'
              : rawStatus === '??' || rawStatus.startsWith('U')
              ? 'U'
              : rawStatus.startsWith('D')
              ? 'D'
              : rawStatus.startsWith('R')
              ? 'R'
              : 'M';
          return {
            path: String(item.path),
            repoPath: typeof item.repo_path === 'string' ? item.repo_path : undefined,
            repo: typeof item.repo === 'string' ? item.repo : undefined,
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

    const rawList: Array<Record<string, unknown>> = Array.isArray(data)
      ? data
      : Array.isArray(data?.changes)
      ? data.changes
      : Array.isArray(data?.files)
      ? data.files
      : [];
    const changes = parseChangesList(rawList);

    const rawRepos: Array<Record<string, unknown>> = Array.isArray(data?.repos) ? data.repos : [];
    const repos: ProjectGitRepoStatus[] = rawRepos.map((r) => ({
      path: typeof r.path === 'string' ? r.path : '',
      name: typeof r.name === 'string' && r.name.trim() ? r.name : typeof r.path === 'string' && r.path ? r.path : '.',
      branch: typeof r.branch === 'string' ? r.branch : null,
      ahead: typeof r.ahead === 'number' ? r.ahead : 0,
      behind: typeof r.behind === 'number' ? r.behind : 0,
      changes: Array.isArray(r.changes) ? parseChangesList(r.changes as Array<Record<string, unknown>>) : [],
    }));

    return {
      isGit: typeof data?.is_git === 'boolean' ? data.is_git : true,
      multiRepo: Boolean(data?.multi_repo) || repos.length > 1,
      branch: typeof data?.branch === 'string' ? data.branch : null,
      ahead: typeof data?.ahead === 'number' ? data.ahead : 0,
      behind: typeof data?.behind === 'number' ? data.behind : 0,
      changes,
      repos,
    };
  } catch {
    return null;
  }
}

export async function getProjectChanges(
  config: GatewayConfig,
  projectId: string
): Promise<ProjectChangeRecord[] | null> {
  const res = await getProjectGitStatus(config, projectId);
  return res ? res.changes : null;
}

export async function runProjectGitAction(
  config: GatewayConfig,
  projectId: string,
  payload: {
    action: ProjectGitActionType;
    paths?: string[];
    message?: string;
    stage_all?: boolean;
    branch?: string;
    commit?: string;
    limit?: number;
    repo?: string;
  }
): Promise<{
  ok: boolean;
  action: string;
  output: string;
  current?: string | null;
  branches?: ProjectGitBranch[];
  commits?: ProjectGitCommit[];
  stashes?: ProjectGitStash[];
}> {
  return gwFetch(
    config,
    `/gateway/projects/${encodeURIComponent(projectId)}/git`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

/** Generate a concise conventional commit message using the configured Workspace Control model (defaults to `auto`). */
export async function generateAiCommitMessage(
  config: GatewayConfig,
  diffText: string,
  modelOverride?: string
): Promise<string> {
  const base = cleanBaseUrl(config.baseUrl);
  const model = (modelOverride || loadWorkspaceAiSettings().commitModel || 'auto').trim();
  const headers = new Headers(
    buildAdminHeaders(config, { 'x-eay-source': 'eay-workspace-git' })
  );
  const res = await fetch(`${base}/v1/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      temperature: 0.2,
      max_tokens: 120,
      messages: [
        {
          role: 'system',
          content:
            'You write concise, accurate Conventional Commit messages (e.g. "feat(git): add branch switcher and commit history"). Reply with ONLY the single-line commit subject, no quotes, no markdown fences, no explanation.',
        },
        {
          role: 'user',
          content: `Generate a commit message for these changes:\n\n${diffText.slice(0, 10000)}`,
        },
      ],
    }),
  });
  if (!res.ok) {
    const err = await res.text().catch(() => '');
    throw new Error(err || `AI commit generator failed (${res.status})`);
  }
  const json = await res.json();
  const raw = String(json?.choices?.[0]?.message?.content || '').trim();
  const firstLine = raw.replace(/^```[\w]*\n?|\n?```$/g, '').split('\n')[0].trim().replace(/^["']|["']$/g, '');
  if (!firstLine) throw new Error('Model returned an empty commit message');
  return firstLine;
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
