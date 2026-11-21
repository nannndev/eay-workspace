import {
  GatewayConfig,
  GatewaySessionDetail,
  GatewaySessionSummary,
} from '../../types/gateway';
import { gwFetch } from './http';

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
