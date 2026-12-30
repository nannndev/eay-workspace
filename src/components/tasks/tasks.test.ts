import { describe, expect, it } from 'vitest';
import {
  classifyTaskReadiness,
  collectTaskLineage,
  computeCriticalPath,
  computeDagLayout,
  computeReadinessSummary,
} from '../../lib/tasks/dagLayout';
import {
  buildTaskMarkdown,
  computeTaskMetrics,
  filterProjectTasks,
  formatRelativeTaskTime,
  sortProjectTasks,
} from '../../hooks/tasks/useProjectTasks';
import { canRunTask } from '../../lib/tasks/taskRun';
import { ProjectTaskRecord } from '../../types/tasks';

function makeTask(overrides: Partial<ProjectTaskRecord> & { id: string; key: string }): ProjectTaskRecord {
  return {
    project_id: 'prj_1',
    seq_num: 1,
    title: 'Sample task',
    description: '',
    acceptance_criteria: [],
    status: 'ready',
    priority: 'medium',
    labels: [],
    assignee_kind: 'none',
    assignee_id: null,
    skills: [],
    target_repo: null,
    branch_name: null,
    session_id: null,
    active_run_id: null,
    github_repo: null,
    github_issue_number: null,
    github_synced_at: null,
    position: 0,
    created_by: 'user',
    created_at: 1,
    updated_at: 1,
    blocked_by: [],
    blocks: [],
    is_blocked: false,
    ...overrides,
  };
}

describe('computeDagLayout', () => {
  it('assigns deterministic topological layers and edges', () => {
    const t1 = makeTask({ id: 't1', key: 'EAY-1', seq_num: 1, status: 'done', blocks: ['t2'] });
    const t2 = makeTask({
      id: 't2',
      key: 'EAY-2',
      seq_num: 2,
      blocked_by: ['t1'],
      blocks: ['t3'],
    });
    const t3 = makeTask({
      id: 't3',
      key: 'EAY-3',
      seq_num: 3,
      blocked_by: ['t2'],
      is_blocked: true,
    });

    const res = computeDagLayout([t3, t1, t2]);
    const byId = new Map(res.nodes.map((n) => [n.task.id, n]));
    expect(byId.get('t1')?.layer).toBe(0);
    expect(byId.get('t2')?.layer).toBe(1);
    expect(byId.get('t3')?.layer).toBe(2);
    expect(res.edges).toHaveLength(2);
    expect(res.edges.find((e) => e.fromId === 't1' && e.toId === 't2')?.resolved).toBe(true);
    expect(res.edges.find((e) => e.fromId === 't2' && e.toId === 't3')?.resolved).toBe(false);
  });

  it('guards against unexpected cycles without hanging', () => {
    const a = makeTask({ id: 'a', key: 'EAY-1', blocked_by: ['b'] });
    const b = makeTask({ id: 'b', key: 'EAY-2', blocked_by: ['a'] });
    const res = computeDagLayout([a, b]);
    expect(res.nodes).toHaveLength(2);
    expect(res.edges).toHaveLength(2);
  });
});

