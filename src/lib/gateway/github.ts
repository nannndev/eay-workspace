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

export interface ProjectGitHubPR {
  number: number;
  title: string;
  state: string;
  draft: boolean;
  html_url: string;
  user: string;
  head_ref: string;
  base_ref: string;
  updated_at: string;
}

export interface ProjectGitHubIssue {
  number: number;
  title: string;
  state: string;
  html_url: string;
  user: string;
  labels: string[];
  comments: number;
  updated_at: string;
}

export interface ProjectGitHubRun {
  id: number;
  name: string;
  display_title: string;
  status: string;
  conclusion: string | null;
  head_branch: string;
  event: string;
  html_url: string;
  updated_at: string;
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
  } | null;
  repos?: ProjectGitHubDetectedRepo[];
  pull_requests: ProjectGitHubPR[];
  issues: ProjectGitHubIssue[];
  workflow_runs: ProjectGitHubRun[];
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

export const getProjectGitHubSummary = (config: GatewayConfig, projectId: string) =>
  gwFetch<ProjectGitHubSummary>(
    config,
    `/gateway/projects/${encodeURIComponent(projectId)}/github`
  );
