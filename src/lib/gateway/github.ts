import { GatewayConfig, GatewayProject } from '../../types/gateway';
import { gwFetch } from './http';

export interface GitHubStatus {
  connected: boolean;
  login: string | null;
  name: string | null;
  avatar_url: string | null;
  auth_method: 'oauth_device' | 'gh_cli' | 'pat' | string | null;
  scopes: string[];
  client_id_configured: boolean;
}

export interface GitHubDeviceStart {
  device_code: string;
  user_code: string;
  verification_uri: string;
  expires_in: number;
  interval: number;
}

export interface GitHubDevicePollResult {
  status: 'pending' | 'slow_down' | 'connected';
  interval?: number;
  github?: GitHubStatus;
}

export interface GitHubRepoSummary {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  description: string | null;
  html_url: string;
  clone_url: string;
  default_branch: string;
  updated_at: string;
  language: string | null;
  stargazers_count: number;
}

export interface ProjectGitHubLabel {
  name: string;
  color: string;
}

export interface ProjectGitHubPR {
  number: number;
  title: string;
  state: string;
  draft: boolean;
  merged_at?: string | null;
  html_url: string;
  user: string;
  user_avatar?: string;
  head_ref: string;
  base_ref: string;
  labels?: string[];
  label_details?: ProjectGitHubLabel[];
  body?: string;
  created_at?: string;
  updated_at: string;
}

export interface ProjectGitHubIssue {
  number: number;
  title: string;
  state: string;
  state_reason?: string | null;
  html_url: string;
  user: string;
  user_avatar?: string;
  labels: string[];
  label_details?: ProjectGitHubLabel[];
  assignees?: string[];
  body?: string;
  comments: number;
  created_at?: string;
  updated_at: string;
  closed_at?: string | null;
}

export interface ProjectGitHubRun {
  id: number;
  run_number?: number;
  name: string;
  display_title: string;
  status: string;
  conclusion: string | null;
  head_branch: string;
  head_sha?: string;
  actor?: string;
  event: string;
  html_url: string;
  created_at?: string;
  updated_at: string;
}

export interface ProjectGitHubBranch {
  name: string;
  protected: boolean;
  commit_sha: string;
  is_default: boolean;
  html_url: string;
}

export interface ProjectGitHubComment {
  id: number;
  user: string;
  user_avatar?: string;
  body: string;
  created_at: string;
  updated_at?: string;
  html_url: string;
}

export interface ProjectGitHubPRFile {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
  changes: number;
  patch: string;
}

export interface ProjectGitHubPRDetail {
  number: number;
  title: string;
  state: string;
  draft: boolean;
  merged: boolean;
  merged_at: string | null;
  mergeable_state: string | null;
  body: string;
  user: string;
  user_avatar?: string;
  head_ref: string;
  base_ref: string;
  additions: number;
  deletions: number;
  changed_files: number;
  commits: number;
  label_details: ProjectGitHubLabel[];
  reviewers: string[];
  created_at: string;
  updated_at: string;
  html_url: string;
  comments: ProjectGitHubComment[];
  files: ProjectGitHubPRFile[];
}

export interface ProjectGitHubIssueDetail {
  number: number;
  title: string;
  state: string;
  state_reason: string | null;
  body: string;
  user: string;
  user_avatar?: string;
  label_details: ProjectGitHubLabel[];
  assignees: string[];
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  html_url: string;
  comments: ProjectGitHubComment[];
}

export interface ProjectGitHubDetectedRepo {
  path: string;
  owner: string;
  name: string;
  full_name: string;
  html_url: string;
}

export interface ProjectGitHubSummary {
  connected: boolean;
  detected: boolean;
  repo: {
    owner: string;
    name: string;
    full_name: string;
    html_url: string;
    default_branch?: string;
    description?: string | null;
    private?: boolean;
    stargazers_count?: number;
    forks_count?: number;
  } | null;
  repos?: ProjectGitHubDetectedRepo[];
  pull_requests: ProjectGitHubPR[];
  issues: ProjectGitHubIssue[];
  workflow_runs: ProjectGitHubRun[];
  branches?: ProjectGitHubBranch[];
}

