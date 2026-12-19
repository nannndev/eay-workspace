import React, { useEffect } from 'react';
import * as d3 from 'd3';
import {
  DAG_NODE_HEIGHT,
  DAG_NODE_WIDTH,
  DagLayoutResult,
  ForcePresetTargetLayout,
  isForceLayoutPreset,
} from '../../lib/tasks/dagLayout';
import { ForceSimLink, ForceSimNode } from '../../lib/tasks/taskDependencyGraphConstants';
import type { GraphLayoutMode } from '../../components/tasks/dependencyGraph/TaskDependencyGraph';

interface UseTaskDependencyGraphForceSimArgs {
  layoutMode: GraphLayoutMode;
  dagLayout: DagLayoutResult;
  presetTargets: ForcePresetTargetLayout | null;
  simResetSeed: number;
  simulationRef: React.MutableRefObject<d3.Simulation<ForceSimNode, ForceSimLink> | null>;
  setForcePositions: React.Dispatch<React.SetStateAction<Map<string, { x: number; y: number }>>>;
}

export function useTaskDependencyGraphForceSim({
  layoutMode,
  dagLayout,
  presetTargets,
  simResetSeed,
  simulationRef,
  setForcePositions,
}: UseTaskDependencyGraphForceSimArgs): void {
  // Run D3 Force Simulation tailored to the selected force-directed layout preset
  useEffect(() => {
    if (!isForceLayoutPreset(layoutMode) || !presetTargets) {
      simulationRef.current?.stop();
      simulationRef.current = null;
      return;
    }

    const simNodes: ForceSimNode[] = dagLayout.nodes.map((n) => {
      const target = presetTargets.targets.get(n.task.id);
      const tx = target ? target.x : n.x + n.width / 2;
      const ty = target ? target.y : n.y + n.height / 2;
      return {
        id: n.task.id,
        layer: n.layer,
        targetX: tx,
        targetY: ty,
        ringRadius: target?.ringRadius,
        x: tx,
        y: ty,
      };
    });

    const simLinks: ForceSimLink[] = dagLayout.edges.map((e) => ({
      id: e.id,
      source: e.fromId,
      target: e.toId,
      resolved: e.resolved,
    }));

    const collideRadius = Math.hypot(DAG_NODE_WIDTH, DAG_NODE_HEIGHT) * 0.53;
    const simulation = d3.forceSimulation<ForceSimNode>(simNodes).alphaDecay(0.05);

    if (layoutMode === 'force-tree') {
      simulation
        .force(
          'link',
          d3
            .forceLink<ForceSimNode, ForceSimLink>(simLinks)
            .id((d) => d.id)
            .distance(DAG_NODE_WIDTH + 96)
            .strength(0.5)
        )
        .force('charge', d3.forceManyBody<ForceSimNode>().strength(-620))
        .force('collide', d3.forceCollide<ForceSimNode>().radius(collideRadius))
        .force('x', d3.forceX<ForceSimNode>((d) => d.targetX).strength(0.76))
        .force('y', d3.forceY<ForceSimNode>((d) => d.targetY).strength(0.34));
    } else if (layoutMode === 'force-radial') {
      simulation
        .force(
          'link',
          d3
            .forceLink<ForceSimNode, ForceSimLink>(simLinks)
            .id((d) => d.id)
            .distance(220)
            .strength(0.32)
        )
        .force('charge', d3.forceManyBody<ForceSimNode>().strength(-480))
        .force('collide', d3.forceCollide<ForceSimNode>().radius(collideRadius * 0.96))
        .force(
          'radial',
          d3
            .forceRadial<ForceSimNode>(
              (d) => d.ringRadius ?? 0,
              presetTargets.centerX,
              presetTargets.centerY
            )
            .strength(0.86)
        )
        .force('x', d3.forceX<ForceSimNode>((d) => d.targetX).strength(0.24))
        .force('y', d3.forceY<ForceSimNode>((d) => d.targetY).strength(0.24));
    } else if (layoutMode === 'force-circle') {
      const radius = presetTargets.circleRadius ?? 260;
      simulation
        .force(
          'link',
          d3
            .forceLink<ForceSimNode, ForceSimLink>(simLinks)
            .id((d) => d.id)
            .distance(Math.max(220, radius * 0.85))
            .strength(0.16)
        )
        .force('charge', d3.forceManyBody<ForceSimNode>().strength(-260))
        .force('collide', d3.forceCollide<ForceSimNode>().radius(collideRadius * 0.94))
        .force(
          'radial',
          d3
            .forceRadial<ForceSimNode>(radius, presetTargets.centerX, presetTargets.centerY)
            .strength(0.92)
        )
        .force('x', d3.forceX<ForceSimNode>((d) => d.targetX).strength(0.55))
        .force('y', d3.forceY<ForceSimNode>((d) => d.targetY).strength(0.55));
    } else {
      // 'force-organic': natural physics clusters with gentle gravity toward center
      simulation
        .force(
          'link',
          d3
            .forceLink<ForceSimNode, ForceSimLink>(simLinks)
            .id((d) => d.id)
            .distance(DAG_NODE_WIDTH + 92)
            .strength(0.62)
        )
        .force('charge', d3.forceManyBody<ForceSimNode>().strength(-1050))
        .force('collide', d3.forceCollide<ForceSimNode>().radius(collideRadius))
        .force('center', d3.forceCenter(presetTargets.centerX, presetTargets.centerY))
        .force('x', d3.forceX<ForceSimNode>(presetTargets.centerX).strength(0.06))
        .force('y', d3.forceY<ForceSimNode>(presetTargets.centerY).strength(0.06));
    }

    // Pre-tick so initial render lands cleanly settled in the preset shape
    for (let i = 0; i < 65; i += 1) {
      simulation.tick();
    }

    const syncPositions = () => {
      const next = new Map<string, { x: number; y: number }>();
      for (const n of simNodes) {
        next.set(n.id, {
          x: n.x - DAG_NODE_WIDTH / 2,
          y: n.y - DAG_NODE_HEIGHT / 2,
        });
      }
      setForcePositions(next);
    };

    syncPositions();
    simulation.on('tick', syncPositions);
    simulationRef.current = simulation;

    return () => {
      simulation.stop();
      simulationRef.current = null;
    };
  }, [layoutMode, dagLayout, presetTargets, simResetSeed]);
}
