import React, { useCallback, useEffect, useRef, useState } from 'react';

export type EayLogoState =
  | 'idle'
  | 'thinking'
  | 'working'
  | 'waiting'
  | 'loading'
  | 'success'
  | 'error'
  | 'offline';

export interface EayLogoProps {
  size?: number;
  terminal?: boolean;
  /** Optional outer badge frame (defaults to false for clean background-free mark). */
  framed?: boolean;
  /** Override color for the entire mark (both E-A-Y letters and hexagonal ribs). */
  color?: string;
  /** Custom color for the vertical E-A-Y monogram letters. */
  lettersColor?: string;
  /** Custom color for the concentric hexagonal routing ribs. */
  ribsColor?: string;
  /** Tint the hexagonal ribs with the active theme accent color. */
  accentRibs?: boolean;
  /** Live semantic animation state for the brand mark. */
  state?: EayLogoState;
  /** Periodic subtle concentric conduit shimmer while idle (ideal for hero/empty-state marks). */
  ambient?: boolean;
  /** Play Threads-style weave animation on mount and hover/click (default: true). */
  animated?: boolean;
  /** Allow hover/click on the mark itself to replay the weave animation (default: true). */
  interactive?: boolean;
  /** Incrementing external trigger counter to replay the weave (e.g. from parent button hover/click). */
  replayTrigger?: number;
  /** Shorthand alias for continuous thinking loop. */
  loop?: boolean;
  className?: string;
}

const EAY_LETTER_E =
  'M49.38 6.04L50.43 6.01L52.23 6.40L53.47 7.03L60.05 11.09L60.49 11.53L60.93 12.41L61.08 13.13L60.95 13.88L60.56 14.69L59.72 15.40L59.09 15.64L58.03 15.64L56.62 14.96L51.10 11.60L50.53 11.40L49.67 11.38L48.36 11.93L44.01 14.60L43.86 15.11L43.86 16.75L43.99 16.95L54.37 16.99L55.16 17.30L55.73 17.72L56.24 18.63L56.36 19.60L56.21 20.33L55.84 20.95L55.34 21.43L54.48 21.78L43.99 21.83L43.86 22.13L43.88 25.94L44.03 26.03L46.86 24.59L48.92 24.12L50.98 24.11L53.06 24.56L55.70 25.86L60.18 28.63L60.68 29.23L61.06 30.38L60.78 31.70L60.07 32.53L59.66 32.77L58.99 32.99L58.14 32.97L57.35 32.66L52.63 29.81L50.55 29.26L48.70 29.39L47.30 29.86L42.65 32.66L41.86 32.97L40.91 32.97L40.13 32.66L39.44 32.03L39.10 31.38L38.92 30.58L38.92 13.68L39.18 12.41L39.93 11.18L41.48 10.10L46.89 6.84L47.85 6.37Z';
const EAY_LETTER_A =
  'M49.49 34.68L50.69 34.71L51.40 35.11L52.04 35.89L63.64 57.53L64.14 58.80L64.14 59.64L63.78 60.49L63.13 61.15L62.47 61.48L61.74 61.59L61.02 61.48L60.29 61.10L59.48 60.16L56.94 55.57L56.03 54.83L54.50 54.28L45.61 54.28L44.88 54.43L43.72 55.02L42.85 55.90L40.41 60.38L39.64 61.15L38.90 61.50L37.73 61.50L36.81 61.10L36.11 60.27L35.86 59.53L35.86 58.91L36.03 58.30L37.05 56.26L47.70 36.40L48.60 35.11Z M50.00 42.59L46.56 49.09L46.56 49.28L46.93 49.34L53.18 49.34L53.48 49.21L50.55 43.42Z';
const EAY_LETTER_Y =
  'M36.00 63.98L36.81 63.95L37.71 64.27L45.79 69.24L48.11 71.21L50.02 73.63L51.35 71.86L53.60 69.73L54.87 68.80L62.29 64.27L63.19 63.95L63.92 63.95L64.73 64.24L65.58 65.03L65.89 65.71L66.01 66.67L65.84 67.37L65.28 68.24L56.34 73.90L54.92 75.32L53.62 77.32L52.89 79.34L52.64 80.84L52.63 91.48L52.23 92.72L51.21 93.67L49.90 93.99L48.72 93.63L48.11 93.15L47.70 92.57L47.37 91.37L47.36 80.73L47.02 78.99L46.56 77.69L46.01 76.59L45.19 75.43L43.55 73.79L35.89 69.05L34.62 68.13L34.24 67.51L34.00 66.66L34.13 65.62L34.89 64.51Z';
