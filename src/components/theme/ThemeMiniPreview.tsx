import React from 'react';
import { SurfacePattern, WorkspaceTheme } from '../../types/theme';

interface ThemeMiniPreviewProps {
  theme: WorkspaceTheme;
  surfacePattern?: SurfacePattern;
  compact?: boolean;
  showCodeSample?: boolean;
  forceAscii?: boolean;
}

/**
 * Miniature workspace thumbnail showing sidebar, header chrome, canvas texture,
 * accent bar, and syntax tokens — or authentic box-drawing ASCII art for ASCII themes.
 */
export const ThemeMiniPreview: React.FC<ThemeMiniPreviewProps> = ({
  theme,
  surfacePattern,
  compact = false,
  showCodeSample = true,
  forceAscii = false,
}) => {
  const { palette } = theme;
  const isAsciiPreview = forceAscii || theme.category === 'ascii';
  const sec = palette.accentSecondary;
  const ter = palette.accentTertiary;
  const synKw = theme.syntax?.keyword || palette.accent;
  const synFn = theme.syntax?.function || sec || palette.textPrimary;
  const synStr = theme.syntax?.string || ter || palette.textSecondary;
  const synCom = theme.syntax?.comment || palette.textMuted;

  if (isAsciiPreview) {
    if (compact) {
      return (
        <div
          className="h-11 w-full border border-dashed overflow-hidden flex font-mono text-[8.5px] leading-tight select-none"
          style={{
            borderRadius: 0,
            backgroundColor: palette.bgCanvas,
            borderColor: palette.borderStrong,
            color: palette.textSecondary,
          }}
        >
          <div
            className="w-[34%] h-full border-r border-dashed p-1 flex flex-col justify-between"
            style={{ backgroundColor: palette.bgSurface, borderColor: palette.borderStrong }}
          >
            <div
              className="px-0.5 font-bold truncate"
              style={{ backgroundColor: palette.accent, color: palette.accentFg }}
            >
              &gt; WRK
            </div>
            <div className="px-0.5 truncate" style={{ color: palette.textMuted }}>
              TSK
            </div>
          </div>
          <div className="flex-1 p-1 flex flex-col justify-between min-w-0">
            <div className="truncate font-bold" style={{ color: palette.textPrimary }}>
              +-- ASCII --+
            </div>
            <div
              className="border-t border-dotted pt-0.5 truncate"
              style={{ borderColor: palette.borderSubtle, color: palette.textMuted }}
            >
              | [OK] 200ms
            </div>
          </div>
        </div>
      );
    }

    return (
      <div
        className="w-full border border-dashed overflow-hidden flex font-mono text-[9px] leading-[1.3] select-none"
        style={{
          height: showCodeSample ? 92 : 76,
          borderRadius: 0,
          backgroundColor: palette.bgCanvas,
          borderColor: palette.borderStrong,
          color: palette.textSecondary,
        }}
      >
        {/* Dashed Sidebar */}
        <div
          className="w-[32%] h-full border-r border-dashed p-1.5 flex flex-col justify-between shrink-0"
          style={{ backgroundColor: palette.bgSurface, borderColor: palette.borderStrong }}
        >
          <div className="space-y-1">
            <div
              className="px-1 py-0.5 font-bold truncate"
              style={{ backgroundColor: palette.accent, color: palette.accentFg }}
            >
              &gt; WRK
            </div>
            <div className="px-1 truncate" style={{ color: palette.textSecondary }}>
              TSK
            </div>
            <div className="px-1 truncate" style={{ color: palette.textMuted }}>
              AGT
            </div>
          </div>
          <div className="flex items-center gap-1 px-0.5">
            <span
              className="w-2 h-2 border"
              style={{ borderColor: palette.accent, backgroundColor: palette.accent }}
            />
            <span className="w-2 h-2 border" style={{ borderColor: palette.borderStrong }} />
            <span className="w-2 h-2 border" style={{ borderColor: palette.borderStrong }} />
          </div>
        </div>

        {/* Dashed Main Area */}
        <div className="flex-1 min-w-0 p-1.5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-1">
            <span className="font-bold truncate" style={{ color: palette.textPrimary }}>
              +-- WORKSPACE --+
            </span>
            <span
              className="px-1 font-bold shrink-0"
              style={{ backgroundColor: palette.accent, color: palette.accentFg }}
            >
              [ RUN ]
            </span>
          </div>
          <div
            className="border border-dashed px-1.5 py-1 space-y-0.5"
            style={{ backgroundColor: palette.bgCode, borderColor: palette.borderSubtle }}
          >
            <div className="truncate">
              <span style={{ color: synKw }}>fn </span>
              <span style={{ color: synFn }}>route</span>
              <span style={{ color: palette.textMuted }}>(</span>
              <span style={{ color: synStr }}>&quot;/v1&quot;</span>
              <span style={{ color: palette.textMuted }}>)</span>
            </div>
            <div
              className="border-t border-dotted pt-0.5 truncate"
              style={{ borderColor: palette.borderSubtle, color: synCom }}
            >
              | status: [OK] 200
            </div>
          </div>
        </div>
      </div>
    );
  }

  const cornerRadius =
    theme.radius === 'sharp' ? '2px' : theme.radius === 'soft' ? '9px' : '6px';

  const canvasBgImage = (() => {
    if (theme.category === 'terminal' || surfacePattern === 'scanlines') {
      return `repeating-linear-gradient(0deg, transparent, transparent 2px, ${palette.accent}14 2px, ${palette.accent}14 3px)`;
    }
    if (theme.glass) {
      return `linear-gradient(155deg, ${
        theme.isDark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.62)'
      } 0%, transparent 48%), radial-gradient(ellipse 75% 70% at 15% 5%, ${
        palette.accent
      }42, transparent 70%), radial-gradient(ellipse 65% 65% at 92% 95%, ${
        sec || palette.accent
      }3b, transparent 70%)`;
    }
    if (surfacePattern === 'dots') {
      return `radial-gradient(circle, ${palette.borderStrong} 1px, transparent 1px)`;
    }
    if (surfacePattern === 'grid' || surfacePattern === 'ascii-grid') {
      return `linear-gradient(to right, ${palette.borderSubtle} 1px, transparent 1px), linear-gradient(to bottom, ${palette.borderSubtle} 1px, transparent 1px)`;
    }
    if (sec) {
      return `radial-gradient(ellipse 75% 70% at 14% 0%, ${palette.accent}30, transparent 70%), radial-gradient(ellipse 65% 65% at 92% 100%, ${sec}30, transparent 70%)${
        ter ? `, radial-gradient(ellipse 55% 55% at 85% 10%, ${ter}24, transparent 70%)` : ''
      }`;
    }
    return `radial-gradient(circle, ${palette.borderSubtle} 1px, transparent 1px)`;
  })();

  const canvasBgSize =
    theme.category === 'terminal' || theme.glass || sec || surfacePattern === 'scanlines'
      ? 'auto'
      : surfacePattern === 'grid' || surfacePattern === 'ascii-grid'
      ? '12px 12px'
      : '10px 10px';

  if (compact) {
    return (
      <div
        className="h-11 w-full border overflow-hidden flex"
        style={{
          borderRadius: cornerRadius,
          backgroundColor: palette.bgCanvas,
          borderColor: theme.glass ? `${palette.accent}66` : palette.borderStrong,
          boxShadow: theme.glass
            ? `inset 0 1px 0 ${theme.isDark ? 'rgba(255,255,255,0.24)' : 'rgba(255,255,255,0.9)'}`
            : undefined,
        }}
      >
        {/* Mini Sidebar */}
        <div
          className="w-[26%] h-full border-r p-1.5 flex flex-col justify-between"
          style={{
            backgroundColor: palette.bgSurface,
            borderColor: palette.borderSubtle,
          }}
        >
          <div className="space-y-1">
            <div
              className="h-1 w-full rounded-full"
              style={{ backgroundColor: palette.accent, opacity: 0.9 }}
            />
            <div
              className="h-1 w-3/4 rounded-full"
              style={{ backgroundColor: palette.textMuted, opacity: 0.45 }}
            />
          </div>
          <div className="flex items-center gap-0.5">
            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: palette.accent }} />
            {sec && <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: sec }} />}
          </div>
        </div>

        {/* Mini Canvas */}
        <div
          className="flex-1 h-full p-1.5 flex flex-col justify-between"
          style={{
            backgroundImage: canvasBgImage,
            backgroundSize: canvasBgSize,
          }}
        >
          <div className="flex items-center justify-between gap-1">
            <div
              className="h-1.5 w-10 rounded-sm"
              style={{
                background: sec
                  ? `linear-gradient(90deg, ${palette.accent}, ${sec})`
                  : palette.textPrimary,
                opacity: sec ? 0.95 : 0.72,
              }}
            />
            <div
              className="h-1.5 w-3.5 rounded-sm"
              style={{ backgroundColor: palette.bgElevated, border: `1px solid ${palette.borderStrong}` }}
            />
          </div>
          <div
            className="h-3.5 rounded-[2px] border px-1 flex items-center gap-1"
            style={{
              backgroundColor: palette.bgCode,
              borderColor: palette.borderSubtle,
            }}
          >
            <span className="h-1 w-3 rounded-full" style={{ backgroundColor: synKw }} />
            <span className="h-1 w-5 rounded-full" style={{ backgroundColor: synFn }} />
            <span className="h-1 w-4 rounded-full" style={{ backgroundColor: synStr }} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="w-full border overflow-hidden flex select-none"
      style={{
        height: showCodeSample ? 92 : 76,
        borderRadius: cornerRadius,
        backgroundColor: palette.bgCanvas,
        borderColor: theme.glass ? `${palette.accent}66` : palette.borderStrong,
        boxShadow: theme.glass
          ? `inset 0 1px 0 ${theme.isDark ? 'rgba(255,255,255,0.26)' : 'rgba(255,255,255,0.92)'}`
          : undefined,
      }}
    >
      {/* Mini Sidebar */}
      <div
        className="w-[27%] h-full border-r p-2 flex flex-col justify-between shrink-0"
        style={{
          backgroundColor: palette.bgSurface,
          borderColor: palette.borderSubtle,
        }}
      >
        <div className="space-y-1.5">
          <div className="flex items-center gap-1">
            <span
              className="w-2 h-2 rounded-sm shrink-0"
              style={{
                background: sec
                  ? `linear-gradient(135deg, ${palette.accent}, ${sec})`
                  : palette.accent,
              }}
            />
            <span
              className="h-1.5 flex-1 rounded-full"
              style={{ backgroundColor: palette.textPrimary, opacity: 0.75 }}
            />
          </div>
          <div
            className="h-2.5 w-full rounded-[3px] px-1 flex items-center"
            style={{
              backgroundColor: palette.bgElevated,
              border: `1px solid ${palette.borderStrong}`,
            }}
          >
            <span className="h-1 w-2/3 rounded-full" style={{ backgroundColor: palette.accent }} />
          </div>
          <div className="space-y-1 px-0.5">
            <div
              className="h-1 w-4/5 rounded-full"
              style={{ backgroundColor: palette.textMuted, opacity: 0.45 }}
            />
            <div
              className="h-1 w-3/5 rounded-full"
              style={{ backgroundColor: palette.textMuted, opacity: 0.35 }}
            />
          </div>
        </div>

        <div className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: palette.accent }} />
          {sec && <span className="w-2 h-2 rounded-full" style={{ backgroundColor: sec }} />}
          {ter && <span className="w-2 h-2 rounded-full" style={{ backgroundColor: ter }} />}
        </div>
      </div>

      {/* Mini Main Canvas */}
      <div
        className="flex-1 min-w-0 h-full flex flex-col"
        style={{
          backgroundImage: canvasBgImage,
          backgroundSize: canvasBgSize,
        }}
      >
        {/* Mini Topbar */}
        <div
          className="h-5 px-2 border-b flex items-center justify-between gap-1 shrink-0"
          style={{
            backgroundColor: theme.glass ? `${palette.bgSurface}cc` : palette.bgSurface,
            borderColor: palette.borderSubtle,
          }}
        >
          <div
            className="h-1.5 w-12 rounded-sm"
            style={{
              background: sec
                ? `linear-gradient(90deg, ${palette.accent}, ${sec}${ter ? `, ${ter}` : ''})`
                : palette.textPrimary,
              opacity: sec ? 0.95 : 0.75,
            }}
          />
          <div
            className="h-2.5 px-1.5 rounded-[2px] flex items-center text-[7px] font-semibold"
            style={{
              backgroundColor: palette.accent,
              color: palette.accentFg,
            }}
          >
            Run
          </div>
        </div>

        {/* Mini Workspace Content */}
        <div className="flex-1 min-h-0 p-2 flex flex-col justify-between gap-1.5">
          <div className="flex items-center gap-1.5">
            <span
              className="h-1.5 w-2/3 rounded-full"
              style={{ backgroundColor: palette.textPrimary, opacity: 0.7 }}
            />
            <span
              className="h-1.5 w-1/4 rounded-full"
              style={{ backgroundColor: palette.textMuted, opacity: 0.4 }}
            />
          </div>

          {showCodeSample && (
            <div
              className="rounded-[3px] border px-2 py-1 font-mono text-[9px] leading-[1.32] truncate"
              style={{
                backgroundColor: palette.bgCode,
                borderColor: palette.borderSubtle,
              }}
            >
              <div className="truncate">
                <span style={{ color: synKw }}>fn </span>
                <span style={{ color: synFn }}>route</span>
                <span style={{ color: palette.textMuted }}>(</span>
                <span style={{ color: synStr }}>&quot;/v1&quot;</span>
                <span style={{ color: palette.textMuted }}>)</span>
              </div>
              <div className="truncate" style={{ color: synCom }}>
                ├── engine → 200
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
