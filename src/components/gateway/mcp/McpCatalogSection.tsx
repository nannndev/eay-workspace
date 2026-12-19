import React, { useEffect, useMemo, useState } from 'react';
import { GatewayConfig, GatewayMcpServer } from '../../../types/gateway';
import {
  deleteMcpServer,
  listMcpServers,
  listMcpServerTools,
  saveMcpServer,
  startMcpOAuth,
  toggleMcpServer,
} from '../../../lib/gateway';
import {
  MCP_CATALOG,
  McpCatalogItem,
  McpCategory,
} from '../../../lib/gateway/mcpCatalog';
import { AuthFilter, CATALOG_PAGE_SIZE } from '../../../lib/gateway/format/mcpCatalogSectionTypes';
import { McpCatalogSectionConnectedStrip } from './McpCatalogSectionConnectedStrip';
import { McpCatalogSectionFilters } from './McpCatalogSectionFilters';
import { McpCatalogSectionGrid } from './McpCatalogSectionGrid';
import { McpCatalogSectionInstallModal } from './McpCatalogSectionInstallModal';

interface McpCatalogSectionProps {
  config: GatewayConfig;
  isConnected: boolean;
  installedServers: GatewayMcpServer[];
  onRefreshAll: () => Promise<void>;
  onNotice: (msg: string) => void;
  onOpenInstalledTab?: () => void;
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
        <McpCatalogSectionConnectedStrip
          installedServers={installedServers}
          liveStatus={liveStatus}
          catalogByServerName={catalogByServerName}
          openInstallModal={openInstallModal}
          onOpenInstalledTab={onOpenInstalledTab}
        />
      )}

      {/* Search + Auth Filter Bar */}
      <McpCatalogSectionFilters
        search={search}
        setSearch={setSearch}
        authFilter={authFilter}
        setAuthFilter={setAuthFilter}
        category={category}
        setCategory={setCategory}
        categoryCounts={categoryCounts}
        installedServers={installedServers}
      />

      {/* Grid of MCP Plugins */}
      <McpCatalogSectionGrid
        filtered={filtered}
        visibleItems={visibleItems}
        search={search}
        setSearch={setSearch}
        authFilter={authFilter}
        setAuthFilter={setAuthFilter}
        category={category}
        setCategory={setCategory}
        installedByName={installedByName}
        liveStatus={liveStatus}
        openInstallModal={openInstallModal}
        setVisibleLimit={setVisibleLimit}
      />

      {/* Install / Connect Modal */}
      {activeItem && (
        <McpCatalogSectionInstallModal
          activeItem={activeItem}
          setActiveItem={setActiveItem}
          activeInstalledServer={activeInstalledServer}
          busy={busy}
          modalError={modalError}
          fieldValues={fieldValues}
          setFieldValues={setFieldValues}
          manualToken={manualToken}
          setManualToken={setManualToken}
          showManualBearer={showManualBearer}
          setShowManualBearer={setShowManualBearer}
          oauthUrl={oauthUrl}
          copiedOauthUrl={copiedOauthUrl}
          setCopiedOauthUrl={setCopiedOauthUrl}
          handleDirectInstall={handleDirectInstall}
          handleKeyInstall={handleKeyInstall}
          handleStartOAuth={handleStartOAuth}
          handleManualBearerConnect={handleManualBearerConnect}
          handleToggleInstalledInModal={handleToggleInstalledInModal}
          handleDisconnectInModal={handleDisconnectInModal}
        />
      )}
    </div>
  );
};
