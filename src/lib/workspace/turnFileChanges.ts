import { GatewayEvent, PlanStepItem } from '../../types/gateway';

export type TurnFileChangeStatus = 'created' | 'modified' | 'deleted' | 'renamed';

export interface TurnFileChange {
  path: string;
  file: string;
  status: TurnFileChangeStatus;
  fromPath?: string;
  added: number;
  removed: number;
  diffs: string[];
  operations: number;
}

export interface TurnFileChangesSummary {
  files: TurnFileChange[];
  created: number;
  modified: number;
  deleted: number;
  renamed: number;
  totalAdded: number;
  totalRemoved: number;
}

/** Extract the latest checklist emitted by `update_steps` (`phase === 'plan_steps'` or `meta.steps`). */
export function extractLatestPlanSteps(events: GatewayEvent[]): PlanStepItem[] {
  for (let i = events.length - 1; i >= 0; i--) {
    const steps = events[i].meta?.steps;
    if (Array.isArray(steps) && steps.length > 0) {
      return steps.filter((s) => s && typeof s.title === 'string' && s.title.trim().length > 0);
    }
  }
  return [];
}

/**
 * Aggregate all file mutations (`Created`, `Edited`, `Deleted`, `Renamed`) across a turn's
 * gateway tool events into a clean per-file summary with accumulated line counts and diffs.
 */
export function extractTurnFileChanges(events: GatewayEvent[]): TurnFileChangesSummary {
  const byPath = new Map<string, TurnFileChange>();
  const order: string[] = [];

  for (const ev of events) {
    if (ev.phase !== 'calling_tool') continue;
    const action = (ev.meta?.action || '').toLowerCase();
    let status: TurnFileChangeStatus | null = null;
    if (action === 'created') status = 'created';
    else if (action === 'edited' || action === 'modified') status = 'modified';
    else if (action === 'deleted') status = 'deleted';
    else if (action === 'renamed' || action === 'moved') status = 'renamed';
    if (!status) continue;

    const fullPath = (ev.meta?.path || ev.meta?.file || '').trim();
    if (!fullPath) continue;
    const fileName = ev.meta?.file || fullPath.split('/').pop() || fullPath;
    const added = typeof ev.meta?.added === 'number' ? ev.meta.added : 0;
    const removed = typeof ev.meta?.removed === 'number' ? ev.meta.removed : 0;
    const diff = typeof ev.meta?.diff === 'string' && ev.meta.diff.trim() ? ev.meta.diff : null;
    const fromPath = typeof ev.meta?.from_path === 'string' ? ev.meta.from_path : undefined;

    const existing = byPath.get(fullPath);
    if (!existing) {
      order.push(fullPath);
      byPath.set(fullPath, {
        path: fullPath,
        file: fileName,
        status,
        fromPath,
        added,
        removed,
        diffs: diff ? [diff] : [],
        operations: 1,
      });
    } else {
      // Preserve 'created' if file was created then edited in the same turn;
      // transition to 'deleted' if later deleted.
      if (status === 'deleted') {
        existing.status = 'deleted';
      } else if (existing.status === 'deleted' && (status === 'created' || status === 'modified')) {
        existing.status = 'modified';
      } else if (existing.status !== 'created' && status === 'renamed') {
        existing.status = 'renamed';
        if (fromPath) existing.fromPath = fromPath;
      }
      existing.added += added;
      existing.removed += removed;
      existing.operations += 1;
      if (diff) existing.diffs.push(diff);
    }
  }

  const files = order.map((p) => byPath.get(p)!);
  let created = 0;
  let modified = 0;
  let deleted = 0;
  let renamed = 0;
  let totalAdded = 0;
  let totalRemoved = 0;

  for (const f of files) {
    if (f.status === 'created') created++;
    else if (f.status === 'modified') modified++;
    else if (f.status === 'deleted') deleted++;
    else if (f.status === 'renamed') renamed++;
    totalAdded += f.added;
    totalRemoved += f.removed;
  }

  return { files, created, modified, deleted, renamed, totalAdded, totalRemoved };
}
