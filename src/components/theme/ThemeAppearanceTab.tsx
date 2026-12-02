import React from 'react';
import { motion } from 'motion/react';
import {
  Bot,
  Check,
  FolderOpen,
  Hash,
  History,
  MessageSquare,
  Monitor,
  Palette,
  Play,
  RotateCcw,
  Terminal,
  Type,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CustomSelect } from '../ui/CustomSelect';
import {
  AgentSoundStyle,
  AppearancePreferences,
  ChatWidth,
  FontScale,
  IconStyle,
  InterfaceMode,
  MONO_FONT_OPTIONS,
  MotionPreset,
  SNAPSHOT_LAYOUT_OPTIONS,
  ThemeTransitionPattern,
  UI_FONT_OPTIONS,
  WorkspaceTheme,
} from '../../types/theme';
import { playAgentSound, playApprovalChime } from '../../lib/audio/soundEffects';
import { SURFACE_PATTERNS, TRANSITION_OPTIONS } from './themeStudioConstants';
import { TransitionCurveEditor } from './TransitionCurveEditor';
import { ToastSettingsSection } from './ToastSettingsSection';

interface ThemeAppearanceTabProps {
  activeTheme: WorkspaceTheme;
  appearance: AppearancePreferences;
  onUpdateAppearance: (
    patch: Partial<AppearancePreferences>,
    origin?: { x: number; y: number },
    triggerPattern?: boolean
  ) => void;
  onPreviewTransition: (
    pattern: ThemeTransitionPattern,
    origin?: { x: number; y: number },
    overrides?: Partial<
      Pick<
        AppearancePreferences,
        'transitionDurationMs' | 'transitionCurve' | 'customTransitionBezier'
      >
    >
  ) => void;
}

