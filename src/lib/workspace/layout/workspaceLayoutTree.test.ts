import { describe, expect, it } from 'vitest';
import type { WorkspaceLayoutNode, WorkspaceTab } from './workspaceLayout';
import { ensureValidFocusedPane, insertTabIntoList, removeLeafNode } from './workspaceLayoutTree';

const tab = (id: string): WorkspaceTab => ({ id, kind: 'session', sessionId: id });
const leaf = (id: string): WorkspaceLayoutNode => ({ type: 'leaf', id, tabs: [], activeTabId: null });
const split: WorkspaceLayoutNode = {
  type: 'split',
  id: 's1',
  direction: 'horizontal',
  ratio: 0.5,
  first: leaf('a'),
  second: leaf('b'),
};

describe('workspaceLayoutTree', () => {
  it('inserts a tab before/after a target and appends when the target is missing', () => {
    const tabs = [tab('x'), tab('y')];
    expect(insertTabIntoList(tabs, tab('z'), 'y').map((t) => t.id)).toEqual(['x', 'z', 'y']);
    expect(insertTabIntoList(tabs, tab('z'), 'x', 'after').map((t) => t.id)).toEqual(['x', 'z', 'y']);
    expect(insertTabIntoList(tabs, tab('z'), 'nope').map((t) => t.id)).toEqual(['x', 'y', 'z']);
  });

  it('removes a leaf and collapses its parent split', () => {
    expect(removeLeafNode(split, 'a')).toEqual(leaf('b'));
    expect(removeLeafNode(split, 'missing')).toBe(split);
  });

  it('falls back to the first leaf when the preferred pane is gone', () => {
    expect(ensureValidFocusedPane(split, 'b')).toBe('b');
    expect(ensureValidFocusedPane(split, 'gone')).toBe('a');
  });
});
