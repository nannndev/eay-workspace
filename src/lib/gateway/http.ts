import {
  GatewayConfig,
} from '../../types/gateway';

export function normalizeGatewayBaseUrl(url: string): string {
  const cleaned = url
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/(?:gateway\/health|health|v1)$/i, '')
    .replace(/\/+$/, '');
  return cleaned || 'http://127.0.0.1:20129';
}

export function cleanBaseUrl(url: string): string {
  return normalizeGatewayBaseUrl(url);
}

/** Names this app in eay-core's per-app usage report. */
export const APP_HEADER = { 'x-eay-app': 'eay-workspace' };

export function buildAdminHeaders(config: GatewayConfig, extra?: Record<string, string>): HeadersInit {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    ...APP_HEADER,
    ...extra,
  };
  if (config.adminToken.trim()) {
    headers['x-admin-token'] = config.adminToken.trim();
    headers['authorization'] = `Bearer ${config.adminToken.trim()}`;
  }
  return headers;
}

export async function gwFetch<T>(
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
      errMessage =
        (typeof data?.error === 'string' ? data.error : data?.error?.message) ||
        data?.message ||
        data?.detail ||
        errMessage;
    } catch {
      const txt = await res.text().catch(() => '');
      if (txt) errMessage = txt.slice(0, 240);
    }
    throw new Error(errMessage);
  }

  if (res.status === 204) return {} as T;
  return res.json() as Promise<T>;
}

// V1 Media & Multi-Protocol Endpoints
export function buildV1Headers(config: GatewayConfig, includeJson = true): Record<string, string> {
  const headers: Record<string, string> = { ...APP_HEADER };
  if (includeJson) headers['content-type'] = 'application/json';
  if (config.virtualKey.trim()) {
    headers['authorization'] = `Bearer ${config.virtualKey.trim()}`;
  }
  // Projects, MCP servers and the assistant need it once the gateway has an admin token.
  if (config.adminToken.trim()) headers['x-admin-token'] = config.adminToken.trim();
  return headers;
}
