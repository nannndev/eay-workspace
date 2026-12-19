import React, { useContext, useEffect, useMemo, useState } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import {
  Check,
  Copy,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Sliders,
} from 'lucide-react';
import { GatewayAgent, GatewayConfig } from '../../../types/gateway';
import { upsertAgent } from '../../../lib/gateway';
import { gwKey } from '../../../hooks/gateway/gatewayQueries';
import {
  AGENT_CHARACTER_EVENT,
  CharacterId,
  CharacterMood,
  getSavedAgentCharacterId,
  saveAgentCharacter,
} from '../../../lib/agents/agentCharacters';
import {
  AGENT_PERSONALITY_EVENT,
  AGENT_PERSONALITY_PRESETS,
  ANIMATION_STYLE_BY_ID,
  AgentPersonalityPreset,
  AsciiAnimationStyleId,
  RESPONSE_TONE_BY_ID,
  ResponseToneId,
  WORKSPACE_DEFAULT_SCOPE,
  buildPersonalityDirective,
  loadAgentPersonalityMap,
  normalizePersonalityScope,
  resolveAgentPersonalityPrefs,
  saveAgentPersonalityPrefs,
} from '../../../lib/agents/agentPersonalities';
import { AgentCharacterAvatar } from '../AgentCharacterAvatar';
import { CustomSelect } from '../../ui/CustomSelect';
import { AgentPersonalityLibraryToggles } from './AgentPersonalityLibraryToggles';
import { AgentPersonalityLibraryPresets } from './AgentPersonalityLibraryPresets';

export interface CreateAgentPersonalitySeed {
  name: string;
  description: string;
  personality: string;
  temperature: number;
  characterId: CharacterId | null;
}

interface AgentPersonalityLibraryProps {
  config: GatewayConfig;
  isConnected: boolean;
  agents: GatewayAgent[];
  onRefresh: () => Promise<void>;
  onStatus: (msg: string) => void;
  onCreateAgentWithPreset?: (seed: CreateAgentPersonalitySeed) => void;
}

const PREVIEW_MOODS: readonly CharacterMood[] = [
  'idle',
  'thinking',
  'working',
  'approval',
  'done',
  'error',
];

const MOOD_SHORT_LABEL: Record<CharacterMood, string> = {
  idle: 'idle',
  thinking: 'thinking',
  working: 'working',
  approval: 'approval',
  done: 'done',
  error: 'error',
};

