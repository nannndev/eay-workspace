import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  Sliders,
  Trash2,
} from 'lucide-react';
import { GatewayConfig, GatewayProviderExtraKey } from '../../../types/gateway';
import {
  deleteAccount,
  disconnectProvider,
  syncProviderModels,
  toggleAccount,
  toggleProvider,
} from '../../../lib/gateway';
import {
  API_PROVIDER_CATALOG,
  ApiProviderCatalogItem,
  ProviderCategory,
} from '../../../lib/gateway/providerCatalog';
import { providerStatus } from '../../../lib/gateway/providerStatus';
import { ProviderIcon } from '../ProviderIcon';

export interface MergedApiProvider {
  catalog: ApiProviderCatalogItem;
  connected: boolean;
  enabled: boolean;
  needs_key: boolean;
  has_primary_key: boolean;
  primary_key_hint: string | null;
  extra_keys: GatewayProviderExtraKey[];
  base_url?: string;
  synced_count: number;
  cooling: boolean;
  blocked_reason?: string | null;
  latency_ms?: number | null;
  error?: string | null;
}

interface ApiProvidersSectionProps {
  config: GatewayConfig;
  connectedCount: number;
  providerSearch: string;
  providerFilter: 'all' | 'connected' | 'available';
  providerCategory: 'all' | ProviderCategory;
  mergedApiProviders: MergedApiProvider[];
  connectedApiProviders: MergedApiProvider[];
  onProviderSearchChange: (val: string) => void;
  onProviderFilterChange: (filter: 'all' | 'connected' | 'available') => void;
  onProviderCategoryChange: (cat: 'all' | ProviderCategory) => void;
  onOpenManageProvider: (cat: ApiProviderCatalogItem) => void;
  onOpenConnectModal: (cat: ApiProviderCatalogItem, baseUrl?: string) => void;
  onMoveApiKey: (
    providerId: string,
    providerName: string,
    hasPrimaryKey: boolean,
    extraKeys: GatewayProviderExtraKey[],
    index: number,
    delta: -1 | 1
  ) => Promise<void>;
  onImportLogin: (providerId: string, label: string) => Promise<void>;
  onRefreshAll: () => Promise<void>;
  onNotice: (msg: string) => void;
}

