import { GatewayConfig } from '../../types/gateway';
import {
  ApproveTaskResponse,
  CreateTaskInput,
  ExportTasksFootprintResponse,
  GenerateTasksPayload,
  GenerateTasksResponse,
  ProjectTaskDetail,
  ProjectTaskRecord,
  RunTaskResponse,
  SyncTasksGitHubResponse,
  TaskCommentRecord,
  UpdateTaskPatch,
} from '../../types/tasks';
import { gwFetch } from './http';

function base(projectId: string) {
  return `/gateway/projects/${encodeURIComponent(projectId)}/tasks`;
}

export async function listProjectTasks(
  config: GatewayConfig,
  projectId: string,
  opts?: { frontier?: boolean; status?: string }
): Promise<ProjectTaskRecord[]> {
  const params = new URLSearchParams();
  if (opts?.frontier) params.set('frontier', 'true');
  if (opts?.status) params.set('status', opts.status);
  const qs = params.toString();
  const data = await gwFetch<{ tasks: ProjectTaskRecord[] }>(
    config,
    `${base(projectId)}${qs ? `?${qs}` : ''}`
  );
  return data.tasks || [];
}

export async function getProjectTask(
  config: GatewayConfig,
  projectId: string,
  taskId: string
): Promise<ProjectTaskDetail> {
  const data = await gwFetch<{ task: ProjectTaskDetail }>(
    config,
    `${base(projectId)}/${encodeURIComponent(taskId)}`
  );
  return data.task;
}

