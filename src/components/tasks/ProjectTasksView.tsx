import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowUpDown,
  Bot,
  Download,
  FilterX,
  FolderGit2,
  FolderKanban,
  GitBranch,
  KanbanSquare,
  ListChecks,
  Loader2,
  MoreHorizontal,
  Network,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Tag,
  UserMinus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { CustomSelect, SelectOption } from '../ui/CustomSelect';
import { AnchoredPopover } from '../ui/AnchoredPopover';
import { useToast } from '../ui/ToastProvider';
import { TaskPriorityBars, TaskSkeletonLoader } from './TaskPrimitives';
import { GatewayProject } from '../../types/gateway';
import {
  ProjectTaskRecord,
  TaskFilterState,
  TaskPriority,
  TaskQuickFilter,
  TaskSortBy,
  TaskStatus,
  TaskViewMode,
} from '../../types/tasks';
import {
  computeTaskMetrics,
  filterProjectTasks,
  sortProjectTasks,
  useProjectTaskDetail,
  useProjectTasks,
} from '../../hooks/tasks/useProjectTasks';
import {
  gwKey,
  useAgents,
  useCombos,
  useModels,
  useProjects,
  useSkills,
  useTeams,
} from '../../hooks/gateway/gatewayQueries';
import { useGateway } from '../../hooks/gateway/useGatewayConnection';
import { gatewayHasCapability } from '../../lib/gateway/capabilities';
import { CapabilityUnavailable } from '../ui/CapabilityUnavailable';
import { getProjectChanges, updateProject } from '../../lib/gateway/projects';
import { getProjectGitHubSummary, ProjectGitHubDetectedRepo } from '../../lib/gateway/github';
import { TaskKanbanBoard } from './TaskKanbanBoard';
import { TaskListView } from './TaskListView';
import { TaskDependencyGraph } from './TaskDependencyGraph';
import { TaskDetailDrawer } from './TaskDetailDrawer';
import { AiTaskGeneratorModal } from './AiTaskGeneratorModal';
import { NewTaskModal } from './NewTaskModal';

interface ProjectTasksViewProps {
  /** If provided, scopes to this project (used inside ProjectDetailView tab). */
  project?: GatewayProject | null;
  /** When rendered standalone at `/tasks`, allows switching between projects. */
  activeProjectId?: string | null;
  onSelectProject?: (projectId: string) => void;
  onOpenSession?: (sessionId: string) => void;
  embedded?: boolean;
}

const VIEW_STORAGE_KEY = 'eay.tasks.viewMode';
const SORT_STORAGE_KEY = 'eay.tasks.sortBy';

function readStoredView(): TaskViewMode {
  try {
    const v = window.localStorage.getItem(VIEW_STORAGE_KEY);
    if (v === 'kanban' || v === 'list' || v === 'graph') return v;
  } catch {
    // ignore storage failures
  }
  return 'kanban';
}

function readStoredSort(): TaskSortBy {
  try {
    const v = window.localStorage.getItem(SORT_STORAGE_KEY);
    if (v === 'manual' || v === 'priority' || v === 'updated' || v === 'newest' || v === 'key') {
      return v;
    }
  } catch {
    // ignore storage failures
  }
  return 'manual';
}

const DEFAULT_FILTER: TaskFilterState = {
  query: '',
  frontierOnly: false,
  quickFilter: 'all',
  assignee: 'all',
  priority: 'all',
  repo: 'all',
  label: 'all',
};

