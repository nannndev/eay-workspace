import React from 'react';

interface QuotaCircleProps {
  pct: number | null;
  color: string;
  size?: number;
  strokeWidth?: number;
  dashed?: boolean;
}

export const QuotaCircle: React.FC<QuotaCircleProps> = ({
  pct,
  color,
  size = 18,
  strokeWidth = 2.2,
  dashed = false,
}) => {
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const fillRatio = pct === null ? 1 : Math.max(0.04, Math.min(1, pct / 100));
  const dashOffset = c * (1 - fillRatio);

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="-rotate-90 shrink-0"
      aria-hidden="true"
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--border-strong)"
        strokeWidth={strokeWidth}
        opacity={0.45}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={dashed ? '2.5 2.5' : c}
        strokeDashoffset={dashed ? 0 : dashOffset}
        style={{ transition: 'stroke-dashoffset 0.35s ease, stroke 0.25s ease' }}
      />
    </svg>
  );
};
