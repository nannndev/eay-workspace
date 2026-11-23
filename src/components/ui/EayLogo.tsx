import React from 'react';

interface EayLogoProps {
  size?: number;
  terminal?: boolean;
  framed?: boolean;
  className?: string;
}

/**
 * Custom Eay Workspace brand mark:
 * An architectural geometric "E" gateway frame with an accent routing beacon node.
 * Automatically adapts to every active theme (Deep Dark, Dark + Pastel, Light, Terminal, Custom).
 */
export const EayLogo: React.FC<EayLogoProps> = ({
  size = 24,
  terminal = false,
  framed = true,
  className = '',
}) => {
  const cornerRadius = terminal ? 3 : 8;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {framed && (
        <>
          <rect
            x="1.5"
            y="1.5"
            width="29"
            height="29"
            rx={cornerRadius}
            fill="var(--bg-elevated)"
            stroke="var(--border-strong)"
            strokeWidth="1.25"
          />
          <rect
            x="3"
            y="3"
            width="26"
            height="26"
            rx={Math.max(1.5, cornerRadius - 1.5)}
            fill="var(--accent-soft)"
            opacity="0.35"
          />
        </>
      )}

      {/* Top & bottom architectural "E" gateway rails */}
      <path
        d="M10.25 10.25 H22 M10.25 10.25 V21.75 H22"
        stroke="var(--text-primary)"
        strokeWidth="2.35"
        strokeLinecap={terminal ? 'square' : 'round'}
        strokeLinejoin={terminal ? 'miter' : 'round'}
      />

      {/* Central routing signal bar */}
      <path
        d="M10.25 16 H18.2"
        stroke="var(--accent)"
        strokeWidth="2.35"
        strokeLinecap={terminal ? 'square' : 'round'}
      />

      {/* Gateway routing diamond node */}
      <polygon
        points="21.6,13.15 24.45,16 21.6,18.85 18.75,16"
        fill="var(--accent)"
      />
    </svg>
  );
};
