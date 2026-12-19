import React from 'react';
import { BookOpen, ChevronDown, ChevronUp, HelpCircle, Sparkles, type LucideIcon } from 'lucide-react';

export type ConnectionPanelDocTab = 'auto' | 'strategy' | 'fallback' | 'combos';

export interface ConnectionPanelRoutingPreset {
  id: string;
  name: string;
  badge: string;
  description: string;
  icon: LucideIcon;
  strategy: 'priority' | 'round_robin' | 'fill_first';
  fallback: 'model_first' | 'account_first';
  preferredProviderFirst?: string;
  cooldownSecs: number;
}

interface ConnectionPanelRoutingPresetsProps {
  presets: ConnectionPanelRoutingPreset[];
  activePresetId: string | null;
  applyingPreset: string | null;
  isConnected: boolean;
  onApplyPreset: (presetId: string) => void;
  showDocs: boolean;
  setShowDocs: (show: boolean) => void;
  activeDocTab: ConnectionPanelDocTab;
  setActiveDocTab: (tab: ConnectionPanelDocTab) => void;
}

/** Connection tab: 1-click routing preset cards plus the collapsible routing guide. */
export const ConnectionPanelRoutingPresets: React.FC<ConnectionPanelRoutingPresetsProps> = ({
  presets: ROUTING_PRESETS,
  activePresetId,
  applyingPreset,
  isConnected,
  onApplyPreset: handleApplyPreset,
  showDocs,
  setShowDocs,
  activeDocTab,
  setActiveDocTab,
}) => {
  return (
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
  );
};
