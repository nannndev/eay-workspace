import {
  GatewayConfig,
  GatewayEvent,
  GatewayHealth,
  GatewayModel,
} from '../../types/gateway';
import { parseGatewayCapabilities } from './capabilities';
import { buildAdminHeaders, cleanBaseUrl } from './http';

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
    if (body.status === 'ok') {
      try {
        const adminController = new AbortController();
        const adminTimer = window.setTimeout(() => adminController.abort(), 2500);
        const adminRes = await fetch(`${base}/gateway/settings`, {
          method: 'GET',
          headers: buildAdminHeaders(config),
          signal: adminController.signal,
        });
        window.clearTimeout(adminTimer);

        if (adminRes.status === 401) {
          let detail = '';
          try {
            const errBody = await adminRes.json();
            detail = String(errBody?.detail || errBody?.error?.message || '').trim();
          } catch {
            // ignore non-json 401 body
          }
          return {
            service: body.service || 'eay-gateway',
            status: 'unauthorized',
            version: body.version,
            latencyMs,
            capabilities: parseGatewayCapabilities(body.capabilities),
            adminAuthRequired: body.admin_auth_required === true,
            error:
              detail ||
              'Admin token required. Enter EAY_GATEWAY_ADMIN_TOKEN in Gateway Settings, or stop any external gateway running with --admin-token on port 20129.',
          };
        }

        if (adminRes.status === 403) {
          let detail = '';
          try {
            const errBody = await adminRes.json();
            detail = String(errBody?.detail || errBody?.error?.message || '').trim();
          } catch {
            // ignore non-json 403 body
          }
          if (detail.toLowerCase().includes('origin')) {
            return {
              service: body.service || 'eay-gateway',
              status: 'cors_blocked',
              version: body.version,
              latencyMs,
              capabilities: parseGatewayCapabilities(body.capabilities),
              adminAuthRequired: body.admin_auth_required === true,
              error: detail,
            };
          }
          if (
            detail.toLowerCase().includes('admin') ||
            detail.toLowerCase().includes('loopback') ||
            detail.toLowerCase().includes('read-only')
          ) {
            return {
              service: body.service || 'eay-gateway',
              status: 'unauthorized',
              version: body.version,
              latencyMs,
              capabilities: parseGatewayCapabilities(body.capabilities),
              adminAuthRequired: body.admin_auth_required === true,
              error: detail,
            };
          }
        }
      } catch {
        // Older or minimal servers/mocks without /gateway/settings fall back to ok
      }
    }

    return {
      service: body.service || 'eay-gateway',
      status: body.status === 'ok' ? 'ok' : 'offline',
      version: body.version,
      latencyMs,
      capabilities: parseGatewayCapabilities(body.capabilities),
      adminAuthRequired: body.admin_auth_required === true,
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

export function normalizeGatewayEvent(evt: GatewayEvent): GatewayEvent {
  const runId = evt.run_id || evt.id;
  const model = evt.model || evt.target || undefined;
  const meta =
    evt.tool && !evt.meta?.tool
      ? { ...(evt.meta || {}), tool: evt.tool }
      : evt.meta;
  return {
    ...evt,
    run_id: runId,
    model,
    meta,
  };
}

// SSE subscription to GET /gateway/events with automatic exponential-backoff reconnect
export function subscribeGatewayEvents(
  config: GatewayConfig,
  onEvent: (event: GatewayEvent) => void,
  onError?: (err: Error) => void
): () => void {
  const controller = new AbortController();
  const base = cleanBaseUrl(config.baseUrl);
  let retryTimer: number | null = null;
  let attempt = 0;

  const connect = async () => {
    if (controller.signal.aborted) return;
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

      attempt = 0;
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
            const evt = normalizeGatewayEvent(JSON.parse(dataStr) as GatewayEvent);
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

    if (!controller.signal.aborted) {
      const delayMs = Math.min(8000, 1000 * Math.pow(2, Math.min(attempt, 3)));
      attempt += 1;
      retryTimer = window.setTimeout(() => {
        retryTimer = null;
        void connect();
      }, delayMs);
    }
  };

  void connect();

  return () => {
    if (retryTimer !== null) {
      window.clearTimeout(retryTimer);
      retryTimer = null;
    }
    controller.abort();
  };
}
