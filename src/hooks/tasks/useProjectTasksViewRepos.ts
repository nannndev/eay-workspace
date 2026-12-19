import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { GatewayConfig, GatewayProject } from '../../types/gateway';
import { ProjectTaskRecord } from '../../types/tasks';
import { gwKey } from '../gateway/gatewayQueries';
import { getProjectChanges } from '../../lib/gateway/projects';
import { getProjectGitHubSummary, ProjectGitHubDetectedRepo } from '../../lib/gateway/github';

export function useProjectTasksViewRepos(
  config: GatewayConfig,
  isConnected: boolean,
  projectId: string | null,
  project: GatewayProject | null,
  tasks: ProjectTaskRecord[]
) {
  // Discover sub-repos & GitHub remotes for target_repo filter and smart GitHub Sync
  const changesQuery = useQuery({
    queryKey: [...gwKey(config, 'projectChangesRepos'), projectId || ''] as const,
    queryFn: () => getProjectChanges(config, projectId!),
    enabled: isConnected && Boolean(projectId) && Boolean(project?.root),
    staleTime: 60_000,
  });

  const githubQuery = useQuery({
    queryKey: [...gwKey(config, 'projectGitHubTasks'), projectId || ''] as const,
    queryFn: () => getProjectGitHubSummary(config, projectId!),
    enabled: isConnected && Boolean(projectId),
    staleTime: 60_000,
  });

  const githubConnected = Boolean(githubQuery.data?.connected);
  const githubRepos: ProjectGitHubDetectedRepo[] = useMemo(() => {
    const list = githubQuery.data?.repos;
    if (list && list.length > 0) return list;
    const single = githubQuery.data?.repo;
    if (single) {
      return [{ path: '.', ...single }];
    }
    return [];
  }, [githubQuery.data]);

  const repoNames = useMemo(() => {
    const fromChanges = (changesQuery.data || [])
      .map((c) => c.repo)
      .filter((r): r is string => Boolean(r));
    const fromGitHub = githubRepos
      .map((r) => r.path)
      .filter((p) => Boolean(p) && p !== '.');
    const fromTasks = tasks.map((t) => t.target_repo).filter(Boolean) as string[];
    return Array.from(new Set([...fromGitHub, ...fromChanges, ...fromTasks])).sort();
  }, [changesQuery.data, githubRepos, tasks]);

  const allLabels = useMemo(() => {
    const set = new Set<string>();
    for (const t of tasks) {
      for (const lbl of t.labels) {
        if (lbl.trim()) set.add(lbl.trim());
      }
    }
    return Array.from(set).sort();
  }, [tasks]);

  return { githubConnected, githubRepos, repoNames, allLabels };
}
