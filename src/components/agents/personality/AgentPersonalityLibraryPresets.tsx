import React from 'react';
import { Check, Sparkles } from 'lucide-react';
import { CHARACTER_BY_ID, CharacterId, CharacterMood } from '../../../lib/agents/agentCharacters';
import {
  AGENT_PERSONALITY_PRESETS,
  ANIMATION_STYLE_BY_ID,
  AgentPersonalityPreset,
  AgentPersonalityPrefs,
  RESPONSE_TONE_BY_ID,
} from '../../../lib/agents/agentPersonalities';
import { AgentCharacterAvatar } from '../AgentCharacterAvatar';

interface AgentPersonalityLibraryPresetsProps {
  activePrefs: AgentPersonalityPrefs;
  savedCharOverride: CharacterId | null;
  appliedPresetId: string | null;
  previewMood: CharacterMood;
  handleApplyPreset: (preset: AgentPersonalityPreset) => void;
}

/** Curated personality preset cards of the personality library. */
export const AgentPersonalityLibraryPresets: React.FC<AgentPersonalityLibraryPresetsProps> = ({
  activePrefs,
  savedCharOverride,
  appliedPresetId,
  previewMood,
  handleApplyPreset,
}) => (
  <section className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)] m-0">
            Curated Personality Presets
          </h3>
          <p className="text-[11px] text-[var(--text-muted)] m-0 mt-0.5">
            One-click pairings combining a hex conduit emblem, animation style, and response tone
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
);
