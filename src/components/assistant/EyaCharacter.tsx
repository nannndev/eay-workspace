import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';

export type EyaMood =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'approval'
  | 'happy'
  | 'error'
  | 'offline';

export interface EyaCharacterProps {
  mood?: EyaMood;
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
  xs: 18,
  sm: 28,
  md: 44,
  lg: 68,
};

const ASCII_FACES: Record<EyaMood, string> = {
  idle: '[^‿^]',
  listening: '[•_•]',
  thinking: '[◉_◉]',
  approval: '[!_!]',
  happy: '[^◡^]',
  error: '[>_<]',
  offline: '[-_-]',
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
  if (mood === 'approval') {
    return 'Waiting on your green light below!';
  }
  if (mood === 'thinking') {
    return 'Crunching tools & context right now…';
  }
  if (mood === 'error') {
    return 'Oof, hit a snag—want me to retry?';
  }
  if (tapCount >= 4) {
    return 'Hehe okay okay, I am fully charged now!';
  }
  const quips = [
    projectName ? `Keeping an eye on ${projectName}.` : 'Ready when you are!',
    'Try asking me to switch themes or inspect providers.',
    'Need a quick tour of your open tasks?',
    'Boop! Standing by at your service.',
  ];
  return quips[(tapCount - 1) % quips.length];
}

/**
 * Interactive geometric character mascot ("Eya") for the Workspace Copilot.
 * Tracks cursor gaze, blinks naturally, shifts facial expressions with real agent state,
 * reacts to clicks/pokes with micro-speech bubbles, and adapts cleanly to Fully ASCII mode.
 */
