import {
  GatewayConfig,
  GatewayVirtualKey,
} from '../../types/gateway';
import { gwFetch } from './http';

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
  // The gateway answers { key: { ...record, key: "gw-sk-…" } }; the secret is only in this response.
  const data = await gwFetch<{ key: (GatewayVirtualKey & { key?: string }) | string }>(config, '/gateway/keys', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (typeof data.key === 'string') return { key: data.key };
  const { key: secret = '', ...record } = data.key;
  return { key: secret, id: record.id, record: record as GatewayVirtualKey };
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
