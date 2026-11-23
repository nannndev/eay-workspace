import { describe, expect, it } from 'vitest';
import { GatewayEvent } from '../../types/gateway';
import { extractLatestPlanSteps, extractTurnFileChanges } from './turnFileChanges';

describe('turnFileChanges & plan steps extraction', () => {
  it('returns the latest plan_steps checklist', () => {
    const events: GatewayEvent[] = [
      {
        phase: 'plan_steps',
        meta: {
          steps: [
            { title: 'Inspect files', status: 'in_progress' },
            { title: 'Edit code', status: 'pending' },
          ],
        },
      },
      { phase: 'calling_tool', meta: { action: 'Analyzed', file: 'App.tsx', path: 'src/App.tsx' } },
      {
        phase: 'plan_steps',
        meta: {
          steps: [
            { title: 'Inspect files', status: 'done' },
            { title: 'Edit code', status: 'in_progress' },
          ],
        },
      },
    ];
    const steps = extractLatestPlanSteps(events);
    expect(steps).toHaveLength(2);
    expect(steps[0].status).toBe('done');
    expect(steps[1].status).toBe('in_progress');
  });

  it('aggregates created, modified, deleted, and renamed files accurately', () => {
    const events: GatewayEvent[] = [
      { phase: 'calling_tool', meta: { action: 'Analyzed', file: 'index.ts', path: 'src/index.ts' } },
      {
        phase: 'calling_tool',
        meta: { action: 'Created', file: 'helper.ts', path: 'src/helper.ts', added: 20, removed: 0, diff: '+ export const a = 1;' },
      },
      {
        phase: 'calling_tool',
        meta: { action: 'Edited', file: 'helper.ts', path: 'src/helper.ts', added: 5, removed: 2, diff: '- a = 1\n+ a = 2' },
      },
      {
        phase: 'calling_tool',
        meta: { action: 'Edited', file: 'App.tsx', path: 'src/App.tsx', added: 10, removed: 4 },
      },
      {
        phase: 'calling_tool',
        meta: { action: 'Deleted', file: 'old.ts', path: 'src/old.ts' },
      },
      {
        phase: 'calling_tool',
        meta: { action: 'Renamed', file: 'newName.ts', path: 'src/newName.ts', from_path: 'src/oldName.ts' },
      },
    ];

    const summary = extractTurnFileChanges(events);
    expect(summary.files).toHaveLength(4);
    expect(summary.created).toBe(1);
    expect(summary.modified).toBe(1);
    expect(summary.deleted).toBe(1);
    expect(summary.renamed).toBe(1);
    expect(summary.totalAdded).toBe(35);
    expect(summary.totalRemoved).toBe(6);

    const helper = summary.files.find((f) => f.path === 'src/helper.ts');
    expect(helper?.status).toBe('created');
    expect(helper?.added).toBe(25);
    expect(helper?.removed).toBe(2);
    expect(helper?.diffs).toHaveLength(2);
  });
});
