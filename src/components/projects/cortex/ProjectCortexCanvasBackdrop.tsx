import React from 'react';
import { CortexLayoutMode } from '../../../lib/projects/cortexModel';
import { CLUSTER_CENTERS, ORBIT_RADII } from '../../../lib/projects/projectCortexCanvasLayout';

interface ProjectCortexCanvasBackdropProps {
  layoutMode: CortexLayoutMode;
}

/** Subtle orbital backdrop rings (Constellation & Orbit modes) or cluster zones (Clusters mode). */
export const ProjectCortexCanvasBackdrop: React.FC<ProjectCortexCanvasBackdropProps> = ({ layoutMode }) =>
    layoutMode !== 'clusters' ? (
      <g className="pointer-events-none">
        {(
          [
            { r: ORBIT_RADII.pinned, label: 'PINNED · ALWAYS IN CONTEXT', opacity: 0.42 },
            { r: ORBIT_RADII.working, label: 'WORKING MEMORY', opacity: 0.28 },
            { r: ORBIT_RADII.episodic, label: 'EPISODIC ARCHIVE', opacity: 0.18 },
          ] as const
        ).map((ring) => (
          <g key={ring.r}>
            <circle
              cx={0}
              cy={0}
              r={ring.r}
              fill="none"
              stroke="var(--border-strong)"
              strokeWidth={layoutMode === 'orbit' ? 1.25 : 1}
              strokeDasharray={ring.r === ORBIT_RADII.pinned ? '4 5' : '2 7'}
              strokeOpacity={layoutMode === 'orbit' ? ring.opacity + 0.14 : ring.opacity}
              className={ring.r === ORBIT_RADII.working ? 'cortex-orbit-ccw' : 'cortex-orbit-cw'}
            />
            <text
              x={0}
              y={-ring.r - 8}
              textAnchor="middle"
              fill="var(--text-muted)"
              fontSize={9.5}
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              letterSpacing="0.08em"
              opacity={0.72}
            >
              {ring.label}
            </text>
          </g>
        ))}
      </g>
    ) : (
      <g className="pointer-events-none">
        {Object.entries(CLUSTER_CENTERS).map(([key, c]) => (
          <g key={key} transform={`translate(${c.x}, ${c.y})`}>
            <circle
              cx={0}
              cy={0}
              r={146}
              fill={c.color}
              fillOpacity={0.035}
              stroke={c.color}
              strokeOpacity={0.22}
              strokeWidth={1}
              strokeDasharray="3 5"
            />
            <text
              x={0}
              y={-156}
              textAnchor="middle"
              fill="var(--text-muted)"
              fontSize={10}
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              letterSpacing="0.08em"
            >
              {c.label}
            </text>
          </g>
        ))}
      </g>
    );
