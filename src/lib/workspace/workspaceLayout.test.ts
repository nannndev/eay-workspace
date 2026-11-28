// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  MAX_SPLIT_RATIO,
  MIN_SPLIT_RATIO,
  buildLayoutScopeKey,
  closePane,
  closeTabInPane,
  countLeafPanes,
  createFileTab,
  createInitialLayout,
  createSessionTab,
  equalizeSplitRatios,
  findLeafPane,
  flattenLayout,
  listLeafPanes,
  loadPersistedLayout,
  moveTabBetweenPanes,
  openTabInPane,
  pruneWorkspaceLayout,
  reorderTabByIndex,
  reorderTabInPane,
  resolveDropPlacement,
  savePersistedLayout,
  selectTabInPane,
  splitPaneWithTab,
  swapPanes,
  swapTabsBetweenPanes,
  updateSplitRatio,
} from './workspaceLayout';

beforeEach(() => {
  localStorage.clear();
});

describe('workspaceLayout tree engine', () => {
  it('initializes with a single focused pane containing the session tab', () => {
    const state = createInitialLayout('sess_1');
    const leaves = listLeafPanes(state.root);
    expect(leaves).toHaveLength(1);
    expect(state.focusedPaneId).toBe(leaves[0].id);
    expect(leaves[0].tabs).toEqual([createSessionTab('sess_1')]);
    expect(leaves[0].activeTabId).toBe('session:sess_1');
  });

  it('opens multiple mixed session and file tabs in a pane and reorders them', () => {
    let state = createInitialLayout('sess_1');
    const paneId = state.focusedPaneId;

    state = openTabInPane(state, paneId, createSessionTab('sess_2'));
    state = openTabInPane(state, paneId, createFileTab('src/App.tsx'));

    let pane = findLeafPane(state.root, paneId)!;
    expect(pane.tabs.map((t) => t.id)).toEqual([
      'session:sess_1',
      'session:sess_2',
      'file:src/App.tsx',
    ]);
    expect(pane.activeTabId).toBe('file:src/App.tsx');

    // Reorder file tab before first session tab
    state = reorderTabInPane(state, paneId, 'file:src/App.tsx', 'session:sess_1', 'before');
    pane = findLeafPane(state.root, paneId)!;
    expect(pane.tabs.map((t) => t.id)).toEqual([
      'file:src/App.tsx',
      'session:sess_1',
      'session:sess_2',
    ]);

    // Reorder first tab after last tab
    state = reorderTabInPane(state, paneId, 'file:src/App.tsx', 'session:sess_2', 'after');
    pane = findLeafPane(state.root, paneId)!;
    expect(pane.tabs.map((t) => t.id)).toEqual([
      'session:sess_1',
      'session:sess_2',
      'file:src/App.tsx',
    ]);
  });

  it('splits panes horizontally and vertically, moves tabs across panes, and auto-collapses empty panes', () => {
    let state = createInitialLayout('sess_1');
    const pane1Id = state.focusedPaneId;
    state = openTabInPane(state, pane1Id, createSessionTab('sess_2'));
    state = openTabInPane(state, pane1Id, createFileTab('src/index.ts'));

    // Split right moving file tab out of pane 1
    state = splitPaneWithTab(state, pane1Id, 'right', createFileTab('src/index.ts'), {
      moveFromPaneId: pane1Id,
    });
    expect(countLeafPanes(state.root)).toBe(2);
    expect(state.root.type).toBe('split');
    if (state.root.type === 'split') {
      expect(state.root.direction).toBe('horizontal');
    }

    const leavesAfterSplit = listLeafPanes(state.root);
    const leftPane = leavesAfterSplit[0];
    const rightPane = leavesAfterSplit[1];
    expect(leftPane.tabs.map((t) => t.id)).toEqual(['session:sess_1', 'session:sess_2']);
    expect(rightPane.tabs.map((t) => t.id)).toEqual(['file:src/index.ts']);
    expect(state.focusedPaneId).toBe(rightPane.id);

    // Split right pane downward with sess_2 moved from left pane
    state = splitPaneWithTab(state, rightPane.id, 'bottom', createSessionTab('sess_2'), {
      moveFromPaneId: leftPane.id,
    });
    expect(countLeafPanes(state.root)).toBe(3);

    const leaves3 = listLeafPanes(state.root);
    const bottomRightPane = leaves3[2];
    expect(bottomRightPane.tabs.map((t) => t.id)).toEqual(['session:sess_2']);

    // Move sess_2 back to left pane -> bottom-right pane becomes empty and auto-collapses
    state = moveTabBetweenPanes(state, bottomRightPane.id, 'session:sess_2', leftPane.id);
    expect(countLeafPanes(state.root)).toBe(2);
    expect(findLeafPane(state.root, leftPane.id)!.tabs.map((t) => t.id)).toEqual([
      'session:sess_1',
      'session:sess_2',
    ]);

    // Close the sole tab in rightPane -> rightPane collapses and tree returns to 1 leaf
    state = closeTabInPane(state, rightPane.id, 'file:src/index.ts');
    expect(countLeafPanes(state.root)).toBe(1);
    expect(state.root.type).toBe('leaf');
  });

  it('prevents no-op self-split when dragging the only tab of a pane onto its own edge', () => {
    const state = createInitialLayout('sess_1');
    const paneId = state.focusedPaneId;
    const next = splitPaneWithTab(state, paneId, 'right', createSessionTab('sess_1'), {
      moveFromPaneId: paneId,
    });
    expect(next).toBe(state);
    expect(countLeafPanes(next.root)).toBe(1);
  });

  it('clamps split ratios and never removes the final remaining pane', () => {
    let state = createInitialLayout('sess_1');
    const pane1Id = state.focusedPaneId;
    state = splitPaneWithTab(state, pane1Id, 'right', createSessionTab('sess_2'));

    expect(state.root.type).toBe('split');
    if (state.root.type !== 'split') return;

    state = updateSplitRatio(state, state.root.id, 0.02);
    expect(state.root.type === 'split' && state.root.ratio).toBe(MIN_SPLIT_RATIO);

    state = updateSplitRatio(state, state.root.id, 0.99);
    expect(state.root.type === 'split' && state.root.ratio).toBe(MAX_SPLIT_RATIO);

    const secondPaneId = listLeafPanes(state.root)[1].id;
    state = closePane(state, secondPaneId);
    expect(countLeafPanes(state.root)).toBe(1);

    // Closing the final pane is a no-op
    const onlyPaneId = listLeafPanes(state.root)[0].id;
    expect(closePane(state, onlyPaneId)).toBe(state);
  });

  it('prunes deleted sessions and collapses resulting empty panes', () => {
    let state = createInitialLayout('sess_1');
    const pane1Id = state.focusedPaneId;
    state = splitPaneWithTab(state, pane1Id, 'right', createSessionTab('sess_deleted'));
    expect(countLeafPanes(state.root)).toBe(2);

    state = pruneWorkspaceLayout(state, new Set(['sess_1']));
    expect(countLeafPanes(state.root)).toBe(1);
    expect(listLeafPanes(state.root)[0].tabs.map((t) => t.id)).toEqual(['session:sess_1']);
  });

  it('persists and restores layouts per project scope in localStorage', () => {
    const scopeA = buildLayoutScopeKey('proj_alpha');
    const scopeB = buildLayoutScopeKey(null);

    let layoutA = createInitialLayout('sess_a1');
    layoutA = openTabInPane(layoutA, layoutA.focusedPaneId, createFileTab('README.md'));
    layoutA = splitPaneWithTab(layoutA, layoutA.focusedPaneId, 'right', createSessionTab('sess_a2'));
    layoutA = selectTabInPane(layoutA, listLeafPanes(layoutA.root)[0].id, 'file:README.md');

    const layoutB = createInitialLayout('sess_gen');

    savePersistedLayout(scopeA, layoutA);
    savePersistedLayout(scopeB, layoutB);

    const loadedA = loadPersistedLayout(scopeA);
    const loadedB = loadPersistedLayout(scopeB);

    expect(loadedA).not.toBeNull();
    expect(countLeafPanes(loadedA!.root)).toBe(2);
    expect(listLeafPanes(loadedA!.root)[0].activeTabId).toBe('file:README.md');

    expect(loadedB).not.toBeNull();
    expect(countLeafPanes(loadedB!.root)).toBe(1);
    expect(listLeafPanes(loadedB!.root)[0].tabs[0].id).toBe('session:sess_gen');
  });

  it('equalizes chained split proportions and flattens multi-pane layouts without losing tabs', () => {
    let state = createInitialLayout('sess_1');
    const p1 = state.focusedPaneId;
    state = splitPaneWithTab(state, p1, 'right', createSessionTab('sess_2'));
    const p2 = state.focusedPaneId;
    state = splitPaneWithTab(state, p2, 'right', createFileTab('src/main.ts'));

    // Before equalization: outer split is 0.5, inner split is 0.5 (50% / 25% / 25%)
    state = equalizeSplitRatios(state);
    expect(state.root.type).toBe('split');
    if (state.root.type === 'split') {
      // 1 leaf on left vs 2 leaves on right => 1/3 (~0.3333)
      expect(state.root.ratio).toBeCloseTo(1 / 3, 4);
      expect(state.root.second.type).toBe('split');
      if (state.root.second.type === 'split') {
        expect(state.root.second.ratio).toBeCloseTo(0.5, 4);
      }
    }

    // Flatten back into a single pane preserving all 3 unique tabs
    const flattened = flattenLayout(state);
    expect(countLeafPanes(flattened.root)).toBe(1);
    const onlyPane = listLeafPanes(flattened.root)[0];
    expect(onlyPane.tabs.map((t) => t.id)).toEqual([
      'session:sess_1',
      'session:sess_2',
      'file:src/main.ts',
    ]);
    expect(onlyPane.activeTabId).toBe('file:src/main.ts');
  });

  it('resolves edge and center drop placements accurately from bounding rect coordinates', () => {
    const rect = { left: 100, top: 100, width: 400, height: 300 };
    expect(resolveDropPlacement(rect, 120, 250)).toBe('left');
    expect(resolveDropPlacement(rect, 480, 250)).toBe('right');
    expect(resolveDropPlacement(rect, 300, 120)).toBe('top');
    expect(resolveDropPlacement(rect, 300, 380)).toBe('bottom');
    expect(resolveDropPlacement(rect, 300, 250)).toBe('center');
  });

  it('reorders tabs by index and ignores invalid or unchanged indices', () => {
    let state = createInitialLayout('sess_1');
    const paneId = state.focusedPaneId;
    state = openTabInPane(state, paneId, createSessionTab('sess_2'));
    state = openTabInPane(state, paneId, createFileTab('src/App.tsx'));

    state = reorderTabByIndex(state, paneId, 0, 2);
    expect(findLeafPane(state.root, paneId)!.tabs.map((t) => t.id)).toEqual([
      'session:sess_2',
      'file:src/App.tsx',
      'session:sess_1',
    ]);

    expect(reorderTabByIndex(state, paneId, 1, 1)).toBe(state);
    expect(reorderTabByIndex(state, paneId, -1, 1)).toBe(state);
    expect(reorderTabByIndex(state, paneId, 0, 10)).toBe(state);
  });

  it('swaps two split panes atomically while preserving split ratio and transferring focus', () => {
    let state = createInitialLayout('sess_1');
    const leftId = state.focusedPaneId;
    state = openTabInPane(state, leftId, createFileTab('README.md'));
    state = splitPaneWithTab(state, leftId, 'right', createSessionTab('sess_2'));
    const rightId = listLeafPanes(state.root)[1].id;
    if (state.root.type === 'split') {
      state = updateSplitRatio(state, state.root.id, 0.35);
    }

    // Focus left pane, then swap panes -> focus transfers to right pane (following the swapped content)
    state = selectTabInPane(state, leftId, 'file:README.md');
    const swapped = swapPanes(state, leftId, rightId);

    expect(swapped.root.type === 'split' && swapped.root.ratio).toBeCloseTo(0.35, 4);
    expect(swapped.focusedPaneId).toBe(rightId);
    expect(findLeafPane(swapped.root, leftId)!.tabs.map((t) => t.id)).toEqual(['session:sess_2']);
    expect(findLeafPane(swapped.root, rightId)!.tabs.map((t) => t.id)).toEqual([
      'session:sess_1',
      'file:README.md',
    ]);
    expect(findLeafPane(swapped.root, rightId)!.activeTabId).toBe('file:README.md');
  });

  it('swaps two specific tabs between split panes in-place and deduplicates cleanly', () => {
    let state = createInitialLayout('sess_1');
    const leftId = state.focusedPaneId;
    state = openTabInPane(state, leftId, createSessionTab('sess_2'));
    state = splitPaneWithTab(state, leftId, 'right', createSessionTab('sess_3'));
    const rightId = listLeafPanes(state.root)[1].id;
    state = openTabInPane(state, rightId, createFileTab('src/index.ts'));

    const swapped = swapTabsBetweenPanes(
      state,
      leftId,
      'session:sess_1',
      rightId,
      'session:sess_3'
    );

    expect(findLeafPane(swapped.root, leftId)!.tabs.map((t) => t.id)).toEqual([
      'session:sess_3',
      'session:sess_2',
    ]);
    expect(findLeafPane(swapped.root, leftId)!.activeTabId).toBe('session:sess_3');
    expect(findLeafPane(swapped.root, rightId)!.tabs.map((t) => t.id)).toEqual([
      'session:sess_1',
      'file:src/index.ts',
    ]);
    expect(findLeafPane(swapped.root, rightId)!.activeTabId).toBe('session:sess_1');
    expect(swapped.focusedPaneId).toBe(rightId);
  });
});

