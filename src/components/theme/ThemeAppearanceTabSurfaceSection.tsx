import React from 'react';
import { Bot, Check, FolderOpen, MessageSquare, Palette, Terminal } from 'lucide-react';
import { AppearancePreferences, IconStyle } from '../../types/theme';
import { SURFACE_PATTERNS } from './themeStudioConstants';

interface ThemeAppearanceTabSurfaceSectionProps {
  appearance: AppearancePreferences;
  onUpdateAppearance: (
    patch: Partial<AppearancePreferences>,
    origin?: { x: number; y: number },
    triggerPattern?: boolean
  ) => void;
}

export const ThemeAppearanceTabSurfaceSection: React.FC<ThemeAppearanceTabSurfaceSectionProps> = ({
  appearance,
  onUpdateAppearance,
}) => {
  return (
    <>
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
    </>
  );
};
