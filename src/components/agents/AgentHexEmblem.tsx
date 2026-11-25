import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CharacterId, CharacterMood } from '../../lib/agents/agentCharacters';
import { EayLogo, EayLogoState } from '../ui/EayLogo';

export interface AgentHexEmblemProps {
  characterId: CharacterId;
  mood?: CharacterMood;
  size?: number;
  /** Accent color for the inner archetype crest and active orbital halo */
  accentColor?: string;
  /** Terminal mode forces crisp theme accent/monochrome contrast */
  terminal?: boolean;
  /** Multiplier for animation tempo (0 = static / minimal, <1 faster, >1 slower) */
  tempoMultiplier?: number;
  /** Allow hover/click Threads-style weave burst while idle */
  interactive?: boolean;
  /** Subtle ambient rib shimmer while idle (used in stage/hero previews) */
  ambient?: boolean;
  className?: string;
}

/**
 * Clean outer perimeter hexagonal thread orbit identical to EayLogo.
 * Sits strictly OUTSIDE the concentric ribs so negative-space channels stay razor-sharp.
 */
const OUTER_HALO_HEX =
  'M46 2.8 Q50 0.4 54 2.8 L90.2 23.8 Q94.2 26.2 94.2 30.8 L94.2 69.2 Q94.2 73.8 90.2 76.2 L54 97.2 Q50 99.6 46 97.2 L9.8 76.2 Q5.8 73.8 5.8 69.2 L5.8 30.8 Q5.8 26.2 9.8 23.8 Z';

interface HexEmblemGeometry {
  /** Concentric outer/middle hexagonal conduit tracks (drawn in primary rib tone) */
  ribs: readonly string[];
  /** Distinct central archetype strokes (drawn in signature accent color) */
  crestPaths: readonly string[];
  /** Optional precision accent nodes/dots inside the crest */
  crestDots?: ReadonlyArray<{ cx: number; cy: number; r: number }>;
}

/**
 * Geometric hexagonal conduit emblems matching EayLogo's exact pointy-top silhouette,
 * concentric rib channels (R1=41.5, R2=32.0), and crisp negative-space grammar.
 */
