import {
  GatewayAccount,
  GatewayAccountUsage,
  GatewayAgent,
  GatewayAnalytics,
  GatewayApproval,
  GatewayConfig,
  GatewayEvent,
  GatewayHealth,
  GatewayMcpCallResult,
  GatewayMcpServer,
  GatewayModel,
  GatewayProject,
  GatewayProjectDetail,
  GatewayProjectUsage,
  GatewayProvider,
  GatewayProviderModels,
  GatewaySessionDetail,
  GatewaySessionSummary,
  GatewaySettings,
  GatewaySkill,
  GatewayStats,
  GatewaySubagentRun,
  GatewayTeam,
  GatewayUsageRow,
  GatewayVirtualKey,
  MessageAttachment,
  ReasoningEffort,
} from '../types/gateway';

export function normalizeGatewayBaseUrl(url: string): string {
  const cleaned = url
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/(?:gateway\/health|health|v1)$/i, '')
    .replace(/\/+$/, '');
  return cleaned || 'http://127.0.0.1:20129';
}

function cleanBaseUrl(url: string): string {
  return normalizeGatewayBaseUrl(url);
}

function buildAdminHeaders(config: GatewayConfig, extra?: Record<string, string>): HeadersInit {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    ...extra,
  };
  if (config.adminToken.trim()) {
    headers['x-admin-token'] = config.adminToken.trim();
    headers['authorization'] = `Bearer ${config.adminToken.trim()}`;
  }
  return headers;
}

async function gwFetch<T>(
  config: GatewayConfig,
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const base = cleanBaseUrl(config.baseUrl);
  const res = await fetch(`${base}${path}`, {
    ...options,
    headers: {
      ...buildAdminHeaders(config),
      ...(options.headers || {}),
    },
  });

  if (!res.ok) {
    let errMessage = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      errMessage = data?.error?.message || data?.detail || errMessage;
    } catch {
      const txt = await res.text().catch(() => '');
      if (txt) errMessage = txt.slice(0, 240);
    }
    throw new Error(errMessage);
  }

  if (res.status === 204) return {} as T;
  return res.json() as Promise<T>;
}

