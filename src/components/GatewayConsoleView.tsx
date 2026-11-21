import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  LogIn,
  Play,
  Plug,
  RefreshCw,
  Search,
  Server,
  Sliders,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  GatewayAccount,
  GatewayAccountUsage,
  GatewayAnalytics,
  GatewayConfig,
  GatewayHealth,
  GatewayMcpCallResult,
  GatewayMcpServer,
  GatewayProject,
  GatewayProvider,
  GatewayProviderModels,
  GatewaySettings,
  GatewayStats,
  GatewayUsageRow,
  GatewayVirtualKey,
} from '../types/gateway';
import {
  addProviderCustomModel,
  addProviderExtraKey,
  callMcpTool,
  completeAccountLogin,
  connectProvider,
  deleteAccount,
  deleteCombo,
  deleteMcpServer,
  deleteProviderCustomModel,
  disconnectProvider,
  getProviderModels,
  importMcpConfig,
  importProviderLogin,
  listMcpServerTools,
  normalizeGatewayBaseUrl,
  pollAccountLogin,
  reorderAccounts,
  saveCombo,
  saveMcpServer,
  startAccountLogin,
  StartLoginResponse,
  syncProviderModels,
  testAccount,
  toggleAccount,
  toggleMcpServer,
  toggleProvider,
  updateRoutingSettings,
} from '../lib/gatewayClient';
import {
  API_PROVIDER_CATALOG,
  ApiProviderCatalogItem,
  OAUTH_PROVIDER_CATALOG,
  OAuthProviderCatalogItem,
} from '../lib/providerCatalog';
import { VirtualKeysPanel } from './VirtualKeysPanel';
import { UsageProjectsPanel } from './UsageProjectsPanel';

interface GatewayConsoleViewProps {
  config: GatewayConfig;
  health: GatewayHealth;
  routingSettings: GatewaySettings | null;
  combos: Record<string, string[]>;
  providers: GatewayProvider[];
  accounts: GatewayAccount[];
  accountUsage: GatewayAccountUsage[];
  mcpServers: GatewayMcpServer[];
  projects: GatewayProject[];
  virtualKeys: GatewayVirtualKey[];
  usageLogs: GatewayUsageRow[];
  stats: GatewayStats | null;
  analytics: GatewayAnalytics | null;
  onSaveConfig: (next: GatewayConfig) => void;
  onTestConnection: () => Promise<void>;
  onRefreshAll: () => Promise<void>;
  onOpenProjectModal: (project: GatewayProject | null) => void;
}