const HEX_EMBLEM_GEOMETRY: Record<Exclude<CharacterId, 'eay'>, HexEmblemGeometry> = {
  // Arch Spire — symmetrical blueprint wings + architectural apex compass
  architect: {
    ribs: [
      'M41 13.7 L14.1 29.2 L14.1 70.8 L41 86.3',
      'M59 13.7 L85.9 29.2 L85.9 70.8 L59 86.3',
      'M41 23.2 L22.3 34.0 L22.3 66.0 L41 76.8',
      'M59 23.2 L77.7 34.0 L77.7 66.0 L59 76.8',
    ],
    crestPaths: [
      'M34.5 68 L50 26.5 L65.5 68',
      'M40 55 L60 55',
      'M43.5 76.5 L56.5 76.5',
    ],
    crestDots: [{ cx: 50, cy: 14.5, r: 3.3 }],
  },

  // Forge Core — top canopy + bottom foundation conduits + beveled < / > forge glyph
  builder: {
    ribs: [
      'M14.1 41.5 L14.1 29.2 L50 8.5 L85.9 29.2 L85.9 41.5',
      'M85.9 58.5 L85.9 70.8 L50 91.5 L14.1 70.8 L14.1 58.5',
      'M22.3 40.5 L22.3 34.0 L50 18.0 L77.7 34.0 L77.7 40.5',
      'M77.7 59.5 L77.7 66.0 L50 82.0 L22.3 66.0 L22.3 59.5',
    ],
    crestPaths: [
      'M37 40 L27 50 L37 60',
      'M63 40 L73 50 L63 60',
      'M54.5 35 L45.5 65',
    ],
  },

  // Flux Prism — 4 quadrant radar conduits + cardinal optical reticle + central prism aperture
  scout: {
    ribs: [
      'M58 13.1 L85.9 29.2 L85.9 42',
      'M85.9 58 L85.9 70.8 L58 86.9',
      'M42 86.9 L14.1 70.8 L14.1 58',
      'M14.1 42 L14.1 29.2 L42 13.1',
      'M57.5 22.3 L77.7 34.0 L77.7 42.5',
      'M42.5 77.7 L22.3 66.0 L22.3 57.5',
    ],
    crestPaths: ['M50 31.5 L68.5 50 L50 68.5 L31.5 50 Z'],
    crestDots: [{ cx: 50, cy: 50, r: 4.8 }],
  },

  // Aegis Crest — fortified upper hex crown + armored keel + faceted verification shield
  sentinel: {
    ribs: [
      'M14.1 54 L14.1 29.2 L50 8.5 L85.9 29.2 L85.9 54',
      'M21.5 75.1 L50 91.5 L78.5 75.1',
      'M22.3 52 L22.3 34.0 L42.5 22.3',
      'M77.7 52 L77.7 34.0 L57.5 22.3',
    ],
    crestPaths: [
      'M50 28 L68 37 L68 53.5 C68 63.5 59.5 70 50 74.5 C40.5 70 32 63.5 32 53.5 L32 37 Z',
      'M42.5 51.5 L48 57 L58.5 45.5',
    ],
  },

  // Quill Folio — asymmetric editorial hex frame + geometric fountain nib crest
  scribe: {
    ribs: [
      'M42 86.9 L14.1 70.8 L14.1 29.2 L50 8.5 L85.9 29.2 L85.9 62',
      'M42 77.4 L22.3 66.0 L22.3 34.0 L50 18.0 L74.5 32.1',
      'M58 86.9 L78.5 75.1',
      'M58 77.4 L74.5 67.8',
    ],
    crestPaths: [
      'M50 28 L62.5 46 L50 70.5 L37.5 46 Z',
      'M50 49 L50 70.5',
    ],
    crestDots: [{ cx: 50, cy: 45, r: 3.1 }],
  },

  // Orbit Hub — 3-fold 120° turbine orbital hex arcs + tri-spoke telemetry hub
  ops: {
    ribs: [
      'M23.5 23.8 L50 8.5 L76.5 23.8',
      'M85.9 40 L85.9 70.8 L59.5 86.0',
      'M40.5 86.0 L14.1 70.8 L14.1 40',
      'M57.5 22.3 L77.7 34.0 L77.7 51.5',
      'M70 70.4 L50 82.0 L30 70.4',
      'M22.3 51.5 L22.3 34.0 L42.5 22.3',
    ],
    crestPaths: [
      'M50 43.5 L50 29',
      'M55.6 53.3 L68 60.5',
      'M44.4 53.3 L32 60.5',
    ],
    crestDots: [
      { cx: 50, cy: 50, r: 5.5 },
      { cx: 50, cy: 28, r: 3.1 },
      { cx: 69, cy: 61, r: 3.1 },
      { cx: 31, cy: 61, r: 3.1 },
    ],
  },

  // Pulse Trace — split diagonal hex conduit shells + angular circuit bolt trace
  spark: {
    ribs: [
      'M57.5 12.8 L50 8.5 L14.1 29.2 L14.1 70.8 L21.5 75.1',
      'M78.5 24.9 L85.9 29.2 L85.9 70.8 L50 91.5 L42.5 87.2',
      'M52 19.2 L22.3 34.0 L22.3 63.5',
      'M77.7 36.5 L77.7 66.0 L48 80.8',
    ],
    crestPaths: ['M57 27.5 L38 50.5 L51.5 50.5 L43 72.5'],
    crestDots: [
      { cx: 57, cy: 27.5, r: 3.3 },
      { cx: 43, cy: 72.5, r: 3.3 },
    ],
  },
};

