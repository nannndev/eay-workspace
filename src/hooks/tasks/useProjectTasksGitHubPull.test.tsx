// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { GatewayConfig, GatewayHealth } from '../../types/gateway';
import type { ProjectTaskRecord } from '../../types/tasks';
import type { ProjectGitHubDetectedRepo } from '../../lib/gateway/github';

const sync = vi.fn().mockResolvedValue({ repo: '', pushed: 0, pulled: 0 });
vi.mock('../../lib/gateway/tasks', () => ({
  syncProjectTasksGitHub: (...args: unknown[]) => sync(...args),
}));

import { useProjectTasksGitHubPull } from './useProjectTasksGitHubPull';

const config: GatewayConfig = { baseUrl: 'http://127.0.0.1:4141', adminToken: '', virtualKey: '' };
const repos = [
  { path: 'core', full_name: 'o/core' },
  { path: 'site', full_name: 'o/site' },
] as ProjectGitHubDetectedRepo[];
const tasks = [{ github_repo: 'o/core' }] as ProjectTaskRecord[];

function render(capabilities: GatewayHealth['capabilities']) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(
    () =>
      useProjectTasksGitHubPull(
        config,
        { status: 'ok', capabilities },
        'prj_1',
        true,
        repos,
        tasks
      ),
    {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    }
  );
}

describe('useProjectTasksGitHubPull', () => {
  beforeEach(() => sync.mockClear());

  it('only pulls, and only repositories that were synced before', async () => {
    const { result } = render({ tasks: true, tasks_github_pull: true });
    await waitFor(() => expect(result.current.pulledAt).not.toBeNull());
    expect(sync.mock.calls.map((c) => c.slice(1))).toEqual([
      ['prj_1', { direction: 'pull', repo: 'o/core', target_repo: 'core' }],
    ]);
  });

  it('leaves older cores alone, where a pull can delete tickets', async () => {
    render({ tasks: true });
    await new Promise((r) => setTimeout(r, 20));
    expect(sync).not.toHaveBeenCalled();
  });
});
