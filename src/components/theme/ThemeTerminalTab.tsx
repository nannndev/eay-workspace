import React from 'react';
import { motion } from 'motion/react';
import { Check, Hash, Monitor, RotateCcw, Sparkles, Terminal, Tv } from 'lucide-react';
import {
  AppearancePreferences,
  CRT_INTENSITY_PRESETS,
  DEFAULT_APPEARANCE,
  InterfaceMode,
  MONO_FONT_OPTIONS,
  WorkspaceTheme,
} from '../../types/theme';

interface ThemeTerminalTabProps {
  activeTheme: WorkspaceTheme;
  appearance: AppearancePreferences;
  onUpdateAppearance: (
    patch: Partial<AppearancePreferences>,
    origin?: { x: number; y: number },
    triggerPattern?: boolean
  ) => void;
}

export const ThemeTerminalTab: React.FC<ThemeTerminalTabProps> = ({
  activeTheme,
  appearance,
  onUpdateAppearance,
}) => {
  const isAscii = appearance.interfaceMode === 'ascii';
  const isTerminal = appearance.interfaceMode === 'terminal';
  const isRetroMode = isAscii || isTerminal;
  const crtEnabled = appearance.terminalScanlines && appearance.crtScanlineIntensity > 0;
  const effectiveIntensity = crtEnabled ? appearance.crtScanlineIntensity : 0;
  const norm = effectiveIntensity / 100;

  const previewStripeAlpha = activeTheme.isDark
    ? 0.14 + norm * 0.34
    : 0.05 + norm * 0.16;
  const previewVignetteAlpha = activeTheme.isDark
    ? 0.12 + norm * 0.34
    : 0.04 + norm * 0.15;

  const setIntensity = (value: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(value)));
    onUpdateAppearance({
      crtScanlineIntensity: clamped,
      terminalScanlines: clamped > 0,
    });
  };

  const toggleScanlines = () => {
    if (crtEnabled) {
      onUpdateAppearance({ terminalScanlines: false });
    } else {
      onUpdateAppearance({
        terminalScanlines: true,
        crtScanlineIntensity:
          appearance.crtScanlineIntensity > 0
            ? appearance.crtScanlineIntensity
            : DEFAULT_APPEARANCE.crtScanlineIntensity,
      });
    }
  };

  return (
    <motion.div
      key="terminal"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.16 }}
      className="space-y-6"
    >
      {/* Live Retro-Monitor CRT Depth Preview */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <Tv className="w-4 h-4 text-[var(--accent)]" />
              <span>Retro-Monitor CRT Preview</span>
            </div>
            <div className="text-xs text-[var(--text-muted)]">
              Real-time preview of horizontal raster scanlines and curved-tube vignette depth over your active theme.
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              onUpdateAppearance({
                terminalScanlines: DEFAULT_APPEARANCE.crtScanlineIntensity > 0,
                crtScanlineIntensity: DEFAULT_APPEARANCE.crtScanlineIntensity,
                crtVignette: DEFAULT_APPEARANCE.crtVignette,
              })
            }
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        </div>

        <div
          data-crt-preview="true"
          className="relative overflow-hidden border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] font-mono p-4 select-none"
          style={{ borderRadius: 0 }}
        >
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="text-[10.5px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                +-- DISPLAY::CRT_MONITOR --+
              </div>
              <pre className="m-0 text-[10px] leading-[1.15] text-[var(--accent)] whitespace-pre">
{` _____      _     __   __
| ____|    / \\    \\ \\ / /
|  _|     / _ \\    \\ V / 
| |___   / ___ \\    | |  
|_____| /_/   \\_\\   |_|  `}
              </pre>
            </div>

            <div className="flex flex-col gap-1.5 text-[11px] border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 min-w-[190px]">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[var(--text-muted)]">MODE</span>
                <span className="font-semibold text-[var(--text-primary)] uppercase">
                  {appearance.interfaceMode}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-[var(--text-muted)]">SCANLINES</span>
                <span className="font-semibold tabular-nums text-[var(--accent)]">
                  {crtEnabled ? `${effectiveIntensity}%` : 'OFF'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-[var(--text-muted)]">TUBE DEPTH</span>
                <span className="font-semibold text-[var(--text-secondary)]">
                  {crtEnabled && appearance.crtVignette ? 'VIGNETTE ON' : 'FLAT'}
                </span>
              </div>
            </div>
          </div>

          {/* Live CRT scanlines + vignette overlay mirroring #root::after */}
          {crtEnabled && (
            <div
              aria-hidden="true"
              data-crt-preview-overlay="true"
              className="pointer-events-none absolute inset-0 z-20"
              style={{
                opacity: Number((norm * 0.85).toFixed(3)),
                backgroundImage: appearance.crtVignette
                  ? `repeating-linear-gradient(0deg, transparent 0px, transparent 2px, rgba(0, 0, 0, ${previewStripeAlpha.toFixed(
                      3
                    )}) 2px, rgba(0, 0, 0, ${previewStripeAlpha.toFixed(
                      3
                    )}) 3px), radial-gradient(ellipse 78% 76% at 50% 50%, transparent 50%, rgba(0, 0, 0, ${previewVignetteAlpha.toFixed(
                      3
                    )}) 100%)`
                  : `repeating-linear-gradient(0deg, transparent 0px, transparent 2px, rgba(0, 0, 0, ${previewStripeAlpha.toFixed(
                      3
                    )}) 2px, rgba(0, 0, 0, ${previewStripeAlpha.toFixed(3)}) 3px)`,
              }}
            />
          )}
        </div>

        {!isRetroMode && (
          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs">
            <span className="text-[var(--text-secondary)]">
              CRT scanlines render across the workspace when <strong className="text-[var(--text-primary)]">ASCII</strong> or <strong className="text-[var(--text-primary)]">Terminal</strong> mode is active.
            </span>
            <button
              type="button"
              onClick={(e) =>
                onUpdateAppearance(
                  { interfaceMode: 'ascii' },
                  { x: e.clientX, y: e.clientY },
                  true
                )
              }
              className="px-2.5 py-1 text-[11px] font-mono font-semibold rounded-[var(--radius-sm)] border border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity cursor-pointer shrink-0"
            >
              Enable ASCII Mode
            </button>
          </div>
        )}
      </section>

      {/* CRT Scanline Intensity Controls */}
      <section className="pt-5 border-t border-[var(--border-subtle)] space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-semibold text-[var(--text-primary)]">
              CRT Scanline Overlay
            </div>
            <div className="text-xs text-[var(--text-muted)]">
              Toggle retro-monitor horizontal scanlines and dial intensity for ASCII &amp; Terminal modes.
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={crtEnabled}
            aria-label="Toggle CRT scanline overlay"
            onClick={toggleScanlines}
            className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-mono font-semibold rounded-[var(--radius-sm)] border transition-colors cursor-pointer shrink-0 ${
              crtEnabled
                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                : 'border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span>{crtEnabled ? 'ON' : 'OFF'}</span>
          </button>
        </div>

        {/* Intensity Presets */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {CRT_INTENSITY_PRESETS.map((preset) => {
            const active =
              preset.value === 0
                ? !crtEnabled
                : crtEnabled && Math.abs(appearance.crtScanlineIntensity - preset.value) <= 6;
            return (
              <button
                key={preset.id}
                type="button"
                aria-label={`CRT intensity ${preset.label}`}
                onClick={() => setIntensity(preset.value)}
                className={`text-left p-3 rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--bg-elevated)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--text-primary)]">
                  <span>{preset.label}</span>
                  <span className="font-mono text-[10.5px] tabular-nums text-[var(--accent)]">
                    {preset.value}%
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] m-0 mt-1 leading-snug">
                  {preset.desc}
                </p>
              </button>
            );
          })}
        </div>

        {/* Fine-tune Slider */}
        <div className="p-3.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <label
              htmlFor="crt-scanline-intensity-slider"
              className="font-medium text-[var(--text-primary)]"
            >
              Scanline Intensity
            </label>
            <span className="font-mono tabular-nums text-[var(--accent)] font-semibold">
              {effectiveIntensity}%
            </span>
          </div>
          <input
            id="crt-scanline-intensity-slider"
            type="range"
            min={0}
            max={100}
            step={5}
            aria-label="CRT scanline intensity"
            value={effectiveIntensity}
            onChange={(e) => setIntensity(Number(e.target.value))}
            className="w-full accent-[var(--accent)] cursor-pointer"
          />
          <div className="flex items-center justify-between text-[10.5px] font-mono text-[var(--text-muted)]">
            <span>0% Flat</span>
            <span>25% Subtle</span>
            <span>55% Classic</span>
            <span>100% Max Tube</span>
          </div>
        </div>

        {/* Retro-Monitor Depth Vignette Toggle */}
        <div className="flex items-center justify-between gap-4 px-4 py-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              <span>Retro-Monitor Edge Vignette</span>
            </div>
            <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
              Adds soft peripheral CRT glass depth shading around screen corners while keeping center text sharp.
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={appearance.crtVignette}
            aria-label="Toggle retro-monitor edge vignette"
            disabled={!crtEnabled}
            onClick={() => onUpdateAppearance({ crtVignette: !appearance.crtVignette })}
            className={`inline-flex items-center px-3 py-1 text-xs font-mono font-semibold rounded-[var(--radius-sm)] border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0 ${
              appearance.crtVignette && crtEnabled
                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
            }`}
          >
            {appearance.crtVignette ? 'ON' : 'OFF'}
          </button>
        </div>
      </section>

      {/* Interface Mode & Monospace Console Font */}
      <section className="pt-5 border-t border-[var(--border-subtle)] space-y-3">
        <div>
          <div className="text-sm font-semibold text-[var(--text-primary)]">
            Console Interface Mode
          </div>
          <div className="text-xs text-[var(--text-muted)]">
            Switch between Studio, Terminal TUI, and 100% ASCII wireframe while keeping your active theme colors.
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {(
            [
              {
                id: 'standard' as InterfaceMode,
                label: 'Studio Mode',
                hint: 'Editorial chrome & smooth radii',
                icon: Monitor,
              },
              {
                id: 'terminal' as InterfaceMode,
                label: 'Terminal (TUI)',
                hint: 'Monospace CLI with crisp 1-2px frames',
                icon: Terminal,
              },
              {
                id: 'ascii' as InterfaceMode,
                label: 'Fully ASCII',
                hint: '0px corners, dashed wireframes & ASCII art',
                icon: Hash,
              },
            ] as const
          ).map((mode) => {
            const Icon = mode.icon;
            const active = appearance.interfaceMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={(e) =>
                  onUpdateAppearance(
                    { interfaceMode: mode.id },
                    { x: e.clientX, y: e.clientY },
                    true
                  )
                }
                className={`text-left p-3 rounded-[var(--radius-sm)] border transition-colors flex items-start gap-2.5 cursor-pointer ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--bg-elevated)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 text-[var(--accent)] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--text-primary)] flex items-center justify-between gap-2">
                    <span className="truncate">{mode.label}</span>
                    {active && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-snug">
                    {mode.hint}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Monospace Font Quick Selector */}
        <div className="pt-2 space-y-2">
          <div className="text-xs font-semibold text-[var(--text-primary)]">
            ASCII &amp; Terminal Font Family
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {MONO_FONT_OPTIONS.map((font) => {
              const resolvedActive =
                appearance.fontMonoOverride === font.value ||
                (appearance.fontMonoOverride === 'theme' && activeTheme.fontMono === font.value);
              return (
                <button
                  key={font.value}
                  type="button"
                  onClick={() => onUpdateAppearance({ fontMonoOverride: font.value })}
                  className={`text-left px-3 py-2 rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                    resolvedActive
                      ? 'border-[var(--accent)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div
                    className="text-xs font-semibold truncate"
                    style={{ fontFamily: `"${font.value}", ui-monospace, monospace` }}
                  >
                    {font.label}
                  </div>
                  <div className="text-[10.5px] text-[var(--text-muted)] truncate mt-0.5">
                    {font.style}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </motion.div>
  );
};
