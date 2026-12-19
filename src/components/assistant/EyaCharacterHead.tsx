import React from 'react';
import type { EyaMood } from '../../lib/assistant/eyaCharacterData';

export interface EyaCharacterHeadProps {
  idScarf: string;
  idHalo: string;
  idOrb: string;
  idEarL: string;
  idEarR: string;
  idBody: string;
  idBodyBounce: string;
  idBodySpec: string;
  idSoftDrop: string;
  idBezel: string;
  idVisor: string;
  idVisorGlare: string;
  poked: boolean;
  hovered: boolean;
  effectiveMood: EyaMood;
  isAsleep: boolean;
  reducedMotion: boolean;
  isDetailed: boolean;
  earShift: { x: number; y: number };
  faceShift: { x: number; y: number };
}

export const EyaCharacterHead: React.FC<EyaCharacterHeadProps> = ({
  idScarf,
  idHalo,
  idOrb,
  idEarL,
  idEarR,
  idBody,
  idBodyBounce,
  idBodySpec,
  idSoftDrop,
  idBezel,
  idVisor,
  idVisorGlare,
  poked,
  hovered,
  effectiveMood,
  isAsleep,
  reducedMotion,
  isDetailed,
  earShift,
  faceShift,
}) => {
  return (
    <>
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
    </>
  );
};
