import { useEffect, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addTaskComment,
  addTaskDependency,
  approveProjectTask,
  cancelProjectTask,
  createProjectTask,
  createProjectTasksBatch,
  deleteProjectTask,
  exportProjectTasksFootprint,
  generateProjectTasks,
  getProjectTask,
  listProjectTasks,
  removeTaskDependency,
  requestTaskChanges,
  runProjectTask,
  syncProjectTasksGitHub,
  updateProjectTask,
} from '../../lib/gateway/tasks';
import {
  CreateTaskInput,
  GenerateTasksPayload,
  ProjectTaskRecord,
  TaskBoardMetrics,
  TaskFilterState,
  TaskSortBy,
  TaskStatus,
  UpdateTaskPatch,
} from '../../types/tasks';
import { useGateway } from '../gateway/useGatewayConnection';
import { gwKey } from '../gateway/gatewayQueries';
import { latestEventKey } from '../../lib/gateway/liveEvents';

const TASK_SSE_PHASES = new Set([
  'task_created',
  'task_updated',
  'task_deleted',
  'task_comment_added',
  'task_run_started',
  'task_run_finished',
]);

export function useProjectTasks(projectId: string | null | undefined) {
  const { config, isConnected, liveEvents } = useGateway();
  const queryClient = useQueryClient();

  const tasksQueryKey = useMemo(
    () => [...gwKey(config, 'projectTasks'), projectId || ''] as const,
    [config, projectId]
  );

  const query = useQuery({
    queryKey: tasksQueryKey,
    queryFn: () => listProjectTasks(config, projectId!),
    enabled: isConnected && Boolean(projectId),
    staleTime: 10_000,
  });

  // Live SSE invalidation when gateway emits task_* activity events
  const latestTaskEventId = useMemo(
    () => latestEventKey(liveEvents, (phase) => TASK_SSE_PHASES.has(phase)),
    [liveEvents]
  );

  useEffect(() => {
    if (!latestTaskEventId || !projectId) return;
    queryClient.invalidateQueries({ queryKey: tasksQueryKey });
    queryClient.invalidateQueries({
      queryKey: [...gwKey(config, 'projectTaskDetail'), projectId],
    });
  }, [latestTaskEventId, projectId, queryClient, tasksQueryKey, config]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: tasksQueryKey });
    if (projectId) {
      queryClient.invalidateQueries({
        queryKey: [...gwKey(config, 'projectTaskDetail'), projectId],
      });
    }
  };

  const createMutation = useMutation({
    mutationFn: (input: CreateTaskInput) => createProjectTask(config, projectId!, input),
    onSuccess: invalidate,
  });

  const batchCreateMutation = useMutation({
    mutationFn: (tasks: CreateTaskInput[]) => createProjectTasksBatch(config, projectId!, tasks),
    onSuccess: invalidate,
  });

  const updateMutation = useMutation({
    mutationFn: ({ taskId, patch }: { taskId: string; patch: UpdateTaskPatch }) =>
      updateProjectTask(config, projectId!, taskId, patch),
    onMutate: async ({ taskId, patch }) => {
      await queryClient.cancelQueries({ queryKey: tasksQueryKey });
      const prev = queryClient.getQueryData<ProjectTaskRecord[]>(tasksQueryKey);
      if (prev) {
        queryClient.setQueryData<ProjectTaskRecord[]>(
          tasksQueryKey,
          prev.map((t) => (t.id === taskId ? { ...t, ...patch } : t))
        );
      }
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(tasksQueryKey, ctx.prev);
    },
    onSettled: invalidate,
  });

  const deleteMutation = useMutation({
    mutationFn: (taskId: string) => deleteProjectTask(config, projectId!, taskId),
    onSuccess: invalidate,
  });

  const addDependencyMutation = useMutation({
    mutationFn: ({ taskId, blockerId }: { taskId: string; blockerId: string }) =>
      addTaskDependency(config, projectId!, taskId, blockerId),
    onSuccess: invalidate,
  });

  const removeDependencyMutation = useMutation({
    mutationFn: ({ taskId, blockerId }: { taskId: string; blockerId: string }) =>
      removeTaskDependency(config, projectId!, taskId, blockerId),
    onSuccess: invalidate,
  });

  const addCommentMutation = useMutation({
    mutationFn: ({ taskId, body }: { taskId: string; body: string }) =>
      addTaskComment(config, projectId!, taskId, body),
    onSuccess: invalidate,
  });

  const runMutation = useMutation({
    mutationFn: ({
      taskId,
      prompt_override,
      model_override,
    }: {
      taskId: string;
      prompt_override?: string;
      model_override?: string;
    }) => runProjectTask(config, projectId!, taskId, { prompt_override, model_override }),
    onSuccess: invalidate,
  });

  const cancelMutation = useMutation({
    mutationFn: (taskId: string) => cancelProjectTask(config, projectId!, taskId),
    onSuccess: invalidate,
  });

  const approveMutation = useMutation({
    mutationFn: ({
      taskId,
      commit_message,
      comment,
    }: {
      taskId: string;
      commit_message?: string;
      comment?: string;
    }) => approveProjectTask(config, projectId!, taskId, { commit_message, comment }),
    onSuccess: invalidate,
  });

  const requestChangesMutation = useMutation({
    mutationFn: ({ taskId, feedback }: { taskId: string; feedback: string }) =>
      requestTaskChanges(config, projectId!, taskId, feedback),
    onSuccess: invalidate,
  });

  const generateMutation = useMutation({
    mutationFn: (payload: GenerateTasksPayload) =>
      generateProjectTasks(config, projectId!, payload),
  });

  const syncGitHubMutation = useMutation({
    mutationFn: (opts?: { direction?: 'both' | 'push' | 'pull'; repo?: string; target_repo?: string }) =>
      syncProjectTasksGitHub(config, projectId!, opts),
    onSuccess: invalidate,
  });

  const exportFootprintMutation = useMutation({
    mutationFn: () => exportProjectTasksFootprint(config, projectId!),
  });

  return {
    tasks: query.data || [],
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    error: query.error,
    refetch: query.refetch,
    createTask: createMutation.mutateAsync,
    batchCreateTasks: batchCreateMutation.mutateAsync,
    updateTask: (taskId: string, patch: UpdateTaskPatch) =>
      updateMutation.mutateAsync({ taskId, patch }),
    moveTask: (taskId: string, status: TaskStatus, position?: number) =>
      updateMutation.mutateAsync({
        taskId,
        patch: position !== undefined ? { status, position } : { status },
      }),
    deleteTask: deleteMutation.mutateAsync,
    addDependency: (taskId: string, blockerId: string) =>
      addDependencyMutation.mutateAsync({ taskId, blockerId }),
    removeDependency: (taskId: string, blockerId: string) =>
      removeDependencyMutation.mutateAsync({ taskId, blockerId }),
    addComment: (taskId: string, body: string) =>
      addCommentMutation.mutateAsync({ taskId, body }),
    runTask: (taskId: string, opts?: { prompt_override?: string; model_override?: string }) =>
      runMutation.mutateAsync({ taskId, ...opts }),
    cancelTask: cancelMutation.mutateAsync,
    approveTask: (taskId: string, opts?: { commit_message?: string; comment?: string }) =>
      approveMutation.mutateAsync({ taskId, ...opts }),
    requestChanges: (taskId: string, feedback: string) =>
      requestChangesMutation.mutateAsync({ taskId, feedback }),
    generateTasks: generateMutation.mutateAsync,
    syncGitHub: syncGitHubMutation.mutateAsync,
    exportFootprint: exportFootprintMutation.mutateAsync,
    isMutating:
      createMutation.isPending ||
      batchCreateMutation.isPending ||
      deleteMutation.isPending ||
      runMutation.isPending ||
      cancelMutation.isPending ||
      approveMutation.isPending ||
      requestChangesMutation.isPending,
    isSyncingGitHub: syncGitHubMutation.isPending,
    isExportingFootprint: exportFootprintMutation.isPending,
    isGenerating: generateMutation.isPending,
  };
}