export async function probeGatewayHealth(config: GatewayConfig): Promise<GatewayHealth> {
  const base = cleanBaseUrl(config.baseUrl);
  const started = performance.now();
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3200);
    const res = await fetch(`${base}/gateway/health`, {
      method: 'GET',
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    const latencyMs = Math.round(performance.now() - started);

    if (res.status === 403) {
      return {
        status: 'cors_blocked',
        latencyMs,
        error: `Origin blocked (403). Start gateway with --console-origin ${window.location.origin}`,
      };
    }
    if (!res.ok) {
      return {
        status: 'offline',
        latencyMs,
        error: `Gateway returned HTTP ${res.status}`,
      };
    }

    const body = await res.json();
    return {
      service: body.service || 'eay-gateway',
      status: body.status === 'ok' ? 'ok' : 'offline',
      version: body.version,
      latencyMs,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to reach gateway';
    return {
      status: 'offline',
      error: msg,
    };
  }
}

export async function listModels(config: GatewayConfig): Promise<GatewayModel[]> {
  const base = cleanBaseUrl(config.baseUrl);
  const headers: Record<string, string> = {};
  if (config.virtualKey.trim()) {
    headers['authorization'] = `Bearer ${config.virtualKey.trim()}`;
  }
  const res = await fetch(`${base}/v1/models`, { headers });
  if (!res.ok) throw new Error(`Models request failed (${res.status})`);
  const data = await res.json();
  return Array.isArray(data?.data) ? data.data : [];
}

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

// Virtual Keys
export async function listVirtualKeys(config: GatewayConfig): Promise<GatewayVirtualKey[]> {
  const data = await gwFetch<{ keys?: GatewayVirtualKey[] } | GatewayVirtualKey[]>(
    config,
    '/gateway/keys'
  );
  return Array.isArray(data) ? data : data.keys || [];
}

export async function createVirtualKey(
  config: GatewayConfig,
  payload: {
    name: string;
    allowed_providers?: string[];
    rate_limit_per_min?: number;
    max_tokens_budget?: number;
    max_cost_usd?: number;
    max_concurrent?: number;
    default_skills?: string[];
    tool_policy?: Record<string, unknown>;
  }
): Promise<{ key: string; id?: string; record?: GatewayVirtualKey }> {
  return gwFetch(config, '/gateway/keys', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function toggleVirtualKey(
  config: GatewayConfig,
  id: string,
  enabled: boolean
): Promise<void> {
  await gwFetch(config, `/gateway/keys/${encodeURIComponent(id)}/toggle`, {
    method: 'PATCH',
    body: JSON.stringify({ enabled }),
  });
}

export async function deleteVirtualKey(config: GatewayConfig, id: string): Promise<void> {
  await gwFetch(config, `/gateway/keys/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function linkKeyToProject(
  config: GatewayConfig,
  keyId: string,
  projectId: string | null
): Promise<void> {
  await gwFetch(config, `/gateway/keys/${encodeURIComponent(keyId)}/project`, {
    method: 'PUT',
    body: JSON.stringify({ project: projectId }),
  });
}

// Gateway SQLite Sessions
export async function listGatewaySessions(
  config: GatewayConfig,
  limit = 100
): Promise<GatewaySessionSummary[]> {
  const data = await gwFetch<{ sessions?: GatewaySessionSummary[] } | GatewaySessionSummary[]>(
    config,
    `/gateway/sessions?limit=${limit}`
  );
  return Array.isArray(data) ? data : data.sessions || [];
}

export async function getGatewaySession(
  config: GatewayConfig,
  id: string
): Promise<GatewaySessionDetail> {
  return gwFetch<GatewaySessionDetail>(config, `/gateway/sessions/${encodeURIComponent(id)}`);
}

export async function renameGatewaySession(config: GatewayConfig, id: string, title: string): Promise<void> {
  await gwFetch(config, `/gateway/sessions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ title }),
  });
}

