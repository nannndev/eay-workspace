import {
  GatewayConfig,
  GatewayMcpCallResult,
  GatewayMcpServer,
} from '../../types/gateway';
import { gwFetch } from './http';

// MCP Servers
export async function listMcpServers(config: GatewayConfig): Promise<GatewayMcpServer[]> {
  const data = await gwFetch<
    | { mcp_servers?: GatewayMcpServer[]; servers?: GatewayMcpServer[]; mcp?: GatewayMcpServer[] }
    | GatewayMcpServer[]
  >(config, '/gateway/mcp');
  if (Array.isArray(data)) return data;
  // The gateway answers { mcp_servers: [...] }; the other keys are kept for older builds.
  return data.mcp_servers || data.servers || data.mcp || [];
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

interface RawMcpTool {
  name?: string;
  description?: string;
  function?: {
    name?: string;
    description?: string;
  };
}

function normalizeMcpToolName(raw: string): string {
  // eay-core's `/gateway/mcp/:name/tools` returns OpenAI function schemas whose names are
  // prefixed as `mcp__<server>__<tool>`, while `/call` expects the raw unprefixed tool name.
  const stripped = raw.replace(/^mcp__[^_]+(?:_[^_]+)*__/, '');
  return stripped || raw;
}

export async function listMcpServerTools(
  config: GatewayConfig,
  name: string
): Promise<Array<{ name: string; description?: string }>> {
  const data = await gwFetch<{ tools?: RawMcpTool[] }>(
    config,
    `/gateway/mcp/${encodeURIComponent(name)}/tools`,
    { method: 'POST', body: '{}' }
  );
  return (data.tools || [])
    .map((t) => {
      const rawName = (t.name || t.function?.name || '').trim();
      const description = (t.description || t.function?.description || '').trim() || undefined;
      return { name: normalizeMcpToolName(rawName), description };
    })
    .filter((t) => Boolean(t.name));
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

export async function startMcpOAuth(
  config: GatewayConfig,
  name: string,
  url: string
): Promise<{
  kind: 'redirect';
  server_name: string;
  auth_url: string;
  redirect_uri: string;
  auto_callback?: boolean;
}> {
  return gwFetch(config, '/gateway/mcp/oauth/start', {
    method: 'POST',
    body: JSON.stringify({ name, url }),
  });
}
