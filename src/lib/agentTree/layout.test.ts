import { describe, expect, it } from 'vitest';
import {
  buildCubicBezierGeometry,
  classifyPhase,
  computeTidyLayout,
  GAP_X,
  NODE_W,
  ROOT_W,
  UnifiedTreeNode,
} from './layout';

const node = (id: string, children: UnifiedTreeNode[] = [], state: UnifiedTreeNode['state'] = 'working') =>
  ({ id, name: id, subtitle: '', model: 'auto', state, phase: 'thinking', children }) as UnifiedTreeNode;

describe('classifyPhase', () => {
  it.each([
    [undefined, 'idle'],
    ['awaiting_approval', 'approval'],
    ['completed', 'completed'],
    ['error', 'failed'],
    ['denied', 'cancelled'],
    ['calling_tool', 'working'],
    ['something_new', 'idle'],
  ])('%s → %s', (phase, state) => {
    expect(classifyPhase(phase)).toBe(state);
  });
});

describe('computeTidyLayout', () => {
  const tree = node('root', [node('a'), node('b', [node('b1')])], 'root');

  it('places every visible node once and links each child to its parent', () => {
    const { nodes, edges } = computeTidyLayout(tree, new Set(), 'vertical');
    expect(nodes.map((n) => n.node.id).sort()).toEqual(['a', 'b', 'b1', 'root']);
    expect(edges.map((e) => e.id).sort()).toEqual(['b->b1', 'root->a', 'root->b']);
  });

  it('keeps siblings apart by at least the gap and centers the parent over them', () => {
    const { nodes } = computeTidyLayout(tree, new Set(), 'vertical');
    const at = (id: string) => nodes.find((n) => n.node.id === id)!;
    expect(at('b').x - (at('a').x + NODE_W)).toBeGreaterThanOrEqual(GAP_X);
    const kidsCenter = (at('a').x + at('b').x + NODE_W) / 2;
    expect(at('root').x + ROOT_W / 2).toBeCloseTo(kidsCenter);
    expect(at('a').y).toBeGreaterThan(at('root').y);
  });

  it('hides the subtree of a collapsed node', () => {
    const { nodes } = computeTidyLayout(tree, new Set(['b']), 'vertical');
    expect(nodes.map((n) => n.node.id)).not.toContain('b1');
  });

  it('grows along x with depth in horizontal mode', () => {
    const { nodes } = computeTidyLayout(tree, new Set(), 'horizontal');
    const at = (id: string) => nodes.find((n) => n.node.id === id)!;
    expect(at('b1').x).toBeGreaterThan(at('b').x);
    expect(at('b').x).toBeGreaterThan(at('root').x);
  });

  it('bounds contain every node', () => {
    const { nodes, bounds } = computeTidyLayout(tree, new Set(), 'vertical');
    for (const n of nodes) {
      expect(n.x + n.width).toBeLessThanOrEqual(bounds.width);
      expect(n.y + n.height).toBeLessThanOrEqual(bounds.height);
    }
  });
});

describe('buildCubicBezierGeometry', () => {
  it('runs from the bottom-center of the parent to the top-center of the child', () => {
    const { nodes, edges } = computeTidyLayout(node('r', [node('c')], 'root'), new Set(), 'vertical');
    const [from, to] = [nodes[0], nodes[1]];
    const geo = buildCubicBezierGeometry(edges[0].from, edges[0].to, 'vertical');
    expect(geo.d.startsWith(`M ${from.x + from.width / 2} ${from.y + from.height}`)).toBe(true);
    expect(geo.d.endsWith(`${to.x + to.width / 2} ${to.y}`)).toBe(true);
  });
});