export const getGitHubStatus = (config: GatewayConfig) =>
  gwFetch<GitHubStatus>(config, '/gateway/integrations/github/status');

export const connectGitHubToken = (config: GatewayConfig, token: string) =>
  gwFetch<GitHubStatus>(config, '/gateway/integrations/github/connect', {
    method: 'POST',
    body: JSON.stringify({ token, auth_method: 'pat' }),
  });

export const importGitHubCli = (config: GatewayConfig) =>
  gwFetch<GitHubStatus>(config, '/gateway/integrations/github/import-cli', {
    method: 'POST',
    body: JSON.stringify({}),
  });

export const startGitHubDeviceFlow = (config: GatewayConfig, clientId?: string) =>
  gwFetch<GitHubDeviceStart>(config, '/gateway/integrations/github/device/start', {
    method: 'POST',
    body: JSON.stringify(clientId ? { client_id: clientId } : {}),
  });

export const pollGitHubDeviceFlow = (
  config: GatewayConfig,
  deviceCode: string,
  clientId?: string
) =>
  gwFetch<GitHubDevicePollResult>(config, '/gateway/integrations/github/device/poll', {
    method: 'POST',
    body: JSON.stringify({
      device_code: deviceCode,
      ...(clientId ? { client_id: clientId } : {}),
    }),
  });

export const disconnectGitHub = (config: GatewayConfig) =>
  gwFetch<{ ok: boolean; github: GitHubStatus }>(config, '/gateway/integrations/github/disconnect', {
    method: 'DELETE',
  });

export const listGitHubRepos = (config: GatewayConfig, query = '', page = 1) => {
  const qs = new URLSearchParams();
  if (query.trim()) qs.set('q', query.trim());
  if (page > 1) qs.set('page', String(page));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return gwFetch<{ repos: GitHubRepoSummary[] }>(
    config,
    `/gateway/integrations/github/repos${suffix}`
  );
};

export const cloneGitHubRepo = (
  config: GatewayConfig,
  payload: {
    full_name: string;
    destination_parent: string;
    folder_name?: string;
    create_project?: boolean;
  }
) =>
  gwFetch<{ ok: boolean; path: string; project?: GatewayProject | null }>(
    config,
    '/gateway/integrations/github/clone',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );

export const getProjectGitHubSummary = (
  config: GatewayConfig,
  projectId: string,
  options?: { repo?: string; prState?: 'all' | 'open' | 'closed'; issueState?: 'all' | 'open' | 'closed' }
) => {
  const qs = new URLSearchParams();
  if (options?.repo) qs.set('repo', options.repo);
  if (options?.prState) qs.set('pr_state', options.prState);
  if (options?.issueState) qs.set('issue_state', options.issueState);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return gwFetch<ProjectGitHubSummary>(
    config,
    `/gateway/projects/${encodeURIComponent(projectId)}/github${suffix}`
  );
};

export const getProjectGitHubPRDetail = (
  config: GatewayConfig,
  projectId: string,
  number: number,
  repo?: string
) => {
  const suffix = repo ? `?repo=${encodeURIComponent(repo)}` : '';
  return gwFetch<ProjectGitHubPRDetail>(
    config,
    `/gateway/projects/${encodeURIComponent(projectId)}/github/pulls/${number}${suffix}`
  );
};

export const getProjectGitHubIssueDetail = (
  config: GatewayConfig,
  projectId: string,
  number: number,
  repo?: string
) => {
  const suffix = repo ? `?repo=${encodeURIComponent(repo)}` : '';
  return gwFetch<ProjectGitHubIssueDetail>(
    config,
    `/gateway/projects/${encodeURIComponent(projectId)}/github/issues/${number}${suffix}`
  );
};

export const addProjectGitHubComment = (
  config: GatewayConfig,
  projectId: string,
  number: number,
  body: string,
  repo?: string
) => {
  const suffix = repo ? `?repo=${encodeURIComponent(repo)}` : '';
  return gwFetch<ProjectGitHubComment>(
    config,
    `/gateway/projects/${encodeURIComponent(projectId)}/github/issues/${number}/comments${suffix}`,
    {
      method: 'POST',
      body: JSON.stringify({ body }),
    }
  );
};