const EAY_HEX_RIBS =
  'M36.52 13.10L36.61 18.62L36.47 19.14L19.47 29.57L18.38 30.67L17.79 31.61L17.20 33.55L17.21 41.75L17.74 43.42L18.71 44.87L20.63 46.34L35.02 55.09L33.87 57.57L33.23 58.25L32.22 58.66L31.15 58.65L30.62 58.41L15.48 49.30L14.59 48.65L13.28 47.22L12.62 46.01L12.04 43.74L12.04 31.46L12.58 29.26L13.17 28.10L14.43 26.61L16.79 25.02Z M63.45 13.21L64.44 13.61L85.02 26.17L86.07 27.10L86.87 28.17L87.48 29.41L87.95 31.26L87.96 43.85L87.48 45.79L86.72 47.22L85.41 48.65L84.52 49.30L69.82 58.19L69.27 58.52L68.65 58.67L67.68 58.65L66.83 58.30L66.24 57.68L64.99 55.10L79.91 46.01L81.40 44.76L82.40 43.12L82.80 41.65L82.92 40.56L82.92 34.86L82.79 33.45L82.11 31.39L81.57 30.61L80.09 29.24L63.53 19.14L63.39 18.73Z M36.43 21.86L36.61 22.13L36.52 27.74L26.56 33.80L25.62 34.73L25.09 35.52L24.70 36.44L24.44 37.72L24.43 45.71L24.28 45.86L23.59 45.46L21.11 43.88L20.20 42.83L19.62 41.53L19.50 40.89L19.50 34.21L20.05 32.55L20.95 31.38L22.17 30.51Z M63.44 21.89L77.83 30.51L79.05 31.38L79.84 32.44L80.35 33.58L80.61 34.86L80.61 40.23L80.38 41.64L79.58 43.16L78.72 44.05L76.22 45.61L75.66 45.87L75.57 45.71L75.56 37.61L75.33 36.52L74.80 35.30L73.44 33.80L63.48 27.74Z M63.43 30.45L71.42 35.27L72.41 36.26L73.00 37.42L73.26 38.70L73.24 47.24L72.67 47.76L69.12 49.91L68.50 50.27L68.33 50.10L68.32 41.78L68.09 40.69L67.56 39.47L66.31 38.08L60.94 34.73L62.10 33.79L62.80 32.84L63.24 31.63Z M36.43 30.52L36.67 30.63L36.87 31.96L37.42 33.17L38.07 33.95L39.09 34.75L34.02 37.86L32.86 38.89L32.44 39.47L31.94 40.60L31.68 41.89L31.66 50.19L31.46 50.22L30.71 49.76L27.22 47.65L26.76 47.24L26.74 38.70L26.89 37.86L27.44 36.55L28.47 35.38Z M49.60 31.72L50.97 31.80L52.30 32.23L63.78 39.18L64.95 40.10L65.73 41.41L66.01 42.65L66.02 51.43L65.82 51.89L64.04 52.96L63.72 52.95L61.12 48.09L60.95 44.86L60.49 43.68L59.46 42.52L57.50 41.18L53.26 33.57L52.70 33.03L51.79 32.52L50.11 32.11L48.29 32.49L46.91 33.41L46.27 34.31L42.56 41.13L40.43 42.63L39.62 43.57L39.05 45.08L38.98 47.87L36.28 52.95L36.04 52.98L34.07 51.77L33.99 42.87L34.32 41.34L34.84 40.43L35.71 39.55L36.44 39.07L47.08 32.59L48.26 32.02Z M12.08 49.43L13.66 50.79L16.93 52.78L17.17 53.09L17.20 66.23L17.60 67.70L18.71 69.55L19.36 70.21L20.53 71.03L43.55 84.98L44.58 86.14L45.04 87.33L45.17 88.08L45.17 91.69L45.11 91.95L44.93 91.94L15.48 74.10L14.48 73.34L13.55 72.30L12.62 70.70L12.04 68.43Z M87.88 49.42L87.96 68.54L87.45 70.55L86.83 71.79L86.12 72.74L84.92 73.83L83.64 74.65L55.13 91.89L54.99 91.94L54.94 91.69L54.96 87.33L55.31 86.36L56.34 85.09L79.47 71.03L80.91 69.94L81.73 69.01L82.29 68.03L82.66 66.97L82.91 65.25L82.94 52.99L86.01 51.01Z M19.54 54.48L24.39 57.40L24.44 62.40L24.56 63.26L24.92 64.22L25.78 65.44L26.45 65.98L41.07 74.84L42.12 75.54L43.28 76.69L44.07 77.87L44.80 79.56L45.17 81.61L45.15 83.11L45.06 83.20L44.77 83.10L23.05 69.93L21.34 68.79L20.62 68.08L20.01 67.15L19.50 65.58Z M80.43 54.44L80.61 54.72L80.61 64.81L80.13 66.86L79.49 67.97L78.55 68.90L77.50 69.60L55.16 83.13L54.99 83.16L54.94 82.92L54.94 80.83L55.07 80.08L55.60 78.53L56.72 76.69L57.71 75.70L58.60 75.06L74.00 65.66L74.91 64.59L75.30 63.78L75.55 62.71L75.61 57.40Z M43.48 59.50L43.70 59.49L44.40 59.88L48.54 62.32L49.47 62.60L50.22 62.62L51.06 62.47L52.12 62.00L56.45 59.47L58.10 62.20L59.34 63.25L59.34 63.41L58.96 63.67L51.87 67.99L50.97 68.31L50.09 68.41L49.03 68.31L47.85 67.84L40.66 63.41L40.70 63.20L41.90 62.20Z';

