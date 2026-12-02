import React, { useState } from 'react';
import {
  AlertCircle,
  Bell,
  Check,
  CheckCircle2,
  Info,
  RotateCcw,
} from 'lucide-react';
import {
  AppearancePreferences,
  DEFAULT_TOAST_PREFERENCES,
  ToastAnimationStyle,
  ToastPosition,
  ToastPreferences,
  ToastSurfaceStyle,
} from '../../types/theme';
import { emitToast, ToastKind } from '../ui/ToastProvider';

interface ToastSettingsSectionProps {
  appearance: AppearancePreferences;
  onUpdateAppearance: (
    patch: Partial<AppearancePreferences>,
    origin?: { x: number; y: number },
    triggerPattern?: boolean
  ) => void;
}

const POSITION_GRID: Array<{ id: ToastPosition; label: string; short: string }> = [
  { id: 'top-left', label: 'Top Left', short: 'TL' },
  { id: 'top-center', label: 'Top Center', short: 'TC' },
  { id: 'top-right', label: 'Top Right', short: 'TR' },
  { id: 'bottom-left', label: 'Bottom Left', short: 'BL' },
  { id: 'bottom-center', label: 'Bottom Center', short: 'BC' },
  { id: 'bottom-right', label: 'Bottom Right', short: 'BR' },
];

const SURFACE_OPTIONS: Array<{
  id: ToastSurfaceStyle;
  label: string;
  desc: string;
}> = [
  {
    id: 'glass',
    label: 'Glass Blur',
    desc: 'Frosted translucent blur with subtle specular top edge',
  },
  {
    id: 'solid',
    label: 'Solid Surface',
    desc: 'Crisp opaque elevated card with clean contrast',
  },
  {
    id: 'minimal',
    label: 'Minimal Bar',
    desc: 'Compact low-chrome strip with light blur',
  },
];

const ANIMATION_OPTIONS: Array<{
  id: ToastAnimationStyle;
  label: string;
  desc: string;
}> = [
  {
    id: 'slide-ease',
    label: 'Slide-in Ease-out',
    desc: 'Crisp directional slide with smooth deceleration',
  },
  {
    id: 'spring-drop',
    label: 'Spring Drop',
    desc: 'Tactile spring physics with gentle settle',
  },
  {
    id: 'scale-fade',
    label: 'Scale Fade',
    desc: 'Subtle calm zoom and opacity fade',
  },
];

