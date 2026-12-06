import {
  GatewayAccount,
  GatewayAccountUsage,
  GatewayConfig,
  GatewayProvider,
  GatewayProviderModels,
} from '../../types/gateway';
import { gwFetch } from './http';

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

export async function promoteProviderKey(
  config: GatewayConfig,
  providerId: string,
  keyId: string
): Promise<void> {
  await gwFetch(
    config,
    `/gateway/providers/${encodeURIComponent(providerId)}/keys/${encodeURIComponent(keyId)}/promote`,
    {
      method: 'POST',
      body: '{}',
    }
  );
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
  provider: string,
  payload?: {
    gemini_oauth_client_id?: string;
    gemini_oauth_client_secret?: string;
  }
): Promise<StartLoginResponse> {
  return gwFetch<StartLoginResponse>(
    config,
    `/gateway/accounts/${encodeURIComponent(provider)}/start`,
    { method: 'POST', body: JSON.stringify(payload || {}) }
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

export async function getAccountsUsage(config: GatewayConfig): Promise<GatewayAccountUsage[]> {
  const tzOffsetMin = -new Date().getTimezoneOffset();
  const data = await gwFetch<
    { usage?: GatewayAccountUsage[]; accounts?: GatewayAccountUsage[] } | GatewayAccountUsage[]
  >(config, `/gateway/accounts/usage?days=7&tz_offset_min=${tzOffsetMin}`);
  if (Array.isArray(data)) return data;
  return data.usage || data.accounts || [];
}
