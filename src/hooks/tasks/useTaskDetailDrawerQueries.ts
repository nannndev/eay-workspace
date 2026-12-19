import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { GatewayConfig, GatewayEvent } from '../../types/gateway';
import { ProjectTaskDetail, ProjectTaskRecord, TaskRunRecord } from '../../types/tasks';
import { getProjectChanges, getProjectFileDiff } from '../../lib/gateway/projects';
import { getTaskWorktree } from '../../lib/gateway/tasks';
import { listApprovals } from '../../lib/gateway';
import { DrawerTab } from '../../lib/tasks/taskDetailDrawerTypes';
import { gwKey } from '../gateway/gatewayQueries';

interface UseTaskDetailDrawerQueriesArgs {
  config: GatewayConfig;
  isConnected: boolean;
  liveEvents: GatewayEvent[];
  projectId: string;
  projectRoot?: string | null;
  task: ProjectTaskDetail | ProjectTaskRecord;
  tab: DrawerTab;
  selectedDiffFile: string | null;
  isRunning: boolean;
  runs: TaskRunRecord[];
}

/** Worktree/diff/approval queries and run-derived data for TaskDetailDrawer. */
export function useTaskDetailDrawerQueries({
  config,
  isConnected,
  liveEvents,
  projectId,
  projectRoot,
  task,
  tab,
  selectedDiffFile,
  isRunning,
  runs,
}: UseTaskDetailDrawerQueriesArgs) {
  const runTotals = useMemo(() => {
    let tokens = 0;
    let cost = 0;
    for (const r of runs) {
      tokens += r.tokens || 0;
      cost += r.cost_usd || 0;
    }
    return { tokens, cost };
  }, [runs]);

  // Isolated per-ticket Git worktree inspection (.eay/worktrees/<KEY>)
  const worktreeQuery = useQuery({
    queryKey: [...gwKey(config, 'taskWorktree'), projectId, task.id, task.status] as const,
    queryFn: () => getTaskWorktree(config, projectId, task.id),
    enabled:
      isConnected &&
      Boolean(projectRoot) &&
      (tab === 'review' || task.status === 'in_review' || isRunning),
  });

  // Scoped Git changes fallback when no worktree exists
  const changesQuery = useQuery({
    queryKey: [...gwKey(config, 'projectChanges'), projectId, task.target_repo || ''] as const,
    queryFn: () => getProjectChanges(config, projectId),
    enabled:
      isConnected &&
      Boolean(projectRoot) &&
      tab === 'review' &&
      !worktreeQuery.data?.exists,
  });

  const scopedChanges = useMemo(() => {
    if (worktreeQuery.data?.exists) {
      return worktreeQuery.data.files;
    }
    const all = changesQuery.data || [];
    if (!task.target_repo) return all;
    return all.filter((f) => !f.repo || f.repo === task.target_repo);
  }, [worktreeQuery.data, changesQuery.data, task.target_repo]);

  const diffQuery = useQuery({
    queryKey: [
      ...gwKey(config, 'projectDiff'),
      projectId,
      selectedDiffFile || '',
    ] as const,
    queryFn: () => getProjectFileDiff(config, projectId, selectedDiffFile!),
    enabled:
      isConnected &&
      Boolean(projectRoot) &&
      tab === 'review' &&
      Boolean(selectedDiffFile) &&
      !worktreeQuery.data?.exists,
  });

  const worktreeFileDiff = useMemo(() => {
    if (!worktreeQuery.data?.exists) return '';
    const full = worktreeQuery.data.diff || '';
    if (!selectedDiffFile || !full) return full;
    const chunks = full.split(/(?=^diff --git )/m);
    const match = chunks.find(
      (c) =>
        c.includes(` b/${selectedDiffFile}\n`) ||
        c.includes(` b/${selectedDiffFile} `) ||
        c.startsWith(`diff --git a/${selectedDiffFile} `)
    );
    return match || full;
  }, [worktreeQuery.data, selectedDiffFile]);

  const taskLiveEvents = useMemo(() => {
    const taskAgent = `task:${task.key}`;
    return liveEvents
      .filter(
        (ev) =>
          (task.active_run_id &&
            (ev.id === task.active_run_id || ev.parent_id === task.active_run_id)) ||
          ev.agent === taskAgent ||
          ev.target === task.id ||
          ev.message?.includes(task.key) ||
          ev.message?.includes(task.id)
      )
      .slice(0, 40);
  }, [liveEvents, task.key, task.id, task.active_run_id]);

  // Live tool approvals while this task is actively running
  const approvalsQuery = useQuery({
    queryKey: [...gwKey(config, 'taskApprovals'), task.active_run_id || ''] as const,
    queryFn: () => listApprovals(config),
    enabled: isConnected && isRunning,
    refetchInterval: isRunning ? 2500 : false,
  });

  const taskApprovals = useMemo(() => {
    const all = approvalsQuery.data || [];
    if (!task.active_run_id) return [];
    const taskAgent = `task:${task.key}`;
    return all.filter(
      (a) => a.run_id === task.active_run_id || a.agent === taskAgent
    );
  }, [approvalsQuery.data, task.active_run_id, task.key]);

  return {
    runTotals,
    worktreeQuery,
    changesQuery,
    scopedChanges,
    diffQuery,
    worktreeFileDiff,
    taskLiveEvents,
    approvalsQuery,
    taskApprovals,
  };
}

export type TaskDetailDrawerQueries = ReturnType<typeof useTaskDetailDrawerQueries>;
