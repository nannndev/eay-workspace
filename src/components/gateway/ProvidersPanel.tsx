import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, Copy } from 'lucide-react';
import { useGateway } from '../../hooks/gateway/useGatewayConnection';
import { useAccounts, useAccountUsage, useProviders } from '../../hooks/gateway/gatewayQueries';
import {
  GatewayAccount,
  GatewayProvider,
  GatewayProviderExtraKey,
} from '../../types/gateway';
import {
  completeAccountLogin,
  connectProvider,
  importProviderLogin,
  listAccounts,
  pollAccountLogin,
  promoteProviderKey,
  reorderAccounts,
  startAccountLogin,
} from '../../lib/gateway';
import {
  API_PROVIDER_CATALOG,
  ApiProviderCatalogItem,
  OAUTH_PROVIDER_CATALOG,
  OAuthProviderCatalogItem,
  ProviderCategory,
} from '../../lib/gateway/providerCatalog';
import { ManageProviderModal } from './ManageProviderModal';
import { OAuthProvidersSection } from './OAuthProvidersSection';
import { ApiProvidersSection, MergedApiProvider } from './ApiProvidersSection';
import { OAuthModalState, ProviderAuthModals } from './ProviderAuthModals';

/** Gateway → Providers tab: API-key providers and subscription logins, with the connect, OAuth and manage modals. */
export const ProvidersPanel: React.FC<{ onNotice: (msg: string) => void }> = ({
  onNotice: setNotice,
}) => {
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
  const [providerCategory, setProviderCategory] = useState<'all' | ProviderCategory>('all');
  const [connectModalProvider, setConnectModalProvider] =
    useState<ApiProviderCatalogItem | null>(null);
  const [connectKey, setConnectKey] = useState('');
  const [connectBaseUrl, setConnectBaseUrl] = useState('');
  const [connecting, setConnecting] = useState(false);

  // Manage connected API provider modal (extra keys + custom models)
  const [manageProvider, setManageProvider] = useState<ApiProviderCatalogItem | null>(null);

  // OAuth Login Modal state
  const [oauthModal, setOauthModal] = useState<OAuthModalState | null>(null);
  const oauthBaselineIdsRef = useRef<Set<string>>(new Set());

  // Device login polling effect — auto-closes modal when done
  useEffect(() => {
    if (!oauthModal?.session || oauthModal.session.kind !== 'device') return;
    if (oauthModal.pollStatus === 'done' || oauthModal.pollStatus === 'expired') return;

    const providerId = oauthModal.provider.id;
    const providerName = oauthModal.provider.name;
    const sessionId = oauthModal.session.session_id;
    const intervalMs = Math.max(2000, (oauthModal.session.interval || 4) * 1000);
    let cancelled = false;

    const timer = window.setInterval(async () => {
      try {
        const res = await pollAccountLogin(config, providerId, sessionId);
        if (cancelled) return;
        if (res.status === 'done') {
          setOauthModal(null);
          await onRefreshAll();
          setNotice(`Connected ${providerName} subscription account.`);
        } else if (res.status === 'expired') {
          setOauthModal((prev) =>
            prev ? { ...prev, pollStatus: 'expired', error: 'Login session expired.' } : null
          );
        }
      } catch (err) {
        if (cancelled) return;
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

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [oauthModal, config, onRefreshAll, setNotice]);

  // Redirect login watcher — detects local callback completion & auto-closes modal
  useEffect(() => {
    if (!oauthModal?.session || oauthModal.session.kind !== 'redirect') return;
    const providerId = oauthModal.provider.id;
    const providerName = oauthModal.provider.name;
    let cancelled = false;

    const checkConnected = async () => {
      try {
        const latest = await listAccounts(config);
        if (cancelled) return;
        const baseline = oauthBaselineIdsRef.current;
        const added = (latest.accounts || []).some(
          (a) => a.provider === providerId && !baseline.has(a.id)
        );
        if (added) {
          setOauthModal(null);
          await onRefreshAll();
          setNotice(`Connected ${providerName} subscription account.`);
        }
      } catch {
        // Ignore transient polling errors while user is completing browser login
      }
    };

    const timer = window.setInterval(() => void checkConnected(), 1500);
    const onFocus = () => void checkConnected();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void checkConnected();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [oauthModal?.session?.session_id, oauthModal?.session?.kind, oauthModal?.provider.id, oauthModal?.provider.name, config, onRefreshAll, setNotice]);

  // Merge backend providers with built-in catalog so all 52 providers always display cleanly
  const mergedApiProviders = useMemo<MergedApiProvider[]>(() => {
    const liveMap = new Map<string, GatewayProvider>();
    for (const p of providers) {
      liveMap.set(p.id, p);
    }

    const list: MergedApiProvider[] = API_PROVIDER_CATALOG.map((cat) => {
      const live = liveMap.get(cat.id);
      const extraKeys: GatewayProviderExtraKey[] = live?.extra_keys || [];
      const hasPrimaryKey =
        live?.has_primary_key ?? (Boolean(live?.connected) && !cat.noKeyRequired);
      return {
        catalog: cat,
        connected: live?.connected ?? false,
        enabled: live?.enabled ?? true,
        needs_key: live?.needs_key ?? !cat.noKeyRequired,
        has_primary_key: hasPrimaryKey,
        primary_key_hint: live?.primary_key_hint ?? null,
        extra_keys: extraKeys,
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
        const extraKeys: GatewayProviderExtraKey[] = live.extra_keys || [];
        const inferredCat: ProviderCategory =
          live.family === 'media' ? 'media' : live.family === 'search' ? 'search' : 'chat';
        list.push({
          catalog: {
            id: live.id,
            alias: live.alias || live.id,
            name: live.name || live.id,
            category: inferredCat,
          },
          connected: live.connected,
          enabled: live.enabled,
          needs_key: live.needs_key ?? true,
          has_primary_key: live.has_primary_key ?? live.connected,
          primary_key_hint: live.primary_key_hint ?? null,
          extra_keys: extraKeys,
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
        const cat = item.catalog.category || 'chat';
        if (providerCategory !== 'all' && cat !== providerCategory) return false;
        if (!q) return true;
        return (
          item.catalog.id.toLowerCase().includes(q) ||
          item.catalog.name.toLowerCase().includes(q) ||
          item.catalog.alias.toLowerCase().includes(q) ||
          (item.catalog.notes?.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => Number(b.connected) - Number(a.connected));
  }, [providers, providerSearch, providerFilter, providerCategory]);

  const connectedApiProviders = useMemo(
    () => mergedApiProviders.filter((p) => p.connected),
    [mergedApiProviders]
  );

  const handleMoveApiKey = async (
    providerId: string,
    providerName: string,
    hasPrimaryKey: boolean,
    extraKeys: GatewayProviderExtraKey[],
    index: number,
    delta: -1 | 1
  ) => {
    try {
      if (delta === -1 && index === 0 && hasPrimaryKey) {
        await promoteProviderKey(config, providerId, extraKeys[0].id);
        await onRefreshAll();
        setNotice(`Promoted ${extraKeys[0].label || 'key'} to #1 Primary for ${providerName}.`);
        return;
      }
      const target = index + delta;
      if (target < 0 || target >= extraKeys.length) return;
      const ids = extraKeys.map((k) => k.id);
      const [moved] = ids.splice(index, 1);
      ids.splice(target, 0, moved);
      await reorderAccounts(config, providerId, ids);
      await onRefreshAll();
      setNotice(`API key priority order updated for ${providerName}.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to reorder API keys.');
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

  const handleStartOAuth = async (provider: OAuthProviderCatalogItem) => {
    if (!isConnected) {
      setNotice(
        `Backend eay-gateway is offline. Start it locally (${corsCmd}) to run OAuth login for ${provider.name}.`
      );
      return;
    }
    oauthBaselineIdsRef.current = new Set(
      accounts.filter((a) => a.provider === provider.id).map((a) => a.id)
    );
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
                  Showing the built-in eay-gateway catalog ({OAUTH_PROVIDER_CATALOG.length} subscription OAuth providers + {API_PROVIDER_CATALOG.length} API-key, media &amp; search providers). Start your local gateway daemon to sync live accounts, quotas, and API keys.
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
              {copiedCors ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedCors ? 'Copied launch cmd' : 'Copy --console-origin cmd'}</span>
            </button>
          </div>
        )}

        <OAuthProvidersSection
          config={config}
          accounts={accounts}
          accountUsage={accountUsage}
          onMoveAccount={handleMoveAccount}
          onStartOAuth={handleStartOAuth}
          onImportLogin={handleImportLogin}
          onRefreshAll={onRefreshAll}
          onNotice={setNotice}
        />

        <ApiProvidersSection
          config={config}
          connectedCount={providers.filter((p) => p.connected).length}
          providerSearch={providerSearch}
          providerFilter={providerFilter}
          providerCategory={providerCategory}
          mergedApiProviders={mergedApiProviders}
          connectedApiProviders={connectedApiProviders}
          onProviderSearchChange={setProviderSearch}
          onProviderFilterChange={setProviderFilter}
          onProviderCategoryChange={setProviderCategory}
          onOpenManageProvider={(cat) => setManageProvider(cat)}
          onOpenConnectModal={(cat, baseUrl) => {
            setConnectModalProvider(cat);
            setConnectKey('');
            setConnectBaseUrl(baseUrl || '');
          }}
          onMoveApiKey={handleMoveApiKey}
          onImportLogin={handleImportLogin}
          onRefreshAll={onRefreshAll}
          onNotice={setNotice}
        />
      </div>

      <ProviderAuthModals
        isConnected={isConnected}
        connectModalProvider={connectModalProvider}
        connectKey={connectKey}
        connectBaseUrl={connectBaseUrl}
        connecting={connecting}
        onConnectKeyChange={setConnectKey}
        onConnectBaseUrlChange={setConnectBaseUrl}
        onCloseConnectModal={() => setConnectModalProvider(null)}
        onSubmitConnectApiProvider={handleConnectApiProviderSubmit}
        oauthModal={oauthModal}
        onCloseOAuthModal={() => setOauthModal(null)}
        onOAuthCallbackUrlChange={(val) =>
          setOauthModal((prev) => (prev ? { ...prev, callbackUrl: val } : null))
        }
        onCompleteOAuthCallback={handleCompleteOAuthCallback}
      />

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
