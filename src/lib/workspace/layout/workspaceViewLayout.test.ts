import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  WorkspaceLayoutState,
  createFileTab,
  createSessionTab,
  savePersistedLayout,
} from './workspaceLayout';
import { hydrateLayoutForScope } from './workspaceViewLayout';

beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function persisted(): WorkspaceLayoutState {
  return {
    root: {
      type: 'split',
      id: 'split',
      direction: 'horizontal',
      ratio: 0.5,
      first: {
        type: 'leaf',
        id: 'left',
        tabs: [createSessionTab('s1'), createSessionTab('gone')],
        activeTabId: 'session:gone',
      },
      second: {
        type: 'leaf',
        id: 'right',
        tabs: [createSessionTab('s2'), createFileTab('src/a.ts')],
        activeTabId: 'file:src/a.ts',
      },
    },
    focusedPaneId: 'right',
  };
}

describe('hydrateLayoutForScope', () => {
  it('creates a fresh layout with the active session when nothing is persisted', () => {
    const state = hydrateLayoutForScope('scope', 's1', new Set(['s1']), true);
    expect(state.root.type).toBe('leaf');
    if (state.root.type !== 'leaf') return;
    expect(state.root.tabs).toEqual([createSessionTab('s1')]);
    expect(state.focusedPaneId).toBe(state.root.id);
  });

  it('prunes stale sessions and selects the active session in its existing pane', () => {
    savePersistedLayout('scope', persisted());
    const state = hydrateLayoutForScope('scope', 's1', new Set(['s1', 's2']), true);
    if (state.root.type !== 'split' || state.root.first.type !== 'leaf' || state.root.second.type !== 'leaf') {
      throw new Error('expected split of leaves');
    }
    expect(state.root.first.tabs.map((t) => t.id)).toEqual(['session:s1']);
    expect(state.root.first.activeTabId).toBe('session:s1');
    expect(state.root.second.tabs.map((t) => t.id)).toEqual(['session:s2', 'file:src/a.ts']);
    expect(state.focusedPaneId).toBe('left');
  });

  it('drops file tabs without file support and opens a missing session in the focused pane', () => {
    savePersistedLayout('scope', persisted());
    const state = hydrateLayoutForScope('scope', 'new', new Set(['s1', 's2']), false);
    if (state.root.type !== 'split' || state.root.second.type !== 'leaf') {
      throw new Error('expected split with right leaf');
    }
    expect(state.root.second.tabs.map((t) => t.id)).toEqual(['session:s2', 'session:new']);
    expect(state.root.second.activeTabId).toBe('session:new');
    expect(state.focusedPaneId).toBe('right');
  });
});
