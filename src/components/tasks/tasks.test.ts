import { describe, expect, it } from 'vitest';
import { computeDagLayout } from './dagLayout';
import { filterProjectTasks } from '../../hooks/tasks/useProjectTasks';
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
  it('filters by frontierOnly, query, assignee, and target repo', () => {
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
      }),
      makeTask({
        id: 't2',
        key: 'EAY-2',
        title: 'Build Kanban UI',
        status: 'ready',
        is_blocked: true,
        target_repo: 'eay-workspace',
      }),
      makeTask({
        id: 't3',
        key: 'EAY-3',
        title: 'Ship release',
        status: 'done',
        is_blocked: false,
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
  });
});
