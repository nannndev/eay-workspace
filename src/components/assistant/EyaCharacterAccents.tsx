import React from 'react';
import type { EyaMood } from '../../lib/assistant/eyaCharacterData';
import type { EyaGesture, EyaReaction } from '../../lib/workspace/eyaReactions';

export interface EyaCharacterAccentsProps {
  idPaw: string;
  isDetailed: boolean;
  reducedMotion: boolean;
  effectiveMood: EyaMood;
  isAsleep: boolean;
  hovered: boolean;
  size: 'xs' | 'sm' | 'md' | 'lg';
  reaction: EyaReaction | null;
  gesture: EyaGesture | null;
  gestureNonce: number;
  faceShift: { x: number; y: number };
}

export const EyaCharacterAccents: React.FC<EyaCharacterAccentsProps> = ({
  idPaw,
  isDetailed,
  reducedMotion,
  effectiveMood,
  isAsleep,
  hovered,
  size,
  reaction,
  gesture,
  gestureNonce,
  faceShift,
}) => {
  return (
    <>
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
    </>
  );
};
