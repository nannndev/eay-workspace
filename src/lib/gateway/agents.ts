import {
  GatewayAgent,
  GatewayConfig,
  GatewaySkill,
  GatewayTeam,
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
