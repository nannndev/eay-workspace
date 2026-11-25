import {
  GatewayConfig,
  GatewaySessionDetail,
  GatewaySessionSummary,
  WorkspaceSession,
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

// Full eay-workspace sessions (UI state) stored in the gateway DB.
export async function listWorkspaceSessions(config: GatewayConfig): Promise<WorkspaceSession[]> {
  const data = await gwFetch<{ sessions?: WorkspaceSession[] }>(config, '/gateway/workspace/sessions?limit=2000');
  return data.sessions || [];
}

export async function saveWorkspaceSession(config: GatewayConfig, session: WorkspaceSession): Promise<void> {
  await gwFetch(config, `/gateway/workspace/sessions/${encodeURIComponent(session.id)}`, {
    method: 'PUT',
    body: JSON.stringify(session),
  });
}

export async function deleteWorkspaceSession(config: GatewayConfig, id: string): Promise<void> {
  await gwFetch(config, `/gateway/workspace/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// eay-workspace user preferences (key → JSON) stored in the gateway DB.
export async function getWorkspacePrefs(config: GatewayConfig): Promise<Record<string, unknown>> {
  const data = await gwFetch<{ prefs?: Record<string, unknown> }>(config, '/gateway/workspace/prefs');
  return data.prefs || {};
}

export async function setWorkspacePref(config: GatewayConfig, key: string, value: unknown): Promise<void> {
  await gwFetch(config, `/gateway/workspace/prefs/${encodeURIComponent(key)}`, {
    method: 'PUT',
    body: JSON.stringify(value),
  });
}
