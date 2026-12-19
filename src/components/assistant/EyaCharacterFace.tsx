import React from 'react';
import type { EyaMood } from '../../lib/assistant/eyaCharacterData';

export interface EyaCharacterFaceProps {
  idCheek: string;
  faceShift: { x: number; y: number };
  reducedMotion: boolean;
  effectiveMood: EyaMood;
  hovered: boolean;
  poked: boolean;
  isAsleep: boolean;
  eyeMain: string;
  eyeGlow: string;
}

export const EyaCharacterFace: React.FC<EyaCharacterFaceProps> = ({
  idCheek,
  faceShift,
  reducedMotion,
  effectiveMood,
  hovered,
  poked,
  isAsleep,
  eyeMain,
  eyeGlow,
}) => {
  return (
    <>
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
    </>
  );
};