export const AgentPersonalityLibrary: React.FC<AgentPersonalityLibraryProps> = ({
  config,
  isConnected,
  agents,
  onRefresh,
  onStatus,
  onCreateAgentWithPreset,
}) => {
  const queryClient = useContext(QueryClientContext);

  const [selectedScope, setSelectedScope] = useState<string>(WORKSPACE_DEFAULT_SCOPE);
  const [previewMood, setPreviewMood] = useState<CharacterMood>('working');
  const [syncTick, setSyncTick] = useState(0);
  const [copiedDirective, setCopiedDirective] = useState(false);
  const [savingToGateway, setSavingToGateway] = useState(false);
  const [appliedPresetId, setAppliedPresetId] = useState<string | null>(null);

  useEffect(() => {
    const bump = () => setSyncTick((t) => t + 1);
    window.addEventListener(AGENT_PERSONALITY_EVENT, bump);
    window.addEventListener(AGENT_CHARACTER_EVENT, bump);
    return () => {
      window.removeEventListener(AGENT_PERSONALITY_EVENT, bump);
      window.removeEventListener(AGENT_CHARACTER_EVENT, bump);
    };
  }, []);

  // Reset scope back to workspace default if the selected agent disappears
  useEffect(() => {
    if (selectedScope === WORKSPACE_DEFAULT_SCOPE) return;
    const stillExists = agents.some(
      (ag) => normalizePersonalityScope(ag.name) === selectedScope
    );
    if (!stillExists) {
      setSelectedScope(WORKSPACE_DEFAULT_SCOPE);
    }
  }, [agents, selectedScope]);

  const targetAgent = useMemo(
    () =>
      selectedScope === WORKSPACE_DEFAULT_SCOPE
        ? null
        : agents.find((ag) => normalizePersonalityScope(ag.name) === selectedScope) || null,
    [agents, selectedScope]
  );

  const personalityMap = useMemo(() => {
    void syncTick;
    return loadAgentPersonalityMap();
  }, [syncTick]);

  const activePrefs = useMemo(() => {
    void syncTick;
    return resolveAgentPersonalityPrefs(
      selectedScope === WORKSPACE_DEFAULT_SCOPE ? undefined : selectedScope
    );
  }, [selectedScope, syncTick]);

  const savedCharOverride = useMemo(() => {
    void syncTick;
    return getSavedAgentCharacterId(
      selectedScope === WORKSPACE_DEFAULT_SCOPE ? 'eay' : selectedScope
    );
  }, [selectedScope, syncTick]);

  const hasScopeOverrides = Boolean(
    personalityMap[selectedScope] ||
      (selectedScope !== WORKSPACE_DEFAULT_SCOPE && savedCharOverride)
  );

  const activeStyle =
    ANIMATION_STYLE_BY_ID[activePrefs.animationStyle] || ANIMATION_STYLE_BY_ID.expressive;
  const activeTone =
    RESPONSE_TONE_BY_ID[activePrefs.responseTone] || RESPONSE_TONE_BY_ID.concise;

  const compiledDirective = useMemo(
    () => buildPersonalityDirective(activeTone.id),
    [activeTone.id]
  );

  const scopeDisplayName = targetAgent
    ? `agent/${targetAgent.name}`
    : 'Workspace Default (All Agents)';

  const handleSelectAnimationStyle = (styleId: AsciiAnimationStyleId) => {
    saveAgentPersonalityPrefs(selectedScope, { animationStyle: styleId });
    setAppliedPresetId(null);
    const label = ANIMATION_STYLE_BY_ID[styleId]?.name || styleId;
    onStatus(`Set emblem animation style to "${label}" for ${scopeDisplayName}.`);
  };

  const handleSelectResponseTone = (toneId: ResponseToneId) => {
    saveAgentPersonalityPrefs(selectedScope, { responseTone: toneId });
    setAppliedPresetId(null);
    const label = RESPONSE_TONE_BY_ID[toneId]?.name || toneId;
    onStatus(`Selected "${label}" response tone for ${scopeDisplayName}.`);
  };

  const handleApplyPreset = (preset: AgentPersonalityPreset) => {
    const charTarget =
      selectedScope === WORKSPACE_DEFAULT_SCOPE ? 'eay' : selectedScope;
    saveAgentCharacter(charTarget, preset.characterId);
    saveAgentPersonalityPrefs(selectedScope, {
      animationStyle: preset.animationStyle,
      responseTone: preset.responseTone,
    });
    setAppliedPresetId(preset.id);
    onStatus(`Applied "${preset.name}" personality preset to ${scopeDisplayName}.`);
  };

  const handleResetScope = () => {
    saveAgentPersonalityPrefs(selectedScope, null);
    if (selectedScope !== WORKSPACE_DEFAULT_SCOPE) {
      saveAgentCharacter(selectedScope, null);
    }
    setAppliedPresetId(null);
    onStatus(`Reset custom personality overrides for ${scopeDisplayName}.`);
  };

  const handleCopyDirective = async () => {
    try {
      await navigator.clipboard?.writeText(compiledDirective);
      setCopiedDirective(true);
      window.setTimeout(() => setCopiedDirective(false), 1800);
    } catch {
      onStatus('Clipboard access unavailable in this browser context.');
    }
  };

  const handleSaveToGatewayAgent = async () => {
    if (!targetAgent || !isConnected) return;
    setSavingToGateway(true);
    try {
      await upsertAgent(config, {
        ...targetAgent,
        personality: compiledDirective,
        temperature: activeTone.suggestedTemperature,
      });
      await queryClient?.invalidateQueries({ queryKey: gwKey(config, 'agents') });
      await onRefresh();
      onStatus(
        `Saved "${activeTone.name}" tone (temp ${activeTone.suggestedTemperature.toFixed(2)}) to agent/${targetAgent.name}.`
      );
    } catch (err) {
      onStatus(
        err instanceof Error
          ? err.message
          : `Failed to update personality for agent/${targetAgent.name}.`
      );
    } finally {
      setSavingToGateway(false);
    }
  };

  const handleCreateAgentWithTone = () => {
    if (!onCreateAgentWithPreset) return;
    const matchedPreset = AGENT_PERSONALITY_PRESETS.find(
      (p) =>
        p.animationStyle === activePrefs.animationStyle &&
        p.responseTone === activePrefs.responseTone
    );
    const charId = savedCharOverride ?? matchedPreset?.characterId ?? null;
    const slug = `${activeTone.id}-agent`;
    onCreateAgentWithPreset({
      name: slug,
      description: `${activeTone.name} specialist (${activeStyle.name} ASCII cadence)`,
      personality: compiledDirective,
      temperature: activeTone.suggestedTemperature,
      characterId: charId,
    });
  };

  return (
    <div className="space-y-6">
      {/* Scope & Live Preview Stage */}
      <section className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2 min-w-0">
            <Sliders className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)] m-0">
                Agent Personality Library
              </h2>
              <p className="text-[11px] text-[var(--text-muted)] m-0 mt-0.5">
                Toggle live hex emblem animation cadence and response tone presets globally or per agent.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor="personality-scope-select"
              className="text-[11px] font-medium text-[var(--text-muted)]"
            >
              Target
            </label>
            <CustomSelect
              id="personality-scope-select"
              ariaLabel="Target agent scope"
              mono
              className="min-w-[220px]"
              value={selectedScope}
              onChange={(v) => {
                setSelectedScope(v);
                setAppliedPresetId(null);
              }}
              options={[
                { value: WORKSPACE_DEFAULT_SCOPE, label: 'Workspace Default (All Agents)' },
                ...agents.map((ag) => ({ value: normalizePersonalityScope(ag.name), label: `agent/${ag.name}` })),
              ]}
            />

            {hasScopeOverrides && (
              <button
                type="button"
                onClick={handleResetScope}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Stage + Directive Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          <div className="lg:col-span-5 flex items-center gap-4">
            <div className="shrink-0 px-2 py-1 flex items-center justify-center min-w-[78px] min-h-[60px]">
              <AgentCharacterAvatar
                agentName={
                  selectedScope === WORKSPACE_DEFAULT_SCOPE ? undefined : selectedScope
                }
                characterId={savedCharOverride}
                animationStyle={activeStyle.id}
                mood={previewMood}
                variant="stage"
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  {activeStyle.name}
                </span>
                <span className="text-[11px] font-mono tabular-nums text-[var(--accent)]">
                  {activeStyle.cadenceLabel}
                </span>
              </div>
              <div className="flex flex-wrap items-baseline gap-2 text-[11px]">
                <span className="text-[var(--text-secondary)] font-medium">
                  {activeTone.name}
                </span>
                <span className="font-mono tabular-nums text-[var(--text-muted)]">
                  temp {activeTone.suggestedTemperature.toFixed(2)}
                </span>
              </div>
              <div
                className="flex flex-wrap items-center gap-1 pt-0.5"
                role="group"
                aria-label="Preview ASCII mood"
              >
                {PREVIEW_MOODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPreviewMood(m)}
                    aria-pressed={previewMood === m}
                    className={`px-2 py-0.5 text-[10px] font-mono rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                      previewMood === m
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {MOOD_SHORT_LABEL[m]}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10.5px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                Compiled System Directive · {scopeDisplayName}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyDirective}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  {copiedDirective ? (
                    <>
                      <Check className="w-3 h-3 text-[var(--accent)]" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>

                {targetAgent && (
                  <button
                    type="button"
                    onClick={handleSaveToGatewayAgent}
                    disabled={!isConnected || savingToGateway}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
                  >
                    {savingToGateway ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Save className="w-3 h-3" />
                    )}
                    <span>Save Tone to agent/{targetAgent.name}</span>
                  </button>
                )}

                {onCreateAgentWithPreset && (
                  <button
                    type="button"
                    onClick={handleCreateAgentWithTone}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors cursor-pointer"
                  >
                    <Plus className="w-3 h-3 text-[var(--accent)]" />
                    <span>Create Agent with Tone</span>
                  </button>
                )}
              </div>
            </div>

            <p className="text-xs text-[var(--text-primary)] leading-relaxed m-0">
              {compiledDirective}
            </p>
            <p className="text-[11px] font-mono text-[var(--text-muted)] m-0 pt-1 border-t border-[var(--border-subtle)]">
              Sample output: {activeTone.sampleLine}
            </p>
          </div>
        </div>
      </section>

      {/* ASCII Animation Style & Response Tone Toggles */}
      <AgentPersonalityLibraryToggles
        activePrefs={activePrefs}
        handleSelectAnimationStyle={handleSelectAnimationStyle}
        handleSelectResponseTone={handleSelectResponseTone}
      />

      {/* Curated Personality Bundles */}
      <AgentPersonalityLibraryPresets
        activePrefs={activePrefs}
        savedCharOverride={savedCharOverride}
        appliedPresetId={appliedPresetId}
        previewMood={previewMood}
        handleApplyPreset={handleApplyPreset}
      />
    </div>
  );
};