export const GatewayConsoleView: React.FC<GatewayConsoleViewProps> = ({
  config,
  health,
  routingSettings,
  combos,
  providers,
  accounts,
  accountUsage,
  mcpServers,
  projects,
  virtualKeys,
  usageLogs,
  stats,
  analytics,
  onSaveConfig,
  onRefreshAll,
  onOpenProjectModal,
}) => {
  const [tab, setTab] = useState<'connection' | 'providers' | 'keys' | 'mcp' | 'projects'>(
    'connection'
  );
  const [draftConfig, setDraftConfig] = useState<GatewayConfig>(config);
  const [notice, setNotice] = useState('');
  const [copiedCors, setCopiedCors] = useState(false);

  // Combo form
  const [comboName, setComboName] = useState('');
  const [comboTargets, setComboTargets] = useState('');

  // Gemini OAuth client form
  const [geminiClientId, setGeminiClientId] = useState('');
  const [geminiClientSecret, setGeminiClientSecret] = useState('');

  // Providers & Accounts filters and modals
  const [providerSearch, setProviderSearch] = useState('');
  const [providerFilter, setProviderFilter] = useState<'all' | 'connected' | 'available'>('all');
  const [connectModalProvider, setConnectModalProvider] =
    useState<ApiProviderCatalogItem | null>(null);
  const [connectKey, setConnectKey] = useState('');
  const [connectBaseUrl, setConnectBaseUrl] = useState('');
  const [connecting, setConnecting] = useState(false);

  // Manage connected API provider modal (extra keys + custom models)
  const [manageProvider, setManageProvider] = useState<ApiProviderCatalogItem | null>(null);
  const [manageModels, setManageModels] = useState<GatewayProviderModels | null>(null);
  const [loadingManageModels, setLoadingManageModels] = useState(false);
  const [extraKeyVal, setExtraKeyVal] = useState('');
  const [extraKeyLabel, setExtraKeyLabel] = useState('');
  const [customModelId, setCustomModelId] = useState('');

  // OAuth Login Modal state
  const [oauthModal, setOauthModal] = useState<{
    provider: OAuthProviderCatalogItem;
    session: StartLoginResponse | null;
    loading: boolean;
    callbackUrl: string;
    pollStatus: string;
    error: string;
  } | null>(null);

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

  const isConnected = health.status === 'ok';
  const corsCmd = `eay-gateway --console-origin ${window.location.origin}`;

  useEffect(() => {
    if (routingSettings?.gemini_oauth_client_id !== undefined) {
      setGeminiClientId(routingSettings.gemini_oauth_client_id || '');
    }
  }, [routingSettings?.gemini_oauth_client_id]);

  // Device login polling effect
  useEffect(() => {
    if (!oauthModal?.session || oauthModal.session.kind !== 'device') return;
    if (oauthModal.pollStatus === 'done' || oauthModal.pollStatus === 'expired') return;

    const intervalMs = Math.max(2000, (oauthModal.session.interval || 4) * 1000);
    const timer = window.setInterval(async () => {
      try {
        const res = await pollAccountLogin(
          config,
          oauthModal.provider.id,
          oauthModal.session!.session_id
        );
        if (res.status === 'done') {
          setOauthModal((prev) => (prev ? { ...prev, pollStatus: 'done' } : null));
          await onRefreshAll();
        } else if (res.status === 'expired') {
          setOauthModal((prev) =>
            prev ? { ...prev, pollStatus: 'expired', error: 'Login session expired.' } : null
          );
        }
      } catch (err) {
        setOauthModal((prev) =>
          prev
            ? {
                ...prev,
                error: err instanceof Error ? err.message : 'Polling failed',
              }
            : null
        );
      }
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [oauthModal, config, onRefreshAll]);

  // Merge backend providers with built-in catalog so all 52 providers always display cleanly
  const mergedApiProviders = useMemo(() => {
    const liveMap = new Map<string, GatewayProvider>();
    for (const p of providers) {
      liveMap.set(p.id, p);
    }

    const list = API_PROVIDER_CATALOG.map((cat) => {
      const live = liveMap.get(cat.id);
      return {
        catalog: cat,
        connected: live?.connected ?? false,
        enabled: live?.enabled ?? true,
        base_url: live?.base_url,
        synced_count: live?.synced_count ?? live?.models?.length ?? 0,
        cooling: live?.cooling ?? false,
        latency_ms: live?.latency_ms,
        error: live?.error,
      };
    });

    // Include any extra providers returned by backend that aren't in static catalog
    for (const live of providers) {
      if (!API_PROVIDER_CATALOG.some((c) => c.id === live.id)) {
        list.push({
          catalog: { id: live.id, alias: live.alias || live.id, name: live.name || live.id },
          connected: live.connected,
          enabled: live.enabled,
          base_url: live.base_url,
          synced_count: live.synced_count ?? live.models?.length ?? 0,
          cooling: live.cooling ?? false,
          latency_ms: live.latency_ms,
          error: live.error,
        });
      }
    }

    const q = providerSearch.trim().toLowerCase();
    return list
      .filter((item) => {
        if (providerFilter === 'connected' && !item.connected) return false;
        if (providerFilter === 'available' && item.connected) return false;
        if (!q) return true;
        return (
          item.catalog.id.toLowerCase().includes(q) ||
          item.catalog.name.toLowerCase().includes(q) ||
          item.catalog.alias.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => Number(b.connected) - Number(a.connected));
  }, [providers, providerSearch, providerFilter]);

  const handleSaveAndTest = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized: GatewayConfig = {
      ...draftConfig,
      baseUrl: normalizeGatewayBaseUrl(draftConfig.baseUrl),
    };
    setDraftConfig(normalized);
    onSaveConfig(normalized);
    setNotice('Gateway settings saved and probed.');
    window.setTimeout(() => setNotice(''), 2200);
  };

  const handleUpdateRouting = async (
    patch: Partial<GatewaySettings> & { clear_gemini_secret?: boolean }
  ) => {
    try {
      await updateRoutingSettings(config, patch);
      await onRefreshAll();
      setNotice('Routing settings updated.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to update routing.');
    }
  };

  const priorityList = useMemo(() => {
    if (routingSettings?.provider_priority && routingSettings.provider_priority.length > 0) {
      return routingSettings.provider_priority;
    }
    if (routingSettings?.auto_order && routingSettings.auto_order.length > 0) {
      return routingSettings.auto_order;
    }
    return [];
  }, [routingSettings]);

  const handleMovePriority = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= priorityList.length) return;
    const next = [...priorityList];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    await handleUpdateRouting({ provider_priority: next });
  };

  const handleOpenManageProvider = async (cat: ApiProviderCatalogItem) => {
    setManageProvider(cat);
    setManageModels(null);
    setExtraKeyVal('');
    setExtraKeyLabel('');
    setCustomModelId('');
    if (!isConnected) return;
    setLoadingManageModels(true);
    try {
      const data = await getProviderModels(config, cat.id);
      setManageModels(data);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to load provider models.');
    } finally {
      setLoadingManageModels(false);
    }
  };

  const handleMoveAccount = async (
    providerId: string,
    providerAccounts: GatewayAccount[],
    index: number,
    delta: -1 | 1
  ) => {
    const target = index + delta;
    if (target < 0 || target >= providerAccounts.length) return;
    const ids = providerAccounts.map((a) => a.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(target, 0, moved);
    try {
      await reorderAccounts(config, providerId, ids);
      await onRefreshAll();
      setNotice('Account priority order updated.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to reorder accounts.');
    }
  };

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

  const handleCreateCombo = async (e: React.FormEvent) => {
    e.preventDefault();
    const targets = comboTargets
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!comboName.trim() || targets.length === 0) return;
    try {
      await saveCombo(config, comboName.trim(), targets);
      setComboName('');
      setComboTargets('');
      await onRefreshAll();
      setNotice(`Combo auto/${comboName.trim()} saved.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to save combo.');
    }
  };

  const handleStartOAuth = async (provider: OAuthProviderCatalogItem) => {
    if (!isConnected) {
      setNotice(
        `Backend eay-gateway is offline. Start it locally (${corsCmd}) to run OAuth login for ${provider.name}.`
      );
      return;
    }
    setOauthModal({
      provider,
      session: null,
      loading: true,
      callbackUrl: '',
      pollStatus: 'pending',
      error: '',
    });
    try {
      const session = await startAccountLogin(config, provider.id);
      setOauthModal((prev) => (prev ? { ...prev, session, loading: false } : null));
    } catch (err) {
      setOauthModal((prev) =>
        prev
          ? {
              ...prev,
              loading: false,
              error: err instanceof Error ? err.message : 'Failed to start OAuth flow.',
            }
          : null
      );
    }
  };

  const handleCompleteOAuthCallback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!oauthModal?.session || !oauthModal.callbackUrl.trim()) return;
    try {
      await completeAccountLogin(
        config,
        oauthModal.provider.id,
        oauthModal.session.session_id,
        oauthModal.callbackUrl.trim()
      );
      setOauthModal(null);
      await onRefreshAll();
      setNotice(`Connected ${oauthModal.provider.name} subscription account.`);
    } catch (err) {
      setOauthModal((prev) =>
        prev
          ? { ...prev, error: err instanceof Error ? err.message : 'Callback completion failed.' }
          : null
      );
    }
  };

  const handleImportLogin = async (providerId: string, label: string) => {
    if (!isConnected) {
      setNotice(`Start eay-gateway locally first to import saved credentials for ${label}.`);
      return;
    }
    try {
      await importProviderLogin(config, providerId);
      await onRefreshAll();
      setNotice(`Imported existing CLI login for ${label}.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : `Import failed for ${label}.`);
    }
  };

  const handleConnectApiProviderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!connectModalProvider) return;
    if (!connectModalProvider.noKeyRequired && !connectKey.trim()) return;
    setConnecting(true);
    try {
      await connectProvider(config, connectModalProvider.id, {
        api_key: connectKey.trim() || 'local',
        ...(connectBaseUrl.trim() ? { base_url: connectBaseUrl.trim() } : {}),
      });
      setConnectModalProvider(null);
      setConnectKey('');
      setConnectBaseUrl('');
      await onRefreshAll();
      setNotice(`Connected ${connectModalProvider.name}.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Provider verification failed.');
    } finally {
      setConnecting(false);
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
    <div className="flex-1 overflow-y-auto bg-[var(--bg-canvas)] p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header & Sub-tabs */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[var(--border-subtle)]">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)] m-0">
              Gateway & Routing Control
            </h1>
            <p className="text-xs text-[var(--text-muted)] mt-1 m-0">
              Direct interface to your eay-gateway daemon ({config.baseUrl}).
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-x-auto">
            {(
              [
                { id: 'connection', label: 'Connection & Routing' },
                { id: 'providers', label: 'Providers & Accounts' },
                { id: 'keys', label: `Virtual Keys (${virtualKeys.length})` },
                { id: 'mcp', label: `MCP (${mcpServers.length})` },
                { id: 'projects', label: 'Projects & Usage' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] transition-colors whitespace-nowrap shrink-0 ${
                  tab === t.id
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {notice && (
          <div className="px-4 py-2.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)] flex items-center justify-between gap-3">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice('')}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* CONNECTION & ROUTING */}
        {tab === 'connection' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleSaveAndTest}
              className="lg:col-span-6 p-5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
                  <Plug className="w-4 h-4 text-[var(--text-secondary)]" />
                  <span>Daemon Connection</span>
                </div>
                <span className="text-xs font-mono text-[var(--text-muted)] tabular-nums">
                  {health.status === 'ok'
                    ? `Online · v${health.version || '0.5'} · ${health.latencyMs}ms`
                    : health.status === 'cors_blocked'
                    ? 'CORS Blocked (403)'
                    : 'Offline'}
                </span>
              </div>

              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">
                  Gateway Base URL
                </label>
                <input
                  type="text"
                  value={draftConfig.baseUrl}
                  onChange={(e) => setDraftConfig({ ...draftConfig, baseUrl: e.target.value })}
                  placeholder="http://127.0.0.1:20129"
                  className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">
                  Admin Token (optional — required if --admin-token or Docker is used)
                </label>
                <input
                  type="password"
                  value={draftConfig.adminToken}
                  onChange={(e) => setDraftConfig({ ...draftConfig, adminToken: e.target.value })}
                  placeholder="EAY_GATEWAY_ADMIN_TOKEN"
                  className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">
                  Virtual Key (optional — scopes sessions & budgets to gw-sk-...)
                </label>
                <input
                  type="password"
                  value={draftConfig.virtualKey}
                  onChange={(e) => setDraftConfig({ ...draftConfig, virtualKey: e.target.value })}
                  placeholder="gw-sk-..."
                  className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
                <div className="text-xs text-[var(--text-muted)]">
                  Start eay-gateway with this origin allowed so your browser can sync live providers & accounts:
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] bg-[var(--bg-code)] border border-[var(--border-subtle)] font-mono text-[11px] text-[var(--text-secondary)]">
                  <span className="truncate">{corsCmd}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(corsCmd);
                      setCopiedCors(true);
                      window.setTimeout(() => setCopiedCors(false), 1600);
                    }}
                    className="shrink-0 text-[var(--text-primary)] hover:opacity-80"
                  >
                    {copiedCors ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Save & Probe /health</span>
                </button>
              </div>
            </form>

            {/* Routing & Combos */}
            <div className="lg:col-span-6 space-y-5">
              <div className="p-5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
                <div className="text-sm font-semibold text-[var(--text-primary)]">
                  Routing Strategy & Failover
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[var(--text-secondary)] mb-1">
                      Account Strategy
                    </label>
                    <select
                      disabled={!isConnected}
                      value={routingSettings?.routing_strategy || 'priority'}
                      onChange={(e) =>
                        handleUpdateRouting({
                          routing_strategy: e.target.value as GatewaySettings['routing_strategy'],
                        })
                      }
                      className="w-full px-3 py-2 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none disabled:opacity-50"
                    >
                      <option value="priority">priority</option>
                      <option value="round_robin">round_robin</option>
                      <option value="fill_first">fill_first</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs text-[var(--text-secondary)] mb-1">
                      Fallback Order
                    </label>
                    <select
                      disabled={!isConnected}
                      value={routingSettings?.fallback_order || 'model_first'}
                      onChange={(e) =>
                        handleUpdateRouting({
                          fallback_order: e.target.value as GatewaySettings['fallback_order'],
                        })
                      }
                      className="w-full px-3 py-2 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none disabled:opacity-50"
                    >
                      <option value="model_first">model_first</option>
                      <option value="account_first">account_first</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[var(--text-secondary)] mb-1">
                      Models / API Provider
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      disabled={!isConnected}
                      value={routingSettings?.auto_models_per_provider ?? 2}
                      onChange={(e) =>
                        handleUpdateRouting({ auto_models_per_provider: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--text-secondary)] mb-1">
                      Cooldown (seconds)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={3600}
                      disabled={!isConnected}
                      value={routingSettings?.cooldown_secs ?? 60}
                      onChange={(e) =>
                        handleUpdateRouting({ cooldown_secs: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none disabled:opacity-50"
                    />
                  </div>
                </div>
              </div>

              {/* Combos */}
              <div className="p-5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
                <div className="text-sm font-semibold text-[var(--text-primary)]">
                  Model Combos (auto/&lt;name&gt;)
                </div>

                <div className="space-y-2">
                  {Object.entries(combos).length === 0 ? (
                    <div className="text-xs text-[var(--text-muted)]">
                      No combos saved yet. Combine models like{' '}
                      <code className="font-mono">cx/gpt-5.5, cc/auto, ds/deepseek-chat</code>.
                    </div>
                  ) : (
                    Object.entries(combos).map(([name, targets]) => (
                      <div
                        key={name}
                        className="flex items-center justify-between gap-3 px-3 py-2 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs font-mono"
                      >
                        <div className="min-w-0 truncate">
                          <span className="text-[var(--text-primary)] font-semibold">
                            auto/{name}
                          </span>
                          <span className="text-[var(--text-muted)]"> · {targets.join(' -> ')}</span>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteCombo(config, name);
                            await onRefreshAll();
                          }}
                          className="text-[var(--text-muted)] hover:text-red-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handleCreateCombo} className="grid grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={comboName}
                    onChange={(e) => setComboName(e.target.value)}
                    placeholder="coding"
                    className="col-span-4 px-2.5 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                  />
                  <input
                    type="text"
                    value={comboTargets}
                    onChange={(e) => setComboTargets(e.target.value)}
                    placeholder="cx/auto, cc/auto, ds/auto"
                    className="col-span-6 px-2.5 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!isConnected}
                    className="col-span-2 px-2 py-1.5 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40"
                  >
                    Add
                  </button>
                </form>
              </div>

              {/* Provider Priority Order (auto routing) */}
              <div className="p-5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-[var(--text-primary)]">
                    Auto-Routing Provider Priority
                  </div>
                  <span className="text-[11px] font-mono text-[var(--text-muted)]">
                    provider_priority
                  </span>
                </div>
                {priorityList.length === 0 ? (
                  <div className="text-xs text-[var(--text-muted)]">
                    Connect providers and start eay-gateway to reorder failover priority for{' '}
                    <code className="font-mono">model: auto</code>.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {priorityList.map((provId, idx) => (
                      <div
                        key={provId}
                        className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs font-mono"
                      >
                        <span className="text-[var(--text-primary)]">
                          <span className="text-[var(--text-muted)] mr-2 tabular-nums">
                            {idx + 1}.
                          </span>
                          {provId}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={!isConnected || idx === 0}
                            onClick={() => handleMovePriority(idx, -1)}
                            title="Move up"
                            className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={!isConnected || idx === priorityList.length - 1}
                            onClick={() => handleMovePriority(idx, 1)}
                            title="Move down"
                            className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Gemini CLI Custom OAuth Client */}
              <div className="p-5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-[var(--text-primary)]">
                    Gemini OAuth Client Override
                  </div>
                  <span className="text-[11px] font-mono text-[var(--text-muted)]">
                    {routingSettings?.gemini_oauth_configured ? 'Secret saved' : 'Default'}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={geminiClientId}
                    onChange={(e) => setGeminiClientId(e.target.value)}
                    placeholder="OAuth Client ID"
                    className="px-2.5 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                  />
                  <input
                    type="password"
                    value={geminiClientSecret}
                    onChange={(e) => setGeminiClientSecret(e.target.value)}
                    placeholder="OAuth Client Secret (optional)"
                    className="px-2.5 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  {routingSettings?.gemini_oauth_configured && (
                    <button
                      type="button"
                      disabled={!isConnected}
                      onClick={() => handleUpdateRouting({ clear_gemini_secret: true })}
                      className="px-3 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-red-400 disabled:opacity-40"
                    >
                      Clear Secret
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!isConnected}
                    onClick={() =>
                      handleUpdateRouting({
                        gemini_oauth_client_id: geminiClientId.trim(),
                        ...(geminiClientSecret.trim()
                          ? { gemini_oauth_client_secret: geminiClientSecret.trim() }
                          : {}),
                      })
                    }
                    className="px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40"
                  >
                    Save OAuth Client
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* PROVIDERS & ACCOUNTS */}
        {tab === 'providers' && (
          <div className="space-y-6">
            {/* Honest Backend Sync Notice when Offline */}
            {!isConnected && (
              <div className="p-4 rounded-[var(--radius-base)] border border-amber-500/35 bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-start gap-2.5 min-w-0">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-medium text-[var(--text-primary)]">
                      Backend eay-gateway is offline ({config.baseUrl})
                    </div>
                    <div className="text-[var(--text-secondary)]">
                      Showing the built-in eay-gateway catalog (14 subscription OAuth providers + 52 API-key providers). Start your local gateway daemon to sync live accounts, quotas, and API keys.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(corsCmd);
                    setCopiedCors(true);
                    window.setTimeout(() => setCopiedCors(false), 1600);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] font-mono text-[11px] text-[var(--text-primary)] whitespace-nowrap shrink-0"
                >
                  {copiedCors ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedCors ? 'Copied launch cmd' : 'Copy --console-origin cmd'}</span>
                </button>
              </div>
            )}

            {/* Section 1: Subscription Accounts (14 OAuth Providers) */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)] m-0">
                    Subscription Providers (OAuth · {OAUTH_PROVIDER_CATALOG.length})
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5 m-0">
                    {accounts.length} live account(s) synced from GET /gateway/accounts
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {OAUTH_PROVIDER_CATALOG.map((cat) => {
                  const providerAccounts = accounts.filter((a) => a.provider === cat.id);
                  return (
                    <div
                      key={cat.id}
                      className="p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                              {cat.name}
                            </div>
                            <div className="text-[11px] font-mono text-[var(--text-muted)]">
                              {cat.alias}/* · {cat.flow} login
                              {cat.experimental ? ' · experimental' : ''}
                            </div>
                          </div>
                          {providerAccounts.length > 0 && (
                            <span className="text-[11px] font-mono text-emerald-400 shrink-0 tabular-nums">
                              {providerAccounts.length} linked
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[var(--text-muted)]">{cat.quotaLabel}</div>

                        {/* Live synced accounts & quota bars for this provider */}
                        {providerAccounts.length > 0 && (
                          <div className="pt-2 space-y-2 border-t border-[var(--border-subtle)]">
                            {providerAccounts.map((acc, accIdx) => {
                              const usage = accountUsage.find(
                                (u) => u.account_id === acc.id || u.id === acc.id
                              );
                              return (
                                <div key={acc.id} className="space-y-1.5">
                                  <div className="flex items-center justify-between gap-2 text-xs">
                                    <span className="font-mono text-[var(--text-primary)] truncate">
                                      {acc.label || acc.email || acc.id}
                                    </span>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      {providerAccounts.length > 1 && (
                                        <>
                                          <button
                                            type="button"
                                            disabled={accIdx === 0}
                                            onClick={() =>
                                              handleMoveAccount(cat.id, providerAccounts, accIdx, -1)
                                            }
                                            title="Higher priority"
                                            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30"
                                          >
                                            <ArrowUp className="w-3 h-3" />
                                          </button>
                                          <button
                                            type="button"
                                            disabled={accIdx === providerAccounts.length - 1}
                                            onClick={() =>
                                              handleMoveAccount(cat.id, providerAccounts, accIdx, 1)
                                            }
                                            title="Lower priority"
                                            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30"
                                          >
                                            <ArrowDown className="w-3 h-3" />
                                          </button>
                                        </>
                                      )}
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          try {
                                            const res = await testAccount(config, cat.id, acc.id);
                                            setNotice(
                                              res.valid
                                                ? `${acc.label || cat.name} valid (${res.latency_ms ?? 0}ms)`
                                                : `Account check failed: ${res.error || 'invalid'}`
                                            );
                                          } catch (err) {
                                            setNotice(
                                              err instanceof Error ? err.message : 'Test failed'
                                            );
                                          }
                                        }}
                                        className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                                      >
                                        Test
                                      </button>
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          await toggleAccount(config, cat.id, acc.id, !acc.enabled);
                                          await onRefreshAll();
                                        }}
                                        className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                                      >
                                        {acc.enabled ? 'Pause' : 'Resume'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          await deleteAccount(config, cat.id, acc.id);
                                          await onRefreshAll();
                                        }}
                                        className="text-[var(--text-muted)] hover:text-red-400"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                  </div>

                                  {usage?.quotas &&
                                    usage.quotas.map((q, qi) => (
                                      <div key={qi} className="space-y-0.5">
                                        <div className="flex justify-between text-[10px] font-mono text-[var(--text-muted)] tabular-nums">
                                          <span>{q.name}</span>
                                          <span>
                                            {q.unlimited
                                              ? 'Unlimited'
                                              : q.remaining_percentage !== undefined
                                              ? `${Math.round(q.remaining_percentage)}% left`
                                              : `${q.used ?? 0}/${q.total ?? 0}`}
                                          </span>
                                        </div>
                                        {!q.unlimited && q.remaining_percentage !== undefined && (
                                          <div className="h-1 rounded-full bg-[var(--bg-canvas)] overflow-hidden">
                                            <div
                                              className="h-full bg-[var(--accent)]"
                                              style={{
                                                width: `${Math.max(
                                                  0,
                                                  Math.min(100, q.remaining_percentage)
                                                )}%`,
                                              }}
                                            />
                                          </div>
                                        )}
                                      </div>
                                    ))}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleStartOAuth(cat)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors whitespace-nowrap"
                        >
                          <LogIn className="w-3.5 h-3.5" />
                          <span>{providerAccounts.length > 0 ? 'Add Account' : 'Sign In'}</span>
                        </button>
                        {cat.supportsImport && (
                          <button
                            type="button"
                            onClick={() => handleImportLogin(cat.id, cat.name)}
                            title={`Import saved login from ${cat.importHint}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Import</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Section 2: 52 API-Key Providers */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)] m-0">
                    API-Key Providers ({mergedApiProviders.filter((p) => p.connected).length} connected / {API_PROVIDER_CATALOG.length} supported)
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5 m-0">
                    Connect API keys directly to GET/POST /gateway/providers/:id/connect with AES-256-GCM storage.
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={providerSearch}
                      onChange={(e) => setProviderSearch(e.target.value)}
                      placeholder="Filter providers..."
                      className="pl-8 pr-3 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)] w-48"
                    />
                  </div>
                  <div className="flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                    {(['all', 'connected', 'available'] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setProviderFilter(f)}
                        className={`px-2.5 py-1 text-xs capitalize rounded-[var(--radius-sm)] transition-colors ${
                          providerFilter === f
                            ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
                <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] bg-[var(--bg-canvas)]/60">
                        <th className="px-4 py-2.5 font-medium">Provider</th>
                        <th className="px-4 py-2.5 font-medium">Alias</th>
                        <th className="px-4 py-2.5 font-medium">Status</th>
                        <th className="px-4 py-2.5 font-medium text-right">Models</th>
                        <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {mergedApiProviders.map((item) => (
                        <tr
                          key={item.catalog.id}
                          className="border-b last:border-b-0 border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]/40"
                        >
                          <td className="px-4 py-2.5">
                            <div className="font-medium text-[var(--text-primary)]">
                              {item.catalog.name}
                            </div>
                            {item.catalog.notes && (
                              <div className="text-[11px] text-[var(--text-muted)]">
                                {item.catalog.notes}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[var(--text-secondary)]">
                            {item.catalog.alias}/*
                          </td>
                          <td className="px-4 py-2.5 font-mono">
                            {item.connected ? (
                              <span
                                className={
                                  item.enabled ? 'text-emerald-400' : 'text-[var(--text-muted)]'
                                }
                              >
                                {item.enabled ? 'Connected' : 'Paused'}
                                {item.cooling ? ' · Cooling' : ''}
                              </span>
                            ) : (
                              <span className="text-[var(--text-muted)]">Not connected</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[var(--text-muted)]">
                            {item.synced_count}
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-2">
                            {item.connected ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenManageProvider(item.catalog)}
                                  className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                                >
                                  <Sliders className="w-3 h-3" />
                                  <span>Keys & Models</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await syncProviderModels(config, item.catalog.id);
                                    await onRefreshAll();
                                    setNotice(`Synced models for ${item.catalog.name}.`);
                                  }}
                                  className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                                >
                                  Sync
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await toggleProvider(config, item.catalog.id, !item.enabled);
                                    await onRefreshAll();
                                  }}
                                  className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                                >
                                  {item.enabled ? 'Pause' : 'Enable'}
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await disconnectProvider(config, item.catalog.id);
                                    await onRefreshAll();
                                    setNotice(`Disconnected ${item.catalog.name}.`);
                                  }}
                                  className="text-[var(--text-muted)] hover:text-red-400"
                                >
                                  Disconnect
                                </button>
                              </>
                            ) : (
                              <>
                                {item.catalog.supportsImport && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleImportLogin(item.catalog.id, item.catalog.name)
                                    }
                                    className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                                  >
                                    Import
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConnectModalProvider(item.catalog);
                                    setConnectKey('');
                                    setConnectBaseUrl(item.base_url || '');
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-sm)] border border-[var(--border-strong)] text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors"
                                >
                                  <KeyRound className="w-3 h-3" />
                                  <span>Connect</span>
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* VIRTUAL KEYS */}
        {tab === 'keys' && (
          <VirtualKeysPanel
            config={config}
            isConnected={isConnected}
            keys={virtualKeys}
            projects={projects}
            onRefresh={onRefreshAll}
            onNotice={setNotice}
          />
        )}

        {/* MCP SERVERS */}
        {tab === 'mcp' && (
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
                        <div className="text-sm font-semibold font-mono text-[var(--text-primary)]">
                          {srv.name}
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
                              <select
                                value={
                                  mcpRunnerState[srv.name]?.tool || mcpToolsMap[srv.name][0].name
                                }
                                onChange={(e) =>
                                  setMcpRunnerState((prev) => ({
                                    ...prev,
                                    [srv.name]: {
                                      ...(prev[srv.name] || { argsJson: '{}', busy: false }),
                                      tool: e.target.value,
                                    },
                                  }))
                                }
                                className="flex-1 px-2.5 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                              >
                                {mcpToolsMap[srv.name].map((t) => (
                                  <option key={t.name} value={t.name}>
                                    {t.name}
                                    {t.description ? ` — ${t.description.slice(0, 48)}` : ''}
                                  </option>
                                ))}
                              </select>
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
                    <label className="block text-xs text-[var(--text-secondary)] mb-1">Name</label>
                    <input
                      type="text"
                      value={mcpName}
                      onChange={(e) => setMcpName(e.target.value)}
                      placeholder="filesystem"
                      className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--text-secondary)] mb-1">
                      Transport
                    </label>
                    <select
                      value={mcpTransport}
                      onChange={(e) => setMcpTransport(e.target.value as 'http' | 'stdio')}
                      className="w-full px-3 py-2 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                    >
                      <option value="http">http (Streamable)</option>
                      <option value="stdio">stdio (Local process)</option>
                    </select>
                  </div>
                </div>

                {mcpTransport === 'http' ? (
                  <div>
                    <label className="block text-xs text-[var(--text-secondary)] mb-1">URL</label>
                    <input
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
                      <label className="block text-xs text-[var(--text-secondary)] mb-1">
                        Command
                      </label>
                      <input
                        type="text"
                        value={mcpCommand}
                        onChange={(e) => setMcpCommand(e.target.value)}
                        placeholder="npx"
                        className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[var(--text-secondary)] mb-1">
                        Arguments (space separated)
                      </label>
                      <input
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

        {/* PROJECTS, ANALYTICS & USAGE LOGS */}
        {tab === 'projects' && (
          <UsageProjectsPanel
            config={config}
            isConnected={isConnected}
            projects={projects}
            stats={stats}
            analytics={analytics}
            usageLogs={usageLogs}
            onRefresh={onRefreshAll}
            onOpenProjectModal={onOpenProjectModal}
            onNotice={setNotice}
          />
        )}
      </div>

      {/* API Provider Connect Modal */}
      {connectModalProvider && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4"
          onClick={() => setConnectModalProvider(null)}
        >
          <form
            onSubmit={handleConnectApiProviderSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
              <div className="text-sm font-semibold">
                Connect {connectModalProvider.name} ({connectModalProvider.alias}/*)
              </div>
              <button
                type="button"
                onClick={() => setConnectModalProvider(null)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {!isConnected && (
                <div className="p-3 rounded-[var(--radius-sm)] border border-amber-500/40 bg-amber-500/10 text-xs text-amber-200">
                  Start eay-gateway locally before submitting so the daemon can verify and encrypt this key.
                </div>
              )}

              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">
                  API Key {connectModalProvider.noKeyRequired ? '(optional for local server)' : ''}
                </label>
                <input
                  type="password"
                  value={connectKey}
                  onChange={(e) => setConnectKey(e.target.value)}
                  placeholder={connectModalProvider.noKeyRequired ? 'Optional' : 'sk-...'}
                  className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>

              {(connectModalProvider.needsBaseUrl || connectModalProvider.baseUrlPlaceholder) && (
                <div>
                  <label className="block text-xs text-[var(--text-secondary)] mb-1">
                    Base URL {connectModalProvider.needsBaseUrl ? '(required)' : '(optional)'}
                  </label>
                  <input
                    type="text"
                    value={connectBaseUrl}
                    onChange={(e) => setConnectBaseUrl(e.target.value)}
                    placeholder={connectModalProvider.baseUrlPlaceholder || 'https://...'}
                    className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
              <button
                type="button"
                onClick={() => setConnectModalProvider(null)}
                className="px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  !isConnected ||
                  connecting ||
                  (!connectModalProvider.noKeyRequired && !connectKey.trim())
                }
                className="px-4 py-1.5 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40"
              >
                {connecting ? 'Verifying...' : 'Verify & Connect'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* OAuth Subscription Login Modal */}
      {oauthModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4"
          onClick={() => setOauthModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
              <div className="text-sm font-semibold">Sign in to {oauthModal.provider.name}</div>
              <button
                type="button"
                onClick={() => setOauthModal(null)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {oauthModal.loading ? (
                <div className="py-6 text-center text-[var(--text-muted)] font-mono">
                  Starting OAuth session on eay-gateway...
                </div>
              ) : oauthModal.session?.kind === 'device' ? (
                <div className="space-y-4">
                  <div className="text-[var(--text-secondary)]">
                    Open the verification URL and enter the device code below. This window polls automatically.
                  </div>
                  {oauthModal.session.user_code && (
                    <div className="p-4 rounded-[var(--radius-sm)] bg-[var(--bg-code)] border border-[var(--border-strong)] text-center font-mono text-2xl font-semibold tracking-widest text-[var(--text-primary)]">
                      {oauthModal.session.user_code}
                    </div>
                  )}
                  {oauthModal.session.verification_uri && (
                    <a
                      href={oauthModal.session.verification_uri}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)]"
                    >
                      <span>Open Verification Page</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  <div className="font-mono text-center text-[var(--text-muted)]">
                    Status: {oauthModal.pollStatus}
                  </div>
                </div>
              ) : oauthModal.session?.kind === 'redirect' ? (
                <form onSubmit={handleCompleteOAuthCallback} className="space-y-4">
                  <div className="text-[var(--text-secondary)]">
                    Open the sign-in link in your browser. Local gateways finish automatically; for remote/Docker gateways, paste the final redirect URL below.
                  </div>
                  {oauthModal.session.auth_url && (
                    <a
                      href={oauthModal.session.auth_url}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)]"
                    >
                      <span>Open Browser Sign-In</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
                    <label className="block text-[11px] text-[var(--text-muted)]">
                      Manual callback URL / code (optional fallback)
                    </label>
                    <input
                      type="text"
                      value={oauthModal.callbackUrl}
                      onChange={(e) =>
                        setOauthModal((prev) =>
                          prev ? { ...prev, callbackUrl: e.target.value } : null
                        )
                      }
                      placeholder="http://localhost:.../callback?code=..."
                      className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!oauthModal.callbackUrl.trim()}
                      className="w-full py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] text-[var(--text-primary)] disabled:opacity-40"
                    >
                      Complete Login Manually
                    </button>
                  </div>
                </form>
              ) : null}

              {oauthModal.error && <div className="text-red-400 font-mono">{oauthModal.error}</div>}
            </div>
          </div>
        </div>
      )}
      {/* Manage Connected Provider Modal: Extra API Keys & Custom Models */}
      {manageProvider && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4"
          onClick={() => setManageProvider(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[84vh] flex flex-col rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
              <div>
                <div className="text-sm font-semibold">
                  Manage {manageProvider.name} ({manageProvider.alias}/*)
                </div>
                <div className="text-[11px] font-mono text-[var(--text-muted)]">
                  Extra API keys & custom model IDs
                </div>
              </div>
              <button
                type="button"
                onClick={() => setManageProvider(null)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              {/* Add Extra Key for Round-Robin / Failover */}
              <div className="space-y-2.5">
                <div className="font-semibold text-[var(--text-primary)]">
                  Add Extra API Key (Multi-Key Rotation)
                </div>
                <div className="grid grid-cols-12 gap-2">
                  <input
                    type="password"
                    value={extraKeyVal}
                    onChange={(e) => setExtraKeyVal(e.target.value)}
                    placeholder="sk-..."
                    className="col-span-6 px-2.5 py-1.5 font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                  />
                  <input
                    type="text"
                    value={extraKeyLabel}
                    onChange={(e) => setExtraKeyLabel(e.target.value)}
                    placeholder="Label (e.g. team-b)"
                    className="col-span-4 px-2.5 py-1.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                  />
                  <button
                    type="button"
                    disabled={!isConnected || !extraKeyVal.trim()}
                    onClick={async () => {
                      try {
                        await addProviderExtraKey(config, manageProvider.id, {
                          api_key: extraKeyVal.trim(),
                          label: extraKeyLabel.trim() || undefined,
                        });
                        setExtraKeyVal('');
                        setExtraKeyLabel('');
                        await onRefreshAll();
                        setNotice(`Added extra API key to ${manageProvider.name}.`);
                      } catch (err) {
                        setNotice(err instanceof Error ? err.message : 'Failed to add extra key.');
                      }
                    }}
                    className="col-span-2 py-1.5 font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40"
                  >
                    Add
                  </button>
                </div>
              </div>

              {/* Custom Models */}
              <div className="pt-4 border-t border-[var(--border-subtle)] space-y-3">
                <div className="font-semibold text-[var(--text-primary)]">
                  Custom Models (/gateway/providers/{manageProvider.id}/models)
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={customModelId}
                    onChange={(e) => setCustomModelId(e.target.value)}
                    placeholder="e.g. my-finetune-v2"
                    className="flex-1 px-2.5 py-1.5 font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                  />
                  <button
                    type="button"
                    disabled={!isConnected || !customModelId.trim()}
                    onClick={async () => {
                      try {
                        await addProviderCustomModel(
                          config,
                          manageProvider.id,
                          customModelId.trim()
                        );
                        setCustomModelId('');
                        const fresh = await getProviderModels(config, manageProvider.id);
                        setManageModels(fresh);
                        await onRefreshAll();
                      } catch (err) {
                        setNotice(
                          err instanceof Error ? err.message : 'Failed to add custom model.'
                        );
                      }
                    }}
                    className="px-3 py-1.5 font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40"
                  >
                    Add Model
                  </button>
                </div>

                {loadingManageModels ? (
                  <div className="text-[var(--text-muted)] font-mono">Loading models...</div>
                ) : (
                  <>
                    {(manageModels?.custom_models || []).length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-mono text-[var(--text-muted)]">
                          Custom ({manageModels?.custom_models?.length})
                        </div>
                        {manageModels?.custom_models?.map((m) => (
                          <div
                            key={m}
                            className="flex items-center justify-between px-3 py-1.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] font-mono"
                          >
                            <span>{m}</span>
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteProviderCustomModel(config, manageProvider.id, m);
                                const fresh = await getProviderModels(config, manageProvider.id);
                                setManageModels(fresh);
                                await onRefreshAll();
                              }}
                              className="text-[var(--text-muted)] hover:text-red-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {(manageModels?.synced_models || manageModels?.models || []).length > 0 && (
                      <div className="space-y-1">
                        <div className="text-[11px] font-mono text-[var(--text-muted)]">
                          Synced / Available (
                          {(manageModels?.synced_models || manageModels?.models || []).length})
                        </div>
                        <div className="max-h-40 overflow-y-auto p-2.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] font-mono text-[11px] text-[var(--text-secondary)] space-y-1">
                          {(manageModels?.synced_models || manageModels?.models || []).map((m) => (
                            <div key={m} className="truncate">
                              {manageProvider.alias}/{m}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