export const ApiProvidersSection: React.FC<ApiProvidersSectionProps> = ({
  config,
  connectedCount,
  providerSearch,
  providerFilter,
  providerCategory,
  mergedApiProviders,
  connectedApiProviders,
  onProviderSearchChange,
  onProviderFilterChange,
  onProviderCategoryChange,
  onOpenManageProvider,
  onOpenConnectModal,
  onMoveApiKey,
  onImportLogin,
  onRefreshAll,
  onNotice,
}) => {
  const categoryCounts = {
    all: API_PROVIDER_CATALOG.length,
    chat: API_PROVIDER_CATALOG.filter((p) => (p.category || 'chat') === 'chat').length,
    media: API_PROVIDER_CATALOG.filter((p) => p.category === 'media').length,
    search: API_PROVIDER_CATALOG.filter((p) => p.category === 'search').length,
  };

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)] m-0">
            API-Key, Media &amp; Search Providers ({connectedCount} connected / {API_PROVIDER_CATALOG.length} supported)
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5 m-0">
            AES-256-GCM encrypted keys with multi-key failover &amp; priority ordering. Media &amp; Search providers serve `/v1/audio/*`, `/v1/images/*`, `/v1/embeddings`, `/v1/search`, and `/v1/fetch`.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={providerSearch}
              onChange={(e) => onProviderSearchChange(e.target.value)}
              placeholder="Filter providers..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)] w-48"
            />
          </div>
          <div className="flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
            {(['all', 'connected', 'available'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => onProviderFilterChange(f)}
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

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {(
          [
            { id: 'all', label: 'All' },
            { id: 'chat', label: 'Chat & LLM' },
            { id: 'media', label: 'Media, Audio & Embeddings' },
            { id: 'search', label: 'Web Search & Fetch' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onProviderCategoryChange(tab.id)}
            className={`px-2.5 py-1 text-xs rounded-[var(--radius-sm)] border transition-colors ${
              providerCategory === tab.id
                ? 'bg-[var(--bg-elevated)] border-[var(--border-strong)] text-[var(--text-primary)] font-medium'
                : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {tab.label}{' '}
            <span className="font-mono text-[10px] opacity-70 tabular-nums">
              {categoryCounts[tab.id]}
            </span>
          </button>
        ))}
      </div>

      {/* Connected API-Key Provider Cards (with live keys & priority ordering) */}
      {connectedApiProviders.length > 0 && providerFilter !== 'available' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {connectedApiProviders.map((item) => {
            const totalKeys = (item.has_primary_key ? 1 : 0) + item.extra_keys.length;
            return (
              <div
                key={`card-${item.catalog.id}`}
                className="p-4 rounded-[var(--radius-base)] border border-emerald-500/25 bg-[var(--bg-surface)] flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-7 h-7 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 mt-0.5">
                        <ProviderIcon value={item.catalog.id} size={15} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                          {item.catalog.name}
                        </div>
                        <div className="text-[11px] font-mono text-[var(--text-muted)] flex items-center gap-1.5 flex-wrap">
                          <span>{item.catalog.alias}/*</span>
                          <span>·</span>
                          <span className="tabular-nums">{item.synced_count} models</span>
                          {item.latency_ms !== undefined && item.latency_ms !== null && (
                            <>
                              <span>·</span>
                              <span className="tabular-nums">{item.latency_ms}ms</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-mono shrink-0 px-1.5 py-0.5 rounded ${
                        providerStatus(item).className
                      }`}
                    >
                      {providerStatus(item).label}
                    </span>
                  </div>

                  {item.enabled && item.blocked_reason && (
                    <p className="text-[11px] text-[var(--status-err)] break-words">
                      Blocked by the provider: {item.blocked_reason}
                    </p>
                  )}

                  {item.base_url && (
                    <div className="text-[10px] font-mono text-[var(--text-muted)] truncate px-2 py-1 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                      {item.base_url}
                    </div>
                  )}

                  {/* Connected Keys List with Up/Down Priority Ordering */}
                  <div className="pt-2 space-y-1.5 border-t border-[var(--border-subtle)]">
                    <div className="flex items-center justify-between text-[10px] font-mono text-[var(--text-muted)]">
                      <span>
                        {totalKeys > 0
                          ? `${totalKeys} API key${totalKeys > 1 ? 's' : ''}`
                          : 'Local server (no key)'}
                      </span>
                      {totalKeys > 1 && <span>Priority order</span>}
                    </div>

                    {item.has_primary_key && (
                      <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)]/70 border border-[var(--border-subtle)] text-xs">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[10px] font-mono font-semibold text-emerald-400 shrink-0">
                            #1
                          </span>
                          <KeyRound className="w-3 h-3 text-emerald-400 shrink-0" />
                          <span className="font-mono text-[var(--text-primary)] truncate">
                            Primary {item.primary_key_hint || ''}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {item.extra_keys.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                void onMoveApiKey(
                                  item.catalog.id,
                                  item.catalog.name,
                                  item.has_primary_key,
                                  item.extra_keys,
                                  0,
                                  -1
                                )
                              }
                              title="Swap with #2 key"
                              className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                          )}
                          <span className="text-[10px] font-mono text-emerald-400">active</span>
                        </div>
                      </div>
                    )}

                    {item.extra_keys.map((k, kIdx) => {
                      const rank = (item.has_primary_key ? 2 : 1) + kIdx;
                      const isCooling = Boolean(
                        k.cooling_until && k.cooling_until * 1000 > Date.now()
                      );
                      return (
                        <div
                          key={k.id}
                          className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)]/70 border border-[var(--border-subtle)] text-xs"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[10px] font-mono text-[var(--text-muted)] shrink-0">
                              #{rank}
                            </span>
                            <span
                              className={`font-mono truncate ${
                                k.enabled
                                  ? 'text-[var(--text-primary)]'
                                  : 'text-[var(--text-muted)] line-through'
                              }`}
                            >
                              {k.label || k.id}
                            </span>
                            {isCooling && (
                              <span
                                className="text-[10px] font-mono text-amber-400 shrink-0"
                                title={k.blocked_reason || undefined}
                              >
                                {k.blocked_reason ? 'blocked' : 'cooling'}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {(item.has_primary_key || kIdx > 0) && (
                              <button
                                type="button"
                                onClick={() =>
                                  void onMoveApiKey(
                                    item.catalog.id,
                                    item.catalog.name,
                                    item.has_primary_key,
                                    item.extra_keys,
                                    kIdx,
                                    -1
                                  )
                                }
                                title={
                                  kIdx === 0 && item.has_primary_key
                                    ? 'Promote to #1 Primary'
                                    : 'Higher priority'
                                }
                                className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                            )}
                            {kIdx < item.extra_keys.length - 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  void onMoveApiKey(
                                    item.catalog.id,
                                    item.catalog.name,
                                    item.has_primary_key,
                                    item.extra_keys,
                                    kIdx,
                                    1
                                  )
                                }
                                title="Lower priority"
                                className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={async () => {
                                await toggleAccount(config, item.catalog.id, k.id, !k.enabled);
                                await onRefreshAll();
                              }}
                              className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                            >
                              {k.enabled ? 'Pause' : 'Resume'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteAccount(config, item.catalog.id, k.id);
                                await onRefreshAll();
                              }}
                              title="Remove key"
                              className="text-[var(--text-muted)] hover:text-red-400"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenManageProvider(item.catalog)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Key / Models</span>
                  </button>
                  <button
                    type="button"
                    title="Sync models"
                    onClick={async () => {
                      await syncProviderModels(config, item.catalog.id);
                      await onRefreshAll();
                      onNotice(`Synced models for ${item.catalog.name}.`);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await toggleProvider(config, item.catalog.id, !item.enabled);
                      await onRefreshAll();
                    }}
                    className="px-2 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    {item.enabled ? 'Pause' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await disconnectProvider(config, item.catalog.id);
                      await onRefreshAll();
                      onNotice(`Disconnected ${item.catalog.name}.`);
                    }}
                    title="Disconnect provider"
                    className="p-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-red-400 hover:border-red-500/30 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Directory Table (All / Available / Connected overview) */}
      {providerFilter !== 'connected' && (
        <div className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] bg-[var(--bg-canvas)]/60">
                  <th className="px-4 py-2.5 font-medium">Provider</th>
                  <th className="px-4 py-2.5 font-medium">Alias</th>
                  <th className="px-4 py-2.5 font-medium">Keys</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium text-right">Models</th>
                  <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {mergedApiProviders.map((item) => {
                  const totalKeys = (item.has_primary_key ? 1 : 0) + item.extra_keys.length;
                  return (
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
                            <div className="font-medium text-[var(--text-primary)] flex items-center gap-1.5">
                              <span>{item.catalog.name}</span>
                              {item.catalog.category === 'media' && (
                                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-violet-500/15 text-violet-400">
                                  media
                                </span>
                              )}
                              {item.catalog.category === 'search' && (
                                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-sky-500/15 text-sky-400">
                                  search
                                </span>
                              )}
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
                      <td className="px-4 py-2.5 font-mono text-[11px]">
                        {item.connected ? (
                          totalKeys > 0 ? (
                            <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                              <KeyRound className="w-3 h-3 text-emerald-400" />
                              <span>
                                {item.primary_key_hint || `${totalKeys} key`}
                                {item.extra_keys.length > 0 && item.has_primary_key
                                  ? ` (+${item.extra_keys.length})`
                                  : !item.has_primary_key
                                  ? ` (${totalKeys})`
                                  : ''}
                              </span>
                            </span>
                          ) : (
                            <span className="text-[var(--text-muted)]">Local</span>
                          )
                        ) : (
                          <span className="text-[var(--text-muted)]">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-mono">
                        {item.connected ? (
                          <span
                            className={
                              item.enabled ? 'text-emerald-400' : 'text-[var(--text-muted)]'
                            }
                          >
                            {item.enabled ? 'Connected' : 'Paused'}
                            {item.blocked_reason ? ' · Blocked' : item.cooling ? ' · Cooling' : ''}
                            {item.latency_ms !== undefined && item.latency_ms !== null
                              ? ` · ${item.latency_ms}ms`
                              : ''}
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
                              onClick={() => onOpenManageProvider(item.catalog)}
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
                                onNotice(`Synced models for ${item.catalog.name}.`);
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
                                onNotice(`Disconnected ${item.catalog.name}.`);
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
                                  void onImportLogin(item.catalog.id, item.catalog.name)
                                }
                                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                              >
                                Import
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onOpenConnectModal(item.catalog, item.base_url)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-sm)] border border-[var(--border-strong)] text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors"
                            >
                              <KeyRound className="w-3 h-3" />
                              <span>Connect</span>
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {providerFilter === 'connected' && connectedApiProviders.length === 0 && (
        <div className="p-6 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center text-xs text-[var(--text-muted)]">
          No connected API-key providers match your filter.
        </div>
      )}
    </section>
  );
};
