import { describe, expect, it } from 'vitest';
import { GatewayEvent, GatewaySubagentRun, WorkspaceMessage } from '../../types/gateway';
import { computeRunLineageMaps } from './workspaceRunLineage';

function msg(runId?: string): WorkspaceMessage {
  return { id: `m-${runId}`, role: 'assistant', content: '', createdAt: 0, runId };
}

function ev(overrides: Partial<GatewayEvent>): GatewayEvent {
  return { phase: 'tool', ...overrides };
}

describe('computeRunLineageMaps', () => {
  it('groups events of a run and its descendants in chronological order', () => {
    const events = [
      ev({ run_id: 'run1', ts: 30 }),
      ev({ run_id: 'child', parent_id: 'run1', ts: 10 }),
      ev({ run_id: 'grandchild', parent_id: 'child', ts: 20 }),
      ev({ id: 'byId', parent_id: 'run1' }),
      ev({ run_id: 'unrelated', ts: 5 }),
    ];
    const res = computeRunLineageMaps(events, [], [msg('run1')], null);
    expect(res.eventsByRunId.get('run1')!.map((e) => e.run_id || e.id)).toEqual([
      'byId',
      'child',
      'grandchild',
      'run1',
    ]);
    expect(res.eventsByRunId.has('unrelated')).toBe(false);
    expect(res.activeLineageIds.size).toBe(0);
  });

  it('exposes the active run lineage, including links from the subagent tree', () => {
    const tree: GatewaySubagentRun[] = [
      { id: 'active', children: [{ id: 'w1' }, { id: 'w2', children: [{ id: 'w2a' }] }] },
    ];
    const res = computeRunLineageMaps([], tree, [], 'active');
    expect([...res.activeLineageIds].sort()).toEqual(['active', 'w1', 'w2', 'w2a']);
    // A root run contributes its direct children as workers.
    expect(res.subagentsByRunId.get('active')!.map((r) => r.id)).toEqual(['w1', 'w2']);
    expect(res.eventsByRunId.size).toBe(0);
  });

  it('matches non-root subagents by id or parent and searches nested nodes', () => {
    const tree: GatewaySubagentRun[] = [
      {
        id: 'other-root',
        children: [{ id: 'sub', parent_id: 'run1' }],
      },
      { id: 'orphan' },
    ];
    const res = computeRunLineageMaps([], tree, [msg('run1'), msg(undefined)], null);
    expect(res.subagentsByRunId.get('run1')!.map((r) => r.id)).toEqual(['sub']);
    expect([...res.subagentsByRunId.keys()]).toEqual(['run1']);
  });

  it('returns empty maps when there are no runs', () => {
    const res = computeRunLineageMaps([ev({ run_id: 'x' })], [{ id: 'y' }], [], null);
    expect(res.eventsByRunId.size).toBe(0);
    expect(res.subagentsByRunId.size).toBe(0);
  });
});
