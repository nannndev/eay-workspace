import React from 'react';
import { motion } from 'motion/react';
import { Check, Hash, Monitor, Play, Terminal } from 'lucide-react';
import {
  AppearancePreferences,
  InterfaceMode,
  ThemeTransitionPattern,
  WorkspaceTheme,
} from '../../types/theme';
import { TRANSITION_OPTIONS } from './themeStudioConstants';
import { TransitionCurveEditor } from './TransitionCurveEditor';
import { ToastSettingsSection } from './ToastSettingsSection';
import { ThemeAppearanceTabSurfaceSection } from './ThemeAppearanceTabSurfaceSection';
import { ThemeAppearanceTabTypographySection } from './ThemeAppearanceTabTypographySection';
import { ThemeAppearanceTabLayoutSoundSection } from './ThemeAppearanceTabLayoutSoundSection';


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

      <ThemeAppearanceTabSurfaceSection
        appearance={appearance}
        onUpdateAppearance={onUpdateAppearance}
      />

      <ThemeAppearanceTabTypographySection
        activeTheme={activeTheme}
        appearance={appearance}
        onUpdateAppearance={onUpdateAppearance}
      />

      <ThemeAppearanceTabLayoutSoundSection
        appearance={appearance}
        onUpdateAppearance={onUpdateAppearance}
      />
    </motion.div>
  );
};