export async function deleteGatewaySession(config: GatewayConfig, id: string): Promise<void> {
  await gwFetch(config, `/gateway/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// Skills
export async function listSkills(config: GatewayConfig): Promise<GatewaySkill[]> {
  const data = await gwFetch<{ skills?: GatewaySkill[] } | GatewaySkill[]>(
    config,
    '/gateway/skills'
  );
  return Array.isArray(data) ? data : data.skills || [];
}

export async function upsertSkill(
  config: GatewayConfig,
  skill: { name: string; description?: string; prompt: string }
): Promise<void> {
  await gwFetch(config, `/gateway/skills/${encodeURIComponent(skill.name)}`, {
    method: 'PUT',
    body: JSON.stringify(skill),
  });
}

export async function toggleSkill(
  config: GatewayConfig,
  name: string,
  enabled: boolean
): Promise<void> {
  await gwFetch(config, `/gateway/skills/${encodeURIComponent(name)}/toggle`, {
    method: 'PATCH',
    body: JSON.stringify({ enabled }),
  });
}

export async function deleteSkill(config: GatewayConfig, name: string): Promise<void> {
  await gwFetch(config, `/gateway/skills/${encodeURIComponent(name)}`, { method: 'DELETE' });
}

// Agents
export async function listAgents(config: GatewayConfig): Promise<GatewayAgent[]> {
  const data = await gwFetch<{ agents?: GatewayAgent[] } | GatewayAgent[]>(
    config,
    '/gateway/agents'
  );
  return Array.isArray(data) ? data : data.agents || [];
}

export async function upsertAgent(config: GatewayConfig, agent: GatewayAgent): Promise<void> {
  await gwFetch(config, `/gateway/agents/${encodeURIComponent(agent.name)}`, {
    method: 'PUT',
    body: JSON.stringify(agent),
  });
}

export async function deleteAgent(config: GatewayConfig, name: string): Promise<void> {
  await gwFetch(config, `/gateway/agents/${encodeURIComponent(name)}`, { method: 'DELETE' });
}

// Teams
export async function listTeams(config: GatewayConfig): Promise<GatewayTeam[]> {
  const data = await gwFetch<{ teams?: GatewayTeam[] } | GatewayTeam[]>(config, '/gateway/teams');
  return Array.isArray(data) ? data : data.teams || [];
}

export async function saveTeam(
  config: GatewayConfig,
  team: { id?: string; name: string; lead: string; members: string[] }
): Promise<GatewayTeam> {
  const data = await gwFetch<{ team?: GatewayTeam } & Partial<GatewayTeam>>(
    config,
    '/gateway/teams',
    {
      method: 'POST',
      body: JSON.stringify(team),
    }
  );
  return data.team || (data as GatewayTeam);
}

export async function deleteTeam(config: GatewayConfig, id: string): Promise<void> {
  await gwFetch(config, `/gateway/teams/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// MCP Servers
export async function listMcpServers(config: GatewayConfig): Promise<GatewayMcpServer[]> {
  const data = await gwFetch<{ servers?: GatewayMcpServer[]; mcp?: GatewayMcpServer[] } | GatewayMcpServer[]>(
    config,
    '/gateway/mcp'
  );
  if (Array.isArray(data)) return data;
  return data.servers || data.mcp || [];
}

export async function saveMcpServer(
  config: GatewayConfig,
  server: Omit<GatewayMcpServer, 'enabled'>
): Promise<void> {
  await gwFetch(config, '/gateway/mcp', {
    method: 'POST',
    body: JSON.stringify(server),
  });
}

export async function toggleMcpServer(
  config: GatewayConfig,
  name: string,
  enabled: boolean
): Promise<void> {
  await gwFetch(config, `/gateway/mcp/${encodeURIComponent(name)}/toggle`, {
    method: 'PATCH',
    body: JSON.stringify({ enabled }),
  });
}

export async function deleteMcpServer(config: GatewayConfig, name: string): Promise<void> {
  await gwFetch(config, `/gateway/mcp/${encodeURIComponent(name)}`, { method: 'DELETE' });
}

export async function importMcpConfig(
  config: GatewayConfig,
  rawJson: Record<string, unknown>
): Promise<{ imported?: string[]; errors?: Record<string, string> }> {
  return gwFetch(config, '/gateway/mcp/import', {
    method: 'POST',
    body: JSON.stringify(rawJson),
  });
}

export async function listMcpServerTools(
  config: GatewayConfig,
  name: string
): Promise<Array<{ name: string; description?: string }>> {
  const data = await gwFetch<{ tools?: Array<{ name: string; description?: string }> }>(
    config,
    `/gateway/mcp/${encodeURIComponent(name)}/tools`,
    { method: 'POST', body: '{}' }
  );
  return data.tools || [];
}

export async function callMcpTool(
  config: GatewayConfig,
  serverName: string,
  tool: string,
  args: Record<string, unknown>
): Promise<GatewayMcpCallResult> {
  return gwFetch<GatewayMcpCallResult>(
    config,
    `/gateway/mcp/${encodeURIComponent(serverName)}/call`,
    {
      method: 'POST',
      body: JSON.stringify({ tool, arguments: args }),
    }
  );
}

// Providers, Accounts & Routing
export async function listProviders(config: GatewayConfig): Promise<GatewayProvider[]> {
  const data = await gwFetch<{ providers?: GatewayProvider[] } | GatewayProvider[]>(
    config,
    '/gateway/providers'
  );
  return Array.isArray(data) ? data : data.providers || [];
}

export async function connectProvider(
  config: GatewayConfig,
  providerId: string,
  payload: { api_key: string; base_url?: string }
): Promise<void> {
  await gwFetch(config, `/gateway/providers/${encodeURIComponent(providerId)}/connect`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function toggleProvider(
  config: GatewayConfig,
  providerId: string,
  enabled: boolean
): Promise<void> {
  await gwFetch(config, `/gateway/providers/${encodeURIComponent(providerId)}/toggle`, {
    method: 'PATCH',
    body: JSON.stringify({ enabled }),
  });
}

export async function syncProviderModels(
  config: GatewayConfig,
  providerId: string
): Promise<void> {
  await gwFetch(config, `/gateway/providers/${encodeURIComponent(providerId)}/models/sync`, {
    method: 'POST',
    body: '{}',
  });
}

export async function disconnectProvider(
  config: GatewayConfig,
  providerId: string
): Promise<void> {
  await gwFetch(config, `/gateway/providers/${encodeURIComponent(providerId)}/disconnect`, {
    method: 'POST',
    body: '{}',
  });
}

export async function importProviderLogin(
  config: GatewayConfig,
  providerId: string
): Promise<Record<string, unknown>> {
  return gwFetch(config, `/gateway/providers/${encodeURIComponent(providerId)}/import`, {
    method: 'POST',
    body: '{}',
  });
}

export async function addProviderExtraKey(
  config: GatewayConfig,
  providerId: string,
  payload: { api_key: string; label?: string }
): Promise<void> {
  await gwFetch(config, `/gateway/providers/${encodeURIComponent(providerId)}/keys`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function getProviderModels(
  config: GatewayConfig,
  providerId: string
): Promise<GatewayProviderModels> {
  return gwFetch<GatewayProviderModels>(
    config,
    `/gateway/providers/${encodeURIComponent(providerId)}/models`
  );
}

export async function addProviderCustomModel(
  config: GatewayConfig,
  providerId: string,
  model: string
): Promise<void> {
  await gwFetch(config, `/gateway/providers/${encodeURIComponent(providerId)}/models`, {
    method: 'POST',
    body: JSON.stringify({ model }),
  });
}

export async function deleteProviderCustomModel(
  config: GatewayConfig,
  providerId: string,
  model: string
): Promise<void> {
  await gwFetch(config, `/gateway/providers/${encodeURIComponent(providerId)}/models`, {
    method: 'DELETE',
    body: JSON.stringify({ model }),
  });
}

export async function listAccounts(
  config: GatewayConfig
): Promise<{ accounts: GatewayAccount[]; providers?: Array<{ id: string; alias: string; name: string; flow: string }> }> {
  const data = await gwFetch<{
    accounts?: GatewayAccount[];
    providers?: Array<{ id: string; alias: string; name: string; flow: string }>;
  }>(config, '/gateway/accounts');
  return { accounts: data.accounts || [], providers: data.providers || [] };
}

export interface StartLoginResponse {
  session_id: string;
  kind: 'redirect' | 'device';
  auth_url?: string;
  verification_uri?: string;
  user_code?: string;
  interval?: number;
}

export async function startAccountLogin(
  config: GatewayConfig,
  provider: string
): Promise<StartLoginResponse> {
  return gwFetch<StartLoginResponse>(
    config,
    `/gateway/accounts/${encodeURIComponent(provider)}/start`,
    { method: 'POST', body: '{}' }
  );
}

export async function pollAccountLogin(
  config: GatewayConfig,
  provider: string,
  sessionId: string
): Promise<{ status: 'pending' | 'done' | 'expired'; error?: string }> {
  return gwFetch(config, `/gateway/accounts/${encodeURIComponent(provider)}/poll`, {
    method: 'POST',
    body: JSON.stringify({ session_id: sessionId }),
  });
}

export async function completeAccountLogin(
  config: GatewayConfig,
  provider: string,
  sessionId: string,
  callback: string
): Promise<Record<string, unknown>> {
  return gwFetch(config, `/gateway/accounts/${encodeURIComponent(provider)}/complete`, {
    method: 'POST',
    body: JSON.stringify({ session_id: sessionId, callback }),
  });
}

export async function testAccount(
  config: GatewayConfig,
  provider: string,
  accountId: string
): Promise<{ valid: boolean; latency_ms?: number; error?: string }> {
  return gwFetch(config, `/gateway/accounts/${encodeURIComponent(provider)}/test`, {
    method: 'POST',
    body: JSON.stringify({ account_id: accountId }),
  });
}

export async function toggleAccount(
  config: GatewayConfig,
  provider: string,
  accountId: string,
  enabled: boolean
): Promise<void> {
  await gwFetch(
    config,
    `/gateway/accounts/${encodeURIComponent(provider)}/${encodeURIComponent(accountId)}/toggle`,
    { method: 'PATCH', body: JSON.stringify({ enabled }) }
  );
}

export async function deleteAccount(
  config: GatewayConfig,
  provider: string,
  accountId: string
): Promise<void> {
  await gwFetch(
    config,
    `/gateway/accounts/${encodeURIComponent(provider)}/${encodeURIComponent(accountId)}`,
    { method: 'DELETE' }
  );
}

export async function reorderAccounts(
  config: GatewayConfig,
  provider: string,
  accountIds: string[]
): Promise<void> {
  await gwFetch(config, `/gateway/accounts/${encodeURIComponent(provider)}/reorder`, {
    method: 'POST',
    body: JSON.stringify({ account_ids: accountIds }),
  });
}

export async function spawnSubagent(
  config: GatewayConfig,
  payload: {
    role: string;
    model: string;
    prompt: string;
    skills?: string[];
    mcp?: string[];
    parent_id?: string;
  }
): Promise<{ id?: string; subagent?: GatewaySubagentRun }> {
  return gwFetch(config, '/gateway/subagents', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function getAccountsUsage(config: GatewayConfig): Promise<GatewayAccountUsage[]> {
  const tzOffsetMin = -new Date().getTimezoneOffset();
  const data = await gwFetch<{ accounts?: GatewayAccountUsage[] } | GatewayAccountUsage[]>(
    config,
    `/gateway/accounts/usage?days=7&tz_offset_min=${tzOffsetMin}`
  );
  return Array.isArray(data) ? data : data.accounts || [];
}

export async function getRoutingSettings(config: GatewayConfig): Promise<GatewaySettings> {
  const data = await gwFetch<{ settings: GatewaySettings; auto_order?: string[] }>(
    config,
    '/gateway/settings'
  );
  return {
    ...data.settings,
    auto_order: data.auto_order || [],
  };
}

export async function updateRoutingSettings(
  config: GatewayConfig,
  patch: Partial<GatewaySettings> & { clear_gemini_secret?: boolean }
): Promise<void> {
  await gwFetch(config, '/gateway/settings', {
    method: 'POST',
    body: JSON.stringify(patch),
  });
}

export async function listCombos(config: GatewayConfig): Promise<Record<string, string[]>> {
  const data = await gwFetch<{ combos?: Record<string, string[]> }>(config, '/gateway/combos');
  return data.combos || {};
}

export async function saveCombo(
  config: GatewayConfig,
  name: string,
  targets: string[]
): Promise<void> {
  await gwFetch(config, '/gateway/combos', {
    method: 'POST',
    body: JSON.stringify({ name, targets }),
  });
}

export async function deleteCombo(config: GatewayConfig, name: string): Promise<void> {
  await gwFetch(config, `/gateway/combos/${encodeURIComponent(name)}`, { method: 'DELETE' });
}

// Activity, Subagents, Approvals & Analytics
export async function getActivitySnapshot(
  config: GatewayConfig
): Promise<{ events: GatewayEvent[]; subagents: GatewaySubagentRun[] }> {
  const data = await gwFetch<{ events?: GatewayEvent[]; subagents?: GatewaySubagentRun[] }>(
    config,
    '/gateway/activity'
  );
  return { events: data.events || [], subagents: data.subagents || [] };
}

export async function getSubagentTree(config: GatewayConfig): Promise<GatewaySubagentRun[]> {
  const data = await gwFetch<{ tree?: GatewaySubagentRun[]; runs?: GatewaySubagentRun[] } | GatewaySubagentRun[]>(
    config,
    '/gateway/subagents/tree'
  );
  if (Array.isArray(data)) return data;
  return data.tree || data.runs || [];
}

export async function getSubagentDetail(
  config: GatewayConfig,
  id: string
): Promise<GatewaySubagentRun> {
  const data = await gwFetch<{ subagent?: GatewaySubagentRun } & Partial<GatewaySubagentRun>>(
    config,
    `/gateway/subagents/${encodeURIComponent(id)}`
  );
  return data.subagent || (data as GatewaySubagentRun);
}

export async function cancelSubagent(config: GatewayConfig, id: string): Promise<void> {
  await gwFetch(config, `/gateway/subagents/${encodeURIComponent(id)}/cancel`, {
    method: 'POST',
    body: '{}',
  });
}

export async function deleteSubagent(config: GatewayConfig, id: string): Promise<void> {
  await gwFetch(config, `/gateway/subagents/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function listApprovals(config: GatewayConfig): Promise<GatewayApproval[]> {
  const data = await gwFetch<{ approvals?: GatewayApproval[] } | GatewayApproval[]>(
    config,
    '/gateway/approvals'
  );
  return Array.isArray(data) ? data : data.approvals || [];
}

export async function answerApproval(
  config: GatewayConfig,
  id: string,
  approve: boolean
): Promise<void> {
  await gwFetch(config, `/gateway/approvals/${encodeURIComponent(id)}`, {
    method: 'POST',
    body: JSON.stringify({ approve }),
  });
}

export async function getGatewayStats(config: GatewayConfig): Promise<GatewayStats> {
  return gwFetch<GatewayStats>(config, '/gateway/stats');
}

export async function getGatewayAnalytics(
  config: GatewayConfig,
  days = 7
): Promise<GatewayAnalytics> {
  const tzOffsetMin = -new Date().getTimezoneOffset();
  return gwFetch<GatewayAnalytics>(
    config,
    `/gateway/analytics?days=${days}&tz_offset_min=${tzOffsetMin}`
  );
}

export async function listUsageLogs(
  config: GatewayConfig,
  limit = 100
): Promise<GatewayUsageRow[]> {
  const data = await gwFetch<{ usage?: GatewayUsageRow[] }>(
    config,
    `/gateway/usage?limit=${limit}`
  );
  return data.usage || [];
}

export async function clearUsageLogs(config: GatewayConfig): Promise<void> {
  await gwFetch(config, '/gateway/usage', { method: 'DELETE' });
}

// V1 Media & Multi-Protocol Endpoints
function buildV1Headers(config: GatewayConfig, includeJson = true): Record<string, string> {
  const headers: Record<string, string> = {};
  if (includeJson) headers['content-type'] = 'application/json';
  if (config.virtualKey.trim()) {
    headers['authorization'] = `Bearer ${config.virtualKey.trim()}`;
  }
  return headers;
}

export async function generateImage(
  config: GatewayConfig,
  payload: { model: string; prompt: string; size?: string; n?: number }
): Promise<{ data?: Array<{ url?: string; b64_json?: string; revised_prompt?: string }> }> {
  const base = cleanBaseUrl(config.baseUrl);
  const res = await fetch(`${base}/v1/images/generations`, {
    method: 'POST',
    headers: buildV1Headers(config, true),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || err?.detail || `Image generation failed (${res.status})`);
  }
  return res.json();
}

export async function textToSpeech(
  config: GatewayConfig,
  payload: { model: string; input: string; voice: string; response_format?: string }
): Promise<Blob> {
  const base = cleanBaseUrl(config.baseUrl);
  const res = await fetch(`${base}/v1/audio/speech`, {
    method: 'POST',
    headers: buildV1Headers(config, true),
    body: JSON.stringify({ response_format: 'mp3', ...payload }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || err?.detail || `TTS failed (${res.status})`);
  }
  return res.blob();
}

export async function transcribeAudio(
  config: GatewayConfig,
  file: File,
  model: string,
  translate = false
): Promise<{ text: string }> {
  const base = cleanBaseUrl(config.baseUrl);
  const form = new FormData();
  form.append('file', file);
  form.append('model', model || 'auto');
  const endpoint = translate ? '/v1/audio/translations' : '/v1/audio/transcriptions';
  const res = await fetch(`${base}${endpoint}`, {
    method: 'POST',
    headers: buildV1Headers(config, false),
    body: form,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || err?.detail || `Audio request failed (${res.status})`);
  }
  return res.json();
}

export async function createEmbeddings(
  config: GatewayConfig,
  model: string,
  input: string | string[]
): Promise<{ data?: Array<{ embedding: number[]; index: number }>; model?: string; usage?: Record<string, number> }> {
  const base = cleanBaseUrl(config.baseUrl);
  const res = await fetch(`${base}/v1/embeddings`, {
    method: 'POST',
    headers: buildV1Headers(config, true),
    body: JSON.stringify({ model, input }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || err?.detail || `Embeddings failed (${res.status})`);
  }
  return res.json();
}

export async function callAnthropicMessages(
  config: GatewayConfig,
  payload: { model: string; system?: string; max_tokens: number; messages: Array<{ role: string; content: string }> }
): Promise<Record<string, unknown>> {
  const base = cleanBaseUrl(config.baseUrl);
  const res = await fetch(`${base}/v1/messages`, {
    method: 'POST',
    headers: buildV1Headers(config, true),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || err?.detail || `/v1/messages failed (${res.status})`);
  }
  return res.json();
}

export async function callOpenAIResponses(
  config: GatewayConfig,
  payload: { model: string; instructions?: string; input: string; reasoning?: { effort: string } }
): Promise<Record<string, unknown>> {
  const base = cleanBaseUrl(config.baseUrl);
  const res = await fetch(`${base}/v1/responses`, {
    method: 'POST',
    headers: buildV1Headers(config, true),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || err?.detail || `/v1/responses failed (${res.status})`);
  }
  return res.json();
}

// Streaming Chat Completions (/v1/chat/completions)
export interface StreamChatOptions {
  config: GatewayConfig;
  model: string;
  messages: Array<{
    role: 'system' | 'user' | 'assistant';
    content: string;
    attachments?: MessageAttachment[];
  }>;
  sessionId: string;
  runId: string;
  projectId?: string | null;
  teamId?: string | null;
  skills?: string[];
  mcpServers?: string[];
  reasoningEffort?: ReasoningEffort;
  redactSecrets?: boolean;
  maxContextChars?: number;
  temperature?: number;
  signal?: AbortSignal;
  onToken: (delta: { content?: string; reasoning?: string; model?: string }) => void;
  onUsage?: (usage: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number }) => void;
}

export function buildChatRequestSpec(opts: Omit<StreamChatOptions, 'onToken' | 'onUsage' | 'signal'>) {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'x-eay-session-id': opts.sessionId,
    'x-eay-run-id': opts.runId,
  };
  if (opts.config.virtualKey.trim()) {
    headers['authorization'] = `Bearer ${opts.config.virtualKey.trim()}`;
  }
  if (opts.projectId) headers['x-eay-project'] = opts.projectId;
  if (opts.teamId) headers['x-eay-team'] = opts.teamId;
  if (opts.skills && opts.skills.length > 0) headers['x-eay-skills'] = opts.skills.join(',');
  if (opts.mcpServers && opts.mcpServers.length > 0) headers['x-eay-mcp'] = opts.mcpServers.join(',');
  if (opts.redactSecrets) headers['x-eay-redact'] = 'true';
  if (opts.maxContextChars && opts.maxContextChars > 0) {
    headers['x-eay-max-context-chars'] = String(opts.maxContextChars);
  }

  const formattedMessages = opts.messages.map((m) => {
    if (!m.attachments || m.attachments.length === 0) {
      return { role: m.role, content: m.content };
    }
    const parts: Array<Record<string, unknown>> = [];
    if (m.content.trim()) {
      parts.push({ type: 'text', text: m.content });
    }
    for (const att of m.attachments) {
      if (att.kind === 'image' && att.dataUrl) {
        parts.push({ type: 'image_url', image_url: { url: att.dataUrl } });
      } else if (att.kind === 'pdf' && att.dataUrl) {
        parts.push({
          type: 'file',
          file: { filename: att.name, file_data: att.dataUrl },
        });
      } else if (att.textContent) {
        parts.push({
          type: 'text',
          text: `\n--- File: ${att.name} ---\n${att.textContent}\n--- End ${att.name} ---`,
        });
      }
    }
    return { role: m.role, content: parts };
  });

  const body: Record<string, unknown> = {
    model: opts.model || 'auto',
    messages: formattedMessages,
    stream: true,
    stream_options: { include_usage: true },
  };
  if (opts.reasoningEffort && opts.reasoningEffort !== 'off') {
    body.reasoning_effort = opts.reasoningEffort;
  } else if (typeof opts.temperature === 'number') {
    body.temperature = opts.temperature;
  }

  return {
    url: `${cleanBaseUrl(opts.config.baseUrl)}/v1/chat/completions`,
    headers,
    body,
  };
}

export async function streamChatCompletion(opts: StreamChatOptions): Promise<void> {
  const spec = buildChatRequestSpec(opts);
  const res = await fetch(spec.url, {
    method: 'POST',
    headers: spec.headers,
    body: JSON.stringify(spec.body),
    signal: opts.signal,
  });

  if (!res.ok) {
    let message = `Gateway error (${res.status})`;
    try {
      const errJson = await res.json();
      message = errJson?.error?.message || errJson?.detail || message;
    } catch {
      const txt = await res.text().catch(() => '');
      if (txt) message = txt.slice(0, 300);
    }
    throw new Error(message);
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('text/event-stream') && !res.body) {
    const json = await res.json();
    const choice = json?.choices?.[0]?.message;
    if (choice?.reasoning_content) opts.onToken({ reasoning: choice.reasoning_content, model: json.model });
    if (choice?.content) opts.onToken({ content: choice.content, model: json.model });
    if (json?.usage && opts.onUsage) opts.onUsage(json.usage);
    return;
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error('Readable stream unavailable');

  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || !line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') return;

      try {
        const parsed = JSON.parse(payload);
        if (parsed.usage && opts.onUsage) {
          opts.onUsage(parsed.usage);
        }
        const delta = parsed?.choices?.[0]?.delta;
        if (delta) {
          const content = typeof delta.content === 'string' ? delta.content : undefined;
          const reasoning =
            typeof delta.reasoning_content === 'string'
              ? delta.reasoning_content
              : typeof delta.thinking === 'string'
              ? delta.thinking
              : undefined;
          if (content || reasoning) {
            opts.onToken({ content, reasoning, model: parsed.model });
          }
        }
      } catch {
        // Ignore partial or heartbeat SSE chunks
      }
    }
  }
}

// SSE subscription to GET /gateway/events
export function subscribeGatewayEvents(
  config: GatewayConfig,
  onEvent: (event: GatewayEvent) => void,
  onError?: (err: Error) => void
): () => void {
  const controller = new AbortController();
  const base = cleanBaseUrl(config.baseUrl);

  (async () => {
    try {
      const headers: Record<string, string> = { accept: 'text/event-stream' };
      if (config.adminToken.trim()) {
        headers['x-admin-token'] = config.adminToken.trim();
        headers['authorization'] = `Bearer ${config.adminToken.trim()}`;
      }
      const res = await fetch(`${base}/gateway/events`, {
        headers,
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        throw new Error(`Events stream failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const dataStr = line.slice(5).trim();
          if (!dataStr || dataStr === '[DONE]') continue;
          try {
            const evt = JSON.parse(dataStr) as GatewayEvent;
            onEvent(evt);
          } catch {
            // Skip malformed event frames
          }
        }
      }
    } catch (err) {
      if (!controller.signal.aborted && onError) {
        onError(err instanceof Error ? err : new Error('Event stream disconnected'));
      }
    }
  })();

  return () => controller.abort();
}