export function useProjectTaskDetail(
  projectId: string | null | undefined,
  taskId: string | null | undefined
) {
  const { config, isConnected } = useGateway();
  return useQuery({
    queryKey: [...gwKey(config, 'projectTaskDetail'), projectId || '', taskId || ''] as const,
    queryFn: () => getProjectTask(config, projectId!, taskId!),
    enabled: isConnected && Boolean(projectId) && Boolean(taskId),
    staleTime: 5_000,
  });
}

export function filterProjectTasks(
  tasks: ProjectTaskRecord[],
  filter: TaskFilterState
): ProjectTaskRecord[] {
  const q = filter.query.trim().toLowerCase();
  const quick = filter.quickFilter || (filter.frontierOnly ? 'frontier' : 'all');
  const labelFilter = filter.label && filter.label !== 'all' ? filter.label : null;

  return tasks.filter((t) => {
    if (filter.frontierOnly || quick === 'frontier') {
      if (t.status !== 'ready' || t.is_blocked) return false;
    } else if (quick === 'running') {
      if (!t.active_run_id) return false;
    } else if (quick === 'review') {
      if (t.status !== 'in_review') return false;
    } else if (quick === 'blocked') {
      if (!t.is_blocked) return false;
    }

    if (filter.priority !== 'all' && t.priority !== filter.priority) {
      return false;
    }
    if (filter.repo !== 'all' && (t.target_repo || '') !== filter.repo) {
      return false;
    }
    if (labelFilter && !t.labels.includes(labelFilter)) {
      return false;
    }
    if (filter.assignee !== 'all') {
      if (filter.assignee === 'unassigned') {
        if (t.assignee_kind !== 'none' && t.assignee_id) return false;
      } else {
        const key = `${t.assignee_kind}:${t.assignee_id || ''}`;
        if (key !== filter.assignee) return false;
      }
    }
    if (q) {
      const hay = [
        t.key,
        t.title,
        t.description,
        t.assignee_id || '',
        t.target_repo || '',
        t.branch_name || '',
        ...t.labels,
        ...t.skills,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

const PRIORITY_RANK: Record<ProjectTaskRecord['priority'], number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

export function sortProjectTasks(
  tasks: ProjectTaskRecord[],
  sortBy: TaskSortBy = 'manual'
): ProjectTaskRecord[] {
  const copy = [...tasks];
  switch (sortBy) {
    case 'priority':
      return copy.sort(
        (a, b) =>
          PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
          a.position - b.position ||
          a.seq_num - b.seq_num
      );
    case 'updated':
      return copy.sort((a, b) => b.updated_at - a.updated_at || b.seq_num - a.seq_num);
    case 'newest':
      return copy.sort((a, b) => b.created_at - a.created_at || b.seq_num - a.seq_num);
    case 'key':
      return copy.sort((a, b) => a.seq_num - b.seq_num);
    case 'manual':
    default:
      return copy.sort((a, b) => a.position - b.position || a.seq_num - b.seq_num);
  }
}

export function computeTaskMetrics(tasks: ProjectTaskRecord[]): TaskBoardMetrics {
  let done = 0;
  let cancelled = 0;
  let frontier = 0;
  let unassignedReady = 0;
  let running = 0;
  let inReview = 0;
  let blocked = 0;

  for (const t of tasks) {
    if (t.status === 'done') done += 1;
    else if (t.status === 'cancelled') cancelled += 1;
    if (t.status === 'ready' && !t.is_blocked) {
      frontier += 1;
      if (t.assignee_kind === 'none') unassignedReady += 1;
    }
    if (t.active_run_id) running += 1;
    if (t.status === 'in_review') inReview += 1;
    if (t.is_blocked) blocked += 1;
  }

  const total = tasks.length;
  const active = Math.max(0, total - done - cancelled);
  const effectiveTotal = Math.max(0, total - cancelled);
  const completionPct =
    effectiveTotal > 0 ? Math.round((done / effectiveTotal) * 100) : 0;

  return {
    total,
    done,
    cancelled,
    active,
    frontier,
    unassignedReady,
    running,
    inReview,
    blocked,
    completionPct,
  };
}

export function buildTaskMarkdown(task: ProjectTaskRecord): string {
  const lines: string[] = [
    `# ${task.key}: ${task.title}`,
    '',
    `- **Status**: ${task.status}`,
    `- **Priority**: ${task.priority}`,
  ];
  if (task.assignee_kind !== 'none' && task.assignee_id) {
    lines.push(`- **Assignee**: ${task.assignee_kind}:${task.assignee_id}`);
  }
  if (task.target_repo) lines.push(`- **Target Repo**: ${task.target_repo}`);
  if (task.branch_name) lines.push(`- **Branch**: \`${task.branch_name}\``);
  if (task.labels.length > 0) lines.push(`- **Labels**: ${task.labels.join(', ')}`);
  if (task.description.trim()) {
    lines.push('', '## Description', '', task.description.trim());
  }
  if (task.acceptance_criteria.length > 0) {
    lines.push('', '## Acceptance Criteria', '');
    for (const ac of task.acceptance_criteria) {
      lines.push(`- [${ac.done ? 'x' : ' '}] ${ac.text}`);
    }
  }
  return lines.join('\n');
}

export function formatRelativeTaskTime(tsSeconds: number, nowMs = Date.now()): string {
  if (!tsSeconds) return '';
  const tsMs = tsSeconds > 1_000_000_000_000 ? tsSeconds : tsSeconds * 1000;
  const diffSec = Math.max(0, Math.floor((nowMs - tsMs) / 1000));
  if (diffSec < 45) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  const diffMo = Math.floor(diffDay / 30);
  return `${diffMo}mo ago`;
}