export const ToastSettingsSection: React.FC<ToastSettingsSectionProps> = ({
  appearance,
  onUpdateAppearance,
}) => {
  const toastPrefs: ToastPreferences = {
    ...DEFAULT_TOAST_PREFERENCES,
    ...(appearance.toast || {}),
  };

  const [previewText, setPreviewText] = useState('');

  const updateToast = (patch: Partial<ToastPreferences>) => {
    onUpdateAppearance({
      toast: {
        ...toastPrefs,
        ...patch,
      },
    });
  };

  const triggerPreview = (kind: ToastKind) => {
    const custom = previewText.trim();
    const fallback =
      kind === 'success'
        ? 'Theme & glass toast settings applied'
        : kind === 'error'
        ? 'Gateway connection timed out — retrying'
        : 'Previewing custom notification layout';
    emitToast(custom || fallback, kind);
  };

  const isDefault =
    toastPrefs.position === DEFAULT_TOAST_PREFERENCES.position &&
    toastPrefs.surface === DEFAULT_TOAST_PREFERENCES.surface &&
    toastPrefs.animation === DEFAULT_TOAST_PREFERENCES.animation &&
    toastPrefs.blurPx === DEFAULT_TOAST_PREFERENCES.blurPx &&
    toastPrefs.durationMs === DEFAULT_TOAST_PREFERENCES.durationMs &&
    toastPrefs.showProgressBar === DEFAULT_TOAST_PREFERENCES.showProgressBar;

  return (
    <section
      id="appearance-toast"
      className="pt-5 border-t border-[var(--border-subtle)] space-y-4 scroll-mt-4"
    >
      {/* Header & Reset */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
            <Bell className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Toast Notifications</span>
          </div>
          <div className="text-xs text-[var(--text-muted)]">
            Customize anchor position, glass backdrop blur, slide-in motion, duration, and preview live.
          </div>
        </div>
        {!isDefault && (
          <button
            type="button"
            onClick={() => onUpdateAppearance({ toast: { ...DEFAULT_TOAST_PREFERENCES } })}
            className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Toast Defaults</span>
          </button>
        )}
      </div>

      {/* Position + Surface / Motion Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Visual 6-Anchor Screen Map */}
        <div className="lg:col-span-5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--text-secondary)]">Screen Position</span>
            <span className="font-mono text-[11px] text-[var(--accent)]">
              {POSITION_GRID.find((p) => p.id === toastPrefs.position)?.label}
            </span>
          </div>

          <div className="p-3 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
            <div className="h-[118px] rounded-[var(--radius-sm)] border border-[var(--border-strong)]/70 bg-[var(--bg-surface)]/55 p-2 flex flex-col justify-between">
              {/* Top Row */}
              <div className="grid grid-cols-3 gap-1.5">
                {POSITION_GRID.slice(0, 3).map((pos) => {
                  const active = toastPrefs.position === pos.id;
                  return (
                    <button
                      key={pos.id}
                      type="button"
                      onClick={() => updateToast({ position: pos.id })}
                      aria-label={`Toast position ${pos.label}`}
                      aria-pressed={active}
                      className={`py-2 px-1 rounded-[var(--radius-sm)] border text-[10.5px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {pos.label.replace('Top ', '')}
                    </button>
                  );
                })}
              </div>

              <div className="text-center text-[10px] font-mono uppercase tracking-widest text-[var(--text-muted)]/70 select-none">
                Workspace Viewport
              </div>

              {/* Bottom Row */}
              <div className="grid grid-cols-3 gap-1.5">
                {POSITION_GRID.slice(3, 6).map((pos) => {
                  const active = toastPrefs.position === pos.id;
                  return (
                    <button
                      key={pos.id}
                      type="button"
                      onClick={() => updateToast({ position: pos.id })}
                      aria-label={`Toast position ${pos.label}`}
                      aria-pressed={active}
                      className={`py-2 px-1 rounded-[var(--radius-sm)] border text-[10.5px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {pos.label.replace('Bottom ', '')}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Surface & Animation Pickers */}
        <div className="lg:col-span-7 space-y-3">
          {/* Surface Style */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[var(--text-secondary)]">
              Surface Material
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {SURFACE_OPTIONS.map((opt) => {
                const active = toastPrefs.surface === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => updateToast({ surface: opt.id })}
                    className={`text-left p-2.5 rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--bg-elevated)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="text-xs font-semibold text-[var(--text-primary)] flex items-center justify-between gap-1">
                      <span>{opt.label}</span>
                      {active && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                    </div>
                    <div className="text-[10.5px] text-[var(--text-muted)] mt-0.5 leading-snug">
                      {opt.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Entrance Animation */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[var(--text-secondary)]">
              Entrance Animation
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {ANIMATION_OPTIONS.map((opt) => {
                const active = toastPrefs.animation === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => updateToast({ animation: opt.id })}
                    className={`text-left p-2.5 rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--bg-elevated)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="text-xs font-semibold text-[var(--text-primary)] flex items-center justify-between gap-1">
                      <span className="truncate">{opt.label}</span>
                      {active && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                    </div>
                    <div className="text-[10.5px] text-[var(--text-muted)] mt-0.5 leading-snug">
                      {opt.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Sliders & Progress Toggle */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* Backdrop Blur Slider */}
        <div
          className={`p-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-2 ${
            toastPrefs.surface === 'solid' ? 'opacity-50' : ''
          }`}
        >
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="toast-blur-range" className="font-medium text-[var(--text-primary)]">
              Backdrop Blur
            </label>
            <span className="font-mono tabular-nums text-[var(--accent)]">
              {toastPrefs.surface === 'solid' ? 'Off' : `${toastPrefs.blurPx}px`}
            </span>
          </div>
          <input
            id="toast-blur-range"
            type="range"
            min={0}
            max={24}
            step={2}
            disabled={toastPrefs.surface === 'solid'}
            value={toastPrefs.blurPx}
            onChange={(e) => updateToast({ blurPx: Number(e.target.value) })}
            className="w-full accent-[var(--accent)] cursor-pointer disabled:cursor-not-allowed"
          />
        </div>

        {/* Duration Slider */}
        <div className="p-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-2">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="toast-duration-range" className="font-medium text-[var(--text-primary)]">
              Auto-Dismiss
            </label>
            <span className="font-mono tabular-nums text-[var(--accent)]">
              {(toastPrefs.durationMs / 1000).toFixed(1)}s
            </span>
          </div>
          <input
            id="toast-duration-range"
            type="range"
            min={2000}
            max={8000}
            step={200}
            value={toastPrefs.durationMs}
            onChange={(e) => updateToast({ durationMs: Number(e.target.value) })}
            className="w-full accent-[var(--accent)] cursor-pointer"
          />
        </div>

        {/* Progress Bar Toggle */}
        <label className="p-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-center justify-between gap-3 cursor-pointer">
          <span className="min-w-0">
            <span className="block text-xs font-medium text-[var(--text-primary)]">
              Progress Bar
            </span>
            <span className="block text-[11px] text-[var(--text-muted)]">
              Show countdown hairline
            </span>
          </span>
          <input
            type="checkbox"
            checked={toastPrefs.showProgressBar}
            onChange={(e) => updateToast({ showProgressBar: e.target.checked })}
            className="accent-[var(--accent)] cursor-pointer"
          />
        </label>
      </div>

      {/* Interactive Live Preview Console */}
      <div className="p-3.5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex flex-col sm:flex-row sm:items-center gap-2.5">
        <input
          type="text"
          value={previewText}
          onChange={(e) => setPreviewText(e.target.value)}
          placeholder="Custom preview message (optional)..."
          aria-label="Custom toast preview message"
          className="flex-1 min-w-0 px-3 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] outline-none"
        />

        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => triggerPreview('info')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors cursor-pointer"
          >
            <Info className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Preview Info</span>
          </button>
          <button
            type="button"
            onClick={() => triggerPreview('success')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--status-ok)] transition-colors cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" style={{ color: 'var(--status-ok)' }} />
            <span>Success</span>
          </button>
          <button
            type="button"
            onClick={() => triggerPreview('error')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--status-err)] transition-colors cursor-pointer"
          >
            <AlertCircle className="w-3.5 h-3.5" style={{ color: 'var(--status-err)' }} />
            <span>Error</span>
          </button>
        </div>
      </div>
    </section>
  );
};