export const ProjectTasksView: React.FC<ProjectTasksViewProps> = ({
  project: propProject,
  activeProjectId,
  onSelectProject,
  onOpenSession,
  embedded = false,
}) => {
  const { config, isConnected, health } = useGateway();
  const tasksCap = gatewayHasCapability(health, 'tasks');
  const { toast } = useToast();
  const { data: projects = [] } = useProjects();
  const { data: agents = [] } = useAgents();
  const { data: teams = [] } = useTeams();
  const { data: skills = [] } = useSkills();
  const { data: models = [] } = useModels();
  const { data: combos = {} } = useCombos();

  const { projectId: routeProjectId } = useParams<{ projectId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const [pickedProjectId, setPickedProjectId] = useState<string | null>(
    propProject?.id || routeProjectId || activeProjectId || null
  );

  useEffect(() => {
    if (!propProject && routeProjectId) {
      setPickedProjectId(routeProjectId);
      setSelectedTaskId(null);
    }
  }, [propProject, routeProjectId]);

  const project: GatewayProject | null = useMemo(() => {
    if (propProject) return propProject;
    const id = routeProjectId || pickedProjectId || activeProjectId || projects[0]?.id || null;
    return projects.find((p) => p.id === id) || null;
  }, [propProject, routeProjectId, pickedProjectId, activeProjectId, projects]);

  const projectId = project?.id || null;

  const {
    tasks,
    isLoading,
    isFetching,
    refetch,
    createTask,
    batchCreateTasks,
    updateTask,
    moveTask,
    deleteTask,
    addDependency,
    removeDependency,
    addComment,
    runTask,
    cancelTask,
    approveTask,
    requestChanges,
    generateTasks,
    syncGitHub,
    exportFootprint,
    isSyncingGitHub,
    isExportingFootprint,
    isGenerating,
  } = useProjectTasks(projectId);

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

  const [viewMode, setViewMode] = useState<TaskViewMode>(readStoredView);
  const [sortBy, setSortBy] = useState<TaskSortBy>(readStoredSort);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(
    () => searchParams.get('task') || null
  );

  // Sync deep-link ?task=<taskId> (e.g. jumping directly from a Chat session to its task)
  const deepLinkedTaskId = searchParams.get('task');
  useEffect(() => {
    if (deepLinkedTaskId) {
      setSelectedTaskId(deepLinkedTaskId);
    }
  }, [deepLinkedTaskId]);

  const closeTaskDrawer = useCallback(() => {
    setSelectedTaskId(null);
    if (searchParams.has('task')) {
      const next = new URLSearchParams(searchParams);
      next.delete('task');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);
  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const [aiGenOpen, setAiGenOpen] = useState(false);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [filter, setFilter] = useState<TaskFilterState>(DEFAULT_FILTER);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const toolsAnchorRef = useRef<HTMLButtonElement | null>(null);

  const updateViewMode = useCallback((next: TaskViewMode) => {
    setViewMode(next);
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const updateSortBy = useCallback((next: TaskSortBy) => {
    setSortBy(next);
    try {
      window.localStorage.setItem(SORT_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  // Scoped keyboard shortcuts for fast task triage
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (newTaskOpen || aiGenOpen) return;

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }

      if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'n' || e.key === 'c') {
        if (!selectedTaskId) {
          e.preventDefault();
          setNewTaskOpen(true);
        }
      } else if (e.key === '1') {
        e.preventDefault();
        updateViewMode('kanban');
      } else if (e.key === '2') {
        e.preventDefault();
        updateViewMode('list');
      } else if (e.key === '3') {
        e.preventDefault();
        updateViewMode('graph');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [newTaskOpen, aiGenOpen, selectedTaskId, updateViewMode]);

  // Auto-run frontier preference stored in project metadata
  const taskMeta = ((project?.metadata as Record<string, unknown> | undefined)?.tasks || {}) as {
    auto_run_frontier?: boolean;
    max_concurrent_runs?: number;
  };
  const [autoRunLocal, setAutoRunLocal] = useState<boolean | null>(null);
  const autoRunEnabled = autoRunLocal ?? Boolean(taskMeta.auto_run_frontier);

  // Reset local override when switching projects
  useEffect(() => {
    setAutoRunLocal(null);
  }, [projectId]);

  const toggleAutoRun = async () => {
    if (!project) return;
    const next = !autoRunEnabled;
    setAutoRunLocal(next);
    try {
      const nextMeta = {
        ...(project.metadata || {}),
        tasks: {
          ...taskMeta,
          auto_run_frontier: next,
          max_concurrent_runs: taskMeta.max_concurrent_runs || 2,
        },
      };
      await updateProject(config, project.id, {
        name: project.name,
        instructions: project.instructions,
        root: project.root,
        metadata: nextMeta,
      });
      toast(
        next
          ? 'Auto-run Frontier enabled — approving a ticket dispatches unblocked ready tasks.'
          : 'Auto-run Frontier paused.',
        'success'
      );
    } catch (err) {
      setAutoRunLocal(!next);
      toast(err instanceof Error ? err.message : 'Failed to update auto-run', 'error');
    }
  };

  const metrics = useMemo(() => computeTaskMetrics(tasks), [tasks]);
  const filteredTasks = useMemo(
    () => sortProjectTasks(filterProjectTasks(tasks, filter), sortBy),
    [tasks, filter, sortBy]
  );

  const activeQuickFilter: TaskQuickFilter =
    filter.quickFilter || (filter.frontierOnly ? 'frontier' : 'all');

  const hasActiveFilters = Boolean(
    filter.query.trim() ||
      activeQuickFilter !== 'all' ||
      filter.priority !== 'all' ||
      filter.assignee !== 'all' ||
      filter.repo !== 'all' ||
      (filter.label && filter.label !== 'all')
  );

  const resetFilters = () => setFilter(DEFAULT_FILTER);

  const setQuickFilter = (next: TaskQuickFilter) => {
    setFilter((f) => ({
      ...f,
      quickFilter: next,
      frontierOnly: next === 'frontier',
    }));
  };

  const selectedTaskSummary = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) || null,
    [tasks, selectedTaskId]
  );

  const detailQuery = useProjectTaskDetail(projectId, selectedTaskId);
  const drawerTask = detailQuery.data || selectedTaskSummary;

  const drawerNav = useMemo(() => {
    if (!selectedTaskId) return { prev: null, next: null, label: undefined };
    const idx = filteredTasks.findIndex((t) => t.id === selectedTaskId);
    if (idx < 0) return { prev: null, next: null, label: undefined };
    return {
      prev: idx > 0 ? filteredTasks[idx - 1].id : null,
      next: idx < filteredTasks.length - 1 ? filteredTasks[idx + 1].id : null,
      label: `${idx + 1}/${filteredTasks.length}`,
    };
  }, [filteredTasks, selectedTaskId]);

  const handleRunTask = async (task: ProjectTaskRecord) => {
    try {
      await runTask(task.id);
      toast(`Started agent run for ${task.key}.`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to run task', 'error');
    }
  };

  const handleDuplicateTask = async (task: ProjectTaskRecord) => {
    try {
      const created = await createTask({
        title: `${task.title} (copy)`,
        description: task.description,
        status: task.status === 'done' || task.status === 'cancelled' ? 'backlog' : task.status,
        priority: task.priority,
        labels: [...task.labels],
        skills: [...task.skills],
        assignee_kind: task.assignee_kind,
        assignee_id: task.assignee_id ?? null,
        target_repo: task.target_repo ?? null,
        acceptance_criteria: task.acceptance_criteria.map((ac, idx) => ({
          id: `ac_${Date.now()}_${idx}`,
          text: ac.text,
          done: false,
        })),
      });
      setSelectedTaskId(created.id);
      toast(`Duplicated ${task.key} as ${created.key}.`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to duplicate ticket', 'error');
    }
  };

  const handleCopyKey = (task: ProjectTaskRecord) => {
    try {
      navigator.clipboard?.writeText(task.key);
      toast(`Copied ${task.key}`, 'info');
    } catch {
      // ignore
    }
  };

  const handleDeleteTask = async (task: ProjectTaskRecord) => {
    try {
      await deleteTask(task.id);
      if (selectedTaskId === task.id) setSelectedTaskId(null);
      toast(`Deleted ${task.key}.`, 'info');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to delete ticket', 'error');
    }
  };

  const handleSyncGitHub = async (target?: { repo: string; target_repo?: string } | 'all') => {
    setToolsMenuOpen(false);
    try {
      if (target === 'all' && githubRepos.length > 1) {
        let pushed = 0;
        let pulled = 0;
        let closed = 0;
        let updated = 0;
        let deleted = 0;
        for (const r of githubRepos) {
          const res = await syncGitHub({
            direction: 'both',
            repo: r.full_name,
            target_repo: r.path !== '.' ? r.path : undefined,
          });
          pushed += res.pushed ?? 0;
          pulled += res.pulled ?? 0;
          closed += res.closed_remote ?? res.closed ?? 0;
          updated += res.updated_local ?? 0;
          deleted += res.deleted_local ?? 0;
        }
        const parts = [`+${pushed} pushed`, `+${pulled} pulled`, `${closed} closed`];
        if (updated > 0) parts.push(`${updated} updated`);
        if (deleted > 0) parts.push(`${deleted} deleted`);
        toast(`Synced ${githubRepos.length} GitHub repos: ${parts.join(', ')}.`, 'success');
        return;
      }
      const single =
        target && target !== 'all'
          ? target
          : githubRepos[0]
            ? {
                repo: githubRepos[0].full_name,
                target_repo: githubRepos[0].path !== '.' ? githubRepos[0].path : undefined,
              }
            : undefined;
      const res = await syncGitHub({
        direction: 'both',
        repo: single?.repo,
        target_repo: single?.target_repo,
      });
      const closedCount = res.closed_remote ?? res.closed ?? 0;
      const updatedCount = res.updated_local ?? 0;
      const deletedCount = res.deleted_local ?? 0;
      const parts = [
        `+${res.pushed ?? 0} pushed`,
        `+${res.pulled ?? 0} pulled`,
        `${closedCount} closed`,
      ];
      if (updatedCount > 0) parts.push(`${updatedCount} updated`);
      if (deletedCount > 0) parts.push(`${deletedCount} deleted`);
      toast(`GitHub synced (${res.repo}): ${parts.join(', ')}.`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'GitHub sync failed', 'error');
    }
  };

  const handleExportFootprint = async () => {
    setToolsMenuOpen(false);
    try {
      const res = await exportFootprint();
      toast(`Exported ${res.exported} markdown tickets to ${res.dir}/`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Export failed', 'error');
    }
  };

  const projectOptions: SelectOption[] = useMemo(
    () =>
      projects.map((p) => ({
        value: p.id,
        label: p.name,
        sublabel: p.root || 'No folder attached',
        icon: <FolderKanban className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />,
      })),
    [projects]
  );

  const priorityFilterOptions: SelectOption[] = useMemo(
    () => [
      {
        value: 'all',
        label: 'All priorities',
        icon: <SlidersHorizontal className="w-3 h-3 text-[var(--text-muted)]" />,
      },
      ...(['urgent', 'high', 'medium', 'low'] as TaskPriority[]).map((p) => ({
        value: p,
        label: p.charAt(0).toUpperCase() + p.slice(1),
        icon: <TaskPriorityBars priority={p} />,
      })),
    ],
    []
  );

  const assigneeFilterOptions: SelectOption[] = useMemo(() => {
    const opts: SelectOption[] = [
      {
        value: 'all',
        label: 'All assignees',
        icon: <Users className="w-3 h-3 text-[var(--text-muted)]" />,
      },
      {
        value: 'unassigned',
        label: 'Unassigned',
        icon: <UserMinus className="w-3 h-3 text-[var(--text-muted)]" />,
      },
    ];
    for (const a of agents) {
      opts.push({
        value: `agent:${a.name}`,
        label: a.name,
        sublabel: 'Agent',
        icon: <Bot className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />,
      });
    }
    for (const tm of teams) {
      opts.push({
        value: `team:${tm.id}`,
        label: tm.name,
        sublabel: 'Team',
        icon: <Users className="w-3.5 h-3.5 text-[#38bdf8]" />,
      });
    }
    return opts;
  }, [agents, teams]);

  const labelFilterOptions: SelectOption[] = useMemo(
    () => [
      {
        value: 'all',
        label: 'All labels',
        icon: <Tag className="w-3 h-3 text-[var(--text-muted)]" />,
      },
      ...allLabels.map((lbl) => ({
        value: lbl,
        label: `#${lbl}`,
        icon: <Tag className="w-3 h-3 text-[var(--accent-secondary)]" />,
      })),
    ],
    [allLabels]
  );

  const repoFilterOptions: SelectOption[] = useMemo(
    () => [
      {
        value: 'all',
        label: 'All repos',
        icon: <FolderGit2 className="w-3 h-3 text-[var(--text-muted)]" />,
      },
      ...repoNames.map((r) => ({
        value: r,
        label: r,
        icon: <GitBranch className="w-3 h-3 text-[var(--accent-secondary)]" />,
      })),
    ],
    [repoNames]
  );

  const sortOptions: SelectOption[] = useMemo(
    () => [
      {
        value: 'manual',
        label: 'Manual order',
        icon: <ArrowUpDown className="w-3 h-3 text-[var(--text-muted)]" />,
      },
      {
        value: 'priority',
        label: 'Priority',
        icon: <ArrowUpDown className="w-3 h-3 text-[var(--accent-secondary)]" />,
      },
      {
        value: 'updated',
        label: 'Recently updated',
        icon: <ArrowUpDown className="w-3 h-3 text-[var(--text-muted)]" />,
      },
      {
        value: 'newest',
        label: 'Newest first',
        icon: <ArrowUpDown className="w-3 h-3 text-[var(--text-muted)]" />,
      },
      {
        value: 'key',
        label: 'Ticket key',
        icon: <ArrowUpDown className="w-3 h-3 text-[var(--text-muted)]" />,
      },
    ],
    []
  );

  if (!project) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[var(--bg-canvas)]">
        <KanbanSquare className="w-8 h-8 text-[var(--text-muted)] mb-3" />
        <p className="text-[14px] font-medium text-[var(--text-primary)]">No project selected</p>
        <p className="text-[12.5px] text-[var(--text-muted)] mt-1 max-w-sm">
          Create or select a project in the sidebar to manage tickets, dependencies, and autonomous
          agent runs.
        </p>
      </div>
    );
  }

  if (tasksCap === false) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-[var(--bg-canvas)]">
        <CapabilityUnavailable
          title="Tasks unavailable on this gateway"
          detail="Upgrade eay-core so project task routes are advertised in /gateway/health capabilities."
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 min-h-0 h-full bg-[var(--bg-canvas)]">
      {/* Top Mission Control Header */}
      <div className="flex flex-col border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 backdrop-blur-sm">
        {/* Row 1: Project + View Switcher + Focused Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-5 pt-3 pb-2.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            {!embedded && projects.length > 0 && (
              <div className="min-w-[172px]">
                <CustomSelect
                  value={project.id}
                  onChange={(v) => {
                    setPickedProjectId(v);
                    setSelectedTaskId(null);
                    onSelectProject?.(v);
                  }}
                  options={projectOptions}
                  size="sm"
                  ariaLabel="Select project"
                />
              </div>
            )}

            <div
              className="inline-flex items-center p-0.5 rounded-[9px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]"
              role="tablist"
              aria-label="Task views"
            >
              {(
                [
                  { id: 'kanban', label: 'Kanban', icon: KanbanSquare, keyHint: '1' },
                  { id: 'list', label: 'List', icon: ListChecks, keyHint: '2' },
                  { id: 'graph', label: 'Graph', icon: Network, keyHint: '3' },
                ] as const
              ).map(({ id, label, icon: Icon, keyHint }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={viewMode === id}
                  onClick={() => updateViewMode(id)}
                  title={`${label} view (${keyHint})`}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] text-[12px] font-medium transition-colors ${
                    viewMode === id
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Compact Workflow & Integrations Popover Trigger */}
            <button
              ref={toolsAnchorRef}
              type="button"
              onClick={() => setToolsMenuOpen((o) => !o)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] text-[12px] font-medium border transition-colors ${
                autoRunEnabled
                  ? 'border-[var(--status-ok)]/45 bg-[rgba(34,197,94,0.10)] text-[var(--status-ok)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
              }`}
              title="Automation, GitHub Sync & Export"
              aria-label="Workflow actions"
              aria-expanded={toolsMenuOpen}
            >
              {isSyncingGitHub || isExportingFootprint ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : autoRunEnabled ? (
                <Zap className="w-3.5 h-3.5" />
              ) : (
                <MoreHorizontal className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">
                {autoRunEnabled ? 'Auto-run ON' : 'Actions'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setAiGenOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] text-[12px] font-medium border border-[var(--accent-secondary)]/45 bg-[var(--accent-secondary-soft)] text-[var(--text-primary)] hover:border-[var(--accent-secondary)] transition-colors"
              title="Break down a feature into linked tickets with AI"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />
              <span className="hidden sm:inline">AI Slice</span>
            </button>

            <button
              type="button"
              onClick={() => setNewTaskOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-[12px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity"
              title="Create new task (N)"
            >
              <Plus className="w-3.5 h-3.5" />
              New Task
            </button>
          </div>
        </div>

        {/* Row 2: Interactive Unboxed Progress & Quick-Filter Strip */}
        {tasks.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-1.5 border-t border-[var(--border-subtle)]/60 text-[11.5px]">
            <div className="flex items-center gap-1 sm:gap-2 flex-wrap" role="group" aria-label="Quick status filters">
              {(
                [
                  { id: 'all', label: 'All', count: metrics.total, tone: undefined },
                  {
                    id: 'frontier',
                    label: 'Frontier',
                    count: metrics.frontier,
                    tone: '#38bdf8',
                  },
                  {
                    id: 'running',
                    label: 'Running',
                    count: metrics.running,
                    tone: 'var(--accent-secondary)',
                    live: metrics.running > 0,
                  },
                  {
                    id: 'review',
                    label: 'In Review',
                    count: metrics.inReview,
                    tone: 'var(--status-warn)',
                  },
                  {
                    id: 'blocked',
                    label: 'Blocked',
                    count: metrics.blocked,
                    tone: 'var(--status-err)',
                  },
                ] as Array<{
                  id: TaskQuickFilter;
                  label: string;
                  count: number;
                  tone?: string;
                  live?: boolean;
                }>
              ).map((item) => {
                const active = activeQuickFilter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      setQuickFilter(active && item.id !== 'all' ? 'all' : item.id)
                    }
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] transition-colors ${
                      active
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]/60'
                    }`}
                  >
                    {item.live && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-secondary)] animate-pulse" />
                    )}
                    <span>{item.label}</span>
                    <span
                      className="font-mono tabular-nums text-[11px]"
                      style={{
                        color:
                          active || item.count > 0
                            ? item.tone || 'var(--text-secondary)'
                            : 'var(--text-muted)',
                      }}
                    >
                      {item.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Right: Clean Inline Progress Bar & Completion Readout */}
            <div className="flex items-center gap-2.5 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
              <div className="w-20 h-[4px] rounded-full bg-[var(--border-subtle)] overflow-hidden">
                <div
                  className="h-full rounded-full transition-[width] duration-300"
                  style={{
                    width: `${metrics.completionPct}%`,
                    background:
                      metrics.completionPct === 100
                        ? 'var(--status-ok)'
                        : 'var(--accent-secondary)',
                  }}
                />
              </div>
              <span className="text-[var(--text-secondary)]">
                {metrics.completionPct}%
              </span>
              <span className="hidden sm:inline">
                ({metrics.done}/{metrics.total - metrics.cancelled} done)
              </span>
            </div>
          </div>
        )}

        {/* Row 3: Search, Facets & Sort */}
        <div className="flex flex-wrap items-center gap-2 px-5 py-2 border-t border-[var(--border-subtle)]/60">
          <div className="relative flex-1 min-w-[190px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              value={filter.query}
              onChange={(e) => setFilter((f) => ({ ...f, query: e.target.value }))}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  if (filter.query) setFilter((f) => ({ ...f, query: '' }));
                  else searchInputRef.current?.blur();
                }
              }}
              placeholder="Search key, title, #label… (/)"
              className="w-full pl-8 pr-7 py-1 text-[12px] rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
            />
            {filter.query && (
              <button
                type="button"
                onClick={() => setFilter((f) => ({ ...f, query: '' }))}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                aria-label="Clear search"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="min-w-[128px]">
            <CustomSelect
              value={filter.priority}
              onChange={(v) => setFilter((f) => ({ ...f, priority: v as 'all' | TaskPriority }))}
              options={priorityFilterOptions}
              size="sm"
              ariaLabel="Filter priority"
            />
          </div>

          <div className="min-w-[138px]">
            <CustomSelect
              value={filter.assignee}
              onChange={(v) => setFilter((f) => ({ ...f, assignee: v }))}
              options={assigneeFilterOptions}
              size="sm"
              ariaLabel="Filter assignee"
            />
          </div>

          {allLabels.length > 0 && (
            <div className="min-w-[122px]">
              <CustomSelect
                value={filter.label || 'all'}
                onChange={(v) => setFilter((f) => ({ ...f, label: v }))}
                options={labelFilterOptions}
                size="sm"
                ariaLabel="Filter label"
              />
            </div>
          )}

          {repoNames.length > 0 && (
            <div className="min-w-[126px]">
              <CustomSelect
                value={filter.repo}
                onChange={(v) => setFilter((f) => ({ ...f, repo: v }))}
                options={repoFilterOptions}
                size="sm"
                ariaLabel="Filter target repo"
              />
            </div>
          )}

          <div className="min-w-[134px] ml-auto">
            <CustomSelect
              value={sortBy}
              onChange={(v) => updateSortBy(v as TaskSortBy)}
              options={sortOptions}
              size="sm"
              align="right"
              ariaLabel="Sort tasks"
            />
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-[7px] text-[11.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
              title="Reset all active filters"
            >
              <FilterX className="w-3.5 h-3.5" />
              Reset
              <span className="font-mono tabular-nums text-[10.5px] text-[var(--text-muted)]">
                ({filteredTasks.length}/{tasks.length})
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Workflow & Integrations Popover */}
      <AnchoredPopover
        open={toolsMenuOpen}
        anchorRef={toolsAnchorRef}
        onClose={() => setToolsMenuOpen(false)}
        width={268}
        ariaLabel="Task workflow actions"
      >
        <div className="p-2 space-y-1.5 text-[12px]">
          {/* Auto-run Frontier */}
          <button
            type="button"
            onClick={toggleAutoRun}
            className="w-full flex items-start justify-between gap-2 px-2.5 py-2 rounded-[7px] text-left hover:bg-[var(--bg-hover)] transition-colors"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                <Zap
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: autoRunEnabled ? 'var(--status-ok)' : 'var(--text-muted)' }}
                />
                Auto-run Frontier
              </div>
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-snug">
                Auto-dispatch unblocked ready tasks when an approved ticket finishes.
              </p>
            </div>
            <span
              className={`shrink-0 text-[10.5px] font-mono font-semibold mt-0.5 ${
                autoRunEnabled ? 'text-[var(--status-ok)]' : 'text-[var(--text-muted)]'
              }`}
            >
              {autoRunEnabled ? 'ON' : 'OFF'}
            </span>
          </button>

          <div className="border-t border-[var(--border-subtle)]/70 my-1" />

          {/* GitHub Sync section */}
          {githubRepos.length === 0 ? (
            <div className="px-2.5 py-1.5 text-[11px] text-[var(--text-muted)] flex items-center gap-2">
              <FolderGit2 className="w-3.5 h-3.5 shrink-0" />
              <span>Local SQLite only — no GitHub remote detected.</span>
            </div>
          ) : !githubConnected ? (
            <div className="px-2.5 py-1.5 text-[11px] text-[var(--text-muted)] flex items-center gap-2">
              <GitBranch className="w-3.5 h-3.5 shrink-0" />
              <span>
                Detected {githubRepos.length} repo{githubRepos.length > 1 ? 's' : ''} — connect
                GitHub to enable 2-way sync.
              </span>
            </div>
          ) : githubRepos.length === 1 ? (
            <button
              type="button"
              disabled={isSyncingGitHub}
              onClick={() => handleSyncGitHub()}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[7px] text-left hover:bg-[var(--bg-hover)] disabled:opacity-40"
            >
              <span className="inline-flex items-center gap-2 text-[var(--text-primary)] truncate">
                <RefreshCw
                  className={`w-3.5 h-3.5 text-[var(--accent-secondary)] shrink-0 ${
                    isSyncingGitHub ? 'animate-spin' : ''
                  }`}
                />
                <span className="truncate">Sync {githubRepos[0].full_name}</span>
              </span>
            </button>
          ) : (
            <div className="space-y-0.5">
              <div className="px-2.5 pt-1 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                GitHub 2-Way Sync
              </div>
              <button
                type="button"
                disabled={isSyncingGitHub}
                onClick={() => handleSyncGitHub('all')}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[7px] text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[var(--status-ok)] shrink-0" />
                <span>Sync all ({githubRepos.length} repos)</span>
              </button>
              {githubRepos.map((r) => (
                <button
                  key={r.path}
                  type="button"
                  disabled={isSyncingGitHub}
                  onClick={() =>
                    handleSyncGitHub({
                      repo: r.full_name,
                      target_repo: r.path !== '.' ? r.path : undefined,
                    })
                  }
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[7px] text-left text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40"
                >
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <GitBranch className="w-3 h-3 text-[#38bdf8] shrink-0" />
                    <span className="truncate">{r.path}</span>
                  </span>
                  <span className="text-[10px] font-mono text-[var(--text-muted)] truncate max-w-[110px]">
                    {r.full_name}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Export .eay & Refresh */}
          {project.root && (
            <button
              type="button"
              disabled={isExportingFootprint}
              onClick={handleExportFootprint}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[7px] text-left text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              Export Markdown (.eay/tasks/)
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              refetch();
              setToolsMenuOpen(false);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[7px] text-left text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${isFetching ? 'animate-spin' : ''}`} />
            Refresh board
          </button>

          <div className="border-t border-[var(--border-subtle)]/70 pt-2 px-2.5 pb-1 text-[10.5px] font-mono text-[var(--text-muted)] flex items-center justify-between">
            <span>N new · / search</span>
            <span>1–3 views</span>
          </div>
        </div>
      </AnchoredPopover>

      {/* Main Content Area */}
      {isLoading ? (
        <TaskSkeletonLoader viewMode={viewMode} />
      ) : tasks.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
          <div className="w-11 h-11 rounded-[12px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] flex items-center justify-center mb-3.5">
            <KanbanSquare className="w-5 h-5 text-[var(--accent-secondary)]" />
          </div>
          <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
            No tickets yet for {project.name}
          </h3>
          <p className="text-[12.5px] text-[var(--text-muted)] mt-1 max-w-md">
            Break down a feature with AI vertical slices or create your first ticket manually.
            Agents can read, update, and execute unblocked frontier tickets autonomously.
          </p>
          <div className="flex items-center gap-2.5 mt-5">
            <button
              type="button"
              onClick={() => setAiGenOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[9px] text-[12.5px] font-medium border border-[var(--accent-secondary)]/50 bg-[var(--accent-secondary-soft)] text-[var(--text-primary)]"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />
              Generate with AI
            </button>
            <button
              type="button"
              onClick={() => setNewTaskOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[9px] text-[12.5px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)]"
            >
              <Plus className="w-3.5 h-3.5" />
              Create first ticket
            </button>
          </div>
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
          <FilterX className="w-7 h-7 text-[var(--text-muted)] mb-3" />
          <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
            No tickets match your current filters
          </h3>
          <p className="text-[12.5px] text-[var(--text-muted)] mt-1 max-w-sm">
            {tasks.length} ticket{tasks.length === 1 ? '' : 's'} exist in {project.name}, but none
            match the active search or filter criteria.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[8px] text-[12px] font-medium border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <FilterX className="w-3.5 h-3.5" />
            Reset all filters
          </button>
        </div>
      ) : viewMode === 'kanban' ? (
        <TaskKanbanBoard
          tasks={filteredTasks}
          selectedTaskId={selectedTaskId}
          sortBy={sortBy}
          onSelectTask={setSelectedTaskId}
          onMoveTask={(id, status, position) => moveTask(id, status, position)}
          onQuickCreate={async (status, title, priority) => {
            const created = await createTask({ title, status, priority });
            toast(`Created ${created.key}.`, 'success');
          }}
          onRunTask={handleRunTask}
          onUpdateTask={async (id, patch) => {
            await updateTask(id, patch);
          }}
          onDuplicateTask={handleDuplicateTask}
          onDeleteTask={handleDeleteTask}
          onCopyKey={handleCopyKey}
        />
      ) : viewMode === 'list' ? (
        <TaskListView
          tasks={filteredTasks}
          selectedTaskId={selectedTaskId}
          sortBy={sortBy}
          onSelectTask={setSelectedTaskId}
          onBulkStatus={async (ids, status: TaskStatus) => {
            await Promise.all(ids.map((id) => moveTask(id, status)));
            toast(`Updated ${ids.length} ticket(s).`, 'success');
          }}
          onBulkPriority={async (ids, priority: TaskPriority) => {
            await Promise.all(ids.map((id) => updateTask(id, { priority })));
            toast(`Updated priority on ${ids.length} ticket(s).`, 'success');
          }}
          onBulkRun={async (selected) => {
            await Promise.all(selected.map((t) => runTask(t.id)));
            toast(`Dispatched ${selected.length} agent run(s).`, 'success');
          }}
          onBulkDelete={async (ids) => {
            await Promise.all(ids.map((id) => deleteTask(id)));
            if (selectedTaskId && ids.includes(selectedTaskId)) setSelectedTaskId(null);
            toast(`Deleted ${ids.length} ticket(s).`, 'info');
          }}
          onRunTask={handleRunTask}
          onUpdateTask={async (id, patch) => {
            await updateTask(id, patch);
          }}
          onQuickCreate={async (status, title) => {
            const created = await createTask({ title, status });
            toast(`Created ${created.key}.`, 'success');
          }}
          onDuplicateTask={handleDuplicateTask}
          onDeleteTask={handleDeleteTask}
          onCopyKey={handleCopyKey}
        />
      ) : (
        <TaskDependencyGraph
          tasks={filteredTasks}
          selectedTaskId={selectedTaskId}
          onSelectTask={setSelectedTaskId}
          onRunTask={handleRunTask}
          onAddDependency={async (taskId, blockerId) => {
            try {
              await addDependency(taskId, blockerId);
              const src = tasks.find((t) => t.id === blockerId);
              const dst = tasks.find((t) => t.id === taskId);
              toast(
                `Linked dependency: ${src?.key || 'task'} blocks ${dst?.key || 'task'}.`,
                'success'
              );
            } catch (err) {
              toast(
                err instanceof Error ? err.message : 'Failed to link dependency',
                'error'
              );
            }
          }}
          onRemoveDependency={async (taskId, blockerId) => {
            try {
              await removeDependency(taskId, blockerId);
              toast('Dependency link removed.', 'info');
            } catch (err) {
              toast(
                err instanceof Error ? err.message : 'Failed to remove dependency',
                'error'
              );
            }
          }}
        />
      )}

      {/* Slide-over Detail Drawer */}
      {drawerTask && (
        <TaskDetailDrawer
          projectId={project.id}
          projectRoot={project.root}
          task={drawerTask}
          allTasks={tasks}
          agents={agents}
          teams={teams}
          skills={skills}
          repoNames={repoNames}
          existingLabels={allLabels}
          prevTaskId={drawerNav.prev}
          nextTaskId={drawerNav.next}
          positionLabel={drawerNav.label}
          onSelectTask={setSelectedTaskId}
          onClose={closeTaskDrawer}
          onUpdate={async (patch) => {
            await updateTask(drawerTask.id, patch);
          }}
          onDelete={async () => {
            await handleDeleteTask(drawerTask);
          }}
          onDuplicate={async () => {
            await handleDuplicateTask(drawerTask);
          }}
          onAddDependency={async (blockerId) => {
            await addDependency(drawerTask.id, blockerId);
          }}
          onRemoveDependency={async (blockerId) => {
            await removeDependency(drawerTask.id, blockerId);
          }}
          onAddComment={async (body) => {
            await addComment(drawerTask.id, body);
          }}
          onRun={async () => {
            await handleRunTask(drawerTask);
          }}
          onCancel={async () => {
            await cancelTask(drawerTask.id);
            toast(`Stopped run for ${drawerTask.key}.`, 'info');
          }}
          onApprove={async (opts) => {
            const res = await approveTask(drawerTask.id, opts);
            toast(
              res.auto_dispatched.length > 0
                ? `Approved ${drawerTask.key} — auto-dispatched ${res.auto_dispatched.length} unblocked ticket(s).`
                : `Approved ${drawerTask.key}.`,
              'success'
            );
          }}
          onRequestChanges={async (fb) => {
            await requestChanges(drawerTask.id, fb);
            toast(`Requested changes on ${drawerTask.key} — agent resumed.`, 'info');
          }}
          onOpenSession={onOpenSession}
        />
      )}

      {/* Modals */}
      <NewTaskModal
        open={newTaskOpen}
        agents={agents}
        teams={teams}
        repoNames={repoNames}
        existingLabels={allLabels}
        onClose={() => setNewTaskOpen(false)}
        onCreate={async (input) => {
          const created = await createTask(input);
          toast(`Created ${created.key}.`, 'success');
        }}
      />

      <AiTaskGeneratorModal
        open={aiGenOpen}
        skills={skills}
        agents={agents}
        teams={teams}
        models={models}
        combos={combos}
        repoNames={repoNames}
        isGenerating={isGenerating}
        onClose={() => setAiGenOpen(false)}
        onGenerate={async (payload) => {
          const res = await generateTasks(payload);
          return res.drafts;
        }}
        onConfirmBatch={async (selected) => {
          const created = await batchCreateTasks(selected);
          toast(`Created ${created.length} linked tickets.`, 'success');
        }}
      />
    </div>
  );
};
