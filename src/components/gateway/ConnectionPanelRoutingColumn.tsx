import React from 'react';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { GatewayConfig, GatewaySettings } from '../../types/gateway';
import { deleteCombo } from '../../lib/gateway';
import { ProviderIcon } from './ProviderIcon';
import { CustomSelect } from '../ui/CustomSelect';

interface ConnectionPanelRoutingColumnProps {
  config: GatewayConfig;
  isConnected: boolean;
  routingSettings: GatewaySettings | null;
  combos: Record<string, string[]>;
  priorityList: string[];
  onRefreshAll: () => Promise<void>;
  onUpdateRouting: (
    patch: Partial<GatewaySettings> & { clear_gemini_secret?: boolean }
  ) => Promise<void>;
  onCreateCombo: (e: React.FormEvent) => void;
  onMovePriority: (index: number, delta: -1 | 1) => void;
  comboName: string;
  setComboName: (value: string) => void;
  comboTargets: string;
  setComboTargets: (value: string) => void;
  geminiClientId: string;
  setGeminiClientId: (value: string) => void;
  geminiClientSecret: string;
  setGeminiClientSecret: (value: string) => void;
}

/** Connection tab right column: routing strategy, combos, provider priority and Gemini OAuth client. */
export const ConnectionPanelRoutingColumn: React.FC<ConnectionPanelRoutingColumnProps> = ({
  config,
  isConnected,
  routingSettings,
  combos,
  priorityList,
  onRefreshAll,
  onUpdateRouting: handleUpdateRouting,
  onCreateCombo: handleCreateCombo,
  onMovePriority: handleMovePriority,
  comboName,
  setComboName,
  comboTargets,
  setComboTargets,
  geminiClientId,
  setGeminiClientId,
  geminiClientSecret,
  setGeminiClientSecret,
}) => {
  return (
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
            <CustomSelect
              mono
              disabled={!isConnected}
              value={routingSettings?.routing_strategy || 'priority'}
              onChange={(val) =>
                handleUpdateRouting({
                  routing_strategy: val as GatewaySettings['routing_strategy'],
                })
              }
              options={[
                { value: 'priority', label: 'priority' },
                { value: 'round_robin', label: 'round_robin' },
                { value: 'fill_first', label: 'fill_first' },
              ]}
            />
            <p className="text-[10px] text-[var(--text-muted)] mt-1.5 leading-tight">
              {routingSettings?.routing_strategy === 'round_robin'
                ? 'Rotate each turn evenly across all active accounts.'
                : routingSettings?.routing_strategy === 'fill_first'
                ? 'Exhaust primary account quota completely before switching.'
                : 'Use primary account continuously until rate-limited (429).'}
            </p>
          </div>

          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">
              Fallback Order
            </label>
            <CustomSelect
              mono
              disabled={!isConnected}
              value={routingSettings?.fallback_order || 'model_first'}
              onChange={(val) =>
                handleUpdateRouting({
                  fallback_order: val as GatewaySettings['fallback_order'],
                })
              }
              options={[
                { value: 'model_first', label: 'model_first' },
                { value: 'account_first', label: 'account_first' },
              ]}
            />
            <p className="text-[10px] text-[var(--text-muted)] mt-1.5 leading-tight">
              {routingSettings?.fallback_order === 'account_first'
                ? 'Try all models on the current account before switching accounts.'
                : 'Try the same model across all accounts before stepping down.'}
            </p>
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
          <div>
            <div className="text-sm font-semibold text-[var(--text-primary)]">
              Auto-Routing Provider Priority
            </div>
            <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
              Target utama mode <code className="font-mono text-[var(--accent)]">auto</code>:{' '}
              <strong className="text-[var(--text-primary)]">{priorityList[0] || 'none'}</strong>
            </div>
          </div>
          <span className="text-[11px] font-mono text-[var(--text-muted)] shrink-0">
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
                <span className="inline-flex items-center gap-2 text-[var(--text-primary)]">
                  <span className="text-[var(--text-muted)] tabular-nums">
                    {idx + 1}.
                  </span>
                  <ProviderIcon value={provId} size={13} />
                  <span>{provId}</span>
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
  );
};