export const EyaCharacter: React.FC<EyaCharacterProps> = ({
  mood = 'idle',
  size = 'md',
  interactive = false,
  isAscii = false,
  reducedMotion = false,
  projectName,
  showSpeechBubble = false,
  className = '',
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const reactTimerRef = useRef<number | null>(null);
  const streakTimerRef = useRef<number | null>(null);

  const [gaze, setGaze] = useState({ x: 0, y: 0 });
  const [hovered, setHovered] = useState(false);
  const [poked, setPoked] = useState(false);
  const [tapStreak, setTapStreak] = useState(0);
  const [quip, setQuip] = useState<string | null>(null);

  // Effective displayed mood (brief happy/surprised override when poked while idle/listening)
  const effectiveMood: EyaMood =
    poked && (mood === 'idle' || mood === 'listening' || mood === 'happy')
      ? 'happy'
      : mood;

  // Cleanup timers
  useEffect(() => {
    return () => {
      if (reactTimerRef.current !== null) window.clearTimeout(reactTimerRef.current);
      if (streakTimerRef.current !== null) window.clearTimeout(streakTimerRef.current);
    };
  }, []);

  // Cursor eye-tracking when interactive & larger than xs
  useEffect(() => {
    if (!interactive || reducedMotion || isAscii || size === 'xs') {
      setGaze({ x: 0, y: 0 });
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
      const maxOffset = 2.6;
      const scale = Math.min(1, dist / 180) * maxOffset;
      setGaze({
        x: (dx / dist) * scale,
        y: (dy / dist) * scale,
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
    setQuip(pickReactionQuip(mood, nextStreak, projectName));

    if (reactTimerRef.current !== null) window.clearTimeout(reactTimerRef.current);
    reactTimerRef.current = window.setTimeout(() => {
      setPoked(false);
    }, 1500);

    if (streakTimerRef.current !== null) window.clearTimeout(streakTimerRef.current);
    streakTimerRef.current = window.setTimeout(() => {
      setTapStreak(0);
      setQuip(null);
    }, 3400);
  };

  // Override gaze cleanly for focused/listening states
  const eyeOffset =
    effectiveMood === 'listening'
      ? { x: gaze.x * 0.4, y: 1.8 }
      : effectiveMood === 'thinking'
      ? { x: 0, y: -1.1 }
      : gaze;

  const antennaColor =
    effectiveMood === 'error'
      ? '#ef4444'
      : effectiveMood === 'approval'
      ? '#f59e0b'
      : effectiveMood === 'offline'
      ? 'var(--text-muted)'
      : 'var(--accent)';

  const px = SIZE_PX[size];

  // Authentic interactive ASCII character representation
  if (isAscii) {
    const face = ASCII_FACES[effectiveMood];
    const asciiBody = (
      <span
        data-eya-mood={effectiveMood}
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

  const svgCharacter = (
    <svg
      width={px}
      height={px}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      data-eya-mood={effectiveMood}
      className={`shrink-0 overflow-visible ${
        !reducedMotion && (size === 'lg' || size === 'md') && effectiveMood !== 'offline'
          ? 'eya-float'
          : ''
      }`}
    >
      {/* Top Signal Antenna */}
      <g
        style={{
          transformOrigin: '32px 14px',
          transform: hovered || poked ? 'rotate(-8deg)' : effectiveMood === 'approval' ? 'rotate(8deg)' : 'rotate(0deg)',
          transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        <line
          x1="32"
          y1="14"
          x2="32"
          y2="7"
          stroke="var(--border-strong)"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        {(effectiveMood === 'thinking' || effectiveMood === 'approval') && !reducedMotion && (
          <circle
            cx="32"
            cy="5.5"
            r="3.2"
            fill={antennaColor}
            className="animate-session-health-pulse"
            style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          />
        )}
        <circle cx="32" cy="5.5" r="3.2" fill={antennaColor} />
      </g>

      {/* Left & Right Ear Fins (perk up on hover/happy, droop when offline) */}
      <g
        style={{
          transform:
            effectiveMood === 'offline'
              ? 'translateY(2px)'
              : hovered || effectiveMood === 'happy'
              ? 'translateY(-1.5px)'
              : 'translateY(0px)',
          transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        <rect
          x="5.5"
          y="27"
          width="4.5"
          height="13"
          rx="2.2"
          fill="var(--bg-elevated)"
          stroke="var(--border-strong)"
          strokeWidth="1.8"
        />
        <rect
          x="54"
          y="27"
          width="4.5"
          height="13"
          rx="2.2"
          fill="var(--bg-elevated)"
          stroke="var(--border-strong)"
          strokeWidth="1.8"
        />
      </g>

      {/* Hexagonal Chassis Shell (echoing EAY geometric identity) */}
      <path
        d="M32 13L51 22V44L32 54L13 44V22L32 13Z"
        fill="var(--bg-elevated)"
        stroke={
          effectiveMood === 'error'
            ? '#ef4444'
            : effectiveMood === 'approval'
            ? '#f59e0b'
            : hovered || poked
            ? 'var(--accent)'
            : 'var(--border-strong)'
        }
        strokeWidth="2.2"
        strokeLinejoin="round"
      />

      {/* Inner Visor Faceplate */}
      <rect
        x="17"
        y="22.5"
        width="30"
        height="21"
        rx="6"
        fill="var(--bg-canvas)"
        stroke="var(--border-subtle)"
        strokeWidth="1.4"
      />

      {/* Expressive Face Inside Visor */}
      <g
        style={{
          transform: `translate(${eyeOffset.x}px, ${eyeOffset.y}px)`,
          transition: reducedMotion ? 'none' : 'transform 110ms ease-out',
        }}
      >
        {/* Happy curved ^ ^ eyes + blush */}
        {effectiveMood === 'happy' && (
          <>
            <path
              d="M22.5 32.5C23.5 29.8 26.8 29.8 27.8 32.5"
              stroke="var(--accent)"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
            <path
              d="M36.2 32.5C37.2 29.8 40.5 29.8 41.5 32.5"
              stroke="var(--accent)"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
            <circle cx="21.5" cy="36.2" r="1.6" fill="var(--accent)" opacity="0.38" />
            <circle cx="42.5" cy="36.2" r="1.6" fill="var(--accent)" opacity="0.38" />
            <path
              d="M29 36.2C30.2 38 33.8 38 35 36.2"
              stroke="var(--text-primary)"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
          </>
        )}

        {/* Error > < worried eyes */}
        {effectiveMood === 'error' && (
          <>
            <path
              d="M23 29.5L27 32L23 34.5"
              stroke="#ef4444"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M41 29.5L37 32L41 34.5"
              stroke="#ef4444"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M29 38C30.5 36.6 33.5 36.6 35 38"
              stroke="var(--text-muted)"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </>
        )}

        {/* Offline sleepy closed eyes */}
        {effectiveMood === 'offline' && (
          <>
            <line
              x1="22.5"
              y1="32.5"
              x2="28"
              y2="32.5"
              stroke="var(--text-muted)"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <line
              x1="36"
              y1="32.5"
              x2="41.5"
              y2="32.5"
              stroke="var(--text-muted)"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <line
              x1="30"
              y1="37"
              x2="34"
              y2="37"
              stroke="var(--text-muted)"
              strokeWidth="1.5"
              strokeLinecap="round"
              opacity="0.7"
            />
          </>
        )}

        {/* Thinking focused scanning eyes */}
        {effectiveMood === 'thinking' && (
          <>
            <rect x="23" y="29.5" width="4.5" height="5" rx="2.2" fill="var(--accent)" />
            <rect x="36.5" y="29.5" width="4.5" height="5" rx="2.2" fill="var(--accent)" />
            <circle cx="29" cy="37.5" r="1.1" fill="var(--text-muted)" />
            <circle cx="32" cy="37.5" r="1.1" fill="var(--accent)" />
            <circle cx="35" cy="37.5" r="1.1" fill="var(--text-muted)" />
          </>
        )}

        {/* Approval alert eyes */}
        {effectiveMood === 'approval' && (
          <>
            <circle cx="25.5" cy="32" r="2.6" fill="#f59e0b" />
            <circle cx="38.5" cy="32" r="2.6" fill="#f59e0b" />
            <circle cx="26.3" cy="31.2" r="0.85" fill="var(--bg-canvas)" />
            <circle cx="39.3" cy="31.2" r="0.85" fill="var(--bg-canvas)" />
            <circle cx="32" cy="37.5" r="1.5" stroke="#f59e0b" strokeWidth="1.5" />
          </>
        )}

        {/* Idle / Listening expressive blinking eyes */}
        {(effectiveMood === 'idle' || effectiveMood === 'listening') && (
          <>
            <g className={!reducedMotion && effectiveMood === 'idle' ? 'eya-blink' : ''}>
              <ellipse
                cx="25.5"
                cy="31.8"
                rx={effectiveMood === 'listening' ? 2.8 : 2.5}
                ry={effectiveMood === 'listening' ? 3.2 : 2.8}
                fill="var(--accent)"
              />
              <ellipse
                cx="38.5"
                cy="31.8"
                rx={effectiveMood === 'listening' ? 2.8 : 2.5}
                ry={effectiveMood === 'listening' ? 3.2 : 2.8}
                fill="var(--accent)"
              />
              <circle cx="26.4" cy="30.8" r="0.9" fill="var(--bg-canvas)" />
              <circle cx="39.4" cy="30.8" r="0.9" fill="var(--bg-canvas)" />
            </g>
            {effectiveMood === 'listening' ? (
              <circle cx="32" cy="37.6" r="1.2" fill="var(--text-secondary)" />
            ) : (
              <path
                d="M29.5 36.8C30.8 38.1 33.2 38.1 34.5 36.8"
                stroke="var(--text-secondary)"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            )}
          </>
        )}
      </g>

      {/* Subtle floating Zzz when offline */}
      {effectiveMood === 'offline' && !reducedMotion && (size === 'md' || size === 'lg') && (
        <text
          x="47"
          y="19"
          fill="var(--text-muted)"
          fontSize="9"
          fontFamily="monospace"
          fontWeight="700"
          className="eya-sleep-z"
        >
          z
        </text>
      )}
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
      <motion.button
        type="button"
        onClick={handlePoke}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        whileHover={reducedMotion ? undefined : { scale: 1.05 }}
        whileTap={reducedMotion ? undefined : { scale: 0.92, y: 1 }}
        animate={
          poked && !reducedMotion
            ? { y: [0, -5, 0], rotate: [0, -4, 4, 0] }
            : effectiveMood === 'error' && !reducedMotion
            ? { x: [0, -3, 3, -2, 0] }
            : { y: 0, x: 0, rotate: 0 }
        }
        transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
        aria-label={`${COPILOT_NAME} (${effectiveMood}) — click to interact`}
        title={`Say hi to ${COPILOT_NAME}`}
        className="inline-flex items-center justify-center rounded-[var(--radius-base)] cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]"
      >
        {svgCharacter}
      </motion.button>

      <AnimatePresence>
        {showSpeechBubble && quip && (
          <motion.div
            key="eya-speech-bubble"
            role="status"
            initial={{ opacity: 0, x: -4, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -4, scale: 0.96 }}
            transition={{ duration: reducedMotion ? 0.01 : 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-[230px] px-2.5 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[11.5px] text-[var(--text-primary)] leading-snug shadow-sm"
          >
            {quip}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
