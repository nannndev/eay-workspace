import React from 'react';

export interface StickmanWhipStageButtonProps {
  handleTurboBoost: () => void;
  turbo: boolean;
  isRoaming: boolean;
  facing: 1 | -1;
  isInlineCompact: boolean;
  isTerminal: boolean;
  reducedMotion: boolean;
  compact: boolean;
  displayCallout: string;
  shadowRef: React.RefObject<SVGEllipseElement | null>;
  backLegRef: React.RefObject<SVGPathElement | null>;
  frontLegRef: React.RefObject<SVGPathElement | null>;
  torsoRef: React.RefObject<SVGPathElement | null>;
  offArmRef: React.RefObject<SVGPathElement | null>;
  headGroupRef: React.RefObject<SVGGElement | null>;
  bandanaTailsRef: React.RefObject<SVGPathElement | null>;
  whipArmRef: React.RefObject<SVGPathElement | null>;
  whipHandleRef: React.RefObject<SVGPathElement | null>;
  whipRopeRef: React.RefObject<SVGPathElement | null>;
  impactSparkRef: React.RefObject<SVGGElement | null>;
  crackTextRef: React.RefObject<SVGTextElement | null>;
}

/** The clickable stickman figure (ASCII in terminal mode, SVG otherwise). */
export const StickmanWhipStageButton: React.FC<StickmanWhipStageButtonProps> = ({
  handleTurboBoost,
  turbo,
  isRoaming,
  facing,
  isInlineCompact,
  isTerminal,
  reducedMotion,
  compact,
  displayCallout,
  shadowRef,
  backLegRef,
  frontLegRef,
  torsoRef,
  offArmRef,
  headGroupRef,
  bandanaTailsRef,
  whipArmRef,
  whipHandleRef,
  whipRopeRef,
  impactSparkRef,
  crackTextRef,
}) => {
  return (
    <button
      type="button"
      onClick={handleTurboBoost}
      aria-label="Boost stickman whip speed"
      title={
        turbo
          ? 'TURBO WHIPPING! Click again to keep boosting'
          : 'Click stickman for TURBO whip overdrive!'
      }
      style={!isRoaming && facing === -1 ? { transform: 'scaleX(-1)' } : undefined}
      className={`group relative shrink-0 ${
        isInlineCompact ? '-my-2' : '-mb-0.5'
      } flex items-end cursor-pointer pointer-events-auto focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)] rounded`}
    >
      {isTerminal ? (
        <div
          data-stickman-ascii="true"
          className={`font-mono text-[10.5px] leading-none text-[var(--accent)] whitespace-pre px-1 py-1 ${
            !reducedMotion ? 'stickman-ascii-lunge' : ''
          }`}
        >
          {turbo ? ' o/===*!' : ' o/~~>*'}
        </div>
      ) : (
        <svg
          width={compact || isInlineCompact ? 56 : 78}
          height={compact || isInlineCompact ? 28 : 38}
          viewBox="0 0 88 44"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className="overflow-visible text-[var(--text-primary)]"
        >
          {/* Ground shadow under stickman's feet */}
          <ellipse
            ref={shadowRef}
            cx="24.5"
            cy="41.5"
            rx="11"
            ry="2"
            fill="currentColor"
            opacity="0.14"
          />

          {/* Back planted leg */}
          <path
            ref={backLegRef}
            d="M23.4 30L18.2 35.4L14.5 40"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Front lunging leg */}
          <path
            ref={frontLegRef}
            d="M24.6 30L29.4 35.1L31.8 40"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Torso */}
          <path
            ref={torsoRef}
            d="M24 30L24.5 18.5"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />

          {/* Balance off-hand */}
          <path
            ref={offArmRef}
            d="M24.5 19.7L19.1 23.7L15.5 21.9"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Head + Determined Headband + Fluttering Tails */}
          <g ref={headGroupRef} transform="translate(24.7, 12.8)">
            <circle
              cx="0"
              cy="0"
              r="5.1"
              fill="var(--bg-canvas)"
              stroke="currentColor"
              strokeWidth="2.2"
            />
            <path
              d="M-4.7 -1.6C-2.4 -2.3 2.4 -2.3 4.7 -1.6"
              stroke="var(--accent)"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            <path
              ref={bandanaTailsRef}
              d="M-4.8 -1.6L-11 -4.2M-4.9 -0.8L-10.8 0.2"
              stroke="var(--accent)"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            {/* Focused eye facing right toward the target */}
            <circle cx="2.2" cy="0.3" r="0.95" fill="currentColor" />
            <path
              d="M0.8 -1.1L3.4 -0.5"
              stroke="currentColor"
              strokeWidth="1"
              strokeLinecap="round"
            />
          </g>

          {/* Whipping Arm (2-bone kinematics) */}
          <path
            ref={whipArmRef}
            d="M24.5 19.3L30.8 16.9L37.2 18.2"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Whip Handle Grip */}
          <path
            ref={whipHandleRef}
            d="M37.2 18.2L41 18.4"
            stroke="var(--accent)"
            strokeWidth="2.6"
            strokeLinecap="round"
          />

          {/* Single Continuous Living Whip Rope (always attached to handle tip!) */}
          <path
            ref={whipRopeRef}
            d="M41 18.4C46 25 43 32 52 34"
            stroke="var(--accent)"
            strokeWidth="2.05"
            strokeLinecap="round"
            fill="none"
          />

          {/* Impact Starburst at Whip Contact Point */}
          <g
            ref={impactSparkRef}
            style={{ opacity: 0 }}
            transform="translate(84.5, 21.5) scale(0.25)"
          >
            <path
              d="M0 -6L1.1 -2L5.1 -1.7L1.9 0.7L3.3 4.7L-0.1 2.3L-3.3 4.7L-2.1 0.7L-5.3 -1.7L-1.3 -2L0 -6Z"
              fill="#FBBF24"
              stroke="var(--accent)"
              strokeWidth="0.9"
            />
            <line x1="-7.5" y1="-7.5" x2="-4.5" y2="-4.5" stroke="var(--accent)" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="2.5" y1="-10" x2="1.5" y2="-6.5" stroke="#FBBF24" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="6.5" y1="-5.5" x2="4" y2="-3.3" stroke="var(--accent)" strokeWidth="1.4" strokeLinecap="round" />
          </g>

          {/* Tiny Comic Onomatopoeia Pop ("CRACK!" / "TURBO!") */}
          <text
            ref={crackTextRef}
            x="0"
            y="0"
            textAnchor="middle"
            fill="var(--accent)"
            fontSize="7.2"
            fontWeight="800"
            fontFamily="var(--font-mono, ui-monospace, monospace)"
            letterSpacing="0.04em"
            style={{ opacity: 0 }}
            transform="translate(77, 10.5)"
          >
            {displayCallout}
          </text>
        </svg>
      )}
    </button>
  );
};
