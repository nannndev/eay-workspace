export type TaskStatus =
  | 'backlog'
  | 'ready'
  | 'in_progress'
  | 'in_review'
  | 'done'
  | 'cancelled';

export type TaskPriority = 'urgent' | 'high' | 'medium' | 'low';

export type TaskAssigneeKind = 'none' | 'agent' | 'team' | 'model';

export interface AcceptanceCriterion {
  id: string;
  text: string;
  done: boolean;
}

export interface TaskCommentRecord {
  id: string;
  task_id: string;
  author_kind: 'user' | 'agent' | 'system' | string;
  author_name: string;
  body: string;
  created_at: number;
}

export interface TaskRunRecord {
  id: string;
  task_id: string;
  run_id?: string | null;
  session_id?: string | null;
  started_at: number;
  finished_at?: number | null;
  outcome: 'running' | 'in_review' | 'completed' | 'failed' | 'cancelled' | string;
  summary: string;
  tokens: number;
  cost_usd: number;
}

export interface ProjectTaskRecord {
  id: string;
  project_id: string;
  seq_num: number;
  key: string;
  title: string;
  description: string;
  acceptance_criteria: AcceptanceCriterion[];
  status: TaskStatus;
  priority: TaskPriority;
  labels: string[];
  assignee_kind: TaskAssigneeKind;
  assignee_id?: string | null;
  skills: string[];
  target_repo?: string | null;
  branch_name?: string | null;
  session_id?: string | null;
  active_run_id?: string | null;
  github_repo?: string | null;
  github_issue_number?: number | null;
  github_synced_at?: number | null;
  position: number;
  created_by: string;
  created_at: number;
  updated_at: number;
  blocked_by: string[];
  blocks: string[];
  is_blocked: boolean;
}

export interface ProjectTaskDetail extends ProjectTaskRecord {
  comments: TaskCommentRecord[];
  runs: TaskRunRecord[];
}

export interface CreateTaskInput {
  temp_id?: string;
  title: string;
  description?: string;
  acceptance_criteria?: AcceptanceCriterion[];
  status?: TaskStatus;
  priority?: TaskPriority;
  labels?: string[];
  assignee_kind?: TaskAssigneeKind;
  assignee_id?: string | null;
  skills?: string[];
  target_repo?: string | null;
  branch_name?: string | null;
  position?: number;
  created_by?: string;
  blocked_by?: string[];
  blocked_by_temp_ids?: string[];
}

export interface UpdateTaskPatch {
  title?: string;
  description?: string;
  acceptance_criteria?: AcceptanceCriterion[];
  status?: TaskStatus;
  priority?: TaskPriority;
  labels?: string[];
  assignee_kind?: TaskAssigneeKind;
  assignee_id?: string | null;
  skills?: string[];
  target_repo?: string | null;
  branch_name?: string | null;
  session_id?: string | null;
  position?: number;
}

export interface RunTaskResponse {
  task: ProjectTaskRecord;
  run_id: string;
  session_id: string;
}

export interface ApproveTaskResponse {
  task: ProjectTaskRecord;
  merge?: {
    merged: boolean;
    committed?: boolean;
    branch?: string;
    into?: string;
  };
  auto_dispatched: string[];
}

export interface TaskWorktreeInfo {
  exists: boolean;
  branch_name?: string;
  base_branch?: string;
  worktree_path?: string;
  files: Array<{ path: string; status: string }>;
  diff: string;
}

export interface TaskPullRequestResponse {
  number: number;
  html_url: string;
  state: string;
  draft: boolean;
  head: string;
  base: string;
  repo: string;
}

export interface GenerateTasksPayload {
  prompt: string;
  skill?: string;
  model?: string;
  target_repo?: string;
  default_assignee_kind?: TaskAssigneeKind;
  default_assignee_id?: string;
}

export interface GenerateTasksResponse {
  drafts: CreateTaskInput[];
  skill: string;
  count: number;
}

export interface SyncTasksGitHubResponse {
  repo: string;
  direction?: string;
  pushed: number;
  pulled: number;
  closed?: number;
  closed_remote?: number;
  updated_local?: number;
  deleted_local?: number;
}

export interface ExportTasksFootprintResponse {
  exported: number;
  removed: number;
  dir: string;
}

export type TaskViewMode = 'kanban' | 'list' | 'graph';

export type TaskQuickFilter = 'all' | 'frontier' | 'running' | 'review' | 'blocked';

export type TaskSortBy = 'manual' | 'priority' | 'updated' | 'newest' | 'key';

export interface TaskFilterState {
  query: string;
  frontierOnly: boolean;
  quickFilter?: TaskQuickFilter;
  assignee: string; // 'all' | 'unassigned' | 'agent:<name>' | 'team:<id>'
  priority: 'all' | TaskPriority;
  repo: string; // 'all' | repo name
  label?: string; // 'all' | label name
  sortBy?: TaskSortBy;
}

export interface TaskBoardMetrics {
  total: number;
  done: number;
  cancelled: number;
  active: number;
  frontier: number;
  /** Frontier tickets that Auto-run skips. */
  unassignedReady: number;
  running: number;
  inReview: number;
  blocked: number;
  completionPct: number;
}

export const KANBAN_STATUSES: readonly TaskStatus[] = [
  'backlog',
  'ready',
  'in_progress',
  'in_review',
  'done',
] as const;

export const ALL_TASK_STATUSES: readonly TaskStatus[] = [
  'backlog',
  'ready',
  'in_progress',
  'in_review',
  'done',
  'cancelled',
] as const;

export const TASK_STATUS_META: Record<
  TaskStatus,
  { label: string; shortLabel: string; color: string; bgSoft: string }
> = {
  backlog: {
    label: 'Backlog',
    shortLabel: 'Backlog',
    color: 'var(--text-muted)',
    bgSoft: 'rgba(113, 113, 122, 0.10)',
  },
  ready: {
    label: 'Ready',
    shortLabel: 'Ready',
    color: '#38bdf8',
    bgSoft: 'rgba(56, 189, 248, 0.12)',
  },
  in_progress: {
    label: 'In Progress',
    shortLabel: 'Running',
    color: 'var(--accent-secondary)',
    bgSoft: 'var(--accent-secondary-soft)',
  },
  in_review: {
    label: 'In Review',
    shortLabel: 'Review',
    color: 'var(--status-warn)',
    bgSoft: 'rgba(245, 158, 11, 0.12)',
  },
  done: {
    label: 'Done',
    shortLabel: 'Done',
    color: 'var(--status-ok)',
    bgSoft: 'rgba(34, 197, 94, 0.12)',
  },
  cancelled: {
    label: 'Cancelled',
    shortLabel: 'Cancelled',
    color: 'var(--text-muted)',
    bgSoft: 'rgba(113, 113, 122, 0.08)',
  },
};

export const TASK_PRIORITY_META: Record<
  TaskPriority,
  { label: string; color: string; rank: number }
> = {
  urgent: { label: 'Urgent', color: 'var(--status-err)', rank: 0 },
  high: { label: 'High', color: '#f97316', rank: 1 },
  medium: { label: 'Medium', color: 'var(--status-warn)', rank: 2 },
  low: { label: 'Low', color: 'var(--text-muted)', rank: 3 },
};
