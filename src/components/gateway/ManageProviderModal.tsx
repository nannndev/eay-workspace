import React, { useEffect, useState } from 'react';
import { useGateway } from '../../hooks/useGatewayConnection';
import {
  Trash2,
  X,
} from 'lucide-react';
import {
  GatewayProviderModels,
} from '../../types/gateway';
import {
  addProviderCustomModel,
  addProviderExtraKey,
  deleteProviderCustomModel,
  getProviderModels,
} from '../../lib/gatewayClient';
import {
  ApiProviderCatalogItem,
} from '../../lib/providerCatalog';
import { ListRowShimmer } from '../ui/Shimmer';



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
  const isConnected = health.status === 'ok';
  const [manageModels, setManageModels] = useState<GatewayProviderModels | null>(null);
  const [loadingManageModels, setLoadingManageModels] = useState(false);
  const [extraKeyVal, setExtraKeyVal] = useState('');
  const [extraKeyLabel, setExtraKeyLabel] = useState('');
  const [customModelId, setCustomModelId] = useState('');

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
          Extra API keys & custom model IDs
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
