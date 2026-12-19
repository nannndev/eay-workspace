import React, { useEffect, useMemo, useState } from 'react';
import { useGateway } from '../../hooks/gateway/useGatewayConnection';
import { useRoutingSettings, useCombos } from '../../hooks/gateway/gatewayQueries';
import {
  Code2,
  Scale,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  GatewayConfig,
  GatewaySettings,
} from '../../types/gateway';
import {
  normalizeGatewayBaseUrl,
  saveCombo,
  updateRoutingSettings,
} from '../../lib/gateway';
import { normalizeBattleBaseUrl } from '../../lib/workspace/battleLink';
import {
  DesktopAppInfo,
  getDesktopAppInfo,
  isTauriDesktop,
} from '../../lib/tauri';
import { ConnectionPanelRoutingPresets } from './ConnectionPanelRoutingPresets';
import { ConnectionPanelDaemonForm } from './ConnectionPanelDaemonForm';
import { ConnectionPanelRoutingColumn } from './ConnectionPanelRoutingColumn';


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
      <ConnectionPanelRoutingPresets
        presets={ROUTING_PRESETS}
        activePresetId={activePresetId}
        applyingPreset={applyingPreset}
        isConnected={isConnected}
        onApplyPreset={handleApplyPreset}
        showDocs={showDocs}
        setShowDocs={setShowDocs}
        activeDocTab={activeDocTab}
        setActiveDocTab={setActiveDocTab}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <ConnectionPanelDaemonForm
          config={config}
          health={health}
          isConnected={isConnected}
          isDesktop={isDesktop}
          draftConfig={draftConfig}
          setDraftConfig={setDraftConfig}
          desktopInfo={desktopInfo}
          setDesktopInfo={setDesktopInfo}
          showAdvancedAuth={showAdvancedAuth}
          setShowAdvancedAuth={setShowAdvancedAuth}
          corsCmd={corsCmd}
          copiedCors={copiedCors}
          setCopiedCors={setCopiedCors}
          restartingCore={restartingCore}
          setRestartingCore={setRestartingCore}
          onRefreshAll={onRefreshAll}
          setNotice={setNotice}
          onSubmit={handleSaveAndTest}
        />

        {/* Routing & Combos */}
        <ConnectionPanelRoutingColumn
          config={config}
          isConnected={isConnected}
          routingSettings={routingSettings}
          combos={combos}
          priorityList={priorityList}
          onRefreshAll={onRefreshAll}
          onUpdateRouting={handleUpdateRouting}
          onCreateCombo={handleCreateCombo}
          onMovePriority={handleMovePriority}
          comboName={comboName}
          setComboName={setComboName}
          comboTargets={comboTargets}
          setComboTargets={setComboTargets}
          geminiClientId={geminiClientId}
          setGeminiClientId={setGeminiClientId}
          geminiClientSecret={geminiClientSecret}
          setGeminiClientSecret={setGeminiClientSecret}
        />
      </div>
    </div>
  );
};
