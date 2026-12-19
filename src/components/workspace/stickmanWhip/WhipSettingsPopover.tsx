import React, { useEffect, useState } from 'react';
import { Pause, Play, Sparkles, Volume2, VolumeX } from 'lucide-react';
import {
  DEFAULT_WHIP_SETTINGS,
  StickmanWhipSettings,
  WhipContextMode,
  WhipFrequency,
  WhipSoundEffect,
} from '../../../types/theme';
import { playWhipImpactSound } from '../../../lib/audio/soundEffects';
import { resolveSmartWhipProfile } from '../../../lib/workspace/whip/smartWhip';
import { AnchoredPopover } from '../../ui/AnchoredPopover';
import { StickmanWhipStage } from './StickmanWhipStage';

export interface WhipSettingsPopoverProps {
  open: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  enabled: boolean;
  onToggleEnabled: () => void;
  settings?: StickmanWhipSettings;
  onChange: (patch: Partial<StickmanWhipSettings>) => void;
}

const FREQUENCY_OPTIONS: Array<{ id: WhipFrequency; label: string; hint: string }> = [
  { id: 'chill', label: 'Chill', hint: 'Calm periodic crack (~3.0s cadence)' },
  { id: 'steady', label: 'Steady', hint: 'Balanced rhythm (~1.9s cadence)' },
  { id: 'rapid', label: 'Rapid', hint: 'Continuous rhythmic cracking' },
  { id: 'burst', label: 'Burst', hint: 'Double-tap combo with short rest' },
];

const SOUND_OPTIONS: Array<{ id: WhipSoundEffect; label: string }> = [
  { id: 'crack', label: 'Crack' },
  { id: 'whoosh', label: 'Whoosh' },
  { id: 'thwack', label: 'Thwack' },
  { id: 'boing', label: 'Boing' },
  { id: 'laser', label: 'Laser' },
  { id: 'none', label: 'Silent' },
];

const PREVIEW_CONTEXTS: Array<{ id: WhipContextMode; label: string; hint: string }> = [
  { id: 'thinking', label: 'Think', hint: 'Gentle periodic nudge while AI reasons' },
  { id: 'calling_tool', label: 'Tool', hint: 'Double-tap burst while tools execute' },
  { id: 'streaming', label: 'Stream', hint: 'Steady rhythmic flow while tokens arrive' },
  { id: 'stalled', label: 'Stall', hint: 'Rapid overdrive when AI pauses >10s' },
  { id: 'waiting_approval', label: 'Approve', hint: 'Rests politely while waiting for your approval' },
];

/**
 * Floating popover anchored to the workspace utility bar's Whip button so users
 * can toggle Sticky Man mode, test Smart Context adaptation in a live preview demo,
 * and tune whip speed, frequency, and impact SFX without cluttering the sidebar.
 */
