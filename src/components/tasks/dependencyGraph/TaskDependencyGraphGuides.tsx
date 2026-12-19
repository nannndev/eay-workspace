import React from 'react';
import { DAG_COL_GAP, DAG_NODE_WIDTH, DAG_PAD, DagLayoutResult, ForcePresetTargetLayout } from '../../../lib/tasks/dagLayout';
import type { GraphLayoutMode } from './TaskDependencyGraph';

interface TaskDependencyGraphGuidesProps {
  layoutMode: GraphLayoutMode;
  dagLayout: DagLayoutResult;
  presetTargets: ForcePresetTargetLayout | null;
}

export const TaskDependencyGraphGuides: React.FC<TaskDependencyGraphGuidesProps> = ({
  layoutMode,
  dagLayout,
  presetTargets,
}) => {
  return (
    <>
      {/* Subtle Wave Column Headers in DAG mode */}
      {layoutMode === 'dag' &&
        dagLayout.layers.map((layer) => {
          const x = DAG_PAD + layer * (DAG_NODE_WIDTH + DAG_COL_GAP);
          return (
            <g key={layer} transform={`translate(${x}, ${DAG_PAD - 8})`}>
              <text
                x={0}
                y={0}
                fill="var(--text-muted)"
                fontSize={10.5}
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                letterSpacing="0.04em"
              >
                {layer === 0 ? 'WAVE 1 · ENTRY' : `WAVE ${layer + 1}`}
              </text>
              <line
                x1={0}
                y1={8}
                x2={DAG_NODE_WIDTH}
                y2={8}
                stroke="var(--border-subtle)"
                strokeWidth={1}
                strokeDasharray="2 3"
              />
            </g>
          );
        })}

      {/* Subtle Concentric Orbital Guides in Radial Preset */}
      {layoutMode === 'force-radial' && presetTargets && (
        <g className="pointer-events-none" data-layout-guides="radial">
          {presetTargets.rings.map((ring) => (
            <g key={ring.layer}>
              <circle
                cx={presetTargets.centerX}
                cy={presetTargets.centerY}
                r={ring.radius}
                fill="none"
                stroke="var(--border-subtle)"
                strokeWidth={1}
                strokeDasharray="4 6"
                opacity={0.75}
              />
              <text
                x={presetTargets.centerX}
                y={presetTargets.centerY - ring.radius - 8}
                textAnchor="middle"
                fill="var(--text-muted)"
                fontSize={10}
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                opacity={0.72}
              >
                {ring.layer === 0 ? 'Wave 1' : `Wave ${ring.layer + 1}`}
              </text>
            </g>
          ))}
        </g>
      )}

      {/* Subtle Perimeter Ring Guide in Circle Preset */}
      {layoutMode === 'force-circle' && presetTargets?.circleRadius && (
        <g className="pointer-events-none" data-layout-guides="circle">
          <circle
            cx={presetTargets.centerX}
            cy={presetTargets.centerY}
            r={presetTargets.circleRadius}
            fill="none"
            stroke="var(--border-subtle)"
            strokeWidth={1}
            strokeDasharray="4 6"
            opacity={0.75}
          />
        </g>
      )}
    </>
  );
};
