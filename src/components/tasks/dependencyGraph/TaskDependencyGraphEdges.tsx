import React from 'react';
import { CriticalPathResult, DagEdgeLayout, TaskReadinessKind } from '../../../lib/tasks/dagLayout';
import { GraphNodePos } from '../../../lib/tasks/taskDependencyGraphConstants';

interface TaskDependencyGraphEdgesProps {
  edges: Array<DagEdgeLayout & { pathD: string }>;
  showCriticalPath: boolean;
  criticalPath: CriticalPathResult;
  selectedEdgeId: string | null;
  lineage: { focusId: string; upstream: Set<string>; downstream: Set<string> } | null;
  readinessFocus: TaskReadinessKind | 'all';
  nodeById: Map<string, GraphNodePos>;
  setSelectedEdgeId: React.Dispatch<React.SetStateAction<string | null>>;
}

export const TaskDependencyGraphEdges: React.FC<TaskDependencyGraphEdgesProps> = ({
  edges,
  showCriticalPath,
  criticalPath,
  selectedEdgeId,
  lineage,
  readinessFocus,
  nodeById,
  setSelectedEdgeId,
}) => {
  return (
    <g className="dag-edges">
      {edges.map((edge) => {
        const pathD = edge.pathD;

        const isCritical = showCriticalPath && criticalPath.edgeIds.has(edge.id);
        const isEdgeSelected = selectedEdgeId === edge.id;

        const isUpstreamEdge =
          lineage &&
          (edge.toId === lineage.focusId || lineage.upstream.has(edge.toId)) &&
          (lineage.upstream.has(edge.fromId) || edge.fromId === lineage.focusId);

        const isDownstreamEdge =
          lineage &&
          (edge.fromId === lineage.focusId || lineage.downstream.has(edge.fromId)) &&
          (lineage.downstream.has(edge.toId) || edge.toId === lineage.focusId);

        const readinessMatches =
          readinessFocus === 'all' ||
          nodeById.get(edge.fromId)?.readiness === readinessFocus ||
          nodeById.get(edge.toId)?.readiness === readinessFocus;

        const dimmed =
          (showCriticalPath && !isCritical) ||
          (lineage && !isUpstreamEdge && !isDownstreamEdge && !isEdgeSelected) ||
          (!readinessMatches && !isEdgeSelected);

        const stroke = isCritical
          ? 'var(--status-err)'
          : isEdgeSelected
            ? '#38bdf8'
            : isUpstreamEdge
              ? 'var(--status-warn)'
              : edge.resolved
                ? 'var(--status-ok)'
                : isDownstreamEdge
                  ? '#38bdf8'
                  : 'var(--status-warn)';

        const marker = isCritical
          ? 'url(#d3-arrow-critical)'
          : isEdgeSelected || (isDownstreamEdge && !edge.resolved)
            ? 'url(#d3-arrow-downstream)'
            : edge.resolved
              ? 'url(#d3-arrow-resolved)'
              : 'url(#d3-arrow-blocking)';

        return (
          <g key={edge.id}>
            {/* Wide transparent hit target for easy clicking */}
            <path
              d={pathD}
              fill="none"
              stroke="transparent"
              strokeWidth={14}
              className="cursor-pointer"
              data-graph-interactive="true"
              onClick={(ev) => {
                ev.stopPropagation();
                setSelectedEdgeId((curr) => (curr === edge.id ? null : edge.id));
              }}
            />
            {/* Visible Directed Edge */}
            <path
              d={pathD}
              fill="none"
              stroke={stroke}
              strokeWidth={isCritical || isEdgeSelected || isUpstreamEdge || isDownstreamEdge ? 2.4 : 1.7}
              strokeDasharray={edge.resolved ? undefined : '5 4'}
              strokeOpacity={dimmed ? 0.15 : edge.resolved ? 0.72 : 0.9}
              markerEnd={marker}
              className="pointer-events-none transition-opacity duration-150"
            />
          </g>
        );
      })}
    </g>
  );
};
