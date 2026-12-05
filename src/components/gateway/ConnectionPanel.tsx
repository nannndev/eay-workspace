import React, { useEffect, useMemo, useState } from 'react';
import { useGateway } from '../../hooks/gateway/useGatewayConnection';
import { useRoutingSettings, useCombos } from '../../hooks/gateway/gatewayQueries';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  HelpCircle,
  Plug,
  RefreshCw,
  Scale,
  ShieldCheck,
  Sparkles,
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
} from '../../lib/gateway';
import { BATTLE_ENABLED, DEFAULT_BATTLE_URL, normalizeBattleBaseUrl } from '../../lib/workspace/battleLink';
import {
  DesktopAppInfo,
  getDesktopAppInfo,
  isTauriDesktop,
  restartLocalCore,
} from '../../lib/tauri';
import { ProviderIcon } from './ProviderIcon';
import { CustomSelect } from '../ui/CustomSelect';


/** Gateway → Connection tab: daemon URL/tokens, routing strategy, provider priority, combos, Gemini client. */
export const ConnectionPanel: React.FC<{ onNotice: (msg: string) => void }> = ({ onNotice: setNotice }) => {
  const { config, health, refresh: onRefreshAll, saveConfig: onSaveConfig } = useGateway();
  const isConnected = health.status === 'ok';
  const isDesktop = isTauriDesktop();
  const corsCmd = `eay-gateway --console-origin ${window.location.origin}`;
  const [copiedCors, setCopiedCors] = useState(false);
  const [showAdvancedAuth, setShowAdvancedAuth] = useState(
    () => !isDesktop || Boolean(config.adminToken.trim() || config.virtualKey.trim())
  );
  const [desktopInfo, setDesktopInfo] = useState<DesktopAppInfo | null>(null);
  const [restartingCore, setRestartingCore] = useState(false);

  useEffect(() => {
    if (!isDesktop) return;
    void getDesktopAppInfo().then((info) => {
      if (info) setDesktopInfo(info);
    });
  }, [isDesktop, health.status]);
  const { data: routingSettings = null } = useRoutingSettings();
  const { data: combos = {} } = useCombos();
  const [draftConfig, setDraftConfig] = useState<GatewayConfig>(config);
  // Combo form
  const [comboName, setComboName] = useState('');
  const [comboTargets, setComboTargets] = useState('');
  // Gemini OAuth client form
  const [geminiClientId, setGeminiClientId] = useState('');
  const [geminiClientSecret, setGeminiClientSecret] = useState('');

  // Routing Presets & Educational Explainer state
  const [showDocs, setShowDocs] = useState(false);
  const [activeDocTab, setActiveDocTab] = useState<'auto' | 'strategy' | 'fallback' | 'combos'>('auto');
  const [applyingPreset, setApplyingPreset] = useState<string | null>(null);

  const ROUTING_PRESETS = useMemo(
    () => [
      {
        id: 'vision-first',
        name: 'Vision & Multimodal First',
        badge: 'Recommended for Images/PDFs',
        description:
          'Prioritizes Antigravity (Gemini) #1. Best for reading image attachments, diagrams, and PDFs with generous quota.',
        icon: Sparkles,
        strategy: 'priority' as const,
        fallback: 'model_first' as const,
        preferredProviderFirst: 'antigravity',
        cooldownSecs: 60,
      },
      {
        id: 'coding-first',
        name: 'Deep Coding & Reasoning',
        badge: 'ChatGPT Codex Priority',
        description:
          'Prioritizes Codex (ChatGPT) #1 for code execution and fast turns, automatically failing over to Gemini on rate limits.',
        icon: Code2,
        strategy: 'priority' as const,
        fallback: 'model_first' as const,
        preferredProviderFirst: 'codex',
        cooldownSecs: 60,
      },
      {
        id: 'round-robin',
        name: 'Multi-Account Load Balancer',
        badge: 'Account Load Rotation',
        description:
          'Distributes turns evenly (round-robin) across all active accounts to prevent hitting rate limits on a single account.',
        icon: Scale,
        strategy: 'round_robin' as const,
        fallback: 'model_first' as const,
        cooldownSecs: 60,
      },
      {
        id: 'high-availability',
        name: 'Aggressive Failover (Anti-429)',
        badge: 'Maximum Resilience',
        description:
          'Tries all available models on the current account (account_first) before switching providers, with a 120s cooldown quarantine.',
        icon: ShieldCheck,
        strategy: 'fill_first' as const,
        fallback: 'account_first' as const,
        cooldownSecs: 120,
      },
    ],
    []
  );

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

  const activePresetId = useMemo(() => {
    if (!routingSettings) return null;
    const strat = routingSettings.routing_strategy || 'priority';
    const fb = routingSettings.fallback_order || 'model_first';
    const firstProv = priorityList[0];

    if (firstProv === 'antigravity' && strat === 'priority' && fb === 'model_first') {
      return 'vision-first';
    }
    if (firstProv === 'codex' && strat === 'priority' && fb === 'model_first') {
      return 'coding-first';
    }
    if (strat === 'round_robin') {
      return 'round-robin';
    }
    if (strat === 'fill_first' && fb === 'account_first') {
      return 'high-availability';
    }
    return null;
  }, [routingSettings, priorityList]);

  const handleApplyPreset = async (presetId: string) => {
    const target = ROUTING_PRESETS.find((p) => p.id === presetId);
    if (!target) return;
    setApplyingPreset(presetId);
    try {
      let reordered = [...priorityList];
      if (target.preferredProviderFirst && reordered.includes(target.preferredProviderFirst)) {
        reordered = [
          target.preferredProviderFirst,
          ...reordered.filter((p) => p !== target.preferredProviderFirst),
        ];
      }
      await handleUpdateRouting({
        routing_strategy: target.strategy,
        fallback_order: target.fallback,
        cooldown_secs: target.cooldownSecs,
        ...(reordered.length > 0 ? { provider_priority: reordered } : {}),
      });
      setNotice(`Preset "${target.name}" applied!`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to apply preset.');
    } finally {
      setApplyingPreset(null);
    }
  };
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
    <div className="space-y-6">
      {/* 1-CLICK ROUTING PRESETS & GUIDE */}
      <div className="p-5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--accent)]" />
              <span>Routing Presets &amp; Optimizer</span>
            </div>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Pick a usage profile in one click. The gateway will automatically configure account strategy, fallback order, and provider priority.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowDocs(!showDocs)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors cursor-pointer self-start sm:self-auto shrink-0"
          >
            <BookOpen className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>{showDocs ? 'Hide Guide' : 'Routing Guide'}</span>
            {showDocs ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* 4 PRESET CARDS */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {ROUTING_PRESETS.map((preset) => {
            const Icon = preset.icon;
            const isActive = activePresetId === preset.id;
            const isApplying = applyingPreset === preset.id;

            return (
              <div
                key={preset.id}
                className={`flex flex-col justify-between p-3.5 rounded-[var(--radius-sm)] border transition-all ${
                  isActive
                    ? 'border-[var(--accent)] bg-[var(--accent)]/5 shadow-sm'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="p-1.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] text-[var(--accent)] border border-[var(--border-subtle)]">
                      <Icon className="w-4 h-4" />
                    </span>
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                        isActive
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                          : 'bg-[var(--bg-surface)] text-[var(--text-muted)] border border-[var(--border-subtle)]'
                      }`}
                    >
                      {isActive ? 'Active' : preset.badge}
                    </span>
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      {preset.name}
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-1 leading-relaxed">
                      {preset.description}
                    </p>
                  </div>
                </div>

                <div className="pt-3 mt-3 border-t border-[var(--border-subtle)]/70 flex items-center justify-between gap-2">
                  <div className="text-[10px] font-mono text-[var(--text-muted)]">
                    {preset.strategy} · {preset.fallback}
                  </div>
                  <button
                    type="button"
                    disabled={!isConnected || isApplying || isActive}
                    onClick={() => handleApplyPreset(preset.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-[var(--radius-sm)] transition-all cursor-pointer ${
                      isActive
                        ? 'text-emerald-400 font-semibold cursor-default'
                        : 'bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40'
                    }`}
                  >
                    {isApplying ? 'Applying...' : isActive ? '✓ Active' : 'Apply'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* COLLAPSIBLE INTERACTIVE CHEAT SHEET / DOCS */}
        {showDocs && (
          <div className="pt-4 border-t border-[var(--border-subtle)] space-y-3.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <HelpCircle className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>Routing Cheat Sheet &amp; Guide</span>
              </div>
              <div className="flex items-center gap-1 flex-wrap">
                {(
                  [
                    { id: 'auto', label: '1. Auto Mode & Vision' },
                    { id: 'strategy', label: '2. Account Strategy' },
                    { id: 'fallback', label: '3. Fallback Order' },
                    { id: 'combos', label: '4. Combos & Cooldown' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveDocTab(tab.id)}
                    className={`px-2.5 py-1 text-xs rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                      activeDocTab === tab.id
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-medium'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-canvas)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] leading-relaxed space-y-2">
              {activeDocTab === 'auto' && (
                <>
                  <div className="font-semibold text-[var(--text-primary)]">
                    How <code className="font-mono text-[var(--accent)]">auto</code> Mode Works
                  </div>
                  <ul className="list-disc pl-4 space-y-1">
                    <li>
                      <strong>Provider Priority:</strong> When <code className="font-mono">auto</code> is selected, the gateway tries providers in the order listed under <em>Auto-Routing Provider Priority</em>.
                    </li>
                    <li>
                      <strong>Automatic Multimodal Filter:</strong> When a chat includes image (PNG/JPG) or PDF attachments, the gateway automatically filters targets to vision-capable models (such as Gemini 2.5/3, Claude Sonnet, or GPT-4o) and skips text-only providers.
                    </li>
                    <li>
                      <strong>Rate-Limit Failover:</strong> If the top provider returns HTTP 429 (Too Many Requests), the gateway seamlessly fails over to the next provider in your priority list without dropping the session.
                    </li>
                  </ul>
                </>
              )}

              {activeDocTab === 'strategy' && (
                <>
                  <div className="font-semibold text-[var(--text-primary)]">
                    Account Strategy Options
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
                    <div className="p-2.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                      <div className="font-mono font-semibold text-[var(--accent)]">priority</div>
                      <p className="text-[11px] mt-1 text-[var(--text-muted)]">
                        Always uses your primary account first, failing over to account #2 only when rate-limited (429) or on error.
                      </p>
                    </div>
                    <div className="p-2.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                      <div className="font-mono font-semibold text-[var(--accent)]">round_robin</div>
                      <p className="text-[11px] mt-1 text-[var(--text-muted)]">
                        Rotates requests evenly across active accounts (Account 1 → Account 2 → Account 3 → Account 1) to spread quota usage.
                      </p>
                    </div>
                    <div className="p-2.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                      <div className="font-mono font-semibold text-[var(--accent)]">fill_first</div>
                      <p className="text-[11px] mt-1 text-[var(--text-muted)]">
                        Uses the current account until its quota is completely exhausted before switching to the next backup account.
                      </p>
                    </div>
                  </div>
                </>
              )}

              {activeDocTab === 'fallback' && (
                <>
                  <div className="font-semibold text-[var(--text-primary)]">
                    Fallback Order Options
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
                    <div className="p-2.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                      <div className="font-mono font-semibold text-[var(--accent)]">model_first (Recommended)</div>
                      <p className="text-[11px] mt-1 text-[var(--text-muted)]">
                        Tries the primary model (e.g. <code className="font-mono">gpt-5.6</code>) across <strong>all available accounts</strong> first before stepping down to the next fallback model.
                      </p>
                    </div>
                    <div className="p-2.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                      <div className="font-mono font-semibold text-[var(--accent)]">account_first</div>
                      <p className="text-[11px] mt-1 text-[var(--text-muted)]">
                        Tries <strong>all model variants</strong> on Account 1 first (e.g. flash → pro → thinking) before moving to Account 2.
                      </p>
                    </div>
                  </div>
                </>
              )}

              {activeDocTab === 'combos' && (
                <>
                  <div className="font-semibold text-[var(--text-primary)]">
                    Model Combos &amp; Quarantine Cooldown
                  </div>
                  <ul className="list-disc pl-4 space-y-1">
                    <li>
                      <strong>Cooldown (seconds):</strong> When an account hits a 429 or quota limit, the gateway quarantines it for this duration (default: 60s) so subsequent requests immediately route to healthy backups.
                    </li>
                    <li>
                      <strong>Model Combos (<code className="font-mono">auto/&lt;name&gt;</code>):</strong> Define custom fallback chains. For example, a combo named <code className="font-mono">coding</code> with <code className="font-mono">cx/auto, ag/auto, ds/auto</code> routes <code className="font-mono">auto/coding</code> through ChatGPT → Antigravity → DeepSeek.
                    </li>
                  </ul>
                </>
              )}
            </div>
          </div>
        )}
      </div>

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
            <span
              className={`text-xs font-mono tabular-nums ${
                health.status === 'unauthorized'
                  ? 'text-amber-400'
                  : health.status === 'cors_blocked'
                    ? 'text-rose-400'
                    : 'text-[var(--text-muted)]'
              }`}
            >
              {health.status === 'ok'
                ? `Online · v${health.version || '0.5'} · ${health.latencyMs}ms`
                : health.status === 'unauthorized'
                  ? 'Auth Required (401)'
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

          {(health.status === 'offline' || health.status === 'cors_blocked') &&
            (desktopInfo?.core_error || health.error) && (
              <div className="px-3 py-2 rounded-[var(--radius-sm)] bg-rose-500/10 border border-rose-500/25 text-[11px] text-rose-300 font-mono break-all">
                {desktopInfo?.core_error || health.error}
              </div>
            )}

          {isDesktop ? (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowAdvancedAuth((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
              >
                {showAdvancedAuth ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
                <span>Remote / VPS Auth (Admin Token &amp; Virtual Key — optional)</span>
              </button>
            </div>
          ) : null}

          {(showAdvancedAuth || !isDesktop || health.status === 'unauthorized') && (
            <>
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">
                  Admin Token (optional — only for remote/VPS or --admin-token)
                </label>
                <input
                  type="password"
                  value={draftConfig.adminToken}
                  onChange={(e) => setDraftConfig({ ...draftConfig, adminToken: e.target.value })}
                  placeholder="EAY_GATEWAY_ADMIN_TOKEN"
                  className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
                {health.status === 'unauthorized' && (
                  <p className="mt-1.5 text-[11px] text-amber-400">
                    Gateway is reachable on {config.baseUrl} but has{' '}
                    <code className="font-mono">EAY_GATEWAY_ADMIN_TOKEN</code> enabled (for example
                    from Docker or an existing <code className="font-mono">eay-gateway</code>{' '}
                    process on port 20129). Enter the token above or stop that external process and
                    restart the app.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">
                  Virtual Key (optional — scopes sessions &amp; budgets to gw-sk-...)
                </label>
                <input
                  type="password"
                  value={draftConfig.virtualKey}
                  onChange={(e) => setDraftConfig({ ...draftConfig, virtualKey: e.target.value })}
                  placeholder="gw-sk-..."
                  className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>
            </>
          )}

          {BATTLE_ENABLED && (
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
          )}

          {(!isDesktop || health.status === 'cors_blocked') && (
            <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
              <div className="text-xs text-[var(--text-muted)]">
                Start eay-gateway with this origin allowed so your browser can sync live providers &amp; accounts:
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
          )}

          <div className="flex items-center justify-end gap-2">
            {isDesktop && (
              <button
                type="button"
                disabled={restartingCore}
                onClick={async () => {
                  setRestartingCore(true);
                  try {
                    const info = await restartLocalCore();
                    if (info) setDesktopInfo(info);
                    window.setTimeout(() => {
                      void onRefreshAll();
                    }, 900);
                    setNotice(
                      info?.core_error
                        ? `Local gateway error: ${info.core_error}`
                        : 'Restarting local eay-core gateway…'
                    );
                  } finally {
                    setRestartingCore(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${restartingCore ? 'animate-spin' : ''}`} />
                <span>{isConnected ? 'Restart Local Gateway' : 'Start Local Gateway'}</span>
              </button>
            )}
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Save &amp; Probe /health</span>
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
      </div>
    </div>
  );
};
