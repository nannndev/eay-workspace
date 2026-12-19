import { GatewayConfig } from '../../types/gateway';
import { cleanBaseUrl, buildAdminHeaders, gwFetch } from './http';
import { loadWorkspaceAiSettings } from '../workspace/aiSettings';
import type { ProjectChangeRecord, ProjectChangeStatus } from './projects';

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
