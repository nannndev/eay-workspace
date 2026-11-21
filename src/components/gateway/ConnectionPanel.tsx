import React, { useEffect, useMemo, useState } from 'react';
import { useGateway } from '../../hooks/useGatewayConnection';
import { useRoutingSettings, useCombos } from '../../hooks/gatewayQueries';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Plug,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  GatewayConfig,
  GatewaySettings,
} from '../../types/gateway';
import {
  deleteCombo,
  normalizeGatewayBaseUrl,
  saveCombo,
  updateRoutingSettings,
} from '../../lib/gatewayClient';
import { DEFAULT_BATTLE_URL, normalizeBattleBaseUrl } from '../../lib/battleLink';
import { ProviderIcon } from '../ProviderIcon';
import { CustomSelect } from '../CustomSelect';


/** Gateway → Connection tab: daemon URL/tokens, routing strategy, provider priority, combos, Gemini client. */
export const ConnectionPanel: React.FC<{ onNotice: (msg: string) => void }> = ({ onNotice: setNotice }) => {
  const { config, health, refresh: onRefreshAll, saveConfig: onSaveConfig } = useGateway();
  const isConnected = health.status === 'ok';
  const corsCmd = `eay-gateway --console-origin ${window.location.origin}`;
  const [copiedCors, setCopiedCors] = useState(false);
  const { data: routingSettings = null } = useRoutingSettings();
  const { data: combos = {} } = useCombos();
  const [draftConfig, setDraftConfig] = useState<GatewayConfig>(config);
  // Combo form
  const [comboName, setComboName] = useState('');
  const [comboTargets, setComboTargets] = useState('');
  // Gemini OAuth client form
  const [geminiClientId, setGeminiClientId] = useState('');
  const [geminiClientSecret, setGeminiClientSecret] = useState('');

  useEffect(() => {
    if (routingSettings?.gemini_oauth_client_id !== undefined) {
      setGeminiClientId(routingSettings.gemini_oauth_client_id || '');
    }
  }, [routingSettings?.gemini_oauth_client_id]);


  const handleSaveAndTest = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized: GatewayConfig = {
      ...draftConfig,
      baseUrl: normalizeGatewayBaseUrl(draftConfig.baseUrl),
      battleUrl: normalizeBattleBaseUrl(draftConfig.battleUrl),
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

  return (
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

          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">
              eay-battle Base URL (optional — for 1-click "Compare in eay-battle" deep links)
            </label>
            <input
              type="text"
              value={draftConfig.battleUrl ?? DEFAULT_BATTLE_URL}
              onChange={(e) => setDraftConfig({ ...draftConfig, battleUrl: e.target.value })}
              placeholder={DEFAULT_BATTLE_URL}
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
      </div>
  );
};
