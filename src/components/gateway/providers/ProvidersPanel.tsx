import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, Copy } from 'lucide-react';
import { useGateway } from '../../../hooks/gateway/useGatewayConnection';
import { useAccounts, useAccountUsage, useProviders } from '../../../hooks/gateway/gatewayQueries';
import {
  GatewayAccount,
  GatewayProvider,
  GatewayProviderExtraKey,
} from '../../../types/gateway';
import {
  completeAccountLogin,
  connectProvider,
  importProviderLogin,
  listAccounts,
  pollAccountLogin,
  promoteProviderKey,
  reorderAccounts,
  startAccountLogin,
} from '../../../lib/gateway';
import {
  API_PROVIDER_CATALOG,
  ApiProviderCatalogItem,
  OAUTH_PROVIDER_CATALOG,
  OAuthProviderCatalogItem,
  ProviderCategory,
} from '../../../lib/gateway/providerCatalog';
import { ManageProviderModal } from './ManageProviderModal';
import { OAuthProvidersSection } from './OAuthProvidersSection';
import { ApiProvidersSection, MergedApiProvider } from './ApiProvidersSection';
import { OAuthModalState, ProviderAuthModals } from './ProviderAuthModals';
import { privacyText } from '../../../lib/ui/privacy';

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
  /** Provider accounts before the login started: id → refreshed_at (detects new and re-authorized accounts). */
  const oauthBaselineRef = useRef<Map<string, number | null>>(new Map());
  const activeSessionRef = useRef<string | null>(null);
  const configRef = useRef(config);
  configRef.current = config;
  const refreshRef = useRef(onRefreshAll);
  refreshRef.current = onRefreshAll;
  const noticeRef = useRef(setNotice);
  noticeRef.current = setNotice;

  const sessionId = oauthModal?.session?.session_id ?? null;
  const sessionKind = oauthModal?.session?.kind ?? null;
  const sessionInterval = oauthModal?.session?.interval;
  const oauthProviderId = oauthModal?.provider.id ?? null;
  const oauthProviderName = oauthModal?.provider.name ?? '';
  activeSessionRef.current = sessionId;

  /** Closes the modal once for `sid`; later calls (poll + watcher racing) are no-ops. */
  const finishOAuth = useRef((sid: string, providerName: string, msg?: string) => {
    if (activeSessionRef.current !== sid) return;
    activeSessionRef.current = null;
    setOauthModal(null);
    void refreshRef.current();
    noticeRef.current(msg ?? `Connected ${providerName} subscription account.`);
  }).current;

  /** Did the login land an account? New id → added; same id with newer refreshed_at → same user re-authorized. */
  const detectLandedAccount = async (providerId: string, allowUpdated = true) => {
    const latest = await listAccounts(configRef.current);
    const baseline = oauthBaselineRef.current;
    const mine = (latest.accounts || []).filter((a) => a.provider === providerId);
    const added = mine.find((a) => !baseline.has(a.id));
    if (added) return { kind: 'added' as const, account: added };
    // Background token refreshes also bump refreshed_at, so only trust this once the login itself reported in.
    if (!allowUpdated) return null;
    const updated = mine.find((a) => {
      const prev = baseline.get(a.id);
      return a.refreshed_at != null && (prev == null || a.refreshed_at > prev);
    });
    if (updated) return { kind: 'updated' as const, account: updated };
    return null;
  };
  const detectRef = useRef(detectLandedAccount);
  detectRef.current = detectLandedAccount;

  const landedMessage = (
    providerName: string,
    landed: Awaited<ReturnType<typeof detectLandedAccount>>
  ) => {
    if (!landed) return undefined;
    const who = privacyText(landed.account.email || landed.account.label || landed.account.id);
    return landed.kind === 'added'
      ? `Added ${providerName} account ${who}.`
      : `${providerName} account ${who} was already connected — credentials refreshed. To add a different account, sign out of the provider in your browser (or use a private window) before authorizing.`;
  };
  const landedMessageRef = useRef(landedMessage);
  landedMessageRef.current = landedMessage;

  const pollNowRef = useRef<(() => void) | null>(null);

  // Device login polling — one request at a time, keyed on the session (not the whole modal
  // object) so re-renders/error updates never cancel a poll that already saved the account.
  useEffect(() => {
    if (!sessionId || sessionKind !== 'device' || !oauthProviderId) return;
    const sid = sessionId;
    const providerId = oauthProviderId;
    const providerName = oauthProviderName;
    let intervalMs = Math.max(2000, (sessionInterval || 5) * 1000 + 350);
    let stopped = false;
    let inFlight = false;
    let timer: number | undefined;

    const finishFromAccounts = async (): Promise<boolean> => {
      try {
        const landed = await detectRef.current(providerId, true);
        if (!landed) return false;
        finishOAuth(sid, providerName, landedMessageRef.current(providerName, landed));
        return true;
      } catch {
        return false;
      }
    };

    const tick = async () => {
      if (stopped || inFlight || activeSessionRef.current !== sid) return;
      inFlight = true;
      window.clearTimeout(timer);
      try {
        const res = (await pollAccountLogin(configRef.current, providerId, sid)) as {
          status: string;
          interval?: number;
          error?: string;
        };
        if (res.status === 'done') {
          const landed = await detectRef.current(providerId, true).catch(() => null);
          finishOAuth(sid, providerName, landedMessageRef.current(providerName, landed));
          return;
        }
        if (res.status === 'expired') {
          if (await finishFromAccounts()) return;
          setOauthModal((prev) =>
            prev?.session?.session_id === sid
              ? { ...prev, pollStatus: 'expired', error: res.error || 'Login session expired.' }
              : prev
          );
          return;
        }
        if (typeof res.interval === 'number') intervalMs = Math.max(intervalMs, res.interval * 1000 + 350);
      } catch (err) {
        // The session may already be consumed by a poll that saved the account.
        if (await finishFromAccounts()) return;
        if (stopped) return;
        setOauthModal((prev) =>
          prev?.session?.session_id === sid
            ? { ...prev, error: err instanceof Error ? err.message : 'Polling failed' }
            : prev
        );
      } finally {
        inFlight = false;
      }
      if (!stopped && activeSessionRef.current === sid) {
        timer = window.setTimeout(() => void tick(), intervalMs);
      }
    };

    const triggerImmediate = () => {
      if (!stopped && activeSessionRef.current === sid) void tick();
    };
    pollNowRef.current = triggerImmediate;

    const onFocus = () => triggerImmediate();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') triggerImmediate();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);

    timer = window.setTimeout(() => void tick(), intervalMs);
    return () => {
      stopped = true;
      pollNowRef.current = null;
      window.clearTimeout(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [sessionId, sessionKind, sessionInterval, oauthProviderId, oauthProviderName, finishOAuth]);

  // Account watcher for every login kind — closes the modal as soon as the account shows up
  // (local redirect callback, or a device poll whose response was lost).
  useEffect(() => {
    if (!sessionId || !oauthProviderId) return;
    const sid = sessionId;
    const providerId = oauthProviderId;
    const providerName = oauthProviderName;
    let stopped = false;

    const checkConnected = async () => {
      try {
        // Same-user re-auth is reported by the device poll / redirect callback; here only new ids count.
        const landed = await detectRef.current(providerId, sessionKind !== 'device');
        if (stopped || !landed) return;
        finishOAuth(sid, providerName, landedMessageRef.current(providerName, landed));
      } catch {
        // Ignore transient errors while the user is completing the browser login
      }
    };

    const timer = window.setInterval(() => void checkConnected(), sessionKind === 'device' ? 3000 : 1500);
    const onFocus = () => void checkConnected();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void checkConnected();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [sessionId, sessionKind, oauthProviderId, oauthProviderName, finishOAuth]);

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
        blocked_reason: live?.blocked_reason,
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
          blocked_reason: live.blocked_reason,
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

  const handleStartOAuth = async (
    provider: OAuthProviderCatalogItem,
    extraPayload?: { gemini_oauth_client_id?: string; gemini_oauth_client_secret?: string }
  ) => {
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
      // Fresh snapshot (the cached query can lag) so a just-added account is never mistaken for the baseline.
      const fresh = await listAccounts(config)
        .then((r) => r.accounts || [])
        .catch(() => accounts);
      oauthBaselineRef.current = new Map(
        fresh.filter((a) => a.provider === provider.id).map((a) => [a.id, a.refreshed_at ?? null])
      );
      const session = await startAccountLogin(config, provider.id, extraPayload);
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
        onPollDeviceNow={() => pollNowRef.current?.()}
        onSubmitGoogleOAuthClient={(clientId, clientSecret) => {
          if (!oauthModal) return;
          void handleStartOAuth(oauthModal.provider, {
            gemini_oauth_client_id: clientId,
            ...(clientSecret ? { gemini_oauth_client_secret: clientSecret } : {}),
          });
        }}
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
