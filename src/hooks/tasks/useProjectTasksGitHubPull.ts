import { useQuery, useQueryClient } from '@tanstack/react-query';
import { GatewayConfig, GatewayHealth } from '../../types/gateway';
import { ProjectTaskRecord } from '../../types/tasks';
import { gatewayHasCapability } from '../../lib/gateway/capabilities';
import { ProjectGitHubDetectedRepo } from '../../lib/gateway/github';
import { syncProjectTasksGitHub } from '../../lib/gateway/tasks';
import { gwKey } from '../gateway/gatewayQueries';

const PULL_EVERY_MS = 10 * 60_000;

/**
 * Keeps an open board in step with GitHub: new issues come in and closed ones move to Done. Only reads from
 * GitHub, and only for repositories the user has synced before. Creating issues stays behind the Sync button.
 */
export function useProjectTasksGitHubPull(
  config: GatewayConfig,
  health: GatewayHealth | null | undefined,
  projectId: string | null,
  githubConnected: boolean,
  githubRepos: ProjectGitHubDetectedRepo[],
  tasks: ProjectTaskRecord[]
) {
  const queryClient = useQueryClient();
  const repos = githubRepos.filter((r) => tasks.some((t) => t.github_repo === r.full_name));

  const query = useQuery({
    queryKey: [
      ...gwKey(config, 'projectTasksGitHubPull'),
      projectId || '',
      ...repos.map((r) => r.full_name),
    ],
    queryFn: async () => {
      for (const r of repos) {
        await syncProjectTasksGitHub(config, projectId!, {
          direction: 'pull',
          repo: r.full_name,
          target_repo: r.path !== '.' ? r.path : undefined,
        });
      }
      await queryClient.invalidateQueries({
        queryKey: [...gwKey(config, 'projectTasks'), projectId || ''],
      });
      return Date.now();
    },
    // Older cores delete tickets on a pull, which must not happen without anyone asking.
    enabled:
      Boolean(projectId) &&
      githubConnected &&
      repos.length > 0 &&
      gatewayHasCapability(health, 'tasks_github_pull') === true,
    staleTime: PULL_EVERY_MS,
    gcTime: PULL_EVERY_MS,
    refetchInterval: PULL_EVERY_MS,
  });

  return { pulledAt: query.data ?? null, pullError: query.error, isPulling: query.isFetching };
}
