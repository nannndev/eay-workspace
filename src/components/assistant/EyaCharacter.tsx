import React, { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { EyaGesture, EyaReaction } from '../../lib/workspace/eyaReactions';
import {
  ASCII_FACES,
  ASCII_GESTURE_BADGES,
  ASCII_REACTION_FACES,
  REACTION_CLASS,
  pickReactionQuip,
  type EyaMood,
} from '../../lib/assistant/eyaCharacterData';
import { EyaCharacterSvgDefs } from './EyaCharacterSvgDefs';
import { EyaCharacterHead } from './EyaCharacterHead';
import { EyaCharacterFace } from './EyaCharacterFace';
import { EyaCharacterAccents } from './EyaCharacterAccents';
import { EyaCharacterPokeBurst } from './EyaCharacterPokeBurst';

export type { EyaMood };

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
      <EyaCharacterSvgDefs
        idBody={idBody}
        idBodyBounce={idBodyBounce}
        idBodySpec={idBodySpec}
        idBezel={idBezel}
        idVisor={idVisor}
        idVisorGlare={idVisorGlare}
        idEarL={idEarL}
        idEarR={idEarR}
        idScarf={idScarf}
        idPaw={idPaw}
        idOrb={idOrb}
        idHalo={idHalo}
        idCheek={idCheek}
        idFloor={idFloor}
        idSoftDrop={idSoftDrop}
        lanternCore={lanternCore}
        lanternRim={lanternRim}
      />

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
        <EyaCharacterHead
          idScarf={idScarf}
          idHalo={idHalo}
          idOrb={idOrb}
          idEarL={idEarL}
          idEarR={idEarR}
          idBody={idBody}
          idBodyBounce={idBodyBounce}
          idBodySpec={idBodySpec}
          idSoftDrop={idSoftDrop}
          idBezel={idBezel}
          idVisor={idVisor}
          idVisorGlare={idVisorGlare}
          poked={poked}
          hovered={hovered}
          effectiveMood={effectiveMood}
          isAsleep={isAsleep}
          reducedMotion={reducedMotion}
          isDetailed={isDetailed}
          earShift={earShift}
          faceShift={faceShift}
        />

        <EyaCharacterFace
          idCheek={idCheek}
          faceShift={faceShift}
          reducedMotion={reducedMotion}
          effectiveMood={effectiveMood}
          hovered={hovered}
          poked={poked}
          isAsleep={isAsleep}
          eyeMain={eyeMain}
          eyeGlow={eyeGlow}
        />

        <EyaCharacterAccents
          idPaw={idPaw}
          isDetailed={isDetailed}
          reducedMotion={reducedMotion}
          effectiveMood={effectiveMood}
          isAsleep={isAsleep}
          hovered={hovered}
          size={size}
          reaction={reaction}
          gesture={gesture}
          gestureNonce={gestureNonce}
          faceShift={faceShift}
        />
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

        <EyaCharacterPokeBurst
          poked={poked}
          reducedMotion={reducedMotion}
          isDetailed={isDetailed}
          pokeNonce={pokeNonce}
          tapStreak={tapStreak}
        />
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