const EAY_RIB_SEGMENTS = EAY_HEX_RIBS.split(/(?<=Z)\s+(?=M)/);

/**
 * Clean outer perimeter hexagonal thread orbit that sits OUTSIDE the EAY ribs
 * (never overlaps or clogs the mark's crisp negative-space gaps).
 */
const OUTER_HALO_HEX =
  'M46 2.8 Q50 0.4 54 2.8 L90.2 23.8 Q94.2 26.2 94.2 30.8 L94.2 69.2 Q94.2 73.8 90.2 76.2 L54 97.2 Q50 99.6 46 97.2 L9.8 76.2 Q5.8 73.8 5.8 69.2 L5.8 30.8 Q5.8 26.2 9.8 23.8 Z';

/** Clockwise + concentric stagger delays (ms) for pure fill-opacity conduit ripples. */
const RIB_CLOCKWISE_ORDER = [0, 1, 8, 7, 2, 3, 10, 9, 5, 4, 6, 11];
const RIB_DELAY_INDEX: number[] = Array(12).fill(0);
RIB_CLOCKWISE_ORDER.forEach((segIdx, orderIdx) => {
  RIB_DELAY_INDEX[segIdx] = orderIdx;
});

const LETTER_STAGGER_MS = [0, 140, 280];
const WEAVE_LOCK_MS = 1050;

type LocalBurst = 'none' | 'intro' | 'weave';

/**
 * Official EAY Hexagonal Monogram (100% faithful negative-space vector silhouette,
 * zero stroke bloat on fills) with multi-state conduit ripples & Threads-style
 * outer perimeter thread orbit.
 */
