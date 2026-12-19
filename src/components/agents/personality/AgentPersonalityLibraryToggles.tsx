import React from 'react';
import { Check } from 'lucide-react';
import {
  ASCII_ANIMATION_STYLES,
  AgentPersonalityPrefs,
  AsciiAnimationStyleId,
  RESPONSE_TONES,
  ResponseToneId,
} from '../../../lib/agents/agentPersonalities';

interface AgentPersonalityLibraryTogglesProps {
  activePrefs: AgentPersonalityPrefs;
  handleSelectAnimationStyle: (styleId: AsciiAnimationStyleId) => void;
  handleSelectResponseTone: (toneId: ResponseToneId) => void;
}

/** ASCII animation style and response tone toggle sections of the personality library. */
export const AgentPersonalityLibraryToggles: React.FC<AgentPersonalityLibraryTogglesProps> = ({
  activePrefs,
  handleSelectAnimationStyle,
  handleSelectResponseTone,
}) => (
  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
    {/* ASCII Animation Styles */}
    <section className="lg:col-span-5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)] m-0">
            Emblem Animation Style
          </h3>
          <p className="text-[11px] text-[var(--text-muted)] m-0 mt-0.5">
            Controls hex conduit wave tempo and motion pulse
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
);