export const ThemeAppearanceTab: React.FC<ThemeAppearanceTabProps> = ({
  activeTheme,
  appearance,
  onUpdateAppearance,
  onPreviewTransition,
}) => {
  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <motion.div
      key="appearance"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.16 }}
      className="space-y-6"
    >
      {/* Quick Section Jump Strip */}
      <div className="flex items-center gap-1.5 flex-wrap pb-3 border-b border-[var(--border-subtle)]">
        {[
          { id: 'appearance-interface', label: 'Interface' },
          { id: 'appearance-toast', label: 'Toast' },
          { id: 'appearance-transitions', label: 'Transitions' },
          { id: 'appearance-privacy', label: 'Privacy' },
          { id: 'appearance-surface', label: 'Surface & Icons' },
          { id: 'appearance-typography', label: 'Typography' },
          { id: 'appearance-layout', label: 'Layout & Sound' },
        ].map((sec) => (
          <button
            key={sec.id}
            type="button"
            onClick={() => scrollToSection(sec.id)}
            className="px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
          >
            {sec.label}
          </button>
        ))}
      </div>

      {/* Interface Mode: Studio vs Terminal */}
      <section id="appearance-interface" className="space-y-2.5 scroll-mt-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-sm font-semibold text-[var(--text-primary)]">
              Interface Mode
            </div>
            <div className="text-xs text-[var(--text-muted)]">
              Switch between modern workspace chrome and full monospace Terminal / TUI mode (Cmd+Shift+T).
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(
            [
              {
                id: 'standard' as InterfaceMode,
                title: 'Studio Mode',
                desc: 'Balanced editorial UI sans typography, smooth radii, and airy contrast.',
                icon: Monitor,
              },
              {
                id: 'terminal' as InterfaceMode,
                title: 'Terminal Mode (TUI)',
                desc: 'Full monospace CLI workspace, sharp 1-2px frames, $ prompt bar, and CRT scanlines.',
                icon: Terminal,
              },
              {
                id: 'ascii' as InterfaceMode,
                title: 'ASCII Mode (100%)',
                desc: 'Pure monospace wireframe, 0px corners, dashed box-drawing chrome, ASCII glyphs, and hard offset shadows.',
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
                className={`text-left p-3.5 rounded-[var(--radius-base)] border transition-colors flex items-start gap-2.5 cursor-pointer ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--bg-elevated)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                }`}
              >
                <Icon className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
                <div className="min-w-0 space-y-1">
                  <div className="text-xs font-semibold text-[var(--text-primary)] flex items-center justify-between gap-2">
                    <span className="truncate">{mode.title}</span>
                    {active && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)] m-0 leading-relaxed">
                    {mode.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {(appearance.interfaceMode === 'terminal' || appearance.interfaceMode === 'ascii') && (
          <label className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs cursor-pointer">
            <span className="text-[var(--text-secondary)]">
              Subtle CRT scanline texture overlay in {appearance.interfaceMode === 'ascii' ? 'ASCII' : 'Terminal'} Mode
            </span>
            <input
              type="checkbox"
              checked={appearance.terminalScanlines}
              onChange={(e) =>
                onUpdateAppearance({ terminalScanlines: e.target.checked })
              }
              className="accent-[var(--accent)]"
            />
          </label>
        )}
      </section>

      {/* Customizable Toast Notifications & Live Preview */}
      <ToastSettingsSection
        appearance={appearance}
        onUpdateAppearance={onUpdateAppearance}
      />

      {/* Theme Transition Pattern */}
      <section id="appearance-transitions" className="pt-5 border-t border-[var(--border-subtle)] space-y-3 scroll-mt-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-[var(--text-primary)]">
              Theme Switch Transition Pattern
            </div>
            <div className="text-xs text-[var(--text-muted)]">
              Smooth GPU-composited pattern wave played whenever you switch theme or mode.
            </div>
          </div>
          <button
            type="button"
            onClick={(e) =>
              onPreviewTransition(appearance.themeTransition, {
                x: e.clientX,
                y: e.clientY,
              })
            }
            disabled={appearance.themeTransition === 'none'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Play className="w-3 h-3" />
            <span>Preview Effect</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {TRANSITION_OPTIONS.map((opt) => {
            const active = appearance.themeTransition === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={(e) => {
                  onUpdateAppearance({ themeTransition: opt.id });
                  if (opt.id !== 'none') {
                    onPreviewTransition(opt.id, {
                      x: e.clientX,
                      y: e.clientY,
                    });
                  }
                }}
                className={`text-left p-3 rounded-[var(--radius-sm)] border transition-colors ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--bg-elevated)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="text-xs font-semibold text-[var(--text-primary)] flex items-center justify-between">
                  <span>{opt.label}</span>
                  {active && <Check className="w-3.5 h-3.5 text-[var(--accent)]" />}
                </div>
                <div className="text-[11px] text-[var(--text-muted)] mt-1">
                  {opt.desc}
                </div>
              </button>
            );
          })}
        </div>

        <TransitionCurveEditor
          appearance={appearance}
          onUpdateAppearance={onUpdateAppearance}
          onPreviewTransition={onPreviewTransition}
        />
      </section>

      {/* Privacy */}
      <section id="appearance-privacy" className="pt-5 border-t border-[var(--border-subtle)] space-y-3 scroll-mt-4">
        <div>
          <div className="text-sm font-semibold text-[var(--text-primary)]">Privacy</div>
          <div className="text-xs text-[var(--text-muted)]">
            Blur sensitive text for screen sharing and recordings. Only changes what is shown.
          </div>
        </div>
        {(
          [
            ['privacyEmails', 'Hide email addresses', 'Account emails on Gateway, Providers and Usage (labels that are not emails stay visible)'],
            ['privacyNames', 'Hide project & chat names', 'Project names and session titles in the sidebar, top bar, tabs, search and activity'],
          ] as const
        ).map(([key, label, desc]) => (
          <label
            key={key}
            className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs cursor-pointer"
          >
            <span className="min-w-0">
              <span className="block text-[var(--text-primary)] font-medium">{label}</span>
              <span className="block text-[var(--text-muted)]">{desc}</span>
            </span>
            <input
              type="checkbox"
              checked={appearance[key]}
              onChange={(e) => onUpdateAppearance({ [key]: e.target.checked })}
              className="accent-[var(--accent)]"
            />
          </label>
        ))}
      </section>

      {/* Canvas Surface Pattern */}
      <section id="appearance-surface" className="pt-5 border-t border-[var(--border-subtle)] space-y-3 scroll-mt-4">
        <div>
          <div className="text-sm font-semibold text-[var(--text-primary)]">
            Workspace Canvas Pattern
          </div>
          <div className="text-xs text-[var(--text-muted)]">
            Subtle background surface texture synced to your active palette tokens.
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {SURFACE_PATTERNS.map((pat) => {
            const active = appearance.surfacePattern === pat.id;
            return (
              <button
                key={pat.id}
                type="button"
                onClick={() => onUpdateAppearance({ surfacePattern: pat.id })}
                className={`p-2.5 rounded-[var(--radius-sm)] border text-center transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div
                  className="h-9 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] mb-2 bg-[var(--bg-canvas)] flex items-center justify-center font-mono text-[9px] text-[var(--text-muted)]"
                  style={{
                    backgroundImage:
                      pat.id === 'dots'
                        ? 'radial-gradient(circle, var(--border-strong) 1px, transparent 1px)'
                        : pat.id === 'grid'
                        ? 'linear-gradient(to right, var(--border-strong) 1px, transparent 1px), linear-gradient(to bottom, var(--border-strong) 1px, transparent 1px)'
                        : pat.id === 'ascii-grid'
                        ? 'radial-gradient(circle, var(--border-strong) 0.9px, transparent 0.9px), linear-gradient(to right, var(--border-subtle) 1px, transparent 1px), linear-gradient(to bottom, var(--border-subtle) 1px, transparent 1px)'
                        : pat.id === 'mesh'
                        ? 'radial-gradient(circle at 25% 25%, var(--accent-soft), transparent 70%)'
                        : pat.id === 'aurora'
                        ? 'radial-gradient(circle at 20% 20%, var(--accent-soft), transparent 65%), radial-gradient(circle at 82% 28%, var(--accent-secondary-soft), transparent 65%), radial-gradient(circle at 50% 95%, var(--accent-tertiary-soft), transparent 70%)'
                        : pat.id === 'scanlines'
                        ? 'repeating-linear-gradient(0deg, transparent, transparent 3px, var(--border-subtle) 3px, var(--border-subtle) 4px)'
                        : 'none',
                    backgroundSize:
                      pat.id === 'dots'
                        ? '8px 8px'
                        : pat.id === 'grid'
                        ? '12px 12px'
                        : pat.id === 'ascii-grid'
                        ? '10px 10px, 20px 20px, 20px 20px'
                        : 'auto',
                  }}
                >
                  {pat.id === 'ascii-grid' ? '+ · +' : null}
                </div>
                <div className="text-[11px] font-medium whitespace-nowrap">
                  {pat.label}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Icon Style: Colorful (Dark & Light adaptive) vs Monochrome */}
      <section className="pt-5 border-t border-[var(--border-subtle)] space-y-3">
        <div>
          <div className="text-sm font-semibold text-[var(--text-primary)]">
            Icon Color Style
          </div>
          <div className="text-xs text-[var(--text-muted)]">
            Adaptive semantic icon colors tuned for both Dark and Light modes, or classic monochrome chrome.
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(
            [
              {
                id: 'colorful' as IconStyle,
                title: 'Colorful Icons',
                desc: 'Vivid theme-adaptive jewel & luminous icons across sidebar, files, and toolbar.',
              },
              {
                id: 'monochrome' as IconStyle,
                title: 'Monochrome Icons',
                desc: 'Minimal neutral icons that blend quietly into the workspace chrome.',
              },
            ] as const
          ).map((opt) => {
            const active = (appearance.iconStyle || 'colorful') === opt.id;
            const previewColors =
              opt.id === 'colorful'
                ? ['#3b82f6', '#a855f7', '#f59e0b', '#ec4899', '#14b8a6']
                : [
                    'var(--text-muted)',
                    'var(--text-muted)',
                    'var(--text-muted)',
                    'var(--text-muted)',
                    'var(--text-muted)',
                  ];
            const previewIcons = [
              MessageSquare,
              Bot,
              FolderOpen,
              Palette,
              Terminal,
            ];
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateAppearance({ iconStyle: opt.id })}
                className={`text-left p-3.5 rounded-[var(--radius-base)] border transition-colors space-y-2 ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--bg-elevated)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    {opt.title}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {previewIcons.map((PreviewIcon, idx) => (
                      <PreviewIcon
                        key={idx}
                        className="w-3.5 h-3.5"
                        style={{ color: previewColors[idx] }}
                      />
                    ))}
                    {active && (
                      <Check className="w-3.5 h-3.5 text-[var(--accent)] ml-1" />
                    )}
                  </div>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] m-0 leading-relaxed">
                  {opt.desc}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Typography & Custom Font Type */}
      <section id="appearance-typography" className="pt-5 border-t border-[var(--border-subtle)] space-y-3 scroll-mt-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
              <Type className="w-3.5 h-3.5" style={{ color: 'var(--icon-writing)' }} />
              <span>Typography & Custom Fonts</span>
            </div>
            <div className="text-xs text-[var(--text-muted)]">
              Override UI and code fonts globally or type any custom installed font family.
            </div>
          </div>
          {(appearance.fontUIOverride !== 'theme' ||
            appearance.fontMonoOverride !== 'theme') && (
            <button
              type="button"
              onClick={() =>
                onUpdateAppearance({
                  fontUIOverride: 'theme',
                  fontMonoOverride: 'theme',
                })
              }
              className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Use Theme Defaults</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-2">
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              UI Font Type
            </label>
            <CustomSelect
              value={appearance.fontUIOverride || 'theme'}
              onChange={(val) =>
                onUpdateAppearance({
                  fontUIOverride: val as AppearancePreferences['fontUIOverride'],
                })
              }
              options={[
                {
                  value: 'theme',
                  label: `Theme Default (${activeTheme.fontUI})`,
                },
                ...UI_FONT_OPTIONS.map((f) => ({
                  value: f.value,
                  label: `${f.label} · ${f.style}`,
                })),
                { value: 'custom', label: 'Custom Font Family...' },
              ]}
            />
            {appearance.fontUIOverride === 'custom' && (
              <input
                type="text"
                value={appearance.customFontUI || ''}
                onChange={(e) =>
                  onUpdateAppearance({ customFontUI: e.target.value })
                }
                placeholder='e.g. Satoshi, "SF Pro Display", Nunito'
                className="w-full px-3 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] outline-none"
              />
            )}
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Code / Monospace Font
            </label>
            <CustomSelect
              mono
              value={appearance.fontMonoOverride || 'theme'}
              onChange={(val) =>
                onUpdateAppearance({
                  fontMonoOverride: val as AppearancePreferences['fontMonoOverride'],
                })
              }
              options={[
                {
                  value: 'theme',
                  label: `Theme Default (${activeTheme.fontMono})`,
                },
                ...MONO_FONT_OPTIONS.map((f) => ({
                  value: f.value,
                  label: `${f.label} · ${f.style}`,
                })),
                { value: 'custom', label: 'Custom Mono Family...' },
              ]}
            />
            {appearance.fontMonoOverride === 'custom' && (
              <input
                type="text"
                value={appearance.customFontMono || ''}
                onChange={(e) =>
                  onUpdateAppearance({ customFontMono: e.target.value })
                }
                placeholder='e.g. "Cascadia Code", "Victor Mono"'
                className="w-full px-3 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] outline-none"
              />
            )}
          </div>
        </div>

        {/* Live Typography Preview */}
        <div className="px-3.5 py-2.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="text-xs text-[var(--text-primary)]">
            The quick brown fox ships clean interfaces in{' '}
            <span className="font-semibold text-[var(--accent)]">
              {appearance.fontUIOverride === 'custom'
                ? appearance.customFontUI || activeTheme.fontUI
                : appearance.fontUIOverride === 'theme'
                ? activeTheme.fontUI
                : appearance.fontUIOverride}
            </span>
          </div>
          <code className="text-[11px] font-mono px-2 py-0.5 rounded bg-[var(--bg-code)] border border-[var(--border-subtle)] text-[var(--syn-function)] shrink-0">
            fn route(&quot;/v1&quot;) =&gt; 200
          </code>
        </div>
      </section>

      {/* Typography Scale, Layout & Motion Controls */}
      <section className="pt-5 border-t border-[var(--border-subtle)] grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
            Text Scale
          </span>
          <div className="flex items-center gap-1 p-1 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
            {(
              [
                { id: 'sm', label: 'Small' },
                { id: 'md', label: 'Default' },
                { id: 'lg', label: 'Large' },
              ] as Array<{ id: FontScale; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateAppearance({ fontScale: opt.id })}
                className={`flex-1 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] transition-colors ${
                  appearance.fontScale === opt.id
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
            Reading Width
          </span>
          <div className="flex items-center gap-1 p-1 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
            {(
              [
                { id: 'narrow', label: 'Focused' },
                { id: 'standard', label: 'Balanced' },
                { id: 'wide', label: 'Wide' },
              ] as Array<{ id: ChatWidth; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateAppearance({ chatWidth: opt.id })}
                className={`flex-1 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] transition-colors ${
                  appearance.chatWidth === opt.id
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
            Motion Feel
          </span>
          <div className="flex items-center gap-1 p-1 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
            {(
              [
                { id: 'fluid', label: 'Fluid' },
                { id: 'snappy', label: 'Snappy' },
                { id: 'reduced', label: 'Reduced' },
              ] as Array<{ id: MotionPreset; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateAppearance({ motionPreset: opt.id })}
                className={`flex-1 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] transition-colors ${
                  appearance.motionPreset === opt.id
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>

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
    </motion.div>
  );
};
