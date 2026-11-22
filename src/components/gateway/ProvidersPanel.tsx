import React, { useEffect, useMemo, useState } from 'react';
import { useGateway } from '../../hooks/useGatewayConnection';
import { ManageProviderModal } from './ManageProviderModal';
import { ProviderIcon } from '../ProviderIcon';
import { useProviders, useAccounts, useAccountUsage } from '../../hooks/gatewayQueries';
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
  Search,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import {
  GatewayAccount,
  GatewayProvider,
} from '../../types/gateway';
import {
  completeAccountLogin,
  connectProvider,
  deleteAccount,
  disconnectProvider,
  importProviderLogin,
  pollAccountLogin,
  reorderAccounts,
  startAccountLogin,
  StartLoginResponse,
  syncProviderModels,
  testAccount,
  toggleAccount,
  toggleProvider,
} from '../../lib/gatewayClient';
import {
  API_PROVIDER_CATALOG,
  ApiProviderCatalogItem,
  OAUTH_PROVIDER_CATALOG,
  OAuthProviderCatalogItem,
} from '../../lib/providerCatalog';


/** Gateway → Providers tab: API-key providers and subscription logins, with the connect, OAuth and manage modals. */
export const ProvidersPanel: React.FC<{ onNotice: (msg: string) => void }> = ({ onNotice: setNotice }) => {
  const { config, health, refresh: onRefreshAll } = useGateway();
  const isConnected = health.status === 'ok';
  const corsCmd = `eay-gateway --console-origin ${window.location.origin}`;
  const [copiedCors, setCopiedCors] = useState(false);
  const { data: providers = [] } = useProviders();
  const { data: accounts = [] } = useAccounts();
  const { data: accountUsage = [] } = useAccountUsage();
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

  // OAuth Login Modal state
  const [oauthModal, setOauthModal] = useState<{
    provider: OAuthProviderCatalogItem;
    session: StartLoginResponse | null;
    loading: boolean;
    callbackUrl: string;
    pollStatus: string;
    error: string;
  } | null>(null);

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

  const handleOpenManageProvider = (cat: ApiProviderCatalogItem) => setManageProvider(cat);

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

  return (
    <>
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
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="w-7 h-7 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 mt-0.5">
                          <ProviderIcon value={cat.id} size={15} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                            {cat.name}
                          </div>
                          <div className="text-[11px] font-mono text-[var(--text-muted)]">
                            {cat.alias}/* · {cat.flow} login
                            {cat.experimental ? ' · experimental' : ''}
                          </div>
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
                                usage.quotas.map((q, qi) => {
                                  const pct = q.remaining_percentage ?? 100;
                                  const barColor =
                                    pct <= 15
                                      ? 'bg-red-500'
                                      : pct <= 35
                                      ? 'bg-amber-500'
                                      : 'bg-[var(--accent)]';
                                  return (
                                    <div key={qi} className="space-y-0.5">
                                      <div className="flex justify-between text-[10px] font-mono text-[var(--text-muted)] tabular-nums">
                                        <span className="capitalize">{q.name}</span>
                                        <span>
                                          {q.unlimited
                                            ? 'Unlimited'
                                            : q.remaining_percentage !== undefined
                                            ? `${Math.round(q.remaining_percentage)}% left`
                                            : `${q.used ?? 0}/${q.total ?? 0}`}
                                        </span>
                                      </div>
                                      {!q.unlimited && q.remaining_percentage !== undefined && (
                                        <div className="h-1.5 rounded-full bg-[var(--bg-canvas)] overflow-hidden">
                                          <div
                                            className={`h-full transition-all ${barColor}`}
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
                                  );
                                })}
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
                        <div className="flex items-center gap-2.5">
                          <div className="w-6 h-6 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                            <ProviderIcon value={item.catalog.id} size={13} />
                          </div>
                          <div>
                            <div className="font-medium text-[var(--text-primary)]">
                              {item.catalog.name}
                            </div>
                            {item.catalog.notes && (
                              <div className="text-[11px] text-[var(--text-muted)]">
                                {item.catalog.notes}
                              </div>
                            )}
                          </div>
                        </div>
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

    {/* API Provider Connect Modal */}
    {connectModalProvider && (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[3px] p-4 animate-modal-backdrop"
        onClick={() => setConnectModalProvider(null)}
      >
        <form
          onSubmit={handleConnectApiProviderSubmit}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] overflow-hidden animate-modal-panel"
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
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[3px] p-4 animate-modal-backdrop"
        onClick={() => setOauthModal(null)}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] overflow-hidden animate-modal-panel"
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
    {manageProvider && (
      <ManageProviderModal
        key={manageProvider.id}
        provider={manageProvider}
        onClose={() => setManageProvider(null)}
        onNotice={setNotice}
      />
    )}
    </>
  );
};