function mapMoodToEayLogoState(mood: CharacterMood): EayLogoState {
  switch (mood) {
    case 'thinking':
      return 'thinking';
    case 'working':
      return 'working';
    case 'approval':
      return 'waiting';
    case 'done':
      return 'success';
    case 'error':
      return 'error';
    default:
      return 'idle';
  }
}

const WEAVE_LOCK_MS = 980;

export const AgentHexEmblem: React.FC<AgentHexEmblemProps> = ({
  characterId,
  mood = 'idle',
  size = 28,
  accentColor,
  terminal = false,
  tempoMultiplier = 1,
  interactive = true,
  ambient = false,
  className = '',
}) => {
  const isStatic = tempoMultiplier <= 0;
  const [weaving, setWeaving] = useState(false);
  const [cycle, setCycle] = useState(0);
  const lockUntilRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const triggerWeave = useCallback(
    (force = false) => {
      if (isStatic || !interactive || mood !== 'idle') return;
      const now = Date.now();
      if (!force && now < lockUntilRef.current) return;
      lockUntilRef.current = now + WEAVE_LOCK_MS;
      setCycle((c) => c + 1);
      setWeaving(true);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        setWeaving(false);
      }, WEAVE_LOCK_MS);
    },
    [isStatic, interactive, mood]
  );

  // Flagship Eay Core renders the official EayLogo monogram directly
  if (characterId === 'eay') {
    return (
      <EayLogo
        size={size}
        terminal={terminal}
        state={mapMoodToEayLogoState(mood)}
        ambient={!isStatic && ambient && mood === 'idle'}
        animated={!isStatic}
        interactive={!isStatic && interactive}
        className={className}
      />
    );
  }

  const geometry = HEX_EMBLEM_GEOMETRY[characterId];
  const semanticAccent =
    mood === 'approval'
      ? '#f59e0b'
      : mood === 'done'
        ? '#22c55e'
        : mood === 'error'
          ? 'var(--status-err, #ef4444)'
          : terminal
            ? 'var(--accent)'
            : accentColor || 'var(--accent)';

  const ribColor =
    mood === 'error'
      ? 'var(--status-err, #ef4444)'
      : 'var(--text-primary)';

  const ribStroke = size <= 20 ? 5.4 : size <= 30 ? 4.9 : 4.6;
  const crestStroke = size <= 20 ? 5.6 : size <= 30 ? 5.0 : 4.8;
  const haloStroke = size <= 24 ? 3.8 : 2.8;

  const isContinuous = !isStatic && (mood === 'thinking' || mood === 'working');
  const tempoScale = isStatic ? 1 : Math.max(0.45, Math.min(2.2, tempoMultiplier));
  const waveDurationMs = Math.round((mood === 'working' ? 880 : 1450) * tempoScale);
  const orbitDurationMs = Math.round((mood === 'working' ? 900 : 1350) * tempoScale);

  const svgMotionClass = isStatic
    ? ''
    : weaving
      ? 'eay-logo-spring'
      : mood === 'done'
        ? 'eay-logo-pop'
        : mood === 'error'
          ? 'eay-logo-shake'
          : '';

  return (
    <svg
      width={size}
      height={size}
      viewBox="-4 -4 108 108"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      data-emblem-id={characterId}
      data-emblem-mood={mood}
      data-animation-static={isStatic ? 'true' : 'false'}
      onMouseEnter={interactive && !isStatic ? () => triggerWeave(false) : undefined}
      onClick={interactive && !isStatic ? () => triggerWeave(true) : undefined}
      className={`shrink-0 overflow-visible ${svgMotionClass} ${className}`}
    >
      {/* Concentric Hexagonal Conduit Ribs */}
      <g
        key={`ribs-${cycle}`}
        stroke={ribColor}
        strokeWidth={ribStroke}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        opacity={0.92}
      >
        {geometry.ribs.map((d, idx) => {
          let ribClass: string | undefined;
          let style: React.CSSProperties | undefined;

          if (!isStatic) {
            if (weaving) {
              ribClass = 'eay-rib-weave';
              style = { animationDelay: `${idx * 65}ms` };
            } else if (mood === 'thinking') {
              ribClass = 'eay-rib-wave';
              style = {
                animationDelay: `${idx * 120}ms`,
                animationDuration: `${waveDurationMs}ms`,
              };
            } else if (mood === 'working') {
              ribClass = 'eay-rib-wave--fast';
              style = {
                animationDelay: `${idx * 85}ms`,
                animationDuration: `${waveDurationMs}ms`,
              };
            } else if (mood === 'idle' && ambient) {
              ribClass = 'eay-rib-ambient';
              style = { animationDelay: `${idx * 90}ms` };
            }
          }

          return <path key={idx} d={d} className={ribClass} style={style} />;
        })}
      </g>

      {/* Distinct Archetype Core Crest */}
      <g
        key={`crest-${cycle}`}
        stroke={semanticAccent}
        strokeWidth={crestStroke}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      >
        {geometry.crestPaths.map((d, idx) => (
          <path
            key={idx}
            d={d}
            className={
              !isStatic && weaving
                ? 'eay-rib-weave'
                : isContinuous
                  ? 'eay-letter-pulse'
                  : undefined
            }
            style={
              !isStatic && (weaving || isContinuous)
                ? {
                    animationDelay: `${110 + idx * 110}ms`,
                    animationDuration: isContinuous ? `${waveDurationMs}ms` : undefined,
                  }
                : undefined
            }
          />
        ))}
        {geometry.crestDots?.map((dot, idx) => (
          <circle
            key={`dot-${idx}`}
            cx={dot.cx}
            cy={dot.cy}
            r={dot.r}
            fill={semanticAccent}
            stroke="none"
            className={isContinuous ? 'eay-letter-pulse' : undefined}
            style={
              isContinuous
                ? {
                    animationDelay: `${160 + idx * 90}ms`,
                    animationDuration: `${waveDurationMs}ms`,
                  }
                : undefined
            }
          />
        ))}
      </g>

      {/* Clean Outer Perimeter Threads Orbital Halo (outside silhouette, never clogs gaps) */}
      {!isStatic && weaving && (
        <path
          key={`weave-halo-${cycle}`}
          d={OUTER_HALO_HEX}
          pathLength={1}
          stroke={semanticAccent}
          strokeWidth={haloStroke}
          className="eay-weave-ribbon"
        />
      )}

      {!isStatic && mood === 'thinking' && (
        <path
          d={OUTER_HALO_HEX}
          pathLength={1}
          stroke={semanticAccent}
          strokeWidth={haloStroke}
          className="eay-orbit-outer"
          style={{ animationDuration: `${orbitDurationMs}ms` }}
        />
      )}

      {!isStatic && mood === 'working' && (
        <path
          d={OUTER_HALO_HEX}
          pathLength={1}
          stroke={semanticAccent}
          strokeWidth={haloStroke}
          className="eay-orbit-outer--fast"
          style={{ animationDuration: `${orbitDurationMs}ms` }}
        />
      )}

      {mood === 'approval' && (
        <path
          d={OUTER_HALO_HEX}
          pathLength={1}
          stroke="#f59e0b"
          strokeWidth={haloStroke}
          className={isStatic ? undefined : 'eay-waiting-ring'}
          fill="none"
          opacity={isStatic ? 0.85 : undefined}
        />
      )}

      {mood === 'done' && (
        <path
          d={OUTER_HALO_HEX}
          pathLength={1}
          stroke="#22c55e"
          strokeWidth={haloStroke}
          className={isStatic ? undefined : 'eay-success-ring'}
          fill="none"
          opacity={isStatic ? 0.8 : undefined}
        />
      )}

      {mood === 'error' && (
        <path
          d={OUTER_HALO_HEX}
          pathLength={1}
          stroke="var(--status-err, #ef4444)"
          strokeWidth={haloStroke}
          fill="none"
          opacity={0.78}
        />
      )}
    </svg>
  );
};
