// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  countLeafPanes,
  createFileTab,
  createInitialLayout,
  createSessionTab,
  findLeafPane,
  listLeafPanes,
  openTabInPane,
  splitPaneWithTab,
} from './workspaceLayout';
import {
  describeActiveDropHint,
  resolveWorkspaceDndDrop,
} from './workspaceDnd';

describe('workspaceDnd resolver and drop hints', () => {
  it('reorders tabs within the same pane when dropping a tab onto a sibling tab', () => {
    let state = createInitialLayout('sess_1');
    const paneId = state.focusedPaneId;
    state = openTabInPane(state, paneId, createSessionTab('sess_2'));
    state = openTabInPane(state, paneId, createSessionTab('sess_3'));

    const res = resolveWorkspaceDndDrop(
      state,
      { kind: 'pane-tab', paneId, tab: createSessionTab('sess_3') },
      { kind: 'pane-tab', paneId, tab: createSessionTab('sess_1') }
    );

    expect(res.changed).toBe(true);
    expect(res.action).toBe('reorder');
    expect(res.focusSessionId).toBe('sess_3');
    expect(findLeafPane(res.nextState.root, paneId)!.tabs.map((t) => t.id)).toEqual([
      'session:sess_3',
      'session:sess_1',
      'session:sess_2',
    ]);

    // Dropping onto itself is a no-op
    const noop = resolveWorkspaceDndDrop(
      state,
      { kind: 'pane-tab', paneId, tab: createSessionTab('sess_1') },
      { kind: 'pane-tab', paneId, tab: createSessionTab('sess_1') }
    );
    expect(noop.changed).toBe(false);
    expect(noop.action).toBe('none');
  });

  it('moves tabs between split panes onto another tab, tab bar, or center zone', () => {
    let state = createInitialLayout('sess_1');
    const leftId = state.focusedPaneId;
    state = openTabInPane(state, leftId, createSessionTab('sess_2'));
    state = splitPaneWithTab(state, leftId, 'right', createSessionTab('sess_3'));
    const rightId = listLeafPanes(state.root)[1].id;

    // Drop sess_2 onto sess_3 in right pane -> inserts before sess_3
    const movedOntoTab = resolveWorkspaceDndDrop(
      state,
      { kind: 'pane-tab', paneId: leftId, tab: createSessionTab('sess_2') },
      { kind: 'pane-tab', paneId: rightId, tab: createSessionTab('sess_3') }
    );
    expect(movedOntoTab.changed).toBe(true);
    expect(movedOntoTab.action).toBe('move');
    expect(findLeafPane(movedOntoTab.nextState.root, leftId)!.tabs.map((t) => t.id)).toEqual([
      'session:sess_1',
    ]);
    expect(findLeafPane(movedOntoTab.nextState.root, rightId)!.tabs.map((t) => t.id)).toEqual([
      'session:sess_2',
      'session:sess_3',
    ]);

    // Drop sess_2 back onto left pane tabbar -> appends to left pane
    const movedOntoBar = resolveWorkspaceDndDrop(
      movedOntoTab.nextState,
      { kind: 'pane-tab', paneId: rightId, tab: createSessionTab('sess_2') },
      { kind: 'pane-tabbar', paneId: leftId }
    );
    expect(movedOntoBar.changed).toBe(true);
    expect(movedOntoBar.action).toBe('move');
    expect(findLeafPane(movedOntoBar.nextState.root, leftId)!.tabs.map((t) => t.id)).toEqual([
      'session:sess_1',
      'session:sess_2',
    ]);

    // Drop sess_2 onto right pane center zone -> moves into right pane
    const movedOntoCenter = resolveWorkspaceDndDrop(
      movedOntoBar.nextState,
      { kind: 'pane-tab', paneId: leftId, tab: createSessionTab('sess_2') },
      { kind: 'pane-zone', paneId: rightId, placement: 'center' }
    );
    expect(movedOntoCenter.changed).toBe(true);
    expect(movedOntoCenter.action).toBe('move');
    expect(findLeafPane(movedOntoCenter.nextState.root, rightId)!.tabs.map((t) => t.id)).toEqual([
      'session:sess_3',
      'session:sess_2',
    ]);
  });

  it('swaps sessions across split panes via swap zone or Alt modifier, and swaps entire panes via pane-handle', () => {
    let state = createInitialLayout('sess_a');
    const leftId = state.focusedPaneId;
    state = splitPaneWithTab(state, leftId, 'right', createSessionTab('sess_b'));
    const rightId = listLeafPanes(state.root)[1].id;

    // 1. Both panes have 1 tab -> swap zone swaps the two panes cleanly
    const swapSingle = resolveWorkspaceDndDrop(
      state,
      { kind: 'pane-tab', paneId: leftId, tab: createSessionTab('sess_a') },
      { kind: 'pane-zone', paneId: rightId, placement: 'swap' }
    );
    expect(swapSingle.changed).toBe(true);
    expect(swapSingle.action).toBe('swap-panes');
    expect(findLeafPane(swapSingle.nextState.root, leftId)!.tabs.map((t) => t.id)).toEqual([
      'session:sess_b',
    ]);
    expect(findLeafPane(swapSingle.nextState.root, rightId)!.tabs.map((t) => t.id)).toEqual([
      'session:sess_a',
    ]);

    // 2. Multi-tab panes -> swap zone swaps dragged tab with target pane's active tab
    let multi = openTabInPane(state, leftId, createSessionTab('sess_c'));
    multi = openTabInPane(multi, rightId, createFileTab('src/App.tsx'));
    const swapMulti = resolveWorkspaceDndDrop(
      multi,
      { kind: 'pane-tab', paneId: leftId, tab: createSessionTab('sess_c') },
      { kind: 'pane-zone', paneId: rightId, placement: 'swap' }
    );
    expect(swapMulti.changed).toBe(true);
    expect(swapMulti.action).toBe('swap-tabs');
    expect(findLeafPane(swapMulti.nextState.root, leftId)!.tabs.map((t) => t.id)).toEqual([
      'session:sess_a',
      'file:src/App.tsx',
    ]);
    expect(findLeafPane(swapMulti.nextState.root, rightId)!.tabs.map((t) => t.id)).toEqual([
      'session:sess_b',
      'session:sess_c',
    ]);

    // 3. Alt-drop onto specific tab in another pane swaps those two exact tabs
    const altSwap = resolveWorkspaceDndDrop(
      multi,
      { kind: 'pane-tab', paneId: leftId, tab: createSessionTab('sess_a') },
      { kind: 'pane-tab', paneId: rightId, tab: createSessionTab('sess_b') },
      { swapModifier: true }
    );
    expect(altSwap.changed).toBe(true);
    expect(altSwap.action).toBe('swap-tabs');
    expect(findLeafPane(altSwap.nextState.root, leftId)!.tabs.map((t) => t.id)).toEqual([
      'session:sess_b',
      'session:sess_c',
    ]);
    expect(findLeafPane(altSwap.nextState.root, rightId)!.tabs.map((t) => t.id)).toEqual([
      'session:sess_a',
      'file:src/App.tsx',
    ]);

    // 4. Dragging a pane handle onto another pane swaps all tabs of both panes
    const paneHandleSwap = resolveWorkspaceDndDrop(
      multi,
      {
        kind: 'pane-handle',
        paneId: leftId,
        tabCount: 2,
        activeTab: createSessionTab('sess_c'),
      },
      { kind: 'pane-zone', paneId: rightId, placement: 'swap' }
    );
    expect(paneHandleSwap.changed).toBe(true);
    expect(paneHandleSwap.action).toBe('swap-panes');
    expect(findLeafPane(paneHandleSwap.nextState.root, leftId)!.tabs.map((t) => t.id)).toEqual([
      'session:sess_b',
      'file:src/App.tsx',
    ]);
    expect(findLeafPane(paneHandleSwap.nextState.root, rightId)!.tabs.map((t) => t.id)).toEqual([
      'session:sess_a',
      'session:sess_c',
    ]);
  });

  it('splits a pane when dropping a tab onto left, right, top, or bottom edge zones', () => {
    let state = createInitialLayout('sess_1');
    const paneId = state.focusedPaneId;
    state = openTabInPane(state, paneId, createSessionTab('sess_2'));

    const splitRes = resolveWorkspaceDndDrop(
      state,
      { kind: 'pane-tab', paneId, tab: createSessionTab('sess_2') },
      { kind: 'pane-zone', paneId, placement: 'bottom' }
    );
    expect(splitRes.changed).toBe(true);
    expect(splitRes.action).toBe('split');
    expect(countLeafPanes(splitRes.nextState.root)).toBe(2);
    expect(splitRes.nextState.root.type).toBe('split');
    if (splitRes.nextState.root.type === 'split') {
      expect(splitRes.nextState.root.direction).toBe('vertical');
    }
  });

  it('produces clear drop hints for DragOverlay badges across all drag/over combinations', () => {
    const tabActive = {
      kind: 'pane-tab' as const,
      paneId: 'p1',
      tab: createSessionTab('sess_1'),
    };
    const handleActive = {
      kind: 'pane-handle' as const,
      paneId: 'p1',
      tabCount: 2,
      activeTab: createSessionTab('sess_1'),
    };

    expect(
      describeActiveDropHint(tabActive, {
        kind: 'pane-tab',
        paneId: 'p1',
        tab: createSessionTab('sess_2'),
      })
    ).toBe('Reorder');
    expect(
      describeActiveDropHint(tabActive, {
        kind: 'pane-tab',
        paneId: 'p2',
        tab: createSessionTab('sess_2'),
      })
    ).toBe('Move Here');
    expect(
      describeActiveDropHint(
        tabActive,
        { kind: 'pane-tab', paneId: 'p2', tab: createSessionTab('sess_2') },
        true
      )
    ).toBe('Swap Sessions');
    expect(
      describeActiveDropHint(tabActive, {
        kind: 'pane-zone',
        paneId: 'p2',
        placement: 'swap',
      })
    ).toBe('Swap');
    expect(
      describeActiveDropHint(tabActive, {
        kind: 'pane-zone',
        paneId: 'p1',
        placement: 'right',
      })
    ).toBe('Split Right');
    expect(
      describeActiveDropHint(handleActive, {
        kind: 'pane-zone',
        paneId: 'p2',
        placement: 'swap',
      })
    ).toBe('Swap Panes');
    expect(
      describeActiveDropHint(handleActive, {
        kind: 'pane-zone',
        paneId: 'p1',
        placement: 'swap',
      })
    ).toBeNull();
  });
});
