import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Cpu, Play, Plus, Server, Store, Trash2, Wrench } from 'lucide-react';
import { GatewayMcpCallResult } from '../../types/gateway';
import {
  callMcpTool,
  DEFAULT_BUILTIN_MCP_SERVERS,
  deleteMcpServer,
  importMcpConfig,
  listMcpServerTools,
  saveMcpServer,
  toggleMcpServer,
} from '../../lib/gateway';
import { useGateway } from '../../hooks/gateway/useGatewayConnection';
import { useBuiltinMcpServers, useMcpServers } from '../../hooks/gateway/gatewayQueries';
import { CustomSelect } from '../ui/CustomSelect';
import { McpCatalogSection } from './McpCatalogSection';
import { MCP_CATALOG } from '../../lib/gateway/mcpCatalog';

interface McpPanelProps {
  onNotice: (msg: string) => void;
  defaultTab?: 'catalog' | 'installed';
}

/** MCP panel: 256-plugin MCP marketplace + register/import custom MCP servers & direct tool runner. */
export const McpPanel: React.FC<McpPanelProps> = ({
  onNotice: setNotice,
  defaultTab = 'installed',
}) => {
  const { config, isConnected, refresh: onRefreshAll } = useGateway();
  const { data: mcpServers = [] } = useMcpServers();
  const { data: builtinServers = DEFAULT_BUILTIN_MCP_SERVERS } = useBuiltinMcpServers();
  const [subTab, setSubTab] = useState<'catalog' | 'installed'>(defaultTab);
  const [expandedBuiltins, setExpandedBuiltins] = useState<Record<string, boolean>>({});
  // MCP form & Direct Tool Runner state
  const [mcpName, setMcpName] = useState('');
  const [mcpTransport, setMcpTransport] = useState<'http' | 'stdio'>('http');
  const [mcpUrl, setMcpUrl] = useState('');
  const [mcpCommand, setMcpCommand] = useState('');
  const [mcpArgs, setMcpArgs] = useState('');
  const [mcpImportJson, setMcpImportJson] = useState('');
  const [mcpToolsMap, setMcpToolsMap] = useState<
    Record<string, Array<{ name: string; description?: string }>>
  >({});
  const [mcpRunnerState, setMcpRunnerState] = useState<
    Record<
      string,
      {
        tool: string;
        argsJson: string;
        busy: boolean;
        result?: GatewayMcpCallResult;
      }
    >
  >({});

  const handleRunMcpTool = async (serverName: string) => {
    const st = mcpRunnerState[serverName];
    if (!st?.tool) return;
    setMcpRunnerState((prev) => ({
      ...prev,
      [serverName]: { ...st, busy: true },
    }));
    try {
      const parsedArgs = st.argsJson.trim() ? JSON.parse(st.argsJson) : {};
      const res = await callMcpTool(config, serverName, st.tool, parsedArgs);
      setMcpRunnerState((prev) => ({
        ...prev,
        [serverName]: { ...prev[serverName], busy: false, result: res },
      }));
    } catch (err) {
      setMcpRunnerState((prev) => ({
        ...prev,
        [serverName]: {
          ...prev[serverName],
          busy: false,
          result: {
            ok: false,
            error: err instanceof Error ? err.message : 'Invalid JSON or tool call failed.',
          },
        },
      }));
    }
  };

  const handleSaveMcp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mcpName.trim()) return;
    try {
      await saveMcpServer(
        config,
        mcpTransport === 'http'
          ? { name: mcpName.trim(), transport: 'http', url: mcpUrl.trim() }
          : {
              name: mcpName.trim(),
              transport: 'stdio',
              command: mcpCommand.trim(),
              args: mcpArgs
                .split(' ')
                .map((s) => s.trim())
                .filter(Boolean),
            }
      );
      setMcpName('');
      setMcpUrl('');
      setMcpCommand('');
      setMcpArgs('');
      await onRefreshAll();
      setNotice('MCP server registered.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to register MCP server.');
    }
  };

  const handleImportMcp = async () => {
    try {
      const parsed = JSON.parse(mcpImportJson);
      const res = await importMcpConfig(config, parsed);
      setMcpImportJson('');
      await onRefreshAll();
      setNotice(`Imported ${res.imported?.length || 0} MCP server(s).`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Invalid MCP config JSON.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-tabs: Marketplace Catalog vs Installed & Custom */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 p-1 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => setSubTab('catalog')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'catalog'
                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Store className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Catalog</span>
            <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
              {MCP_CATALOG.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('installed')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'installed'
                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Server className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Installed &amp; Custom</span>
            <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
              {builtinServers.length + mcpServers.length}
            </span>
          </button>
        </div>

        {subTab === 'catalog' && (
          <button
            type="button"
            onClick={() => setSubTab('installed')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Custom Server / JSON</span>
          </button>
        )}
      </div>

      {subTab === 'catalog' ? (
        <McpCatalogSection
          config={config}
          isConnected={isConnected}
          installedServers={mcpServers}
          onRefreshAll={onRefreshAll}
          onNotice={setNotice}
          onOpenInstalledTab={() => setSubTab('installed')}
        />
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5">
          {/* Built-in MCP Servers (always available in eay-core) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cpu className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Built-in MCP Servers
                </span>
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                  {builtinServers.length} active in eay-core
                </span>
              </div>
            </div>
            <div className="space-y-2">
              {builtinServers.map((b) => {
                const isExpanded = Boolean(expandedBuiltins[b.name]);
                const needsAuth = b.status === 'requires_auth';
                return (
                  <div
                    key={b.name}
                    className="p-3.5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              needsAuth ? 'bg-amber-400' : 'bg-emerald-400'
                            }`}
                          />
                          <span className="text-sm font-semibold text-[var(--text-primary)]">
                            {b.label}
                          </span>
                          <span className="text-[11px] font-mono text-[var(--text-muted)]">
                            {b.name}
                          </span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--accent)]/15 text-[var(--accent)]">
                            Built-in
                          </span>
                          {b.intent_gated && (
                            <span
                              title="Loaded automatically only when relevant to save context tokens"
                              className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-muted)]"
                            >
                              On-demand
                            </span>
                          )}
                          {needsAuth && (
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400">
                              Connect GitHub
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[var(--text-secondary)] mt-1 pl-4">
                          {b.description}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedBuiltins((prev) => ({ ...prev, [b.name]: !prev[b.name] }))
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0 cursor-pointer"
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-3 h-3" />
                        ) : (
                          <ChevronRight className="w-3 h-3" />
                        )}
                        <span>{b.tools.length} tools</span>
                      </button>
                    </div>
                    {isExpanded && b.tools.length > 0 && (
                      <div className="pt-2 pl-4 border-t border-[var(--border-subtle)] flex flex-wrap gap-1.5">
                        {b.tools.map((t) => (
                          <span
                            key={t.name}
                            title={t.description || t.name}
                            className="inline-flex items-center px-2 py-0.5 text-[11px] font-mono rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                          >
                            {t.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* External & Custom MCP Servers */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <Server className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                External &amp; Custom MCP Servers
              </span>
              <span className="font-mono text-[10px] text-[var(--text-muted)]">
                ({mcpServers.length})
              </span>
            </div>
          {mcpServers.length === 0 ? (
            <div className="p-8 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-3">
              <Server className="w-6 h-6 text-[var(--text-muted)] mx-auto" />
              <div>
                <div className="text-sm font-medium text-[var(--text-primary)]">
                  No external MCP servers configured
                </div>
                <p className="text-xs text-[var(--text-muted)] mt-1">
                  Register local stdio or remote Streamable HTTP MCP servers, or pick from the 1-click catalog.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubTab('catalog')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
              >
                <Store className="w-3.5 h-3.5" />
                <span>Browse {MCP_CATALOG.length} MCP Integrations</span>
              </button>
            </div>
          ) : (
            mcpServers.map((srv) => (
              <div
                key={srv.name}
                className="p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] bg-[var(--bg-surface)] space-y-2.5 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          srv.enabled ? 'bg-emerald-400' : 'bg-[var(--text-muted)]/50'
                        }`}
                      />
                      <span className="text-sm font-semibold font-mono text-[var(--text-primary)]">
                        {srv.name}
                      </span>
                      {srv.account_label && (
                        <>
                          <span className="text-[var(--text-muted)] text-xs" aria-hidden="true">·</span>
                          <span className="text-[11px] font-mono text-emerald-400 truncate max-w-[260px]">
                            {srv.account_label}
                          </span>
                        </>
                      )}
                    </div>
                    <div className="text-xs font-mono text-[var(--text-muted)] truncate mt-0.5 pl-4">
                      {srv.transport} · {srv.url || `${srv.command} ${(srv.args || []).join(' ')}`}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const tools = await listMcpServerTools(config, srv.name);
                          setMcpToolsMap((prev) => ({ ...prev, [srv.name]: tools }));
                          if (tools.length > 0) {
                            setMcpRunnerState((prev) => ({
                              ...prev,
                              [srv.name]: prev[srv.name] || {
                                tool: tools[0].name,
                                argsJson: '{}',
                                busy: false,
                              },
                            }));
                          }
                        } catch (err) {
                          setNotice(err instanceof Error ? err.message : 'Failed to list tools.');
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                    >
                      <Wrench className="w-3 h-3" />
                      <span>
                        Tools{mcpToolsMap[srv.name] ? ` (${mcpToolsMap[srv.name].length})` : ''}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await toggleMcpServer(config, srv.name, !srv.enabled);
                        await onRefreshAll();
                      }}
                      className={`px-2.5 py-1 text-xs rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                        srv.enabled
                          ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {srv.enabled ? 'Enabled' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteMcpServer(config, srv.name);
                        await onRefreshAll();
                      }}
                      aria-label={`Delete MCP server ${srv.name}`}
                      className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-red-400 hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {mcpToolsMap[srv.name] && (
                  <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-2.5">
                    <div className="text-[11px] font-mono text-[var(--text-muted)]">
                      Discovered tools ({mcpToolsMap[srv.name].length}) — Direct Tool Runner (POST /gateway/mcp/{srv.name}/call)
                    </div>
                    {mcpToolsMap[srv.name].length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {mcpToolsMap[srv.name].map((t) => {
                          const selected =
                            (mcpRunnerState[srv.name]?.tool || mcpToolsMap[srv.name][0].name) ===
                            t.name;
                          return (
                            <button
                              key={t.name}
                              type="button"
                              title={t.description || t.name}
                              onClick={() =>
                                setMcpRunnerState((prev) => ({
                                  ...prev,
                                  [srv.name]: {
                                    ...(prev[srv.name] || { argsJson: '{}', busy: false }),
                                    tool: t.name,
                                  },
                                }))
                              }
                              className={`px-2 py-0.5 text-[11px] font-mono rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                                selected
                                  ? 'border-[var(--accent)]/60 bg-[var(--accent-soft)] text-[var(--accent)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                              }`}
                            >
                              {t.name}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {mcpToolsMap[srv.name].length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <CustomSelect
                            mono
                            className="flex-1 min-w-0"
                            value={
                              mcpRunnerState[srv.name]?.tool || mcpToolsMap[srv.name][0].name
                            }
                            onChange={(val) =>
                              setMcpRunnerState((prev) => ({
                                ...prev,
                                [srv.name]: {
                                  ...(prev[srv.name] || { argsJson: '{}', busy: false }),
                                  tool: val,
                                },
                              }))
                            }
                            options={mcpToolsMap[srv.name].map((t) => ({
                              value: t.name,
                              label: t.name,
                              sublabel: t.description ? t.description.slice(0, 64) : undefined,
                            }))}
                          />
                          <button
                            type="button"
                            disabled={!isConnected || mcpRunnerState[srv.name]?.busy}
                            onClick={() => handleRunMcpTool(srv.name)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40 whitespace-nowrap"
                          >
                            <Play className="w-3 h-3" />
                            <span>{mcpRunnerState[srv.name]?.busy ? 'Running...' : 'Call'}</span>
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          value={mcpRunnerState[srv.name]?.argsJson ?? '{}'}
                          onChange={(e) =>
                            setMcpRunnerState((prev) => ({
                              ...prev,
                              [srv.name]: {
                                ...(prev[srv.name] || {
                                  tool: mcpToolsMap[srv.name][0].name,
                                  busy: false,
                                }),
                                argsJson: e.target.value,
                              },
                            }))
                          }
                          placeholder='{"path": "."}'
                          className="w-full px-2.5 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                        />
                        {mcpRunnerState[srv.name]?.result && (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px] font-mono">
                              <span
                                className={
                                  mcpRunnerState[srv.name].result?.ok
                                    ? 'text-emerald-400'
                                    : 'text-red-400'
                                }
                              >
                                {mcpRunnerState[srv.name].result?.ok ? 'OK' : 'Error'}
                              </span>
                              {mcpRunnerState[srv.name].result?.duration_ms !== undefined && (
                                <span className="text-[var(--text-muted)] tabular-nums">
                                  {mcpRunnerState[srv.name].result?.duration_ms}ms
                                </span>
                              )}
                            </div>
                            <pre className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--bg-code)] border border-[var(--border-subtle)] text-[11px] font-mono text-[var(--text-primary)] whitespace-pre-wrap max-h-40 overflow-y-auto m-0">
                              {mcpRunnerState[srv.name].result?.output ||
                                mcpRunnerState[srv.name].result?.error ||
                                '(empty output)'}
                            </pre>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <form
            onSubmit={handleSaveMcp}
            className="p-5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3.5"
          >
            <div className="text-sm font-semibold text-[var(--text-primary)]">
              Register MCP Server
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="mcp-name" className="block text-xs text-[var(--text-secondary)] mb-1">Name</label>
                <input
                  id="mcp-name"
                  type="text"
                  value={mcpName}
                  onChange={(e) => setMcpName(e.target.value)}
                  placeholder="filesystem"
                  className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                />
              </div>
              <div>
                <label htmlFor="mcp-transport" className="block text-xs text-[var(--text-secondary)] mb-1">
                  Transport
                </label>
                <CustomSelect
                  id="mcp-transport"
                  mono
                  value={mcpTransport}
                  onChange={(val) => setMcpTransport(val as 'http' | 'stdio')}
                  options={[
                    { value: 'http', label: 'http (Streamable)' },
                    { value: 'stdio', label: 'stdio (Local process)' },
                  ]}
                />
              </div>
            </div>

            {mcpTransport === 'http' ? (
              <div>
                <label htmlFor="mcp-url" className="block text-xs text-[var(--text-secondary)] mb-1">URL</label>
                <input
                  id="mcp-url"
                  type="text"
                  value={mcpUrl}
                  onChange={(e) => setMcpUrl(e.target.value)}
                  placeholder="https://mcp.example.com/mcp"
                  className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                />
              </div>
            ) : (
              <>
                <div>
                  <label htmlFor="mcp-command" className="block text-xs text-[var(--text-secondary)] mb-1">
                    Command
                  </label>
                  <input
                    id="mcp-command"
                    type="text"
                    value={mcpCommand}
                    onChange={(e) => setMcpCommand(e.target.value)}
                    placeholder="npx"
                    className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="mcp-args" className="block text-xs text-[var(--text-secondary)] mb-1">
                    Arguments (space separated)
                  </label>
                  <input
                    id="mcp-args"
                    type="text"
                    value={mcpArgs}
                    onChange={(e) => setMcpArgs(e.target.value)}
                    placeholder="-y @modelcontextprotocol/server-filesystem /workspace"
                    className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={!isConnected || !mcpName.trim()}
              className="w-full py-2 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40"
            >
              Save MCP Server
            </button>
          </form>

          <div className="p-5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              Import Claude / Cursor mcpServers JSON
            </div>
            <textarea
              value={mcpImportJson}
              onChange={(e) => setMcpImportJson(e.target.value)}
              rows={4}
              placeholder='{"mcpServers":{"github":{"url":"..."}}}'
              className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
            />
            <button
              type="button"
              onClick={handleImportMcp}
              disabled={!isConnected || !mcpImportJson.trim()}
              className="w-full py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40"
            >
              Import JSON
            </button>
          </div>
        </div>
      </div>
      )}
    </div>
  );
};
