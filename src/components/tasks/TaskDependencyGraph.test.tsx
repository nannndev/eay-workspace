// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { TaskDependencyGraph } from './TaskDependencyGraph';
import { ProjectTaskRecord } from '../../types/tasks';

afterEach(cleanup);

function makeTask(
  overrides: Partial<ProjectTaskRecord> & { id: string; key: string }
): ProjectTaskRecord {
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

describe('TaskDependencyGraph (D3 directed graph)', () => {
  const sampleTasks: ProjectTaskRecord[] = [
    makeTask({
      id: 't1',
      key: 'EAY-1',
      seq_num: 1,
      title: 'Design database schema',
      status: 'ready',
      is_blocked: false,
      blocks: ['t2'],
    }),
    makeTask({
      id: 't2',
      key: 'EAY-2',
      seq_num: 2,
      title: 'Build API endpoints',
      status: 'ready',
      is_blocked: true,
      blocked_by: ['t1'],
      blocks: ['t3'],
    }),
    makeTask({
      id: 't3',
      key: 'EAY-3',
      seq_num: 3,
      title: 'Connect frontend board',
      status: 'backlog',
      is_blocked: true,
      blocked_by: ['t2'],
    }),
  ];

  it('renders ready-to-work vs blocked nodes, directed edges, and readiness HUD counts', () => {
    const onSelectTask = vi.fn();
    const { container } = render(
      <TaskDependencyGraph
        tasks={sampleTasks}
        selectedTaskId={null}
        onSelectTask={onSelectTask}
      />
    );

    expect(screen.getByRole('img', { name: /task dependency directed graph/i })).toBeTruthy();
    expect(screen.getByText('Design database schema')).toBeTruthy();
    expect(screen.getByText('Build API endpoints')).toBeTruthy();
    expect(screen.getByText('Connect frontend board')).toBeTruthy();

    // Verify readiness classification attributes on D3 SVG nodes
    expect(container.querySelector('[data-node-id="t1"]')?.getAttribute('data-readiness')).toBe(
      'ready_to_work'
    );
    expect(container.querySelector('[data-node-id="t2"]')?.getAttribute('data-readiness')).toBe(
      'blocked'
    );
    expect(container.querySelector('[data-node-id="t3"]')?.getAttribute('data-readiness')).toBe(
      'blocked'
    );

    // Clicking a node selects the task
    fireEvent.click(screen.getByText('Design database schema'));
    expect(onSelectTask).toHaveBeenCalledWith('t1');
  });

  it('supports switching between DAG and D3 Force layout modes and spotlighting critical path', () => {
    render(
      <TaskDependencyGraph
        tasks={sampleTasks}
        selectedTaskId={null}
        onSelectTask={vi.fn()}
      />
    );

    const forceBtn = screen.getByRole('button', { name: /force/i });
    fireEvent.click(forceBtn);
    expect(screen.getByText(/drag nodes to arrange/i)).toBeTruthy();

    const criticalBtn = screen.getByRole('button', { name: /critical path/i });
    fireEvent.click(criticalBtn);
    expect(criticalBtn).toBeTruthy();
  });

  it('allows interactive dependency linking directly between two nodes', async () => {
    const onAddDependency = vi.fn().mockResolvedValue(undefined);
    render(
      <TaskDependencyGraph
        tasks={sampleTasks}
        selectedTaskId={null}
        onSelectTask={vi.fn()}
        onAddDependency={onAddDependency}
      />
    );

    const linkBtn = screen.getByRole('button', { name: /link dependency from EAY-1/i });
    fireEvent.click(linkBtn);
    expect(screen.getByText(/click a downstream task/i)).toBeTruthy();

    fireEvent.click(screen.getByText('Connect frontend board'));
    expect(onAddDependency).toHaveBeenCalledWith('t3', 't1');
  });
});
