import React, { useState } from 'react';
import { Play, Server, Trash2, Wrench } from 'lucide-react';
import { GatewayMcpCallResult } from '../../types/gateway';
import {
  callMcpTool,
  deleteMcpServer,
  importMcpConfig,
  listMcpServerTools,
  saveMcpServer,
  toggleMcpServer,
} from '../../lib/gateway';
import { useGateway } from '../../hooks/gateway/useGatewayConnection';
import { useMcpServers } from '../../hooks/gateway/gatewayQueries';
import { CustomSelect } from '../ui/CustomSelect';
import { McpCatalogSection } from './McpCatalogSection';
import { MCP_CATALOG } from '../../lib/gateway/mcpCatalog';

/** Gateway → MCP tab: 256-plugin MCP marketplace + register/import custom MCP servers & direct tool runner. */
export const McpPanel: React.FC<{ onNotice: (msg: string) => void }> = ({ onNotice: setNotice }) => {
  const { config, isConnected, refresh: onRefreshAll } = useGateway();
  const { data: mcpServers = [] } = useMcpServers();
  const [subTab, setSubTab] = useState<'catalog' | 'installed'>('catalog');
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
      <div className="flex items-center gap-1.5 border-b border-[var(--border-subtle)] pb-3">
        <button
          type="button"
          onClick={() => setSubTab('catalog')}
          className={`px-3 py-1.5 text-xs rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
            subTab === 'catalog'
              ? 'bg-[var(--bg-elevated)] border-[var(--border-strong)] text-[var(--text-primary)] font-medium'
              : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          MCP Catalog{' '}
          <span className="font-mono text-[10px] opacity-70 tabular-nums">{MCP_CATALOG.length}</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('installed')}
          className={`px-3 py-1.5 text-xs rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
            subTab === 'installed'
              ? 'bg-[var(--bg-elevated)] border-[var(--border-strong)] text-[var(--text-primary)] font-medium'
              : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          Installed &amp; Custom{' '}
          <span className="font-mono text-[10px] opacity-70 tabular-nums">{mcpServers.length}</span>
        </button>
      </div>

      {subTab === 'catalog' ? (
        <McpCatalogSection
          config={config}
          isConnected={isConnected}
          installedServers={mcpServers}
          onRefreshAll={onRefreshAll}
          onNotice={setNotice}
        />
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-3">
          {mcpServers.length === 0 ? (
            <div className="p-8 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center">
              <Server className="w-6 h-6 text-[var(--text-muted)] mx-auto mb-2" />
              <div className="text-sm font-medium text-[var(--text-primary)]">
                No external MCP servers configured
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Register local stdio or remote Streamable HTTP MCP servers to expose tools via x-eay-mcp.
              </p>
            </div>
          ) : (
            mcpServers.map((srv) => (
              <div
                key={srv.name}
                className="p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2.5"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold font-mono text-[var(--text-primary)]">
                        {srv.name}
                      </span>
                      {srv.account_label && (
                        <span className="text-[10.5px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 truncate max-w-[260px]">
                          {srv.account_label}
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-mono text-[var(--text-muted)] truncate">
                      {srv.transport} · {srv.url || `${srv.command} ${(srv.args || []).join(' ')}`}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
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
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      <Wrench className="w-3 h-3" />
                      <span>Tools</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await toggleMcpServer(config, srv.name, !srv.enabled);
                        await onRefreshAll();
                      }}
                      className="px-2.5 py-1 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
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
                      className="p-1 text-[var(--text-muted)] hover:text-red-400"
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
