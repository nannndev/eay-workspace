import React from 'react';
import { Check, History, Play, Volume2, VolumeX } from 'lucide-react';
import {
  AgentSoundStyle,
  AppearancePreferences,
  SNAPSHOT_LAYOUT_OPTIONS,
} from '../../types/theme';
import { playAgentSound, playApprovalChime } from '../../lib/audio/soundEffects';

interface ThemeAppearanceTabLayoutSoundSectionProps {
  appearance: AppearancePreferences;
  onUpdateAppearance: (
    patch: Partial<AppearancePreferences>,
    origin?: { x: number; y: number },
    triggerPattern?: boolean
  ) => void;
}

export const ThemeAppearanceTabLayoutSoundSection: React.FC<ThemeAppearanceTabLayoutSoundSectionProps> = ({
  appearance,
  onUpdateAppearance,
}) => {
  return (
    <>
      {/* Snapshot Timeline Layout Preference */}
      <section id="appearance-layout" className="pt-5 border-t border-[var(--border-subtle)] space-y-3 scroll-mt-4">
        <div>
          <div className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
            <History className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Snapshot Timeline Layout</span>
          </div>
          <div className="text-xs text-[var(--text-muted)]">
            Choose where conversation history snapshots live so they match your screen space and workflow.
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {SNAPSHOT_LAYOUT_OPTIONS.map((opt) => {
            const active = (appearance.snapshotLayout || 'popover') === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateAppearance({ snapshotLayout: opt.id })}
                className={`text-left p-3 rounded-[var(--radius-sm)] border transition-colors flex flex-col gap-2 cursor-pointer ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--bg-elevated)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                }`}
              >
                {/* Mini schematic diagram of each layout */}
                <div className="h-12 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 flex flex-col gap-1 overflow-hidden">
                  {/* Mode utility bar */}
                  <div className="h-2 flex items-center justify-between gap-1 border-b border-[var(--border-subtle)] pb-1">
                    <div className="h-1 w-7 rounded-full bg-[var(--border-strong)]" />
                    {opt.id === 'popover' && (
                      <div className="h-1.5 w-4 rounded-sm bg-[var(--accent)]" />
                    )}
                    {opt.id === 'inline' && (
                      <div className="h-1 w-9 rounded-full bg-[var(--accent)]" />
                    )}
                  </div>
                  {/* Top full bar */}
                  {opt.id === 'top' && (
                    <div className="h-1.5 w-full rounded-sm bg-[var(--accent)]/85" />
                  )}
                  {/* Chat area (+ side rail or popover dropdown) */}
                  <div className="flex-1 flex gap-1 relative min-h-0">
                    <div className="flex-1 flex flex-col justify-center gap-1 px-0.5">
                      <div className="h-1 w-3/4 rounded-full bg-[var(--border-subtle)]" />
                      <div className="h-1 w-1/2 rounded-full bg-[var(--border-subtle)]" />
                    </div>
                    {opt.id === 'popover' && (
                      <div className="w-6 h-full rounded-[2px] border border-[var(--accent)]/70 bg-[var(--accent-soft)]" />
                    )}
                    {opt.id === 'rail' && (
                      <div className="w-2 h-full border-l border-[var(--border-subtle)] flex flex-col items-center justify-center gap-0.5">
                        <span className="w-1 h-1 rounded-full bg-[var(--accent)]" />
                        <span className="w-1 h-1 rounded-full bg-[var(--accent)]" />
                        <span className="w-1 h-1 rounded-full bg-[var(--border-strong)]" />
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-[var(--text-primary)] flex items-center justify-between gap-1">
                    <span className="truncate">{opt.label}</span>
                    {active && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                  </div>
                  <p className="text-[10.5px] text-[var(--text-muted)] mt-0.5 m-0 leading-snug">
                    {opt.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Agent Action & Chat Sound Effects */}
      <section className="pt-5 border-t border-[var(--border-subtle)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
              {(appearance.agentSoundOn ?? true) ? (
                <Volume2 className="w-3.5 h-3.5 text-[var(--accent)]" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              )}
              <span>Agent Action & Chat Sound Effects</span>
            </div>
            <div className="text-xs text-[var(--text-muted)]">
              Play a subtle tactile audio cue when messages are sent or agent responses appear, matching approval chimes.
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => playAgentSound(appearance.agentSoundStyle ?? 'ping')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent)]"
            >
              <Play className="w-3 h-3" />
              <span>Test Cue</span>
            </button>
            <button
              type="button"
              onClick={() => playApprovalChime()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]"
            >
              <Play className="w-3 h-3" />
              <span>Approval Chime</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                Chat & Response Cues
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Toggle subtle sound feedback On or Off.
              </div>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] shrink-0">
              {(
                [
                  { value: true, label: 'On' },
                  { value: false, label: 'Off' },
                ] as const
              ).map((opt) => {
                const active = (appearance.agentSoundOn ?? true) === opt.value;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      onUpdateAppearance({ agentSoundOn: opt.value });
                      if (opt.value) {
                        playAgentSound(appearance.agentSoundStyle ?? 'ping');
                      }
                    }}
                    className={`px-3 py-1 text-xs font-medium rounded-[var(--radius-sm)] transition-colors ${
                      active
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                Response Cue Style
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Soft harmonic ping or crisp tactile click.
              </div>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] shrink-0">
              {(
                [
                  { id: 'ping' as AgentSoundStyle, label: 'Ping' },
                  { id: 'click' as AgentSoundStyle, label: 'Click' },
                ] as const
              ).map((style) => {
                const active = (appearance.agentSoundStyle ?? 'ping') === style.id;
                return (
                  <button
                    key={style.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      onUpdateAppearance({ agentSoundStyle: style.id });
                      if (appearance.agentSoundOn ?? true) {
                        playAgentSound(style.id);
                      }
                    }}
                    className={`px-3 py-1 text-xs font-medium rounded-[var(--radius-sm)] transition-colors ${
                      active
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {style.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </>
  );
};
