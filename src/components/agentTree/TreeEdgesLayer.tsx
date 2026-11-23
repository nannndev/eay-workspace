import React from 'react';
import {
  buildCubicBezierGeometry,
  LayoutOrientation,
  PositionedEdge,
} from '../../lib/agentTree/layout';

interface TreeEdgesLayerProps {
  width: number;
  height: number;
  edges: PositionedEdge[];
  orientation: LayoutOrientation;
  lineageIds: Set<string> | null;
}

export const TreeEdgesLayer: React.FC<TreeEdgesLayerProps> = ({
  width,
  height,
  edges,
  orientation,
  lineageIds,
}) => {
  return (
    <svg
      width={width}
      height={height}
      className="absolute inset-0 pointer-events-none overflow-visible"
    >
      <defs>
        <filter id="eay-edge-glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {edges.map((edge) => {
        const { d, midX, midY } = buildCubicBezierGeometry(edge.from, edge.to, orientation);
        const isWorking = edge.state === 'working';
        const isApproval = edge.state === 'approval';
        const isCompleted = edge.state === 'completed';
        const isFailed = edge.state === 'failed' || edge.state === 'cancelled';
        const isIdle = edge.state === 'idle';

        const inLineage =
          !lineageIds ||
          (lineageIds.has(edge.from.node.id) && lineageIds.has(edge.to.node.id));

        const strokeColor = isApproval
          ? '#f59e0b'
          : isWorking
          ? 'var(--accent)'
          : isCompleted
          ? '#22c55e'
          : isFailed
          ? '#ef4444'
          : 'var(--border-strong)';

        return (
          <g key={edge.id} style={{ opacity: inLineage ? 1 : 0.22 }}>
            {(isWorking || isApproval) && (
              <path
                d={d}
                fill="none"
                stroke={strokeColor}
                strokeWidth="5"
                strokeOpacity="0.16"
                filter="url(#eay-edge-glow)"
              />
            )}

            <path
              d={d}
              fill="none"
              stroke={strokeColor}
              strokeWidth={isWorking || isApproval ? '1.85' : '1.25'}
              strokeOpacity={isIdle ? '0.65' : isCompleted ? '0.65' : '0.92'}
              strokeDasharray={isIdle ? '4 5' : isApproval ? '6 5' : undefined}
              className={isApproval ? 'animate-tree-flow' : undefined}
            />

            {isWorking && (
              <>
                <circle r="3.2" fill="var(--accent)" filter="url(#eay-edge-glow)">
                  <animateMotion dur="1.65s" repeatCount="indefinite" path={d} />
                </circle>
                <circle r="2.2" fill="var(--accent)" opacity="0.65">
                  <animateMotion
                    dur="1.65s"
                    begin="0.82s"
                    repeatCount="indefinite"
                    path={d}
                  />
                </circle>
              </>
            )}

            {(isWorking || isApproval) && (
              <g transform={`translate(${midX}, ${midY})`}>
                <rect
                  x="-40"
                  y="-9"
                  width="80"
                  height="18"
                  rx="4"
                  fill="var(--bg-surface)"
                  stroke={strokeColor}
                  strokeWidth="0.9"
                  strokeOpacity="0.6"
                />
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize="9"
                  fontFamily="var(--font-mono)"
                  fill={isApproval ? '#f59e0b' : 'var(--text-secondary)'}
                >
                  {edge.phase.replace(/_/g, ' ').slice(0, 12)}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
};
