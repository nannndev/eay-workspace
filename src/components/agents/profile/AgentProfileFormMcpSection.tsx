import React from 'react';
import { FolderGit2, Globe, Loader2, RefreshCw } from 'lucide-react';
import { GatewayMcpServer, ToolPolicy } from '../../../types/gateway';

interface AgentProfileFormMcpSectionProps {
  agentMcp: string[];
  setAgentMcp: React.Dispatch<React.SetStateAction<string[]>>;
  policyMode: NonNullable<ToolPolicy['mode']>;
  mcpServers: GatewayMcpServer[];
  loadingMcpServer: string | null;
  discoveredMcpTools: Record<string, Array<{ name: string; description?: string }>>;
  isConnected: boolean;
  handleDiscoverMcpTools: (serverName: string) => Promise<void>;
}

/** Built-in project tools row and MCP connector toggles of the agent form. */
export const AgentProfileFormMcpSection: React.FC<AgentProfileFormMcpSectionProps> = ({
  agentMcp,
  setAgentMcp,
  policyMode,
  mcpServers,
  loadingMcpServer,
  discoveredMcpTools,
  isConnected,
  handleDiscoverMcpTools,
}) => (
  <div className="space-y-2">
    <div className="flex items-center justify-between">
      <label className="text-[11px] text-[var(--text-secondary)]">
        Tools & MCP Connectors
      </label>
      <span className="text-[10px] font-mono text-[var(--text-muted)]">
        {agentMcp.includes('*')
          ? 'All active MCP servers (*)'
          : `${agentMcp.length} MCP selected`}
      </span>
    </div>

    <div className="px-2.5 py-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 flex items-center justify-between gap-2 text-[11px]">
      <div className="flex items-center gap-2 min-w-0">
        <FolderGit2 className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
        <div className="truncate">
          <span className="font-mono text-[var(--text-primary)]">eay_project</span>
          <span className="text-[var(--text-muted)] ml-1.5">
            Built-in file, git &amp; terminal tools (auto-enabled on project folders)
          </span>
        </div>
      </div>
      <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] shrink-0">
        {policyMode === 'none'
          ? 'disabled'
          : policyMode === 'read_only'
            ? '5 read/git tools'
            : '10 file/git/shell tools'}
      </span>
    </div>

    <div className="flex flex-wrap gap-1.5 pt-0.5">
      <button
        type="button"
        onClick={() =>
          setAgentMcp((prev) => (prev.includes('*') ? prev.filter((x) => x !== '*') : ['*']))
        }
        title="Attach all enabled MCP servers registered in the gateway"
        className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
          agentMcp.includes('*')
            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
        }`}
      >
        <Globe className="w-3 h-3 text-[var(--accent)]" />
        <span>* (All active MCP)</span>
      </button>

      {mcpServers.map((m) => {
        const selected = agentMcp.includes('*') || agentMcp.includes(m.name);
        const isLoadingTools = loadingMcpServer === m.name;
        const discoveredCount = discoveredMcpTools[m.name]?.length;
        return (
          <div key={m.name} className="inline-flex items-center">
            <button
              type="button"
              onClick={() =>
                setAgentMcp((prev) => {
                  const withoutWildcard = prev.filter((x) => x !== '*');
                  return prev.includes(m.name)
                    ? withoutWildcard.filter((x) => x !== m.name)
                    : [...withoutWildcard, m.name];
                })
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-mono rounded-l-[var(--radius-sm)] border transition-colors cursor-pointer ${
                selected
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  m.enabled ? 'bg-emerald-400' : 'bg-zinc-500'
                }`}
              />
              <span>{m.name}</span>
              {discoveredCount !== undefined && (
                <span className="text-[9px] text-[var(--text-muted)]">({discoveredCount})</span>
              )}
            </button>
            <button
              type="button"
              disabled={!isConnected || isLoadingTools}
              onClick={() => handleDiscoverMcpTools(m.name)}
              title={`Inspect tools on MCP server '${m.name}' for allow/deny rules`}
              className="px-1.5 py-1 text-[10px] font-mono rounded-r-[var(--radius-sm)] border border-l-0 border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-40"
            >
              {isLoadingTools ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <RefreshCw className="w-3 h-3" />
              )}
            </button>
          </div>
        );
      })}
    </div>
  </div>
);