export const WhipSettingsPopover: React.FC<WhipSettingsPopoverProps> = ({
  open,
  anchorRef,
  onClose,
  enabled,
  onToggleEnabled,
  settings = DEFAULT_WHIP_SETTINGS,
  onChange,
}) => {
  const [previewPlaying, setPreviewPlaying] = useState(true);
  const [previewContext, setPreviewContext] = useState<WhipContextMode>('calling_tool');

  useEffect(() => {
    if (open) {
      setPreviewPlaying(true);
    }
  }, [open]);

  const speed = Number.isFinite(settings.speed) ? settings.speed : DEFAULT_WHIP_SETTINGS.speed;
  const frequency = settings.frequency || DEFAULT_WHIP_SETTINGS.frequency;
  const sound = settings.sound || DEFAULT_WHIP_SETTINGS.sound;
  const smartMode = settings.smartMode !== false;
  const freqLabel = FREQUENCY_OPTIONS.find((f) => f.id === frequency)?.label || 'Rapid';

  const previewProfile = resolveSmartWhipProfile({
    settings,
    contextMode: smartMode ? previewContext : undefined,
    fallbackPhaseLabel: 'Working…',
  });

  return (
    <AnchoredPopover
      open={open}
      anchorRef={anchorRef}
      onClose={onClose}
      placement="bottom-end"
      width={284}
      maxHeight={460}
      ariaLabel="Whip Settings"
    >
      <div
        data-whip-settings-panel="true"
        className="p-2.5 space-y-2.5 font-sans text-[var(--text-primary)]"
      >
        {/* Header with On/Off Toggle Switch */}
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
          <div className="min-w-0">
            <div className="text-[11.5px] font-semibold tracking-tight leading-tight">
              Whip Settings
            </div>
            <div className="text-[10px] text-[var(--text-muted)]">
              Stickman animation while running
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label={enabled ? 'Turn off Sticky Man whip mode' : 'Turn on Sticky Man whip mode'}
            onClick={onToggleEnabled}
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
              enabled
                ? 'bg-[var(--accent)] border-[var(--accent)]'
                : 'bg-[var(--bg-canvas)] border-[var(--border-strong)]'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                enabled
                  ? 'translate-x-4 bg-[var(--accent-fg)]'
                  : 'translate-x-0.5 bg-[var(--text-muted)]'
              }`}
            />
          </button>
        </div>

        {enabled ? (
          <div className="space-y-2.5">
            {/* Live Interactive Preview Demo Stage */}
            <div
              data-whip-preview-demo="true"
              data-whip-preview-playing={previewPlaying ? 'true' : 'false'}
              style={{ contain: 'layout paint' }}
              className="overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 px-2 pt-1.5 pb-1.5"
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-mono text-[9.5px] uppercase tracking-wider text-[var(--text-muted)] shrink-0">
                    Live Preview
                  </span>
                  {smartMode && (
                    <span className="font-mono text-[9.5px] text-[var(--accent)] truncate">
                      · {previewProfile.badgeLabel}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewPlaying((v) => !v)}
                  aria-label={previewPlaying ? 'Pause whip preview' : 'Play whip preview'}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[var(--radius-sm)] font-mono text-[9.5px] text-[var(--text-secondary)] hover:text-[var(--accent)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer shrink-0"
                >
                  {previewPlaying ? (
                    <>
                      <Pause className="w-2.5 h-2.5 text-[var(--accent)]" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-2.5 h-2.5 text-[var(--accent)]" />
                      <span>Play</span>
                    </>
                  )}
                </button>
              </div>
              <StickmanWhipStage
                isStreaming={open && enabled}
                enabled={enabled}
                whipSettings={settings}
                contextMode={smartMode ? previewContext : undefined}
                modelLabel="Demo Worker"
                phaseLabel="Working…"
                compact
                reducedMotion={!previewPlaying}
              />
              {smartMode && (
                <div
                  role="group"
                  aria-label="Preview smart context"
                  className="grid grid-cols-5 gap-1 mt-1.5 pt-1.5 border-t border-[var(--border-subtle)]/70"
                >
                  {PREVIEW_CONTEXTS.map((ctx) => {
                    const active = previewContext === ctx.id;
                    return (
                      <button
                        key={ctx.id}
                        type="button"
                        aria-pressed={active}
                        title={ctx.hint}
                        onClick={() => setPreviewContext(ctx.id)}
                        className={`px-1 py-0.5 rounded-[var(--radius-sm)] font-mono text-[9px] border transition-colors cursor-pointer truncate ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-semibold'
                            : 'border-transparent bg-[var(--bg-surface)]/80 text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {ctx.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 0. Smart Context-Aware Mode Toggle */}
            <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70">
              <div className="min-w-0">
                <div className="flex items-center gap-1 text-[10.5px] font-medium text-[var(--text-primary)]">
                  <Sparkles className="w-3 h-3 text-[var(--accent)] shrink-0" />
                  <span>Smart Context</span>
                </div>
                <div className="text-[9.5px] text-[var(--text-muted)] leading-snug">
                  Adapts to think, tool, stall &amp; pauses on approval
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={smartMode}
                aria-label="Toggle smart context-aware whipping"
                onClick={() => onChange({ smartMode: !smartMode })}
                className={`relative inline-flex h-4.5 w-8 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                  smartMode
                    ? 'bg-[var(--accent)] border-[var(--accent)]'
                    : 'bg-[var(--bg-canvas)] border-[var(--border-strong)]'
                }`}
              >
                <span
                  className={`inline-block h-3 w-3 rounded-full transition-transform ${
                    smartMode
                      ? 'translate-x-3.5 bg-[var(--accent-fg)]'
                      : 'translate-x-0.5 bg-[var(--text-muted)]'
                  }`}
                />
              </button>
            </div>

            {/* 1. Whip Speed Slider */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10.5px]">
                <label
                  htmlFor="utility-whip-speed"
                  className="text-[var(--text-secondary)] font-medium"
                >
                  {smartMode ? 'Base Speed' : 'Speed'}
                </label>
                <span className="font-mono text-[var(--accent)] tabular-nums font-medium">
                  {speed.toFixed(1)}x
                </span>
              </div>
              <input
                id="utility-whip-speed"
                type="range"
                min={0.5}
                max={2}
                step={0.1}
                value={speed}
                aria-label="Whip speed"
                onChange={(e) => onChange({ speed: Number(e.target.value) })}
                className="snapshot-range-slider w-full bg-[var(--border-subtle)] cursor-pointer"
              />
            </div>

            {/* 2. Frequency Cadence Selector */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10.5px]">
                <span className="text-[var(--text-secondary)] font-medium">Frequency</span>
                <span className="font-mono text-[10px] text-[var(--text-muted)]">
                  {smartMode ? `Auto (${freqLabel} base)` : freqLabel}
                </span>
              </div>
              <div role="group" aria-label="Whip frequency" className="grid grid-cols-4 gap-1">
                {FREQUENCY_OPTIONS.map((opt) => {
                  const active = frequency === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      title={opt.hint}
                      onClick={() => onChange({ frequency: opt.id })}
                      className={`px-1 py-1 rounded-[var(--radius-sm)] text-[10px] font-medium border transition-colors cursor-pointer truncate ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                      } ${smartMode ? 'opacity-75' : ''}`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Impact Sound Effect Picker + Live Preview */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10.5px]">
                <span className="text-[var(--text-secondary)] font-medium">Impact Sound</span>
                <button
                  type="button"
                  onClick={() => playWhipImpactSound(sound)}
                  disabled={sound === 'none'}
                  aria-label="Preview whip impact sound"
                  title={sound === 'none' ? 'Impact sound is muted' : `Preview ${sound} sound`}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[var(--radius-sm)] font-mono text-[10px] text-[var(--text-secondary)] hover:text-[var(--accent)] hover:bg-[var(--bg-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  {sound === 'none' ? (
                    <VolumeX className="w-2.5 h-2.5" />
                  ) : (
                    <Volume2 className="w-2.5 h-2.5 text-[var(--accent)]" />
                  )}
                  <span>Test</span>
                </button>
              </div>
              <div role="group" aria-label="Impact sound effect" className="grid grid-cols-3 gap-1">
                {SOUND_OPTIONS.map((opt) => {
                  const active = sound === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        onChange({ sound: opt.id });
                        if (opt.id !== 'none') {
                          playWhipImpactSound(opt.id);
                        }
                      }}
                      className={`px-1.5 py-1 rounded-[var(--radius-sm)] text-[10px] font-medium border transition-colors cursor-pointer truncate ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <p className="text-[10.5px] text-[var(--text-muted)] leading-relaxed">
            Toggle on to show Stickman whipping the active worker bar while sessions run.
          </p>
        )}
      </div>
    </AnchoredPopover>
  );
};
