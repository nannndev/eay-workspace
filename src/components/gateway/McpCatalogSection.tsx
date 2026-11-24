import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  LogIn,
  Pause,
  Play,
  Plug,
  Search,
  Server,
  Trash2,
  X,
} from 'lucide-react';
import { GatewayConfig, GatewayMcpServer } from '../../types/gateway';
import {
  deleteMcpServer,
  listMcpServers,
  listMcpServerTools,
  saveMcpServer,
  startMcpOAuth,
  toggleMcpServer,
} from '../../lib/gateway';
import {
  MCP_CATALOG,
  MCP_CATEGORIES,
  McpCatalogItem,
  McpCategory,
} from '../../lib/gateway/mcpCatalog';

type AuthFilter = 'all' | 'installed' | 'link' | 'key' | 'local' | 'none';
const CATALOG_PAGE_SIZE = 36;

interface McpCatalogSectionProps {
  config: GatewayConfig;
  isConnected: boolean;
  installedServers: GatewayMcpServer[];
  onRefreshAll: () => Promise<void>;
  onNotice: (msg: string) => void;
  onOpenInstalledTab?: () => void;
}

function PluginAvatar({ item }: { item: McpCatalogItem }) {
  const [failed, setFailed] = useState(false);
  if (item.iconUrl && !failed) {
    return (
      <img
        src={item.iconUrl}
        alt=""
        width={22}
        height={22}
        loading="lazy"
        onError={() => setFailed(true)}
        className="w-5 h-5 rounded-[4px] object-contain shrink-0"
      />
    );
  }
  return (
    <span className="w-5 h-5 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] inline-flex items-center justify-center font-mono text-[10px] font-bold text-[var(--text-secondary)] shrink-0">
      {item.name.slice(0, 2).toUpperCase()}
    </span>
  );
}

