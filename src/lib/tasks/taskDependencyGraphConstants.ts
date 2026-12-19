import React from 'react';
import * as d3 from 'd3';
import { CircleDot, GitBranch, Network, Orbit, Workflow } from 'lucide-react';
import { ProjectTaskRecord } from '../../types/tasks';
import { GraphLayoutPreset, TaskReadinessKind } from '../../components/tasks/dagLayout';

export interface LayoutPresetOption {
  id: GraphLayoutPreset;
  label: string;
  shortLabel: string;
  group: 'deterministic' | 'force';
  description: string;
  scaleHint: string;
  icon: React.FC<{ className?: string }>;
}

export const LAYOUT_PRESETS: readonly LayoutPresetOption[] = [
  {
    id: 'dag',
    label: 'Wave DAG',
    shortLabel: 'Wave DAG',
    group: 'deterministic',
    description: 'Fixed topological columns',
    scaleHint: 'Small–medium pipelines',
    icon: Workflow,
  },
  {
    id: 'force-tree',
    label: 'Tree',
    shortLabel: 'Tree',
    group: 'force',
    description: 'Depth-guided force hierarchy',
    scaleHint: 'Multi-wave projects',
    icon: GitBranch,
  },
  {
    id: 'force-radial',
    label: 'Radial',
    shortLabel: 'Radial',
    group: 'force',
    description: 'Concentric dependency rings',
    scaleHint: 'Branching medium–large',
    icon: Orbit,
  },
  {
    id: 'force-circle',
    label: 'Circle',
    shortLabel: 'Circle',
    group: 'force',
    description: 'Ordered perimeter ring',
    scaleHint: 'Large dense graphs',
    icon: CircleDot,
  },
  {
    id: 'force-organic',
    label: 'Organic',
    shortLabel: 'Organic',
    group: 'force',
    description: 'Free force-directed clusters',
    scaleHint: 'Cluster exploration',
    icon: Network,
  },
] as const;

export interface GraphNodePos {
  id: string;
  task: ProjectTaskRecord;
  layer: number;
  x: number;
  y: number;
  width: number;
  height: number;
  readiness: TaskReadinessKind;
}

export interface ForceSimNode extends d3.SimulationNodeDatum {
  id: string;
  layer: number;
  targetX: number;
  targetY: number;
  ringRadius?: number;
  x: number;
  y: number;
}

export interface ForceSimLink extends d3.SimulationLinkDatum<ForceSimNode> {
  id: string;
  source: string | ForceSimNode;
  target: string | ForceSimNode;
  resolved: boolean;
}

export const READINESS_META: Record<
  TaskReadinessKind,
  {
    label: string;
    shortLabel: string;
    color: string;
    borderStyle: 'solid' | 'dashed';
  }
> = {
  ready_to_work: {
    label: 'Ready to work',
    shortLabel: 'Ready',
    color: 'var(--status-ok)',
    borderStyle: 'solid',
  },
  blocked: {
    label: 'Blocked',
    shortLabel: 'Blocked',
    color: 'var(--status-warn)',
    borderStyle: 'dashed',
  },
  in_progress: {
    label: 'In progress',
    shortLabel: 'Running',
    color: 'var(--accent-secondary)',
    borderStyle: 'solid',
  },
  in_review: {
    label: 'In review',
    shortLabel: 'Review',
    color: 'var(--status-warn)',
    borderStyle: 'solid',
  },
  done: {
    label: 'Done',
    shortLabel: 'Done',
    color: 'var(--status-ok)',
    borderStyle: 'solid',
  },
  cancelled: {
    label: 'Cancelled',
    shortLabel: 'Cancelled',
    color: 'var(--text-muted)',
    borderStyle: 'dashed',
  },
};

/**
 * Generates a smooth D3 horizontal cubic Bezier path between two points.
 */
export const d3HorizontalLink = d3
  .linkHorizontal<
    { source: [number, number]; target: [number, number] },
    [number, number]
  >()
  .x((d) => d[0])
  .y((d) => d[1]);