export const EayLogo: React.FC<EayLogoProps> = ({
  size = 24,
  terminal = false,
  framed = false,
  color,
  lettersColor,
  ribsColor,
  accentRibs = false,
  state,
  ambient = false,
  animated = true,
  interactive = true,
  replayTrigger,
  loop = false,
  className = '',
}) => {
  const resolvedState: EayLogoState = state ?? (loop ? 'thinking' : 'idle');
  const [burst, setBurst] = useState<LocalBurst>(
    animated && resolvedState === 'idle' ? 'intro' : 'none'
  );
  const [cycle, setCycle] = useState(0);
  const lockUntilRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const prevTriggerRef = useRef<number | undefined>(replayTrigger);

  const scheduleSettle = useCallback((durationMs: number) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setBurst('none');
    }, durationMs);
  }, []);

  const triggerWeave = useCallback(
    (force = false) => {
      if (!animated || resolvedState !== 'idle') return;
      const now = Date.now();
      if (!force && now < lockUntilRef.current) return;
      lockUntilRef.current = now + WEAVE_LOCK_MS;
      setCycle((c) => c + 1);
      setBurst('weave');
      scheduleSettle(WEAVE_LOCK_MS);
    },
    [animated, resolvedState, scheduleSettle]
  );

  useEffect(() => {
    if (!animated || resolvedState !== 'idle') {
      setBurst('none');
      return;
    }
    lockUntilRef.current = Date.now() + 850;
    scheduleSettle(950);
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, [animated, resolvedState, scheduleSettle]);

  useEffect(() => {
    if (replayTrigger === undefined) return;
    if (prevTriggerRef.current !== undefined && replayTrigger !== prevTriggerRef.current) {
      triggerWeave(false);
    }
    prevTriggerRef.current = replayTrigger;
  }, [replayTrigger, triggerWeave]);

  const isContinuousActive =
    resolvedState === 'thinking' ||
    resolvedState === 'working' ||
    resolvedState === 'loading';
  const isWeaving = resolvedState === 'idle' && burst === 'weave';
  const isIntro = resolvedState === 'idle' && burst === 'intro';

  const stateAccent =
    resolvedState === 'waiting'
      ? '#f59e0b'
      : resolvedState === 'success'
      ? '#22c55e'
      : resolvedState === 'error'
      ? 'var(--status-err, #ef4444)'
      : 'var(--accent)';

  const resolvedLetters =
    color ||
    lettersColor ||
    (resolvedState === 'error'
      ? 'var(--status-err, #ef4444)'
      : terminal
      ? 'var(--accent)'
      : 'var(--text-primary)');

  const resolvedRibs =
    color ||
    ribsColor ||
    (resolvedState === 'waiting' ||
    resolvedState === 'success' ||
    resolvedState === 'error'
      ? stateAccent
      : accentRibs || terminal
      ? 'var(--accent)'
      : 'var(--text-primary)');

  const cornerRadius = terminal ? 6 : 18;
  const haloStroke = size <= 24 ? 3.8 : 2.8;

  const svgMotionClass = isWeaving
    ? 'eay-logo-spring'
    : resolvedState === 'success'
    ? 'eay-logo-pop'
    : resolvedState === 'error'
    ? 'eay-logo-shake'
    : '';

  const letters = [
    { id: 'eay-letter-e', d: EAY_LETTER_E, delay: LETTER_STAGGER_MS[0] },
    { id: 'eay-letter-a', d: EAY_LETTER_A, delay: LETTER_STAGGER_MS[1] },
    { id: 'eay-letter-y', d: EAY_LETTER_Y, delay: LETTER_STAGGER_MS[2] },
  ];

  const dataPhase =
    resolvedState !== 'idle' ? resolvedState : burst !== 'none' ? burst : 'idle';

  return (
    <svg
      width={size}
      height={size}
      viewBox="-4 -4 108 108"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      data-eay-state={resolvedState}
      data-eay-phase={dataPhase}
      onMouseEnter={interactive ? () => triggerWeave(false) : undefined}
      onClick={interactive ? () => triggerWeave(true) : undefined}
      className={`shrink-0 overflow-visible ${svgMotionClass} ${className}`}
    >
      {framed && (
        <rect
          x="1"
          y="1"
          width="98"
          height="98"
          rx={cornerRadius}
          fill="var(--bg-elevated)"
          stroke="var(--border-strong)"
          strokeWidth="2.5"
        />
      )}

      {/* Concentric Hexagonal Conduit Ribs — pure fill ONLY (never stroked, preserves crisp gaps) */}
      <g
        key={`ribs-${cycle}`}
        id="eay-hex-ribs"
        fill={resolvedRibs}
        fillRule="evenodd"
        opacity={
          resolvedState === 'offline'
            ? 0.42
            : accentRibs
            ? 0.88
            : 0.94
        }
      >
        {EAY_RIB_SEGMENTS.map((d, idx) => {
          const order = RIB_DELAY_INDEX[idx] ?? idx;
          let ribClass: string | undefined;
          let delayMs: number | undefined;

          if (isIntro) {
            ribClass = 'eay-rib-intro';
            delayMs = order * 34;
          } else if (isWeaving) {
            ribClass = 'eay-rib-weave';
            delayMs = order * 38;
          } else if (resolvedState === 'thinking' || resolvedState === 'loading') {
            ribClass = 'eay-rib-wave';
            delayMs = order * 85;
          } else if (resolvedState === 'working') {
            ribClass = 'eay-rib-wave--fast';
            delayMs = order * 55;
          } else if (resolvedState === 'idle' && ambient) {
            ribClass = 'eay-rib-ambient';
            delayMs = order * 55;
          }

          return (
            <path
              key={idx}
              d={d}
              stroke="none"
              className={ribClass}
              style={delayMs !== undefined ? { animationDelay: `${delayMs}ms` } : undefined}
            />
          );
        })}
      </g>

      {/* Vertical E-A-Y Monogram Spine — pure fill ONLY (stays razor-sharp at every size) */}
      <g
        key={`letters-${cycle}`}
        id="eay-letters"
        fill={resolvedLetters}
        fillRule="evenodd"
        opacity={resolvedState === 'offline' ? 0.55 : 1}
      >
        {letters.map((letter) => {
          let letterClass: string | undefined;
          let delayMs: number | undefined;

          if (isIntro) {
            letterClass = 'eay-rib-intro';
            delayMs = 120 + letter.delay * 0.6;
          } else if (isWeaving) {
            letterClass = 'eay-rib-weave';
            delayMs = 110 + letter.delay * 0.7;
          } else if (isContinuousActive) {
            letterClass = 'eay-letter-pulse';
            delayMs = letter.delay;
          }

          return (
            <path
              key={letter.id}
              id={letter.id}
              d={letter.d}
              stroke="none"
              className={letterClass}
              style={delayMs !== undefined ? { animationDelay: `${delayMs}ms` } : undefined}
            />
          );
        })}
      </g>

      {/* Clean Outer Perimeter Thread Halo (sits OUTSIDE the mark, never clogs the icon) */}
      {isWeaving && (
        <path
          key={`weave-halo-${cycle}`}
          d={OUTER_HALO_HEX}
          pathLength={1}
          stroke={stateAccent}
          strokeWidth={haloStroke}
          className="eay-weave-ribbon"
        />
      )}

      {resolvedState === 'thinking' && (
        <path
          d={OUTER_HALO_HEX}
          pathLength={1}
          stroke={stateAccent}
          strokeWidth={haloStroke}
          className="eay-orbit-outer"
        />
      )}

      {resolvedState === 'working' && (
        <path
          d={OUTER_HALO_HEX}
          pathLength={1}
          stroke={stateAccent}
          strokeWidth={haloStroke}
          className="eay-orbit-outer--fast"
        />
      )}

      {resolvedState === 'loading' && (
        <path
          d={OUTER_HALO_HEX}
          pathLength={1}
          stroke={stateAccent}
          strokeWidth={haloStroke}
          className="eay-loading-ribbon"
        />
      )}

      {resolvedState === 'waiting' && (
        <path
          d={OUTER_HALO_HEX}
          pathLength={1}
          stroke="#f59e0b"
          strokeWidth={haloStroke}
          className="eay-waiting-ring"
        />
      )}

      {resolvedState === 'success' && (
        <path
          d={OUTER_HALO_HEX}
          pathLength={1}
          stroke="#22c55e"
          strokeWidth={haloStroke}
          className="eay-success-ring"
        />
      )}

      {resolvedState === 'error' && (
        <path
          d={OUTER_HALO_HEX}
          pathLength={1}
          stroke="var(--status-err, #ef4444)"
          strokeWidth={haloStroke}
          fill="none"
          opacity={0.78}
        />
      )}

      {resolvedState === 'offline' && (
        <path
          d={OUTER_HALO_HEX}
          pathLength={1}
          stroke="var(--text-muted)"
          strokeWidth={haloStroke * 0.75}
          className="eay-offline-ring"
        />
      )}
    </svg>
  );
};
