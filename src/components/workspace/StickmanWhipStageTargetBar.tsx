import React from 'react';
import { X } from 'lucide-react';

export interface StickmanWhipStageTargetBarProps {
  targetCardRef: React.RefObject<HTMLDivElement | null>;
  hitRingRef: React.RefObject<HTMLSpanElement | null>;
  hitFlashRef: React.RefObject<HTMLSpanElement | null>;
  surgeWaveRef: React.RefObject<HTMLSpanElement | null>;
  faceCalmRef: React.RefObject<HTMLSpanElement | null>;
  faceWinceRef: React.RefObject<HTMLSpanElement | null>;
  sweatRef: React.RefObject<SVGSVGElement | null>;
  progressBarRef: React.RefObject<HTMLDivElement | null>;
  shortModel: string;
  compact: boolean;
  displayPhaseLabel: string;
  reducedMotion: boolean;
  onDisable?: () => void;
}

/** The whipped target: live AI Engine bar that recoils on each crack (settings preview). */
export const StickmanWhipStageTargetBar: React.FC<StickmanWhipStageTargetBarProps> = ({
  targetCardRef,
  hitRingRef,
  hitFlashRef,
  surgeWaveRef,
  faceCalmRef,
  faceWinceRef,
  sweatRef,
  progressBarRef,
  shortModel,
  compact,
  displayPhaseLabel,
  reducedMotion,
  onDisable,
}) => {
  return (
    <div
      ref={targetCardRef}
      data-stickman-target="true"
      data-whip-target="engine-bar"
      className="stickman-whip-target relative flex-1 min-w-0 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 shadow-xs overflow-hidden"
    >
    {/* GPU-composited accent border rim highlight on exact whip impact */}
    <span
      ref={hitRingRef}
      aria-hidden="true"
      style={{ opacity: 0 }}
      className="pointer-events-none absolute inset-0 rounded-[var(--radius-sm)] ring-1 ring-inset ring-[var(--accent)]"
    />

    {/* Left-edge hot impact flash rim right where the whip tip lands */}
    <span
      ref={hitFlashRef}
      aria-hidden="true"
      style={{ opacity: 0 }}
      className="pointer-events-none absolute left-0 top-0 bottom-0 w-1.5 rounded-l-[var(--radius-sm)] bg-gradient-to-r from-[var(--accent)] via-amber-400/80 to-transparent"
    />

    {/* Turbo speed-surge wave shooting across the bar upon each whip crack */}
    <span
      ref={surgeWaveRef}
      aria-hidden="true"
      style={{ opacity: 0 }}
      className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-[var(--accent)]/20 to-transparent"
    />

    {/* Mini sweating AI worker badge + live status */}
    <div className="relative z-10 flex items-center gap-2 min-w-0">
      {/* Tiny worker face that winces (><) on exact impact */}
      <span
        aria-hidden="true"
        className="relative shrink-0 inline-flex items-center justify-center w-5 h-5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] font-mono text-[9.5px] font-bold text-[var(--text-primary)]"
      >
        <span ref={faceCalmRef}>••</span>
        <span
          ref={faceWinceRef}
          style={{ opacity: 0 }}
          className="absolute inset-0 inline-flex items-center justify-center text-[var(--accent)]"
        >
          &gt;&lt;
        </span>
      </span>

      <div className="min-w-0 flex items-center gap-1.5 text-[11px]">
        <span className="font-mono font-semibold text-[var(--text-primary)] truncate">
          {shortModel}
        </span>
        {!compact && (
          <>
            <span className="text-[var(--text-muted)]" aria-hidden="true">
              ·
            </span>
            <span className="text-[var(--text-secondary)] truncate">
              {displayPhaseLabel}
            </span>
          </>
        )}
      </div>
    </div>

    {/* Right side: live turbo progress bar + flying sweat drop + quick off button */}
    <div className="relative z-10 flex items-center gap-2 shrink-0">
      {!compact && (
        <div className="relative w-20 h-1.5 rounded-full bg-[var(--border-subtle)]/70 overflow-hidden">
          <div
            ref={progressBarRef}
            className="h-full w-1/2 rounded-full bg-[var(--accent)] will-change-transform"
          />
        </div>
      )}

      {/* Flying sweat droplet popping off on whip hit */}
      {!reducedMotion && (
        <svg
          ref={sweatRef}
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          aria-hidden="true"
          style={{ opacity: 0 }}
          className="shrink-0 will-change-transform"
        >
          <path
            d="M6 1.5C6 1.5 9.2 5.4 9.2 7.5C9.2 9.3 7.8 10.6 6 10.6C4.2 10.6 2.8 9.3 2.8 7.5C2.8 5.4 6 1.5 6 1.5Z"
            fill="#38BDF8"
            fillOpacity="0.85"
          />
        </svg>
      )}

      {onDisable && (
        <button
          type="button"
          onClick={onDisable}
          aria-label="Turn off stickman whip animation"
          title="Hide stickman whip (toggle back on anytime in the top utility bar)"
          className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
        >
          <X className="w-3 h-3" />
        </button>
      )}
    </div>
    </div>
  );
};
