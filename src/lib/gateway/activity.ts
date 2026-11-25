import {
  GatewayApproval,
  GatewayConfig,
  GatewayEvent,
  GatewayQuestion,
  GatewaySubagentRun,
} from '../../types/gateway';
import { gwFetch } from './http';
import { normalizeGatewayEvent } from './health';

export async function spawnSubagent(
  config: GatewayConfig,
  payload: {
    role: string;
    model: string;
    prompt: string;
    skills?: string[];
    mcp?: string[];
    parent_id?: string;
    api_key?: string;
  }
): Promise<{ id?: string; subagent?: GatewaySubagentRun }> {
  return gwFetch(config, '/gateway/subagents', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// Activity, Subagents, Approvals & Analytics
export async function getActivitySnapshot(
  config: GatewayConfig
): Promise<{ events: GatewayEvent[]; subagents: GatewaySubagentRun[] }> {
  const data = await gwFetch<{ events?: GatewayEvent[]; subagents?: GatewaySubagentRun[] }>(
    config,
    '/gateway/activity'
  );
  const events = (data.events || [])
    .map(normalizeGatewayEvent)
    .sort((a, b) => (b.ts || 0) - (a.ts || 0));
  return { events, subagents: data.subagents || [] };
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

export async function listQuestions(config: GatewayConfig): Promise<GatewayQuestion[]> {
  const data = await gwFetch<{ questions?: GatewayQuestion[] } | GatewayQuestion[]>(
    config,
    '/gateway/questions'
  );
  return Array.isArray(data) ? data : data.questions || [];
}

export async function answerQuestion(
  config: GatewayConfig,
  id: string,
  answers: Record<string, string | string[]>
): Promise<void> {
  await gwFetch(config, `/gateway/questions/${encodeURIComponent(id)}`, {
    method: 'POST',
    body: JSON.stringify({ answers }),
  });
}
