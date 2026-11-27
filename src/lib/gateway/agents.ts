import {
  GatewayAgent,
  GatewayConfig,
  GatewaySkill,
  GatewayTeam,
  MarketplaceSkillDetail,
  MarketplaceSkillItem,
} from '../../types/gateway';
import { gwFetch } from './http';

// Skills
export async function listSkills(config: GatewayConfig): Promise<GatewaySkill[]> {
  const data = await gwFetch<{ skills?: GatewaySkill[] } | GatewaySkill[]>(
    config,
    '/gateway/skills'
  );
  return Array.isArray(data) ? data : data.skills || [];
}

export type MarketplaceLeaderboardView = 'all-time' | 'trending' | 'hot';

export async function searchMarketplaceSkills(
  config: GatewayConfig,
  query = '',
  limit = 20,
  offset = 0,
  options?: { view?: MarketplaceLeaderboardView; official?: boolean }
): Promise<{
  skills: MarketplaceSkillItem[];
  total: number;
  offset: number;
  has_more: boolean;
}> {
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });
  const trimmed = query.trim();
  if (trimmed) {
    params.set('q', trimmed);
  }
  if (options?.view) {
    params.set('view', options.view);
  }
  if (options?.official) {
    params.set('official', 'true');
  }
  const data = await gwFetch<{
    skills?: MarketplaceSkillItem[];
    total?: number;
    offset?: number;
    has_more?: boolean;
  }>(config, `/gateway/skills/marketplace?${params.toString()}`);
  const skills = data.skills || [];
  return {
    skills,
    total: data.total ?? skills.length,
    offset: data.offset ?? offset,
    has_more: Boolean(data.has_more),
  };
}

export async function fetchMarketplaceSkill(
  config: GatewayConfig,
  source: string,
  skillId: string
): Promise<MarketplaceSkillDetail> {
  return gwFetch<MarketplaceSkillDetail>(config, '/gateway/skills/marketplace/fetch', {
    method: 'POST',
    body: JSON.stringify({ source, skillId }),
  });
}

export async function upsertSkill(
  config: GatewayConfig,
  skill: { name: string; description?: string; prompt: string; source?: string }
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

export interface LocalDiscoveredSkill {
  name: string;
  description: string;
  sources: string[];
  path: string;
  status: 'new' | 'updated' | 'installed';
}

export interface LocalScannedDir {
  label: string;
  path: string;
  exists: boolean;
}

export interface LocalSkillsScanResponse {
  scanned_dirs: LocalScannedDir[];
  skills: LocalDiscoveredSkill[];
  summary: {
    total: number;
    new: number;
    updated: number;
    installed: number;
  };
}

export interface LocalSkillsImportResponse {
  imported: string[];
  updated: string[];
  skipped: string[];
  total_imported: number;
}

export async function scanLocalSkills(
  config: GatewayConfig,
  dir?: string
): Promise<LocalSkillsScanResponse> {
  const q = dir && dir.trim() ? `?dir=${encodeURIComponent(dir.trim())}` : '';
  return gwFetch<LocalSkillsScanResponse>(config, `/gateway/skills/local/scan${q}`);
}

export async function importLocalSkills(
  config: GatewayConfig,
  payload: { names?: string[]; overwrite?: boolean; dir?: string }
): Promise<LocalSkillsImportResponse> {
  return gwFetch<LocalSkillsImportResponse>(config, '/gateway/skills/local/import', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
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

export async function toggleAgent(config: GatewayConfig, name: string): Promise<GatewayAgent> {
  const data = await gwFetch<{ agent?: GatewayAgent } & Partial<GatewayAgent>>(
    config,
    `/gateway/agents/${encodeURIComponent(name)}/toggle`,
    { method: 'PATCH', body: '{}' }
  );
  return data.agent || (data as GatewayAgent);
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