describe('filterProjectTasks', () => {
  it('filters by frontierOnly, quickFilter, label, query, assignee, and target repo', () => {
    const tasks = [
      makeTask({
        id: 't1',
        key: 'EAY-1',
        title: 'Build SQLite store',
        status: 'ready',
        is_blocked: false,
        assignee_kind: 'agent',
        assignee_id: 'builder',
        target_repo: 'eay-core',
        labels: ['backend', 'db'],
      }),
      makeTask({
        id: 't2',
        key: 'EAY-2',
        title: 'Build Kanban UI',
        status: 'ready',
        is_blocked: true,
        target_repo: 'eay-workspace',
        labels: ['ui'],
      }),
      makeTask({
        id: 't3',
        key: 'EAY-3',
        title: 'Ship release',
        status: 'in_review',
        is_blocked: false,
        labels: ['release'],
      }),
      makeTask({
        id: 't4',
        key: 'EAY-4',
        title: 'Live agent refactor',
        status: 'in_progress',
        active_run_id: 'run_1',
        branch_name: 'feat/live-refactor',
      }),
    ];

    expect(
      filterProjectTasks(tasks, {
        query: '',
        frontierOnly: true,
        assignee: 'all',
        priority: 'all',
        repo: 'all',
      }).map((t) => t.id)
    ).toEqual(['t1']);

    expect(
      filterProjectTasks(tasks, {
        query: 'kanban',
        frontierOnly: false,
        assignee: 'all',
        priority: 'all',
        repo: 'eay-workspace',
      }).map((t) => t.id)
    ).toEqual(['t2']);

    expect(
      filterProjectTasks(tasks, {
        query: '',
        frontierOnly: false,
        quickFilter: 'review',
        assignee: 'all',
        priority: 'all',
        repo: 'all',
      }).map((t) => t.id)
    ).toEqual(['t3']);

    expect(
      filterProjectTasks(tasks, {
        query: '',
        frontierOnly: false,
        quickFilter: 'running',
        assignee: 'all',
        priority: 'all',
        repo: 'all',
      }).map((t) => t.id)
    ).toEqual(['t4']);

    expect(
      filterProjectTasks(tasks, {
        query: '',
        frontierOnly: false,
        quickFilter: 'blocked',
        assignee: 'all',
        priority: 'all',
        repo: 'all',
      }).map((t) => t.id)
    ).toEqual(['t2']);

    expect(
      filterProjectTasks(tasks, {
        query: '',
        frontierOnly: false,
        label: 'backend',
        assignee: 'all',
        priority: 'all',
        repo: 'all',
      }).map((t) => t.id)
    ).toEqual(['t1']);

    expect(
      filterProjectTasks(tasks, {
        query: 'live-refactor',
        frontierOnly: false,
        assignee: 'all',
        priority: 'all',
        repo: 'all',
      }).map((t) => t.id)
    ).toEqual(['t4']);
  });
});

describe('sortProjectTasks & computeTaskMetrics', () => {
  it('sorts by priority, updated_at, created_at, key, and manual position', () => {
    const tasks = [
      makeTask({ id: 'a', key: 'EAY-2', seq_num: 2, priority: 'low', position: 20, created_at: 100, updated_at: 300 }),
      makeTask({ id: 'b', key: 'EAY-1', seq_num: 1, priority: 'urgent', position: 30, created_at: 200, updated_at: 100 }),
      makeTask({ id: 'c', key: 'EAY-3', seq_num: 3, priority: 'high', position: 10, created_at: 300, updated_at: 200 }),
    ];

    expect(sortProjectTasks(tasks, 'priority').map((t) => t.id)).toEqual(['b', 'c', 'a']);
    expect(sortProjectTasks(tasks, 'updated').map((t) => t.id)).toEqual(['a', 'c', 'b']);
    expect(sortProjectTasks(tasks, 'newest').map((t) => t.id)).toEqual(['c', 'b', 'a']);
    expect(sortProjectTasks(tasks, 'key').map((t) => t.id)).toEqual(['b', 'a', 'c']);
    expect(sortProjectTasks(tasks, 'manual').map((t) => t.id)).toEqual(['c', 'a', 'b']);
  });

  it('computes accurate metrics and completion percentage excluding cancelled tasks', () => {
    const tasks = [
      makeTask({ id: '1', key: 'EAY-1', status: 'done' }),
      makeTask({ id: '2', key: 'EAY-2', status: 'ready', is_blocked: false }),
      makeTask({ id: '3', key: 'EAY-3', status: 'in_progress', active_run_id: 'r1' }),
      makeTask({ id: '4', key: 'EAY-4', status: 'in_review', is_blocked: true }),
      makeTask({ id: '5', key: 'EAY-5', status: 'cancelled' }),
    ];

    const m = computeTaskMetrics(tasks);
    expect(m).toEqual({
      total: 5,
      done: 1,
      cancelled: 1,
      active: 3,
      frontier: 1,
      unassignedReady: 1,
      running: 1,
      inReview: 1,
      blocked: 1,
      completionPct: 25,
    });
  });

  it('builds Markdown ticket spec and formats relative timestamps', () => {
    const task = makeTask({
      id: '1',
      key: 'EAY-9',
      title: 'Add OAuth callback',
      priority: 'high',
      labels: ['auth', 'security'],
      description: 'Handle PKCE exchange safely.',
      acceptance_criteria: [
        { id: 'ac1', text: 'Verify state param', done: true },
        { id: 'ac2', text: 'Store encrypted token', done: false },
      ],
    });

    const md = buildTaskMarkdown(task);
    expect(md).toContain('# EAY-9: Add OAuth callback');
    expect(md).toContain('- **Labels**: auth, security');
    expect(md).toContain('- [x] Verify state param');
    expect(md).toContain('- [ ] Store encrypted token');

    const now = 1_700_000_000_000;
    expect(formatRelativeTaskTime(Math.floor(now / 1000) - 20, now)).toBe('just now');
    expect(formatRelativeTaskTime(Math.floor(now / 1000) - 180, now)).toBe('3m ago');
    expect(formatRelativeTaskTime(Math.floor(now / 1000) - 7200, now)).toBe('2h ago');
    expect(formatRelativeTaskTime(Math.floor(now / 1000) - 172800, now)).toBe('2d ago');
  });
});

