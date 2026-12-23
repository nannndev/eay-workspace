import {
  GatewayBuiltinMcpServer,
  GatewayConfig,
  GatewayMcpCallResult,
  GatewayMcpServer,
} from '../../types/gateway';
import { gwFetch } from './http';

/** Fallback list shown when connected to an older eay-core that does not yet emit `builtin_servers`. */
export const DEFAULT_BUILTIN_MCP_SERVERS: GatewayBuiltinMcpServer[] = [
  {
    name: 'eay_media',
    label: 'Media & Documents',
    description: 'Generate images, TTS audio, and downloadable PDF/DOCX/HTML/CSV/MD files.',
    status: 'active',
    intent_gated: true,
    tools: [
      { name: 'generate_image', description: 'Generate an image from a text prompt.' },
      { name: 'generate_audio', description: 'Generate spoken audio (TTS) from text.' },
      { name: 'generate_document', description: 'Generate PDF, DOCX, HTML, CSV, or Markdown documents.' },
    ],
  },
  {
    name: 'eay_workspace',
    label: 'Workspace Files & Terminal',
    description: 'Read, edit, search files, and run commands inside the active project folder.',
    status: 'active',
    intent_gated: false,
    tools: [
      { name: 'read_file' },
      { name: 'write_file' },
      { name: 'edit_file' },
      { name: 'list_dir' },
      { name: 'find_files' },
      { name: 'grep' },
      { name: 'run_command' },
    ],
  },
  {
    name: 'eay_cortex',
    label: 'Project Cortex',
    description: 'Symbol-aware codebase search, outline, call graph, and project knowledge.',
    status: 'active',
    intent_gated: false,
    tools: [
      { name: 'cortex_search' },
      { name: 'cortex_outline' },
      { name: 'cortex_graph' },
    ],
  },
  {
    name: 'eay_web',
    label: 'Web Search & Fetch',
    description: 'Search the web and read live documentation pages.',
    status: 'active',
    intent_gated: false,
    tools: [
      { name: 'web_search' },
      { name: 'web_fetch' },
    ],
  },
  {
    name: 'eay_github',
    label: 'GitHub',
    description: 'Inspect pull requests, issues, workflows, and create PRs.',
    status: 'requires_auth',
    intent_gated: true,
    tools: [
      { name: 'list_prs' },
      { name: 'list_issues' },
      { name: 'create_pr' },
    ],
  },
  {
    name: 'eay_tasks',
    label: 'Project Tasks',
    description: 'Create, update, and track project Kanban tasks and blockers.',
    status: 'active',
    intent_gated: true,
    tools: [
      { name: 'list_tasks' },
      { name: 'create_task' },
      { name: 'update_task' },
    ],
  },
  {
    name: 'eay_skills',
    label: 'Skills',
    description: 'Search, read, create, install, and update skills.',
    status: 'active',
    intent_gated: true,
    tools: [
      { name: 'read_skill' },
      { name: 'search_skills' },
      { name: 'preview_skill' },
      { name: 'create_skill' },
      { name: 'update_skill' },
      { name: 'install_skill' },
    ],
  },
  {
    name: 'eay_control',
    label: 'Gateway Control',
    description: 'Inspect gateway health, providers, and routing status via Assistant.',
    status: 'active',
    intent_gated: false,
    tools: [
      { name: 'gateway_status' },
      { name: 'list_providers' },
    ],
  },
];

// MCP Servers
export async function listMcpServers(config: GatewayConfig): Promise<GatewayMcpServer[]> {
  const data = await gwFetch<
    | {
        mcp_servers?: GatewayMcpServer[];
        servers?: GatewayMcpServer[];
        mcp?: GatewayMcpServer[];
        builtin_servers?: GatewayBuiltinMcpServer[];
      }
    | GatewayMcpServer[]
  >(config, '/gateway/mcp');
  if (Array.isArray(data)) return data;
  // The gateway answers { mcp_servers: [...] }; the other keys are kept for older builds.
  return data.mcp_servers || data.servers || data.mcp || [];
}

export async function listBuiltinMcpServers(
  config: GatewayConfig
): Promise<GatewayBuiltinMcpServer[]> {
  const data = await gwFetch<
    { builtin_servers?: GatewayBuiltinMcpServer[] } | GatewayMcpServer[]
  >(config, '/gateway/mcp');
  if (!Array.isArray(data) && Array.isArray(data.builtin_servers) && data.builtin_servers.length > 0) {
    return data.builtin_servers;
  }
  return DEFAULT_BUILTIN_MCP_SERVERS;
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
