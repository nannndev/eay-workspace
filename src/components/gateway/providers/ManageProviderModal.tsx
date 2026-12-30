import React, { useEffect, useState } from 'react';
import { useGateway } from '../../../hooks/gateway/useGatewayConnection';
import { useProviders } from '../../../hooks/gateway/gatewayQueries';
import {
  ArrowDown,
  ArrowUp,
  KeyRound,
  Trash2,
  X,
} from 'lucide-react';
import {
  GatewayProviderModels,
} from '../../../types/gateway';
import {
  addProviderCustomModel,
  addProviderExtraKey,
  deleteAccount,
  deleteProviderCustomModel,
  getProviderModels,
  promoteProviderKey,
  reorderAccounts,
  toggleAccount,
} from '../../../lib/gateway';
import {
  ApiProviderCatalogItem,
} from '../../../lib/gateway/providerCatalog';
import { ListRowShimmer } from '../../ui/Shimmer';



/**
 * Manage a connected API-key provider: extra keys for failover and custom model ids. Mounted with
 * `key={provider.id}`, so each open starts with an empty form.
 */
export const ManageProviderModal: React.FC<{
  provider: ApiProviderCatalogItem;
  onClose: () => void;
  onNotice: (msg: string) => void;
}> = ({ provider: manageProvider, onClose, onNotice: setNotice }) => {
  const { config, health, refresh: onRefreshAll } = useGateway();
  const { data: providers = [] } = useProviders();
  const liveProvider = providers.find((p) => p.id === manageProvider.id);
  const extraKeys = liveProvider?.extra_keys || [];
  const hasPrimaryKey = liveProvider?.has_primary_key ?? (Boolean(liveProvider?.connected) && !manageProvider.noKeyRequired);
  const isConnected = health.status === 'ok';
  const [manageModels, setManageModels] = useState<GatewayProviderModels | null>(null);
  const [loadingManageModels, setLoadingManageModels] = useState(false);
  const [extraKeyVal, setExtraKeyVal] = useState('');
  const [extraKeyLabel, setExtraKeyLabel] = useState('');
  const [customModelId, setCustomModelId] = useState('');
  const [reorderingKey, setReorderingKey] = useState(false);

  const handleMoveExtraKey = async (index: number, delta: -1 | 1) => {
    if (reorderingKey) return;
    setReorderingKey(true);
    try {
      if (delta === -1 && index === 0 && hasPrimaryKey) {
        await promoteProviderKey(config, manageProvider.id, extraKeys[0].id);
        await onRefreshAll();
        setNotice(`Promoted ${extraKeys[0].label || 'key'} to #1 Primary for ${manageProvider.name}.`);
        return;
      }
      const target = index + delta;
      if (target < 0 || target >= extraKeys.length) return;
      const ids = extraKeys.map((k) => k.id);
      const [moved] = ids.splice(index, 1);
      ids.splice(target, 0, moved);
      await reorderAccounts(config, manageProvider.id, ids);
      await onRefreshAll();
      setNotice(`Updated key priority order for ${manageProvider.name}.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to reorder API keys.');
    } finally {
      setReorderingKey(false);
    }
  };

  useEffect(() => {
    if (!isConnected) return;
    let cancelled = false;
    setLoadingManageModels(true);
    getProviderModels(config, manageProvider.id)
      .then((data) => !cancelled && setManageModels(data))
      .catch((err) => setNotice(err instanceof Error ? err.message : 'Failed to load provider models.'))
      .finally(() => !cancelled && setLoadingManageModels(false));
    return () => {
      cancelled = true;
    };
  }, [config, manageProvider.id, isConnected, setNotice]);

  return (
<div
  className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[3px] p-4 animate-modal-backdrop"
  onClick={onClose}
>
  <div
    onClick={(e) => e.stopPropagation()}
    className="w-full max-w-lg max-h-[84vh] flex flex-col rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] overflow-hidden animate-modal-panel"
  >
    <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
      <div>
        <div className="text-sm font-semibold">
          Manage {manageProvider.name} ({manageProvider.alias}/*)
        </div>
        <div className="text-[11px] font-mono text-[var(--text-muted)]">
          API keys, failover priority & custom model IDs
        </div>
      </div>
      <button
        type="button"
        onClick={onClose}
        className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
      >
        <X className="w-4 h-4" />
      </button>
    </div>

    <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
      {/* Connected API Keys & Priority Order */}
      {(hasPrimaryKey || extraKeys.length > 0) && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="font-semibold text-[var(--text-primary)]">
              Connected API Keys ({(hasPrimaryKey ? 1 : 0) + extraKeys.length})
            </div>
            <span className="text-[10px] font-mono text-[var(--text-muted)]">
              Tried top-to-bottom on failover
            </span>
          </div>
          <div className="space-y-1.5">
            {hasPrimaryKey && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-mono text-[10px] font-semibold shrink-0">
                    #1
                  </span>
                  <KeyRound className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-mono text-[var(--text-primary)] truncate">
                      Primary {liveProvider?.primary_key_hint ? `(${liveProvider.primary_key_hint})` : ''}
                    </div>
                    {liveProvider?.cooling && (
                      <div className="text-[10px] text-amber-400 font-mono">
                        {liveProvider.blocked_reason || 'Cooling down'}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {extraKeys.length > 0 && (
                    <button
                      type="button"
                      disabled={reorderingKey}
                      onClick={() => handleMoveExtraKey(0, -1)}
                      title="Swap with #2 key"
                      aria-label="Move Primary key down"
                      className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <span className="text-[10px] font-mono text-emerald-400 px-1.5 py-0.5 rounded bg-emerald-500/10">
                    Primary
                  </span>
                </div>
              </div>
            )}

            {extraKeys.map((k, idx) => {
              const rank = (hasPrimaryKey ? 2 : 1) + idx;
              const isCooling = Boolean(k.cooling_until && k.cooling_until * 1000 > Date.now());
              return (
                <div
                  key={k.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-secondary)] font-mono text-[10px] shrink-0">
                      #{rank}
                    </span>
                    <div className="min-w-0">
                      <div className={`font-mono truncate ${k.enabled ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)] line-through'}`}>
                        {k.label || k.id}
                      </div>
                      {(isCooling || k.last_error) && (
                        <div className="text-[10px] font-mono text-amber-400 truncate">
                          {isCooling ? k.blocked_reason || 'Cooling down' : k.last_error}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {(hasPrimaryKey || idx > 0) && (
                      <button
                        type="button"
                        disabled={reorderingKey}
                        onClick={() => handleMoveExtraKey(idx, -1)}
                        title={idx === 0 && hasPrimaryKey ? 'Promote to #1 Primary' : 'Higher priority'}
                        aria-label={`Move key ${k.label || k.id} up`}
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {idx < extraKeys.length - 1 && (
                      <button
                        type="button"
                        disabled={reorderingKey}
                        onClick={() => handleMoveExtraKey(idx, 1)}
                        title="Lower priority"
                        aria-label={`Move key ${k.label || k.id} down`}
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        await toggleAccount(config, manageProvider.id, k.id, !k.enabled);
                        await onRefreshAll();
                      }}
                      className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] px-1"
                    >
                      {k.enabled ? 'Pause' : 'Resume'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteAccount(config, manageProvider.id, k.id);
                        await onRefreshAll();
                        setNotice(`Removed key ${k.label || k.id}.`);
                      }}
                      aria-label={`Remove key ${k.label || k.id}`}
                      className="p-1 text-[var(--text-muted)] hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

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
          <ListRowShimmer count={3} compact />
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
                      aria-label={`Remove model ${m}`}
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
  );
};