describe('D3 dependency graph analysis helpers', () => {
  it('classifies blocked vs ready-to-work tasks and computes summary + critical path', () => {
    const tDone = makeTask({ id: 'd1', key: 'EAY-1', status: 'done', blocks: ['r1'] });
    const tReady = makeTask({
      id: 'r1',
      key: 'EAY-2',
      status: 'ready',
      is_blocked: false,
      blocked_by: ['d1'],
      blocks: ['b1'],
    });
    const tBlocked1 = makeTask({
      id: 'b1',
      key: 'EAY-3',
      status: 'ready',
      is_blocked: true,
      blocked_by: ['r1'],
      blocks: ['b2'],
    });
    const tBlocked2 = makeTask({
      id: 'b2',
      key: 'EAY-4',
      status: 'backlog',
      is_blocked: true,
      blocked_by: ['b1'],
    });

    const list = [tDone, tReady, tBlocked1, tBlocked2];

    expect(classifyTaskReadiness(tDone)).toBe('done');
    expect(classifyTaskReadiness(tReady)).toBe('ready_to_work');
    expect(classifyTaskReadiness(tBlocked1)).toBe('blocked');
    expect(classifyTaskReadiness(tBlocked2)).toBe('blocked');

    const summary = computeReadinessSummary(list);
    expect(summary.readyToWork).toBe(1);
    expect(summary.blocked).toBe(2);
    expect(summary.done).toBe(1);
    expect(summary.totalEdges).toBe(3);
    expect(summary.unresolvedEdges).toBe(2);

    const cp = computeCriticalPath(list);
    expect(cp.length).toBe(3);
    expect(Array.from(cp.nodeIds)).toEqual(['r1', 'b1', 'b2']);
    expect(cp.edgeIds.has('r1->b1')).toBe(true);
    expect(cp.edgeIds.has('b1->b2')).toBe(true);

    const lineage = collectTaskLineage(list, 'b1');
    expect(lineage?.upstream.has('r1')).toBe(true);
    expect(lineage?.upstream.has('d1')).toBe(true);
    expect(lineage?.downstream.has('b2')).toBe(true);
  });
});



describe('canRunTask', () => {
  it('offers a retry after a failed or stopped run, but never a second run at once', () => {
    const task = (overrides: Partial<ProjectTaskRecord>) =>
      canRunTask(makeTask({ id: 't', key: 'EAY-1', ...overrides }));
    expect(task({ status: 'in_progress' })).toBe(true);
    expect(task({ status: 'ready' })).toBe(true);
    expect(task({ status: 'in_progress', active_run_id: 'run_1' })).toBe(false);
    expect(task({ status: 'ready', is_blocked: true })).toBe(false);
    expect(task({ status: 'done' })).toBe(false);
  });

  it('counts only tickets with a live agent as running', () => {
    const metrics = computeTaskMetrics([
      makeTask({ id: '1', key: 'EAY-1', status: 'in_progress' }),
      makeTask({ id: '2', key: 'EAY-2', status: 'in_progress', active_run_id: 'run_1' }),
      makeTask({ id: '3', key: 'EAY-3', status: 'ready' }),
      makeTask({ id: '4', key: 'EAY-4', status: 'ready', assignee_kind: 'agent', assignee_id: 'a' }),
    ]);
    expect(metrics.running).toBe(1);
    expect(metrics.unassignedReady).toBe(1);
  });
});
