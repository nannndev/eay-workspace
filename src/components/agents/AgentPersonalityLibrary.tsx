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
  Sparkles,
} from 'lucide-react';
import { GatewayAgent, GatewayConfig } from '../../types/gateway';
import { upsertAgent } from '../../lib/gateway';
import { gwKey } from '../../hooks/gateway/gatewayQueries';
import {
  AGENT_CHARACTER_EVENT,
  CHARACTER_BY_ID,
  CharacterId,
  CharacterMood,
  getSavedAgentCharacterId,
  saveAgentCharacter,
} from '../../lib/agents/agentCharacters';
import {
  AGENT_PERSONALITY_EVENT,
  AGENT_PERSONALITY_PRESETS,
  ANIMATION_STYLE_BY_ID,
  ASCII_ANIMATION_STYLES,
  AgentPersonalityPreset,
  AsciiAnimationStyleId,
  RESPONSE_TONES,
  RESPONSE_TONE_BY_ID,
  ResponseToneId,
  WORKSPACE_DEFAULT_SCOPE,
  buildPersonalityDirective,
  loadAgentPersonalityMap,
  normalizePersonalityScope,
  resolveAgentPersonalityPrefs,
  saveAgentPersonalityPrefs,
} from '../../lib/agents/agentPersonalities';
import { AgentCharacterAvatar } from './AgentCharacterAvatar';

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
    onStatus(`Set ASCII animation style to "${label}" for ${scopeDisplayName}.`);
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
                Toggle live ASCII character animation cadence and response tone presets globally or per agent.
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
            <select
              id="personality-scope-select"
              aria-label="Target agent scope"
              value={selectedScope}
              onChange={(e) => {
                setSelectedScope(e.target.value);
                setAppliedPresetId(null);
              }}
              className="px-2.5 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            >
              <option value={WORKSPACE_DEFAULT_SCOPE}>Workspace Default (All Agents)</option>
              {agents.map((ag) => (
                <option key={ag.name} value={normalizePersonalityScope(ag.name)}>
                  agent/{ag.name}
                </option>
              ))}
            </select>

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
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* ASCII Animation Styles */}
        <section className="lg:col-span-5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)] m-0">
                ASCII Animation Style
              </h3>
              <p className="text-[11px] text-[var(--text-muted)] m-0 mt-0.5">
                Controls sprite frame tempo and motion bounce
              </p>
            </div>
            <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
              {ASCII_ANIMATION_STYLES.length} styles
            </span>
          </div>

          <div className="space-y-2" role="group" aria-label="ASCII Animation Styles">
            {ASCII_ANIMATION_STYLES.map((style) => {
              const selected = activePrefs.animationStyle === style.id;
              return (
                <button
                  key={style.id}
                  type="button"
                  onClick={() => handleSelectAnimationStyle(style.id)}
                  aria-pressed={selected}
                  className={`w-full text-left p-3 rounded-[var(--radius-sm)] border transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                    selected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {style.name}
                      </span>
                      <span className="text-[10.5px] font-mono tabular-nums text-[var(--text-muted)]">
                        {style.cadenceLabel}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] leading-snug m-0">
                      {style.tagline}
                    </p>
                  </div>

                  <span
                    className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                        : 'border-[var(--border-strong)] bg-transparent'
                    }`}
                  >
                    {selected && <Check className="w-2.5 h-2.5" />}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Response Tones */}
        <section className="lg:col-span-7 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)] m-0">
                Response Tone
              </h3>
              <p className="text-[11px] text-[var(--text-muted)] m-0 mt-0.5">
                Shapes system prompt posture, verbosity, and recommended temperature
              </p>
            </div>
            <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
              {RESPONSE_TONES.length} tones
            </span>
          </div>

          <div
            className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
            role="group"
            aria-label="Response Tones"
          >
            {RESPONSE_TONES.map((tone) => {
              const selected = activePrefs.responseTone === tone.id;
              return (
                <button
                  key={tone.id}
                  type="button"
                  onClick={() => handleSelectResponseTone(tone.id)}
                  aria-pressed={selected}
                  className={`text-left p-3 rounded-[var(--radius-sm)] border transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
                    selected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {tone.name}
                      </span>
                      <span className="text-[10.5px] font-mono tabular-nums text-[var(--text-muted)] shrink-0">
                        temp {tone.suggestedTemperature.toFixed(2)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] leading-snug m-0">
                      {tone.tagline}
                    </p>
                  </div>
                  <p className="text-[10.5px] font-mono text-[var(--text-muted)] truncate m-0 pt-1.5 border-t border-[var(--border-subtle)]/70">
                    {tone.sampleLine}
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Curated Personality Bundles */}
      <section className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)] m-0">
                Curated Personality Presets
              </h3>
              <p className="text-[11px] text-[var(--text-muted)] m-0 mt-0.5">
                One-click pairings combining an ASCII character archetype, animation style, and response tone
              </p>
            </div>
          </div>
          <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
            {AGENT_PERSONALITY_PRESETS.length} presets
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {AGENT_PERSONALITY_PRESETS.map((preset) => {
            const charDef = CHARACTER_BY_ID[preset.characterId];
            const styleDef = ANIMATION_STYLE_BY_ID[preset.animationStyle];
            const toneDef = RESPONSE_TONE_BY_ID[preset.responseTone];
            const isMatched =
              activePrefs.animationStyle === preset.animationStyle &&
              activePrefs.responseTone === preset.responseTone &&
              (!savedCharOverride || savedCharOverride === preset.characterId);
            const justApplied = appliedPresetId === preset.id;

            return (
              <div
                key={preset.id}
                className={`rounded-[var(--radius-sm)] border p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                  isMatched
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="shrink-0 pt-0.5">
                    <AgentCharacterAvatar
                      characterId={preset.characterId}
                      animationStyle={preset.animationStyle}
                      mood={previewMood}
                      variant="stage"
                      disableContextMenu
                    />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                      {preset.name}
                    </div>
                    <div className="text-[10.5px] font-mono text-[var(--accent)] truncate">
                      {charDef.name} · {styleDef.name} · {toneDef.name}
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] leading-snug m-0">
                      {preset.summary}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                  <span className="text-[10.5px] font-mono tabular-nums text-[var(--text-muted)]">
                    {styleDef.cadenceLabel} · temp {toneDef.suggestedTemperature.toFixed(2)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleApplyPreset(preset)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                      justApplied
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)]'
                    }`}
                  >
                    {justApplied && <Check className="w-3 h-3" />}
                    <span>{justApplied ? 'Applied' : 'Apply Preset'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
