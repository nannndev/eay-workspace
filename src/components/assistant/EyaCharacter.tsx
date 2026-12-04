import React, { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { EyaGesture, EyaReaction } from '../../lib/workspace/eyaReactions';

export type EyaMood =
  | 'idle'
  | 'sleeping'
  | 'listening'
  | 'thinking'
  | 'approval'
  | 'happy'
  | 'error'
  | 'offline';

export interface EyaCharacterProps {
  mood?: EyaMood;
  reaction?: EyaReaction | null;
  reactionNonce?: number;
  gesture?: EyaGesture | null;
  gestureNonce?: number;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  interactive?: boolean;
  isAscii?: boolean;
  reducedMotion?: boolean;
  projectName?: string;
  showSpeechBubble?: boolean;
  className?: string;
}

export const COPILOT_NAME = 'Eya';

const SIZE_PX: Record<NonNullable<EyaCharacterProps['size']>, number> = {
  xs: 22,
  sm: 34,
  md: 56,
  lg: 96,
};

const ASCII_FACES: Record<EyaMood, string> = {
  idle: '[^‿^]',
  sleeping: '[-‿-]z',
  listening: '[•_•]',
  thinking: '[◉_◉]',
  approval: '[!_!]',
  happy: '[^◡^]',
  error: '[>_<]',
  offline: '[-_-]',
};

const ASCII_REACTION_FACES: Record<EyaReaction, string> = {
  nod: '[^_~]✓',
  wince: '[>﹏<]',
  celebrate: '[*◡*]',
  curious: '[o_o]?',
};

const REACTION_CLASS: Record<EyaReaction, string> = {
  nod: 'eya-react-nod',
  wince: 'eya-react-wince',
  celebrate: 'eya-react-celebrate',
  curious: 'eya-react-curious',
};

const ASCII_GESTURE_BADGES: Record<EyaGesture, string> = {
  idea: '(!)',
  cool: '[B-)]',
  love: '<3',
  music: '♪',
  spark: '✦',
  coffee: 'c[_]',
};

function pickReactionQuip(
  mood: EyaMood,
  tapCount: number,
  projectName?: string
): string {
  if (mood === 'offline') {
    return tapCount % 2 === 0
      ? 'Zzz… wake up eay-gateway first!'
      : 'Gateway is napping. Configure it to wake me up.';
  }
  if (mood === 'sleeping') {
    return 'Yawn~ I’m awake! What are we building next?';
  }
  if (mood === 'approval') {
    return 'Waiting on your green light below!';
  }
  if (mood === 'thinking') {
    return 'Brewing tools & context for you…';
  }
  if (mood === 'error') {
    return 'Oof, hit a little snag—want me to retry?';
  }
  if (tapCount >= 4) {
    return 'Hehe okay okay, I am fully charged now!';
  }
  const quips = [
    projectName ? `Keeping a cozy eye on ${projectName}.` : 'Ready whenever you are!',
    'Headpat received! Want to switch themes or inspect providers?',
    'Grab a coffee—need a quick tour of your open tasks?',
    'Boop! Cozy mode on, standing by at your service.',
  ];
  return quips[(tapCount - 1) % quips.length];
}

/**
 * Interactive cozy 3D clay/plush character mascot ("Eya") for the Workspace Copilot.
 * Features multi-layer studio 3D lighting, glossy glass visor, plush headphones,
 * glowing warm lantern-orb antenna, real-time 3D perspective cursor tilt & eye parallax,
 * squishy headpat reactions with floating sparkles, and an authentic Fully ASCII kaomoji mode.
 */
export const EyaCharacter: React.FC<EyaCharacterProps> = ({
  mood = 'idle',
  reaction = null,
  reactionNonce = 0,
  gesture = null,
  gestureNonce = 0,
  size = 'md',
  interactive = false,
  isAscii = false,
  reducedMotion = false,
  projectName,
  showSpeechBubble = false,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const rootRef = useRef<HTMLDivElement>(null);
  const reactTimerRef = useRef<number | null>(null);
  const streakTimerRef = useRef<number | null>(null);

  // Normalized cursor vector in [-1, 1] for 3D tilt + multi-plane parallax
  const [look, setLook] = useState({ x: 0, y: 0 });
  const [hovered, setHovered] = useState(false);
  const [poked, setPoked] = useState(false);
  const [pokeNonce, setPokeNonce] = useState(0);
  const [tapStreak, setTapStreak] = useState(0);
  const [quip, setQuip] = useState<string | null>(null);

  const effectiveMood: EyaMood =
    poked && (mood === 'idle' || mood === 'sleeping' || mood === 'listening' || mood === 'happy')
      ? 'happy'
      : reaction === 'wince'
      ? 'error'
      : reaction === 'nod' || reaction === 'celebrate'
      ? 'happy'
      : mood;

  useEffect(() => {
    return () => {
      if (reactTimerRef.current !== null) window.clearTimeout(reactTimerRef.current);
      if (streakTimerRef.current !== null) window.clearTimeout(streakTimerRef.current);
    };
  }, []);

  // Cursor tracking for 3D tilt & multi-plane eye parallax
  useEffect(() => {
    if (!interactive || reducedMotion || isAscii || size === 'xs') {
      setLook({ x: 0, y: 0 });
      return;
    }

    const onPointerMove = (e: PointerEvent) => {
      const node = rootRef.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy) || 1;
      const intensity = Math.min(1, dist / 210);
      setLook({
        x: (dx / dist) * intensity,
        y: (dy / dist) * intensity,
      });
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', onPointerMove);
  }, [interactive, reducedMotion, isAscii, size]);

  const handlePoke = () => {
    if (!interactive) return;
    const nextStreak = tapStreak + 1;
    setTapStreak(nextStreak);
    setPoked(true);
    setPokeNonce((n) => n + 1);
    setQuip(pickReactionQuip(mood, nextStreak, projectName));

    if (reactTimerRef.current !== null) window.clearTimeout(reactTimerRef.current);
    reactTimerRef.current = window.setTimeout(() => {
      setPoked(false);
    }, 1700);

    if (streakTimerRef.current !== null) window.clearTimeout(streakTimerRef.current);
    streakTimerRef.current = window.setTimeout(() => {
      setTapStreak(0);
      setQuip(null);
    }, 3600);
  };

  const isAsleep = effectiveMood === 'offline' || effectiveMood === 'sleeping';

  // Multi-plane 3D parallax offsets (in 120x120 SVG coordinate space)
  const faceShift =
    effectiveMood === 'listening'
      ? { x: look.x * 2.2, y: 3.2 }
      : effectiveMood === 'thinking'
      ? { x: look.x * 1.4, y: -2.4 }
      : isAsleep
      ? { x: 0, y: 2.2 }
      : { x: look.x * 4.4, y: look.y * 3.2 };

  const earShift = isAsleep
    ? { x: 0, y: 2 }
    : { x: -look.x * 1.8, y: -look.y * 1.2 + (hovered || effectiveMood === 'happy' ? -1.8 : 0) };

  const tiltStyle: React.CSSProperties =
    interactive && !reducedMotion && size !== 'xs'
      ? {
          transform: `perspective(360px) rotateY(${(look.x * 13).toFixed(2)}deg) rotateX(${(-look.y * 10).toFixed(2)}deg)`,
          transformStyle: 'preserve-3d',
          transition: 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1)',
        }
      : {};

  // Warm cozy semantic lantern & eye glow colors
  const lanternCore =
    effectiveMood === 'error'
      ? '#FF8A8A'
      : effectiveMood === 'approval'
      ? '#FFE082'
      : effectiveMood === 'offline'
      ? '#9A938E'
      : effectiveMood === 'sleeping'
      ? '#E7C9A9'
      : effectiveMood === 'happy'
      ? '#FFD699'
      : '#FFE4B5';

  const lanternRim =
    effectiveMood === 'error'
      ? '#EF4444'
      : effectiveMood === 'approval'
      ? '#F59E0B'
      : effectiveMood === 'offline'
      ? '#6D6764'
      : effectiveMood === 'sleeping'
      ? '#C28D64'
      : '#FF9F68';

  const eyeMain =
    effectiveMood === 'error'
      ? '#FF7B7B'
      : effectiveMood === 'approval'
      ? '#FFC247'
      : effectiveMood === 'thinking'
      ? '#8CE5FF'
      : '#FFF6EA';

  const eyeGlow =
    effectiveMood === 'error'
      ? '#EF4444'
      : effectiveMood === 'approval'
      ? '#F59E0B'
      : effectiveMood === 'thinking'
      ? '#38BDF8'
      : '#FFB870';

  const px = SIZE_PX[size];
  const isDetailed = size === 'md' || size === 'lg';

  // Authentic interactive ASCII character representation
  if (isAscii) {
    const face =
      gesture === 'cool'
        ? ASCII_GESTURE_BADGES.cool
        : reaction
        ? ASCII_REACTION_FACES[reaction]
        : ASCII_FACES[effectiveMood];
    const gestureSuffix =
      gesture && gesture !== 'cool' ? ` ${ASCII_GESTURE_BADGES[gesture]}` : '';
    const asciiBody = (
      <span
        data-eya-mood={effectiveMood}
        data-eya-reaction={reaction || undefined}
        data-eya-gesture={gesture || undefined}
        data-eya-ascii="true"
        className={`inline-flex items-center font-mono font-bold tracking-tight select-none transition-colors ${
          size === 'lg'
            ? 'text-lg px-2.5 py-1.5 border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--accent)]'
            : size === 'sm'
            ? 'text-[11px] text-[var(--accent)]'
            : size === 'xs'
            ? 'text-[10px] text-[var(--accent)]'
            : 'text-sm px-2 py-1 border border-[var(--border-subtle)] text-[var(--accent)]'
        }`}
      >
        {face}
        {gestureSuffix}
      </span>
    );

    if (!interactive) {
      return <div className={`inline-flex items-center ${className}`}>{asciiBody}</div>;
    }

    return (
      <div ref={rootRef} className={`relative inline-flex items-center gap-2.5 ${className}`}>
        <motion.button
          type="button"
          onClick={handlePoke}
          whileTap={reducedMotion ? undefined : { scale: 0.92 }}
          aria-label={`${COPILOT_NAME} (${effectiveMood}) — click to interact`}
          title={`Click to say hi to ${COPILOT_NAME}`}
          className="cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]"
        >
          {asciiBody}
        </motion.button>
        {showSpeechBubble && quip && (
          <span
            role="status"
            className="text-[11px] font-mono text-[var(--text-secondary)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2 py-1"
          >
            &gt; {quip}
          </span>
        )}
      </div>
    );
  }

  // Unique SVG def IDs per instance so multiple Eya characters render cleanly together
  const idBody = `${uid}-body`;
  const idBodyBounce = `${uid}-bounce`;
  const idBodySpec = `${uid}-spec`;
  const idBezel = `${uid}-bezel`;
  const idVisor = `${uid}-visor`;
  const idVisorGlare = `${uid}-glare`;
  const idEarL = `${uid}-earL`;
  const idEarR = `${uid}-earR`;
  const idScarf = `${uid}-scarf`;
  const idPaw = `${uid}-paw`;
  const idOrb = `${uid}-orb`;
  const idHalo = `${uid}-halo`;
  const idCheek = `${uid}-cheek`;
  const idFloor = `${uid}-floor`;
  const idSoftDrop = `${uid}-drop`;

  const reactionClass =
    reaction && !reducedMotion ? REACTION_CLASS[reaction] : '';

  const svgCharacter = (
    <svg
      width={px}
      height={px}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      data-eya-mood={effectiveMood}
      data-eya-reaction={reaction || undefined}
      data-eya-gesture={gesture || undefined}
      data-eya-style="cozy-3d"
      className="shrink-0 overflow-visible select-none"
    >
      <defs>
        {/* Warm ceramic / soft marshmallow 3D clay body gradient */}
        <radialGradient id={idBody} cx="36%" cy="24%" r="74%" fx="32%" fy="20%">
          <stop offset="0%" stopColor="#FFFDF9" />
          <stop offset="34%" stopColor="#F9EFE3" />
          <stop offset="72%" stopColor="#E6D5C3" />
          <stop offset="100%" stopColor="#C8B19B" />
        </radialGradient>

        {/* Subtle warm peach subsurface bounce light along bottom contour */}
        <radialGradient id={idBodyBounce} cx="50%" cy="94%" r="54%">
          <stop offset="0%" stopColor="#FFBC94" stopOpacity="0.46" />
          <stop offset="60%" stopColor="#FFBC94" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#FFBC94" stopOpacity="0" />
        </radialGradient>

        {/* Soft studio top-left specular glaze */}
        <linearGradient id={idBodySpec} x1="28" y1="26" x2="54" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>

        {/* Molded inset visor rim (3D lip shadow top -> lit rim bottom) */}
        <linearGradient id={idBezel} x1="60" y1="40" x2="60" y2="85" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A9927E" />
          <stop offset="48%" stopColor="#CBB7A4" />
          <stop offset="100%" stopColor="#FFF9F2" />
        </linearGradient>

        {/* Deep cozy espresso-plum glossy visor glass */}
        <radialGradient id={idVisor} cx="46%" cy="30%" r="76%">
          <stop offset="0%" stopColor="#3B3144" />
          <stop offset="52%" stopColor="#241D2C" />
          <stop offset="100%" stopColor="#16111C" />
        </radialGradient>

        {/* Curved glossy glass reflection on visor */}
        <linearGradient id={idVisorGlare} x1="28" y1="44" x2="56" y2="66" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
          <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>

        {/* Cozy plush headphones (warm terracotta/clay cushions tinted gently) */}
        <radialGradient id={idEarL} cx="35%" cy="28%" r="75%">
          <stop offset="0%" stopColor="#FFC196" />
          <stop offset="55%" stopColor="#E68A65" />
          <stop offset="100%" stopColor="#B85D43" />
        </radialGradient>
        <radialGradient id={idEarR} cx="32%" cy="28%" r="75%">
          <stop offset="0%" stopColor="#FFC196" />
          <stop offset="55%" stopColor="#E68A65" />
          <stop offset="100%" stopColor="#B85D43" />
        </radialGradient>

        {/* Cozy knitted collar / scarf with 3D cylindrical highlight */}
        <linearGradient id={idScarf} x1="34" y1="88" x2="86" y2="106" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F5A67E" />
          <stop offset="45%" stopColor="#E27D5F" />
          <stop offset="100%" stopColor="#B3533C" />
        </linearGradient>

        {/* Soft clay 3D paw shading */}
        <radialGradient id={idPaw} cx="35%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#FFFDF9" />
          <stop offset="58%" stopColor="#F0E2D3" />
          <stop offset="100%" stopColor="#C9B39E" />
        </radialGradient>

        {/* Warm glowing glass lantern-orb antenna */}
        <radialGradient id={idOrb} cx="34%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="35%" stopColor={lanternCore} />
          <stop offset="100%" stopColor={lanternRim} />
        </radialGradient>

        {/* Ambient lantern warm halo */}
        <radialGradient id={idHalo} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={lanternRim} stopOpacity="0.58" />
          <stop offset="55%" stopColor={lanternRim} stopOpacity="0.16" />
          <stop offset="100%" stopColor={lanternRim} stopOpacity="0" />
        </radialGradient>

        {/* Soft rosy peach cheek glow */}
        <radialGradient id={idCheek} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FF8FA3" stopOpacity="0.72" />
          <stop offset="65%" stopColor="#FF8FA3" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#FF8FA3" stopOpacity="0" />
        </radialGradient>

        {/* Soft floating floor shadow */}
        <radialGradient id={idFloor} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#1B1310" stopOpacity="0.52" />
          <stop offset="65%" stopColor="#1B1310" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#1B1310" stopOpacity="0" />
        </radialGradient>

        {/* Gentle 3D contact shadow filter for large/medium sizes */}
        <filter id={idSoftDrop} x="-20%" y="-20%" width="140%" height="145%">
          <feDropShadow dx="0" dy="4" stdDeviation="3.5" floodColor="#231610" floodOpacity="0.24" />
        </filter>
      </defs>

      {/* Soft synchronized 3D ground contact shadow */}
      {isDetailed && (
        <ellipse
          cx="60"
          cy="112.5"
          rx="27"
          ry="5.2"
          fill={`url(#${idFloor})`}
          className={!reducedMotion && !isAsleep ? 'eya-shadow-breath' : ''}
        />
      )}

      {/* Main Floating Cozy 3D Body Group */}
      <g
        className={
          !reducedMotion && size !== 'xs' && !isAsleep
            ? 'eya-float'
            : ''
        }
        style={
          isAsleep
            ? { transform: 'translateY(4px)', transition: 'transform 260ms ease-out' }
            : undefined
        }
      >
        <g
          key={reaction ? `${reaction}-${reactionNonce}` : 'steady'}
          className={reactionClass}
          style={{ transformBox: 'fill-box', transformOrigin: 'center bottom' }}
        >
        {/* Cozy Headphone Arch Band (sits gently behind head crown) */}
        <path
          d="M20.5 58C20.5 31.5 37.5 22 60 22C82.5 22 99.5 31.5 99.5 58"
          stroke={`url(#${idScarf})`}
          strokeWidth="6.5"
          strokeLinecap="round"
          opacity="0.92"
        />
        <path
          d="M24 53C25.5 33 40 24.8 60 24.8C80 24.8 94.5 33 96 53"
          stroke="#FFE8D6"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity="0.55"
        />

        {/* Top Warm Lantern Sprout Antenna */}
        <g
          style={{
            transformOrigin: '60px 26px',
            transform:
              poked
                ? 'rotate(-13deg)'
                : hovered
                ? 'rotate(-7deg)'
                : effectiveMood === 'approval'
                ? 'rotate(10deg)'
                : effectiveMood === 'error'
                ? 'rotate(18deg)'
                : isAsleep
                ? 'rotate(14deg)'
                : 'rotate(0deg)',
            transition: 'transform 260ms cubic-bezier(0.34, 1.56, 0.64, 1)',
          }}
        >
          {/* Ambient warm halo behind lantern orb */}
          {!isAsleep && (
            <circle
              cx="60"
              cy="12.5"
              r={effectiveMood === 'thinking' || effectiveMood === 'approval' || hovered ? 16 : 12.5}
              fill={`url(#${idHalo})`}
              className={!reducedMotion ? 'eya-orb-glow' : ''}
            />
          )}
          {/* Soft curved stem */}
          <path
            d="M60 26.5C60 22 59.4 19 60 15.5"
            stroke="#C9B09A"
            strokeWidth="3.8"
            strokeLinecap="round"
          />
          {/* Stem inner specular highlight */}
          <path
            d="M59.2 25C59 22 59 19.5 59.3 17"
            stroke="#FFF8EE"
            strokeWidth="1.1"
            strokeLinecap="round"
            opacity="0.7"
          />
          {/* 3D Glowing Lantern Bulb Orb */}
          <circle
            cx="60"
            cy="12.5"
            r="6.6"
            fill={`url(#${idOrb})`}
            stroke={effectiveMood === 'offline' ? '#8B837E' : '#FFEAD2'}
            strokeWidth="0.9"
          />
          {/* Tiny specular dot on orb */}
          <ellipse
            cx="57.6"
            cy="10.2"
            rx="2.1"
            ry="1.3"
            transform="rotate(-24 57.6 10.2)"
            fill="#FFFFFF"
            opacity="0.9"
          />
        </g>

        {/* Left & Right Plush 3D Headphone Ear Cushions (parallax behind head) */}
        <g
          style={{
            transform: `translate(${earShift.x.toFixed(2)}px, ${earShift.y.toFixed(2)}px)`,
            transition: reducedMotion ? 'none' : 'transform 140ms ease-out',
          }}
        >
          {/* Left Ear Muff */}
          <rect
            x="10.5"
            y="49"
            width="15"
            height="27"
            rx="7.5"
            fill={`url(#${idEarL})`}
          />
          <rect
            x="13"
            y="52"
            width="4.2"
            height="12"
            rx="2.1"
            fill="#FFE6D4"
            opacity="0.5"
          />
          {/* Inner cushion pad left */}
          <rect x="21" y="52.5" width="4.5" height="20" rx="2.2" fill="#8C4330" opacity="0.55" />

          {/* Right Ear Muff */}
          <rect
            x="94.5"
            y="49"
            width="15"
            height="27"
            rx="7.5"
            fill={`url(#${idEarR})`}
          />
          <rect
            x="97"
            y="52"
            width="4.2"
            height="12"
            rx="2.1"
            fill="#FFE6D4"
            opacity="0.45"
          />
          {/* Inner cushion pad right */}
          <rect x="94.5" y="52.5" width="4.5" height="20" rx="2.2" fill="#8C4330" opacity="0.55" />
        </g>

        {/* Cozy Little Chubby Torso Base & Knitted Scarf */}
        <g>
          {/* Soft rounded little chubby tummy */}
          <path
            d="M40 86C40 86 38.5 103 60 103C81.5 103 80 86 80 86Z"
            fill={`url(#${idBody})`}
          />
          {/* Warm knitted cozy collar/scarf */}
          <rect
            x="37.5"
            y="84.5"
            width="45"
            height="11.5"
            rx="5.75"
            fill={`url(#${idScarf})`}
          />
          {/* Little hanging scarf tail */}
          <path
            d="M70 92.5L78.5 93C79.8 93.1 80.5 94.3 80 95.5L77.4 102.5C77 103.5 75.8 104 74.8 103.6L69.4 101.6C68.4 101.2 68 100 68.4 99L70 92.5Z"
            fill={`url(#${idScarf})`}
          />
          {/* Scarf top highlight stitch */}
          <path
            d="M44 87.6C51 89.2 69 89.2 76 87.6"
            stroke="#FFE5D4"
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity="0.55"
          />
        </g>

        {/* Sculpted Chubby 3D Clay Marshmallow Head */}
        <g filter={isDetailed ? `url(#${idSoftDrop})` : undefined}>
          <rect
            x="20"
            y="26"
            width="80"
            height="66"
            rx="31"
            fill={`url(#${idBody})`}
          />
          {/* Subsurface warm chin bounce */}
          <rect
            x="20"
            y="26"
            width="80"
            height="66"
            rx="31"
            fill={`url(#${idBodyBounce})`}
          />
          {/* Subtle crisp top rim highlight */}
          <rect
            x="20.75"
            y="26.75"
            width="78.5"
            height="64.5"
            rx="30.25"
            stroke="#FFFFFF"
            strokeOpacity="0.45"
            strokeWidth="1.2"
          />
          {/* Soft glossy forehead specular oval */}
          <ellipse
            cx="42"
            cy="35.5"
            rx="15"
            ry="5.5"
            transform="rotate(-11 42 35.5)"
            fill={`url(#${idBodySpec})`}
          />
        </g>

        {/* Molded 3D Inset Visor Bezel + Glossy Screen */}
        <g
          style={{
            transform: `translate(${(faceShift.x * 0.45).toFixed(2)}px, ${(faceShift.y * 0.45).toFixed(2)}px)`,
            transition: reducedMotion ? 'none' : 'transform 120ms ease-out',
          }}
        >
          {/* Outer molded bezel lip */}
          <rect
            x="27.5"
            y="40.5"
            width="65"
            height="43"
            rx="20.5"
            fill={`url(#${idBezel})`}
          />
          {/* Deep glossy cozy espresso visor glass */}
          <rect
            x="30"
            y="43"
            width="60"
            height="38"
            rx="18"
            fill={`url(#${idVisor})`}
          />
          {/* Curved glass top-left glaze */}
          <path
            d="M36 53C38 46.8 45 45 55.5 45.2C59.5 45.3 61 48 56.5 49.5C47.5 52.3 41 55.2 38 59.5C35.8 62.5 34.4 58 36 53Z"
            fill={`url(#${idVisorGlare})`}
          />
        </g>

        {/* Expressive Glowing Cozy Face Inside Visor (foreground parallax plane) */}
        <g
          style={{
            transform: `translate(${faceShift.x.toFixed(2)}px, ${faceShift.y.toFixed(2)}px)`,
            transition: reducedMotion ? 'none' : 'transform 105ms ease-out',
          }}
        >
          {/* Soft Rosy Peach Cheeks (brighten when happy/hovered/poked) */}
          {effectiveMood !== 'error' && (
            <g opacity={effectiveMood === 'happy' || hovered || poked ? 1 : effectiveMood === 'offline' ? 0.35 : effectiveMood === 'sleeping' ? 0.68 : 0.78}>
              <ellipse cx="41" cy="69.5" rx="6.8" ry="4.4" fill={`url(#${idCheek})`} />
              <ellipse cx="79" cy="69.5" rx="6.8" ry="4.4" fill={`url(#${idCheek})`} />
            </g>
          )}

          {/* HAPPY: Warm curved joyous ^ ◡ ^ eyes + rosy smile */}
          {effectiveMood === 'happy' && (
            <>
              <path
                d="M41.5 62.5C43.2 56.5 50.8 56.5 52.5 62.5"
                stroke={eyeMain}
                strokeWidth="3.8"
                strokeLinecap="round"
              />
              <path
                d="M67.5 62.5C69.2 56.5 76.8 56.5 78.5 62.5"
                stroke={eyeMain}
                strokeWidth="3.8"
                strokeLinecap="round"
              />
              {/* Little sparkle twinkles near happy eyes */}
              <circle cx="47" cy="54.2" r="1.4" fill="#FFD699" />
              <circle cx="73" cy="54.2" r="1.4" fill="#FFD699" />
              {/* Cozy happy cat/smile mouth */}
              <path
                d="M54.5 68.5C56.8 72.4 63.2 72.4 65.5 68.5"
                stroke="#FFD699"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
            </>
          )}

          {/* ERROR: Cute squeezed > _ < flustered eyes */}
          {effectiveMood === 'error' && (
            <>
              <path
                d="M42.5 56.5L51 61.5L42.5 66.5"
                stroke={eyeMain}
                strokeWidth="3.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M77.5 56.5L69 61.5L77.5 66.5"
                stroke={eyeMain}
                strokeWidth="3.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M54.5 72C57 69 63 69 65.5 72"
                stroke="#FCA5A5"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </>
          )}

          {/* OFFLINE & SLEEPING: Cozy peacefully sleeping ︶ ︶ eyes */}
          {isAsleep && (
            <>
              <path
                d="M42 61.5C44.5 64.8 49.5 64.8 52 61.5"
                stroke={effectiveMood === 'sleeping' ? '#E8D5C4' : '#B8ADA6'}
                strokeWidth="3"
                strokeLinecap="round"
              />
              <path
                d="M68 61.5C70.5 64.8 75.5 64.8 78 61.5"
                stroke={effectiveMood === 'sleeping' ? '#E8D5C4' : '#B8ADA6'}
                strokeWidth="3"
                strokeLinecap="round"
              />
              <ellipse
                cx="60"
                cy="70"
                rx="2.6"
                ry="1.8"
                fill={effectiveMood === 'sleeping' ? '#FFD699' : '#B8ADA6'}
                opacity="0.72"
              />
            </>
          )}

          {/* THINKING: Sparkling upward-gazing focused eyes + tiny thought dots */}
          {effectiveMood === 'thinking' && (
            <>
              <g>
                <ellipse cx="47" cy="59.5" rx="5.2" ry="6.2" fill={eyeMain} />
                <ellipse cx="73" cy="59.5" rx="5.2" ry="6.2" fill={eyeMain} />
                <circle cx="49" cy="57.2" r="2.1" fill="#FFFFFF" />
                <circle cx="75" cy="57.2" r="2.1" fill="#FFFFFF" />
                <circle cx="45.2" cy="62.2" r="1" fill={eyeGlow} opacity="0.85" />
                <circle cx="71.2" cy="62.2" r="1" fill={eyeGlow} opacity="0.85" />
              </g>
              {/* Little animated-feel thinking dots */}
              <circle cx="55.5" cy="71" r="1.5" fill={eyeGlow} opacity="0.65" />
              <circle cx="60" cy="71" r="1.7" fill={eyeMain} />
              <circle cx="64.5" cy="71" r="1.5" fill={eyeGlow} opacity="0.65" />
            </>
          )}

          {/* APPROVAL: Warm alert glowing amber eyes + little surprised 'o' */}
          {effectiveMood === 'approval' && (
            <>
              <ellipse cx="47" cy="60.5" rx="5.6" ry="6.6" fill={eyeMain} />
              <ellipse cx="73" cy="60.5" rx="5.6" ry="6.6" fill={eyeMain} />
              <circle cx="49" cy="58.2" r="2.2" fill="#FFFFFF" />
              <circle cx="75" cy="58.2" r="2.2" fill="#FFFFFF" />
              <circle cx="45" cy="63.5" r="1.1" fill="#FFFFFF" opacity="0.7" />
              <circle cx="71" cy="63.5" r="1.1" fill="#FFFFFF" opacity="0.7" />
              <circle cx="60" cy="71" r="2.6" stroke="#FFC247" strokeWidth="2.1" />
            </>
          )}

          {/* IDLE & LISTENING: Big glossy 3D eyes with dual catchlights + natural blink */}
          {(effectiveMood === 'idle' || effectiveMood === 'listening') && (
            <>
              <g className={!reducedMotion && effectiveMood === 'idle' ? 'eya-blink' : ''}>
                {/* Soft inner ambient eye glow */}
                <ellipse cx="47" cy="60.8" rx="6.8" ry="7.6" fill={eyeGlow} opacity="0.22" />
                <ellipse cx="73" cy="60.8" rx="6.8" ry="7.6" fill={eyeGlow} opacity="0.22" />
                {/* Main glossy pupils */}
                <ellipse
                  cx="47"
                  cy="60.8"
                  rx={effectiveMood === 'listening' ? 5.6 : 5.2}
                  ry={effectiveMood === 'listening' ? 6.9 : 6.3}
                  fill={eyeMain}
                />
                <ellipse
                  cx="73"
                  cy="60.8"
                  rx={effectiveMood === 'listening' ? 5.6 : 5.2}
                  ry={effectiveMood === 'listening' ? 6.9 : 6.3}
                  fill={eyeMain}
                />
                {/* Primary specular catchlight */}
                <circle cx="49.1" cy="58.3" r="2.15" fill="#FFFFFF" />
                <circle cx="75.1" cy="58.3" r="2.15" fill="#FFFFFF" />
                {/* Secondary tiny lower-left catchlight for plush 3D depth */}
                <circle cx="45.2" cy="63.4" r="1.05" fill="#FFFFFF" opacity="0.75" />
                <circle cx="71.2" cy="63.4" r="1.05" fill="#FFFFFF" opacity="0.75" />
              </g>
              {effectiveMood === 'listening' ? (
                <ellipse cx="60" cy="70.8" rx="2.5" ry="2.2" fill="#FFD699" />
              ) : (
                <path
                  d="M55.5 69.8C57.5 72.3 62.5 72.3 64.5 69.8"
                  stroke="#FFD699"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                />
              )}
            </>
          )}
        </g>

        {/* Cozy Stubby 3D Floating Paws (wave when happy/poked, tuck when thinking/sleeping) */}
        {isDetailed && (
          <>
            {/* Left Paw */}
            <g
              className={!reducedMotion && effectiveMood === 'happy' ? 'eya-paw-wave' : ''}
              style={{
                transform:
                  effectiveMood === 'happy'
                    ? 'translate(0px, -7px) rotate(-18deg)'
                    : effectiveMood === 'thinking'
                    ? 'translate(8px, -6px) rotate(16deg)'
                    : isAsleep
                    ? 'translate(4px, 2px)'
                    : hovered
                    ? 'translate(-1.5px, -3px)'
                    : 'translate(0px, 0px)',
                transformOrigin: '32px 94px',
                transition: 'transform 240ms cubic-bezier(0.34, 1.56, 0.64, 1)',
              }}
            >
              <ellipse
                cx="31"
                cy="93.5"
                rx="7.2"
                ry="5.8"
                transform="rotate(-14 31 93.5)"
                fill={`url(#${idPaw})`}
                stroke="#C9B09A"
                strokeWidth="0.9"
              />
            </g>

            {/* Right Paw */}
            <g
              style={{
                transform:
                  effectiveMood === 'happy'
                    ? 'translate(0px, -7px) rotate(18deg)'
                    : effectiveMood === 'approval'
                    ? 'translate(2px, -9px) rotate(22deg)'
                    : isAsleep
                    ? 'translate(-4px, 2px)'
                    : hovered
                    ? 'translate(1.5px, -3px)'
                    : 'translate(0px, 0px)',
                transformOrigin: '88px 94px',
                transition: 'transform 240ms cubic-bezier(0.34, 1.56, 0.64, 1)',
              }}
            >
              <ellipse
                cx="89"
                cy="93.5"
                rx="7.2"
                ry="5.8"
                transform="rotate(14 89 93.5)"
                fill={`url(#${idPaw})`}
                stroke="#C9B09A"
                strokeWidth="0.9"
              />
            </g>
          </>
        )}

        {/* Cozy floating Zzz bubbles when offline or sleeping */}
        {isAsleep && !reducedMotion && size !== 'xs' && (
          <g>
            <text
              x="89"
              y="32"
              fill="#D4C2B2"
              fontSize="13"
              fontFamily="ui-rounded, system-ui, sans-serif"
              fontWeight="700"
              className="eya-sleep-z"
            >
              z
            </text>
            <text
              x="98"
              y="22"
              fill="#B9A698"
              fontSize="10"
              fontFamily="ui-rounded, system-ui, sans-serif"
              fontWeight="700"
              className="eya-sleep-z"
              style={{ animationDelay: '0.9s' }}
            >
              z
            </text>
          </g>
        )}
        {/* Subtle micro-reaction glints (nod checkmark, wince spark, curious ?, celebrate star) */}
        {reaction && size !== 'xs' && (
          <g aria-hidden="true">
            {reaction === 'nod' && (
              <path
                d="M91 27.5L95 31.5L103 22.5"
                stroke="#34D399"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            {reaction === 'wince' && (
              <g>
                <line x1="94" y1="21" x2="98" y2="27" stroke="#F87171" strokeWidth="2.6" strokeLinecap="round" />
                <line x1="101" y1="26" x2="105" y2="29" stroke="#F87171" strokeWidth="2.2" strokeLinecap="round" />
              </g>
            )}
            {reaction === 'celebrate' && (
              <path
                d="M96 18L98 23.5L103.5 25.5L98 27.5L96 33L94 27.5L88.5 25.5L94 23.5L96 18Z"
                fill="#FFD699"
              />
            )}
            {reaction === 'curious' && (
              <text
                x="93"
                y="31"
                fill="#FCD34D"
                fontSize="15"
                fontFamily="ui-rounded, system-ui, sans-serif"
                fontWeight="700"
              >
                ?
              </text>
            )}
          </g>
        )}
        {/* Context-sensitive visual gesture accessories triggered by chat keywords */}
        {gesture && size !== 'xs' && (
          <g
            key={`gesture-${gesture}-${gestureNonce}`}
            aria-hidden="true"
            data-eya-gesture-accessory={gesture}
          >
            {/* 'idea': Glowing cozy 3D lightbulb floating above Eya with sunburst rays */}
            {gesture === 'idea' && (
              <g className={!reducedMotion ? 'eya-gesture-pop' : ''}>
                <circle cx="96" cy="18" r="15" fill="#FDE047" opacity="0.22" />
                {/* Sunburst rays */}
                <g stroke="#FBBF24" strokeWidth="1.9" strokeLinecap="round">
                  <line x1="96" y1="0" x2="96" y2="3.2" />
                  <line x1="82.5" y1="7" x2="85" y2="9.2" />
                  <line x1="109.5" y1="7" x2="107" y2="9.2" />
                  <line x1="80" y1="18" x2="83.2" y2="18" />
                  <line x1="108.8" y1="18" x2="112" y2="18" />
                </g>
                {/* Warm glowing glass bulb */}
                <path
                  d="M96 6.5C90.6 6.5 86.4 10.6 86.4 15.8C86.4 19.2 88.2 21.8 90.3 23.8C91.1 24.5 91.6 25.5 91.8 26.6H100.2C100.4 25.5 100.9 24.5 101.7 23.8C103.8 21.8 105.6 19.2 105.6 15.8C105.6 10.6 101.4 6.5 96 6.5Z"
                  fill="#FEF08A"
                  stroke="#F59E0B"
                  strokeWidth="1.3"
                />
                {/* Glossy highlight + glowing filament */}
                <ellipse cx="92.5" cy="13.2" rx="2.4" ry="4" transform="rotate(-18 92.5 13.2)" fill="#FFFFFF" opacity="0.72" />
                <path d="M93.5 19.5C94.3 17.6 97.7 17.6 98.5 19.5" stroke="#EA580C" strokeWidth="1.4" strokeLinecap="round" fill="none" />
                {/* Screw cap base */}
                <rect x="92" y="26.5" width="8" height="3.2" rx="1.4" fill="#A8A29E" stroke="#78716C" strokeWidth="0.8" />
                <path d="M93.8 29.8H98.2L97.4 31.6H94.6L93.8 29.8Z" fill="#78716C" />
              </g>
            )}

            {/* 'cool': Sleek glossy 3D sunglasses sliding onto Eya's visor */}
            {gesture === 'cool' && (
              <g
                className={!reducedMotion ? 'eya-gesture-drop' : ''}
                style={{
                  transform: `translate(${(faceShift.x * 0.9).toFixed(2)}px, ${(faceShift.y * 0.9).toFixed(2)}px)`,
                }}
              >
                {/* Frame arms */}
                <path d="M29.5 55.5L35 55.5" stroke="#18181B" strokeWidth="2.8" strokeLinecap="round" />
                <path d="M85 55.5L90.5 55.5" stroke="#18181B" strokeWidth="2.8" strokeLinecap="round" />
                {/* Left dark smoked lens */}
                <path
                  d="M34 53.2C34 51.4 35.6 50.2 38 50.2H54.5C56.7 50.2 58 51.6 57.6 54L56.4 61.6C55.9 64.5 53.5 66.5 50.3 66.5H41.4C37.9 66.5 35.2 64.2 34.7 60.8L34 53.2Z"
                  fill="#18181B"
                  stroke="#F59E0B"
                  strokeWidth="1.25"
                />
                {/* Right dark smoked lens */}
                <path
                  d="M62.4 54C62 51.6 63.3 50.2 65.5 50.2H82C84.4 50.2 86 51.4 86 53.2L85.3 60.8C84.8 64.2 82.1 66.5 78.6 66.5H69.7C66.5 66.5 64.1 64.5 63.6 61.6L62.4 54Z"
                  fill="#18181B"
                  stroke="#F59E0B"
                  strokeWidth="1.25"
                />
                {/* Nose bridge */}
                <path d="M57 54.5C58.8 53 61.2 53 63 54.5" stroke="#F59E0B" strokeWidth="1.9" strokeLinecap="round" fill="none" />
                {/* Diagonal crisp glossy lens reflections */}
                <path d="M39.5 52.6L45 52.6L40.8 63.5L37.8 63.5L39.5 52.6Z" fill="#FFFFFF" opacity="0.34" />
                <path d="M68 52.6L73.5 52.6L69.3 63.5L66.3 63.5L68 52.6Z" fill="#FFFFFF" opacity="0.34" />
                {/* Cool corner glint star */}
                <path
                  d="M84.5 46L85.8 49L88.8 50.3L85.8 51.6L84.5 54.6L83.2 51.6L80.2 50.3L83.2 49L84.5 46Z"
                  fill="#FEF08A"
                />
              </g>
            )}

            {/* 'love': Soft glossy floating blush hearts */}
            {gesture === 'love' && (
              <g className={!reducedMotion ? 'eya-gesture-float' : ''}>
                <path
                  d="M95 27.5C95 27.5 85.5 21.8 85.5 15.8C85.5 12.8 87.9 10.6 90.7 10.6C92.6 10.6 94.2 11.6 95 13.1C95.8 11.6 97.4 10.6 99.3 10.6C102.1 10.6 104.5 12.8 104.5 15.8C104.5 21.8 95 27.5 95 27.5Z"
                  fill="#FB7185"
                  stroke="#FFE4E6"
                  strokeWidth="1.1"
                />
                <circle cx="90.5" cy="14.5" r="1.7" fill="#FFFFFF" opacity="0.65" />
                <path
                  d="M22.5 29C22.5 29 17 25.7 17 22.2C17 20.4 18.4 19.2 20 19.2C21.1 19.2 22 19.8 22.5 20.6C23 19.8 23.9 19.2 25 19.2C26.6 19.2 28 20.4 28 22.2C28 25.7 22.5 29 22.5 29Z"
                  fill="#FDA4AF"
                />
              </g>
            )}

            {/* 'music': Floating musical notes drifting from Eya's plush headphones */}
            {gesture === 'music' && (
              <g className={!reducedMotion ? 'eya-gesture-float' : ''}>
                <path
                  d="M95 25V12.5L105 10V22.5"
                  stroke="#FB923C"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
                <ellipse cx="92.5" cy="25.5" rx="3.4" ry="2.5" transform="rotate(-16 92.5 25.5)" fill="#F97316" />
                <ellipse cx="102.5" cy="23" rx="3.4" ry="2.5" transform="rotate(-16 102.5 23)" fill="#FB923C" />
                <path d="M22 27V18.5L27 17" stroke="#F59E0B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                <ellipse cx="20" cy="27.5" rx="2.7" ry="2" transform="rotate(-15 20 27.5)" fill="#F59E0B" />
              </g>
            )}

            {/* 'spark': Twinkling golden magic stars around Eya */}
            {gesture === 'spark' && (
              <g className={!reducedMotion ? 'eya-gesture-pop' : ''}>
                <path
                  d="M96 8L98.6 15.4L106 18L98.6 20.6L96 28L93.4 20.6L86 18L93.4 15.4L96 8Z"
                  fill="#FDE047"
                  stroke="#F59E0B"
                  strokeWidth="0.9"
                />
                <path
                  d="M23 17L24.7 21.3L29 23L24.7 24.7L23 29L21.3 24.7L17 23L21.3 21.3L23 17Z"
                  fill="#FCD34D"
                />
                <circle cx="84" cy="11" r="1.8" fill="#FEF08A" />
              </g>
            )}

            {/* 'coffee': Steaming cozy warm latte cup beside Eya */}
            {gesture === 'coffee' && (
              <g className={!reducedMotion ? 'eya-gesture-pop' : ''}>
                <path d="M92 12.5C91 10.5 93 9.2 92 7.2" stroke="#D6C2B0" strokeWidth="1.5" strokeLinecap="round" fill="none" />
                <path d="M97 12C96 10 98 8.7 97 6.7" stroke="#D6C2B0" strokeWidth="1.5" strokeLinecap="round" fill="none" />
                <rect x="88" y="15" width="13" height="12" rx="3" fill="#FFF8F0" stroke="#C8A88C" strokeWidth="1.2" />
                <path d="M101 17.5H103.2C104.7 17.5 105.5 18.7 105.5 20.2C105.5 21.7 104.7 22.9 103.2 22.9H101" stroke="#C8A88C" strokeWidth="1.4" fill="none" />
                <rect x="89.5" y="16.5" width="10" height="2.4" rx="1.2" fill="#B45309" opacity="0.7" />
              </g>
            )}
          </g>
        )}
        </g>
      </g>
    </svg>
  );

  if (!interactive) {
    return (
      <div ref={rootRef} className={`inline-flex items-center justify-center shrink-0 ${className}`}>
        {svgCharacter}
      </div>
    );
  }

  return (
    <div ref={rootRef} className={`relative inline-flex items-center gap-3 ${className}`}>
      <div className="relative inline-flex items-center justify-center">
        {/* Soft warm ambient cushion glow behind large Eya */}
        {size === 'lg' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-1 rounded-full blur-xl transition-opacity duration-300"
            style={{
              background:
                effectiveMood === 'error'
                  ? 'radial-gradient(circle, rgba(239,68,68,0.22) 0%, transparent 72%)'
                  : effectiveMood === 'approval'
                  ? 'radial-gradient(circle, rgba(245,158,11,0.24) 0%, transparent 72%)'
                  : 'radial-gradient(circle, rgba(255,176,120,0.28) 0%, transparent 72%)',
              opacity: effectiveMood === 'offline' ? 0.25 : hovered || poked ? 1 : 0.72,
            }}
          />
        )}

        <motion.button
          type="button"
          onClick={handlePoke}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          whileHover={reducedMotion ? undefined : { scale: 1.06 }}
          whileTap={reducedMotion ? undefined : { scaleX: 1.1, scaleY: 0.88, y: 2 }}
          animate={
            poked && !reducedMotion
              ? {
                  scaleX: [1, 1.12, 0.93, 1.04, 1],
                  scaleY: [1, 0.86, 1.09, 0.97, 1],
                  y: [0, 2, -7, 0],
                }
              : effectiveMood === 'error' && !reducedMotion
              ? { x: [0, -3.5, 3.5, -2, 0] }
              : { scaleX: 1, scaleY: 1, y: 0, x: 0 }
          }
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          aria-label={`${COPILOT_NAME} (${effectiveMood}) — click to interact`}
          title={`Give ${COPILOT_NAME} a headpat`}
          className="relative inline-flex items-center justify-center rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        >
          <div style={tiltStyle}>{svgCharacter}</div>
        </motion.button>

        {/* Cozy floating sparkle / heart reaction burst when patted */}
        <AnimatePresence>
          {poked && !reducedMotion && isDetailed && (
            <motion.div
              key={`burst-${pokeNonce}`}
              aria-hidden="true"
              initial={{ opacity: 0, y: 4, scale: 0.65 }}
              animate={{ opacity: [0, 1, 1, 0], y: -22, scale: 1.05 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-none absolute -top-1 right-1 flex items-center gap-1 select-none"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path
                  d="M8 13.5C8 13.5 2.5 9.8 2.5 5.8C2.5 3.9 4 2.5 5.8 2.5C6.9 2.5 7.6 3.1 8 3.9C8.4 3.1 9.1 2.5 10.2 2.5C12 2.5 13.5 3.9 13.5 5.8C13.5 9.8 8 13.5 8 13.5Z"
                  fill="#FF8FA3"
                />
              </svg>
              {tapStreak >= 3 && (
                <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
                  <path
                    d="M6 0.5L7.3 4.7L11.5 6L7.3 7.3L6 11.5L4.7 7.3L0.5 6L4.7 4.7L6 0.5Z"
                    fill="#FFD699"
                  />
                </svg>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {showSpeechBubble && quip && (
          <motion.div
            key="eya-speech-bubble"
            role="status"
            initial={{ opacity: 0, x: -5, scale: 0.94 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -4, scale: 0.95 }}
            transition={{ duration: reducedMotion ? 0.01 : 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-[235px] px-3 py-2 rounded-2xl rounded-bl-sm border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[11.5px] text-[var(--text-primary)] leading-snug shadow-md"
          >
            {quip}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