export const McpCatalogSection: React.FC<McpCatalogSectionProps> = ({
  config,
  isConnected,
  installedServers,
  onRefreshAll,
  onNotice,
  onOpenInstalledTab,
}) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<McpCategory>('all');
  const [authFilter, setAuthFilter] = useState<AuthFilter>('all');
  const [visibleLimit, setVisibleLimit] = useState(CATALOG_PAGE_SIZE);
  const [activeItem, setActiveItem] = useState<McpCatalogItem | null>(null);
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [manualToken, setManualToken] = useState('');
  const [showManualBearer, setShowManualBearer] = useState(false);
  const [busy, setBusy] = useState(false);
  const [oauthUrl, setOauthUrl] = useState<string | null>(null);
  const [modalError, setModalError] = useState('');

  const installedByName = useMemo(() => {
    const map = new Map<string, GatewayMcpServer>();
    for (const s of installedServers) {
      map.set(s.name.toLowerCase(), s);
    }
    return map;
  }, [installedServers]);

  // Live probe of installed MCP servers so UI distinguishes `Connected (N tools)` vs `Disconnected`.
  const [liveStatus, setLiveStatus] = useState<
    Record<string, { state: 'checking' | 'connected' | 'disconnected'; toolCount?: number; error?: string }>
  >({});

  const installedKey = useMemo(
    () => installedServers.map((s) => `${s.name}:${s.updated_at ?? 0}:${s.enabled}`).join('|'),
    [installedServers]
  );

  useEffect(() => {
    if (!isConnected || installedServers.length === 0) return;
    let cancelled = false;
    const enabledSrvs = installedServers.filter((s) => s.enabled);
    setLiveStatus((prev) => {
      const next = { ...prev };
      for (const s of enabledSrvs) {
        const k = s.name.toLowerCase();
        if (!next[k]) next[k] = { state: 'checking' };
      }
      return next;
    });

    void Promise.all(
      enabledSrvs.map(async (srv) => {
        const k = srv.name.toLowerCase();
        try {
          const tools = await listMcpServerTools(config, srv.name);
          if (cancelled) return;
          setLiveStatus((prev) => ({
            ...prev,
            [k]: { state: 'connected', toolCount: tools.length },
          }));
        } catch (err) {
          if (cancelled) return;
          setLiveStatus((prev) => ({
            ...prev,
            [k]: {
              state: 'disconnected',
              error: err instanceof Error ? err.message : 'Unreachable',
            },
          }));
        }
      })
    );

    return () => {
      cancelled = true;
    };
  }, [isConnected, installedKey, config, installedServers]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: MCP_CATALOG.length };
    for (const item of MCP_CATALOG) {
      counts[item.category] = (counts[item.category] || 0) + 1;
    }
    return counts;
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = MCP_CATALOG.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      const authKind = item.auth?.kind || 'none';
      if (authFilter === 'installed') {
        if (!installedByName.has(item.server.name.toLowerCase())) return false;
      } else if (authFilter !== 'all' && authKind !== authFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.slug.toLowerCase().includes(q) ||
        item.tagline.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
    // Pin installed servers first when browsing without an active search query
    if (!q && authFilter === 'all') {
      return [...list].sort((a, b) => {
        const ai = installedByName.has(a.server.name.toLowerCase()) ? 0 : 1;
        const bi = installedByName.has(b.server.name.toLowerCase()) ? 0 : 1;
        return ai - bi;
      });
    }
    return list;
  }, [search, category, authFilter, installedByName]);

  useEffect(() => {
    setVisibleLimit(CATALOG_PAGE_SIZE);
  }, [search, category, authFilter]);

  const visibleItems = useMemo(
    () => (search.trim() ? filtered : filtered.slice(0, visibleLimit)),
    [filtered, search, visibleLimit]
  );

  const catalogByServerName = useMemo(() => {
    const map = new Map<string, McpCatalogItem>();
    for (const item of MCP_CATALOG) {
      map.set(item.server.name.toLowerCase(), item);
    }
    return map;
  }, []);

  // Auto-close OAuth modal once the loopback callback saves or updates the MCP server.
  // Tracks the pre-OAuth `updated_at` so Reconfigure on an already-installed server (e.g. Cloudflare)
  // waits for the NEW callback instead of closing immediately.
  const oauthBaselineUpdatedAtRef = React.useRef<number | null>(null);
  const [copiedOauthUrl, setCopiedOauthUrl] = useState(false);

  useEffect(() => {
    if (!activeItem || !oauthUrl) return;
    const targetName = activeItem.server.name.toLowerCase();
    let cancelled = false;

    const checkConnected = async () => {
      try {
        const list = await listMcpServers(config);
        if (cancelled) return;
        const found = list.find((s) => s.name.toLowerCase() === targetName);
        if (!found) return;
        const baseline = oauthBaselineUpdatedAtRef.current;
        const isFresh =
          baseline === null ||
          (typeof found.updated_at === 'number' && found.updated_at > baseline);
        if (isFresh) {
          setActiveItem(null);
          setOauthUrl(null);
          oauthBaselineUpdatedAtRef.current = null;
          await onRefreshAll();
          onNotice(
            baseline === null
              ? `Connected ${activeItem.name} MCP server via OAuth.`
              : `Reconfigured ${activeItem.name} MCP server via OAuth.`
          );
        }
      } catch {
        // Ignore transient polling errors
      }
    };

    const timer = window.setInterval(() => void checkConnected(), 1500);
    const onFocus = () => void checkConnected();
    const onVis = () => {
      if (document.visibilityState === 'visible') void checkConnected();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [activeItem, oauthUrl, config, onRefreshAll, onNotice]);

  const openInstallModal = (item: McpCatalogItem) => {
    setActiveItem(item);
    setFieldValues({});
    setManualToken('');
    setShowManualBearer(false);
    setOauthUrl(null);
    setModalError('');
  };

  const handleDirectInstall = async (item: McpCatalogItem) => {
    if (!isConnected) {
      onNotice('Start eay-gateway locally first to install MCP servers.');
      return;
    }
    setBusy(true);
    setModalError('');
    try {
      await saveMcpServer(
        config,
        item.server.transport === 'http'
          ? { name: item.server.name, transport: 'http', url: item.server.url || '' }
          : {
              name: item.server.name,
              transport: 'stdio',
              command: item.server.command || 'npx',
              args: item.server.args || [],
            }
      );
      setActiveItem(null);
      await onRefreshAll();
      onNotice(`Installed ${item.name} MCP server.`);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to install MCP server.');
    } finally {
      setBusy(false);
    }
  };

  const handleKeyInstall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem) return;
    if (!isConnected) {
      setModalError('Backend eay-gateway is offline.');
      return;
    }
    setBusy(true);
    setModalError('');
    try {
      const env: Record<string, string> = {};
      const headers: Record<string, string> = {};
      for (const f of activeItem.auth?.fields || []) {
        const val = (fieldValues[f.id] || '').trim();
        if (!val) continue;
        if (f.env) env[f.env] = val;
        if (f.header) headers[f.header] = `${f.prefix || ''}${val}`;
      }
      await saveMcpServer(
        config,
        activeItem.server.transport === 'http'
          ? {
              name: activeItem.server.name,
              transport: 'http',
              url: activeItem.server.url || '',
              headers,
            }
          : {
              name: activeItem.server.name,
              transport: 'stdio',
              command: activeItem.server.command || 'npx',
              args: activeItem.server.args || [],
              env,
            }
      );
      setActiveItem(null);
      await onRefreshAll();
      onNotice(`Connected ${activeItem.name} MCP server.`);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to connect MCP server.');
    } finally {
      setBusy(false);
    }
  };

  const handleStartOAuth = async () => {
    if (!activeItem?.server.url) return;
    if (!isConnected) {
      setModalError('Backend eay-gateway is offline.');
      return;
    }
    setBusy(true);
    setModalError('');
    try {
      // Snapshot current `updated_at` before starting OAuth so Reconfigure waits for a new token.
      const existingList = await listMcpServers(config).catch(() => installedServers);
      const existing = existingList.find(
        (s) => s.name.toLowerCase() === activeItem.server.name.toLowerCase()
      );
      oauthBaselineUpdatedAtRef.current = existing ? (existing.updated_at ?? Date.now() / 1000) : null;

      const res = await startMcpOAuth(config, activeItem.server.name, activeItem.server.url);
      setOauthUrl(res.auth_url);
      window.open(res.auth_url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'OAuth discovery failed.');
      setShowManualBearer(true);
    } finally {
      setBusy(false);
    }
  };

  const handleManualBearerConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem?.server.url || !manualToken.trim()) return;
    setBusy(true);
    setModalError('');
    try {
      const raw = manualToken.trim();
      const authHeader = /^bearer\s+/i.test(raw) ? raw : `Bearer ${raw}`;
      await saveMcpServer(config, {
        name: activeItem.server.name,
        transport: 'http',
        url: activeItem.server.url,
        headers: { Authorization: authHeader },
      });
      setActiveItem(null);
      await onRefreshAll();
      onNotice(`Connected ${activeItem.name} MCP server.`);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to save MCP server.');
    } finally {
      setBusy(false);
    }
  };

  const activeInstalledServer = activeItem
    ? installedByName.get(activeItem.server.name.toLowerCase()) || null
    : null;

  const handleToggleInstalledInModal = async () => {
    if (!activeInstalledServer || !activeItem) return;
    setBusy(true);
    setModalError('');
    try {
      await toggleMcpServer(config, activeInstalledServer.name, !activeInstalledServer.enabled);
      await onRefreshAll();
      onNotice(
        activeInstalledServer.enabled
          ? `Paused ${activeItem.name} MCP server.`
          : `Enabled ${activeItem.name} MCP server.`
      );
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to update MCP server.');
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnectInModal = async () => {
    if (!activeInstalledServer || !activeItem) return;
    setBusy(true);
    setModalError('');
    try {
      await deleteMcpServer(config, activeInstalledServer.name);
      setActiveItem(null);
      await onRefreshAll();
      onNotice(`Disconnected ${activeItem.name} MCP server.`);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to disconnect MCP server.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Connected Servers Quick Strip */}
      {installedServers.length > 0 && (
        <div className="p-3 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
              Connected Servers
            </span>
            {onOpenInstalledTab && (
              <button
                type="button"
                onClick={onOpenInstalledTab}
                className="text-[11px] font-mono text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors cursor-pointer"
              >
                Manage &amp; run tools →
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {installedServers.map((srv) => {
              const probe = liveStatus[srv.name.toLowerCase()];
              const catalogMatch = catalogByServerName.get(srv.name.toLowerCase());
              const dotClass = !srv.enabled
                ? 'bg-[var(--text-muted)]/50'
                : probe?.state === 'connected'
                ? 'bg-emerald-400'
                : probe?.state === 'disconnected'
                ? 'bg-amber-400'
                : 'bg-emerald-400/60';
              const statusText = !srv.enabled
                ? 'paused'
                : probe?.state === 'connected'
                ? `${probe.toolCount ?? 0} tools`
                : probe?.state === 'disconnected'
                ? 'unreachable'
                : 'ready';
              return (
                <button
                  key={srv.name}
                  type="button"
                  onClick={() => {
                    if (catalogMatch) {
                      openInstallModal(catalogMatch);
                    } else {
                      onOpenInstalledTab?.();
                    }
                  }}
                  title={srv.account_label ? `${srv.name} (${srv.account_label})` : srv.name}
                  className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)] text-xs transition-colors cursor-pointer"
                >
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} />
                  <span className="font-medium text-[var(--text-primary)]">
                    {catalogMatch?.name || srv.name}
                  </span>
                  <span className="text-[10.5px] font-mono text-[var(--text-muted)] tabular-nums">
                    {statusText}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Search + Auth Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${MCP_CATALOG.length} integrations (linear, figma, stripe, postgres...)`}
            className="w-full pl-9 pr-8 py-2 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)] transition-colors"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear MCP search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Auth / Status quick filter */}
        <div className="inline-flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-x-auto max-w-full">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'installed', label: `Installed (${installedServers.length})` },
              { id: 'link', label: 'OAuth' },
              { id: 'key', label: 'API Key' },
              { id: 'local', label: 'Local' },
              { id: 'none', label: 'No Auth' },
            ] as const
          ).map((f) => {
            const active = authFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setAuthFilter(f.id)}
                className={`px-2.5 py-1 text-[11px] rounded-[calc(var(--radius-sm)-2px)] transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Category Underline Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-[var(--border-subtle)] pb-px">
        {MCP_CATEGORIES.map((cat) => {
          const active = category === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-xs border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'border-[var(--accent)] text-[var(--text-primary)] font-medium'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>{cat.label}</span>
              <span className="font-mono text-[10px] opacity-65 tabular-nums">
                {categoryCounts[cat.id] || 0}
              </span>
            </button>
          );
        })}
      </div>

      {/* Grid of MCP Plugins */}
      {filtered.length === 0 ? (
        <div className="p-8 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-2">
          <div className="text-xs text-[var(--text-muted)]">
            No MCP integrations match
            {search ? ` “${search}”` : ''}
            {authFilter !== 'all' ? ` in ${authFilter}` : ''}.
          </div>
          {(search || authFilter !== 'all' || category !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setAuthFilter('all');
                setCategory('all');
              }}
              className="text-xs text-[var(--accent)] hover:underline cursor-pointer"
            >
              Reset filters
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {visibleItems.map((item) => {
              const installedSrv = installedByName.get(item.server.name.toLowerCase());
              const isInstalled = Boolean(installedSrv);
              const authKind = item.auth?.kind || 'none';
              const probe = liveStatus[item.server.name.toLowerCase()];

              const authLabel =
                authKind === 'link'
                  ? 'OAuth 2.0'
                  : authKind === 'key'
                  ? 'API Key'
                  : authKind === 'local'
                  ? 'Local App'
                  : 'No Auth';

              return (
                <div
                  key={item.slug}
                  className={`p-4 rounded-[var(--radius-base)] border bg-[var(--bg-surface)] flex flex-col justify-between gap-3 transition-colors ${
                    isInstalled
                      ? 'border-emerald-500/35 hover:border-emerald-500/55'
                      : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                        <PluginAvatar item={item} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                            {item.name}
                          </div>
                          {isInstalled && (
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                installedSrv && !installedSrv.enabled
                                  ? 'bg-[var(--text-muted)]/50'
                                  : probe?.state === 'disconnected'
                                  ? 'bg-amber-400'
                                  : 'bg-emerald-400'
                              }`}
                              title={
                                installedSrv && !installedSrv.enabled
                                  ? 'Paused'
                                  : probe?.state === 'connected'
                                  ? `Connected (${probe.toolCount ?? 0} tools)`
                                  : probe?.state === 'disconnected'
                                  ? probe.error || 'Disconnected'
                                  : 'Installed'
                              }
                            />
                          )}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] truncate">
                          {installedSrv?.account_label ? (
                            <span
                              className="font-mono text-emerald-400/90"
                              title={`Connected as ${installedSrv.account_label}`}
                            >
                              {installedSrv.account_label}
                            </span>
                          ) : (
                            item.tagline || item.category
                          )}
                        </div>
                      </div>
                    </div>

                    <p className="text-xs text-[var(--text-secondary)] line-clamp-2 m-0 leading-relaxed">
                      {item.description}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[var(--border-subtle)]/60">
                    {/* Unboxed status or auth/transport metadata */}
                    <div className="text-[11px] font-mono text-[var(--text-muted)] truncate tabular-nums">
                      {isInstalled ? (
                        installedSrv && !installedSrv.enabled ? (
                          <span>Paused</span>
                        ) : probe?.state === 'connected' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400">
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                            <span>Connected · {probe.toolCount ?? 0} tools</span>
                          </span>
                        ) : probe?.state === 'disconnected' ? (
                          <span
                            title={probe.error || 'Server configured but unreachable'}
                            className="inline-flex items-center gap-1 text-amber-300"
                          >
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            <span>Disconnected</span>
                          </span>
                        ) : (
                          <span className="text-emerald-300/80">
                            {probe?.state === 'checking' ? 'Checking...' : 'Installed'}
                          </span>
                        )
                      ) : (
                        <span>
                          {authLabel} · {item.server.transport}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => openInstallModal(item)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-[var(--radius-sm)] border transition-colors cursor-pointer shrink-0 ${
                        isInstalled
                          ? 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                          : 'border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]'
                      }`}
                    >
                      {authKind === 'link' ? (
                        <LogIn className="w-3 h-3" />
                      ) : authKind === 'key' ? (
                        <KeyRound className="w-3 h-3" />
                      ) : (
                        <Plug className="w-3 h-3" />
                      )}
                      <span>
                        {isInstalled ? 'Manage' : authKind === 'link' ? 'Sign In' : 'Connect'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination footer */}
          <div className="flex items-center justify-between pt-1 text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
            <span>
              Showing {visibleItems.length} of {filtered.length} integrations
            </span>
            {!search.trim() && visibleItems.length < filtered.length && (
              <button
                type="button"
                onClick={() => setVisibleLimit((n) => n + CATALOG_PAGE_SIZE)}
                className="px-3 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
              >
                Show {Math.min(CATALOG_PAGE_SIZE, filtered.length - visibleItems.length)} more
              </button>
            )}
          </div>
        </div>
      )}

      {/* Install / Connect Modal */}
      {activeItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[3px] p-4"
          onClick={() => setActiveItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-2.5 min-w-0">
                <PluginAvatar item={activeItem} />
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">Connect {activeItem.name}</div>
                  <div className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                    {activeItem.server.transport} · {activeItem.server.url || activeItem.server.command}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveItem(null)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <p className="text-[var(--text-secondary)] leading-relaxed m-0">
                {activeItem.description}
              </p>

              {/* Auth Kind: Local App (e.g. Figma Desktop) */}
              {activeItem.auth?.kind === 'local' && (
                <div className="space-y-3">
                  {activeItem.auth.steps && (
                    <ol className="list-decimal list-inside space-y-1.5 text-[var(--text-secondary)] bg-[var(--bg-canvas)] p-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)]">
                      {activeItem.auth.steps.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                  )}
                  {activeItem.auth.note && (
                    <div className="text-[11px] text-[var(--text-muted)]">{activeItem.auth.note}</div>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDirectInstall(activeItem)}
                    className="w-full py-2 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {busy ? 'Connecting...' : `Connect ${activeItem.name}`}
                  </button>
                </div>
              )}

              {/* Auth Kind: None */}
              {!activeItem.auth && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDirectInstall(activeItem)}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold disabled:opacity-50 cursor-pointer"
                >
                  <Server className="w-3.5 h-3.5" />
                  <span>{busy ? 'Installing...' : `Install ${activeItem.name}`}</span>
                </button>
              )}

              {/* Auth Kind: API Key / Fields */}
              {activeItem.auth?.kind === 'key' && (
                <form onSubmit={handleKeyInstall} className="space-y-3">
                  {(activeItem.auth.fields || []).map((f) => (
                    <div key={f.id} className="space-y-1">
                      <label className="block font-medium text-[var(--text-primary)]">
                        {f.label}
                      </label>
                      <input
                        type="password"
                        value={fieldValues[f.id] || ''}
                        onChange={(e) =>
                          setFieldValues((prev) => ({ ...prev, [f.id]: e.target.value }))
                        }
                        placeholder={f.placeholder || 'Paste token or key...'}
                        required
                        className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                      />
                      {f.hint && <div className="text-[11px] text-[var(--text-muted)]">{f.hint}</div>}
                    </div>
                  ))}
                  {activeItem.auth.docsUrl && (
                    <a
                      href={activeItem.auth.docsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--accent)] hover:underline"
                    >
                      <span>{activeItem.auth.docsLabel || 'Documentation'}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {busy ? 'Saving...' : `Connect ${activeItem.name}`}
                  </button>
                </form>
              )}

              {/* Auth Kind: OAuth 2.0 Link */}
              {activeItem.auth?.kind === 'link' && (
                <div className="space-y-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleStartOAuth()}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>
                      {busy
                        ? 'Discovering OAuth endpoints...'
                        : oauthUrl
                        ? 'Re-open Browser Sign-In'
                        : `Sign in to ${activeItem.name}`}
                    </span>
                  </button>

                  {oauthUrl && (
                    <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-2 text-[11px] text-[var(--text-secondary)]">
                      <div>
                        Complete sign-in in the browser tab. This window will close automatically once connected.
                      </div>
                      <div className="text-[var(--text-muted)]">
                        Want to switch accounts? Copy the sign-in link and open it in an <strong>Incognito / Private</strong> window.
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(oauthUrl);
                          setCopiedOauthUrl(true);
                          window.setTimeout(() => setCopiedOauthUrl(false), 1800);
                        }}
                        className="w-full py-1.5 px-2.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)] font-mono text-[11px] transition-colors cursor-pointer"
                      >
                        {copiedOauthUrl ? '✓ Copied OAuth Link (paste in Incognito)' : 'Copy OAuth Link (for Incognito / Switch Account)'}
                      </button>
                    </div>
                  )}

                  <div className="pt-2 border-t border-[var(--border-subtle)]">
                    <button
                      type="button"
                      onClick={() => setShowManualBearer((v) => !v)}
                      className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      {showManualBearer ? 'Hide manual token fallback' : 'Or connect with a manual Bearer token'}
                    </button>
                    {showManualBearer && (
                      <form onSubmit={handleManualBearerConnect} className="mt-2 space-y-2">
                        <input
                          type="password"
                          value={manualToken}
                          onChange={(e) => setManualToken(e.target.value)}
                          placeholder="Bearer token / Personal Access Token"
                          className="w-full px-3 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                        />
                        <button
                          type="submit"
                          disabled={busy || !manualToken.trim()}
                          className="w-full py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
                        >
                          Save with Bearer Token
                        </button>
                      </form>
                    )}
                  </div>
                </div>
              )}

              {modalError && (
                <div className="text-red-400 font-mono text-[11px] break-words">{modalError}</div>
              )}

              {activeInstalledServer && (
                <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                  <div className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                    {activeInstalledServer.account_label ||
                      (activeInstalledServer.enabled ? 'Currently enabled' : 'Currently paused')}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleToggleInstalledInModal()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-40"
                    >
                      {activeInstalledServer.enabled ? (
                        <>
                          <Pause className="w-3 h-3" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3 h-3" />
                          <span>Enable</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDisconnectInModal()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] rounded-[var(--radius-sm)] border border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20 cursor-pointer disabled:opacity-40"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Disconnect</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