export async function createProjectTask(
  config: GatewayConfig,
  projectId: string,
  input: CreateTaskInput
): Promise<ProjectTaskRecord> {
  const data = await gwFetch<{ task: ProjectTaskRecord }>(config, base(projectId), {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.task;
}

export async function createProjectTasksBatch(
  config: GatewayConfig,
  projectId: string,
  tasks: CreateTaskInput[]
): Promise<ProjectTaskRecord[]> {
  const data = await gwFetch<{ tasks: ProjectTaskRecord[]; count: number }>(
    config,
    `${base(projectId)}/batch`,
    {
      method: 'POST',
      body: JSON.stringify({ tasks }),
    }
  );
  return data.tasks || [];
}

export async function updateProjectTask(
  config: GatewayConfig,
  projectId: string,
  taskId: string,
  patch: UpdateTaskPatch
): Promise<ProjectTaskRecord> {
  const data = await gwFetch<{ task: ProjectTaskRecord }>(
    config,
    `${base(projectId)}/${encodeURIComponent(taskId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }
  );
  return data.task;
}

export async function deleteProjectTask(
  config: GatewayConfig,
  projectId: string,
  taskId: string
): Promise<void> {
  await gwFetch<{ status: string }>(config, `${base(projectId)}/${encodeURIComponent(taskId)}`, {
    method: 'DELETE',
  });
}

export async function addTaskDependency(
  config: GatewayConfig,
  projectId: string,
  taskId: string,
  blockerId: string
): Promise<ProjectTaskRecord> {
  const data = await gwFetch<{ task: ProjectTaskRecord }>(
    config,
    `${base(projectId)}/${encodeURIComponent(taskId)}/dependencies`,
    {
      method: 'POST',
      body: JSON.stringify({ blocker_id: blockerId }),
    }
  );
  return data.task;
}

export async function removeTaskDependency(
  config: GatewayConfig,
  projectId: string,
  taskId: string,
  blockerId: string
): Promise<ProjectTaskRecord> {
  const data = await gwFetch<{ task: ProjectTaskRecord }>(
    config,
    `${base(projectId)}/${encodeURIComponent(taskId)}/dependencies/${encodeURIComponent(blockerId)}`,
    {
      method: 'DELETE',
    }
  );
  return data.task;
}

export async function addTaskComment(
  config: GatewayConfig,
  projectId: string,
  taskId: string,
  body: string,
  authorKind = 'user',
  authorName = 'You'
): Promise<TaskCommentRecord> {
  const data = await gwFetch<{ comment: TaskCommentRecord }>(
    config,
    `${base(projectId)}/${encodeURIComponent(taskId)}/comments`,
    {
      method: 'POST',
      body: JSON.stringify({ body, author_kind: authorKind, author_name: authorName }),
    }
  );
  return data.comment;
}

export async function runProjectTask(
  config: GatewayConfig,
  projectId: string,
  taskId: string,
  opts?: { prompt_override?: string; model_override?: string }
): Promise<RunTaskResponse> {
  return gwFetch<RunTaskResponse>(
    config,
    `${base(projectId)}/${encodeURIComponent(taskId)}/run`,
    {
      method: 'POST',
      body: JSON.stringify(opts || {}),
    }
  );
}

export async function cancelProjectTask(
  config: GatewayConfig,
  projectId: string,
  taskId: string
): Promise<{ task: ProjectTaskRecord; aborted: boolean; cancelled_run_id: string | null }> {
  return gwFetch<{ task: ProjectTaskRecord; aborted: boolean; cancelled_run_id: string | null }>(
    config,
    `${base(projectId)}/${encodeURIComponent(taskId)}/cancel`,
    {
      method: 'POST',
    }
  );
}

export async function approveProjectTask(
  config: GatewayConfig,
  projectId: string,
  taskId: string,
  opts?: { commit_message?: string; comment?: string; merge_worktree?: boolean }
): Promise<ApproveTaskResponse> {
  return gwFetch<ApproveTaskResponse>(
    config,
    `${base(projectId)}/${encodeURIComponent(taskId)}/approve`,
    {
      method: 'POST',
      body: JSON.stringify(opts || {}),
    }
  );
}

export async function getTaskWorktree(
  config: GatewayConfig,
  projectId: string,
  taskId: string
): Promise<import('../../types/tasks').TaskWorktreeInfo> {
  return gwFetch<import('../../types/tasks').TaskWorktreeInfo>(
    config,
    `${base(projectId)}/${encodeURIComponent(taskId)}/worktree`
  );
}

export async function createTaskPullRequest(
  config: GatewayConfig,
  projectId: string,
  taskId: string,
  opts?: { title?: string; body?: string; base?: string; draft?: boolean; commit_message?: string }
): Promise<import('../../types/tasks').TaskPullRequestResponse> {
  return gwFetch<import('../../types/tasks').TaskPullRequestResponse>(
    config,
    `${base(projectId)}/${encodeURIComponent(taskId)}/create-pr`,
    {
      method: 'POST',
      body: JSON.stringify(opts || {}),
    }
  );
}

export async function requestTaskChanges(
  config: GatewayConfig,
  projectId: string,
  taskId: string,
  feedback: string
): Promise<RunTaskResponse> {
  return gwFetch<RunTaskResponse>(
    config,
    `${base(projectId)}/${encodeURIComponent(taskId)}/request-changes`,
    {
      method: 'POST',
      body: JSON.stringify({ feedback }),
    }
  );
}

export async function generateProjectTasks(
  config: GatewayConfig,
  projectId: string,
  payload: GenerateTasksPayload
): Promise<GenerateTasksResponse> {
  return gwFetch<GenerateTasksResponse>(config, `${base(projectId)}/generate`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function syncProjectTasksGitHub(
  config: GatewayConfig,
  projectId: string,
  opts?: { direction?: 'both' | 'push' | 'pull'; repo?: string; target_repo?: string }
): Promise<SyncTasksGitHubResponse> {
  return gwFetch<SyncTasksGitHubResponse>(config, `${base(projectId)}/sync-github`, {
    method: 'POST',
    body: JSON.stringify(opts || {}),
  });
}

export async function exportProjectTasksFootprint(
  config: GatewayConfig,
  projectId: string
): Promise<ExportTasksFootprintResponse> {
  return gwFetch<ExportTasksFootprintResponse>(config, `${base(projectId)}/export-footprint`, {
    method: 'POST',
  });
}
