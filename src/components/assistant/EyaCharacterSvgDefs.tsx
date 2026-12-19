import React from 'react';

export interface EyaCharacterSvgDefsProps {
  idBody: string;
  idBodyBounce: string;
  idBodySpec: string;
  idBezel: string;
  idVisor: string;
  idVisorGlare: string;
  idEarL: string;
  idEarR: string;
  idScarf: string;
  idPaw: string;
  idOrb: string;
  idHalo: string;
  idCheek: string;
  idFloor: string;
  idSoftDrop: string;
  lanternCore: string;
  lanternRim: string;
}

export const EyaCharacterSvgDefs: React.FC<EyaCharacterSvgDefsProps> = ({
  idBody,
  idBodyBounce,
  idBodySpec,
  idBezel,
  idVisor,
  idVisorGlare,
  idEarL,
  idEarR,
  idScarf,
  idPaw,
  idOrb,
  idHalo,
  idCheek,
  idFloor,
  idSoftDrop,
  lanternCore,
  lanternRim,
}) => {
  return (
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
  );
};
