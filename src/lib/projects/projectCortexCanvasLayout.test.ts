import { describe, expect, it } from 'vitest';
import type { CortexGraphNode } from './cortexModel';
import {
  buildCurvedEdgePath,
  CLUSTER_CENTERS,
  clusterBucketForKind,
  computeDeterministicTarget,
  nodeRadius,
  ORBIT_RADII,
} from './projectCortexCanvasLayout';

const node = (over: Partial<CortexGraphNode>) =>
  ({ id: 'n', kind: 'fact', tokens: 0, pinned: false, orbit: 'working', ...over }) as CortexGraphNode;

describe('projectCortexCanvasLayout', () => {
  it('buckets kinds into clusters', () => {
    expect(clusterBucketForKind('decision')).toBe('decisions');
    expect(clusterBucketForKind('rule')).toBe('conventions');
    expect(clusterBucketForKind('file')).toBe('work');
    expect(clusterBucketForKind('fact')).toBe('episodic');
  });

  it('sizes the nucleus fixed and boosts pinned nodes', () => {
    expect(nodeRadius(node({ kind: 'nucleus' }))).toBe(36);
    expect(nodeRadius(node({ pinned: true }))).toBe(nodeRadius(node({})) + 4);
  });

  it('places nodes on their orbit ring and the nucleus at the origin', () => {
    const targets = computeDeterministicTarget(
      [node({ id: 'core', kind: 'nucleus', orbit: 'core' }), node({ id: 'a', orbit: 'pinned' })],
      'orbit'
    );
    expect(targets.get('core')).toEqual({ x: 0, y: 0, r: 0 });
    const a = targets.get('a')!;
    expect(a.r).toBe(ORBIT_RADII.pinned);
    expect(Math.hypot(a.x, a.y)).toBeCloseTo(ORBIT_RADII.pinned);
  });

  it('places a lone cluster node at its cluster center', () => {
    const targets = computeDeterministicTarget([node({ id: 'd', kind: 'decision' })], 'clusters');
    const c = CLUSTER_CENTERS.decisions;
    expect(targets.get('d')).toEqual({ x: c.x, y: c.y, r: Math.hypot(c.x, c.y) });
  });

  it('builds a quadratic edge path', () => {
    expect(buildCurvedEdgePath(0, 0, 10, 0, 0.1)).toBe('M 0 0 Q 5 1 10 0');
  });
});
