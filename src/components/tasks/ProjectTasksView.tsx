import React, { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import {
  Bot,
  Download,
  FolderGit2,
  FolderKanban,
  GitBranch,
  KanbanSquare,
  ListChecks,
  Loader2,
  Network,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  UserMinus,
  Users,
  Zap,
} from 'lucide-react';
import { CustomSelect, SelectOption } from '../ui/CustomSelect';
import { TaskPriorityBars } from './TaskPrimitives';
import { GatewayProject } from '../../types/gateway';
import {
  ProjectTaskRecord,
  TaskFilterState,
  TaskPriority,
  TaskStatus,
  TaskViewMode,
} from '../../types/tasks';
import {
  filterProjectTasks,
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

export const ProjectTasksView: React.FC<ProjectTasksViewProps> = ({
  project: propProject,
  activeProjectId,
  onSelectProject,
  onOpenSession,
  embedded = false,
}) => {
  const { config, isConnected } = useGateway();
  const { data: projects = [] } = useProjects();
  const { data: agents = [] } = useAgents();
  const { data: teams = [] } = useTeams();
  const { data: skills = [] } = useSkills();
  const { data: models = [] } = useModels();
  const { data: combos = {} } = useCombos();

  const { projectId: routeProjectId } = useParams<{ projectId?: string }>();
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
    createTask,
    batchCreateTasks,
    updateTask,
    moveTask,
    deleteTask,
    addDependency,
    removeDependency,
    addComment,
    runTask,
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

  const [viewMode, setViewMode] = useState<TaskViewMode>('kanban');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const [aiGenOpen, setAiGenOpen] = useState(false);
  const [banner, setBanner] = useState<{ text: string; kind: 'ok' | 'err' } | null>(null);

  const [filter, setFilter] = useState<TaskFilterState>({
    query: '',
    frontierOnly: false,
    assignee: 'all',
    priority: 'all',
    repo: 'all',
  });

  const showBanner = (text: string, kind: 'ok' | 'err' = 'ok') => {
    setBanner({ text, kind });
    window.setTimeout(() => {
      setBanner((curr) => (curr?.text === text ? null : curr));
    }, 4200);
  };

  // Auto-run frontier preference stored in project metadata
  const taskMeta = ((project?.metadata as Record<string, unknown> | undefined)?.tasks || {}) as {
    auto_run_frontier?: boolean;
    max_concurrent_runs?: number;
  };
  const [autoRunLocal, setAutoRunLocal] = useState<boolean | null>(null);
  const autoRunEnabled = autoRunLocal ?? Boolean(taskMeta.auto_run_frontier);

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
      showBanner(
        next
          ? 'Auto-run Frontier enabled — approving a ticket will dispatch unblocked ready tasks.'
          : 'Auto-run Frontier paused.'
      );
    } catch (err) {
      setAutoRunLocal(!next);
      showBanner(err instanceof Error ? err.message : 'Failed to update auto-run', 'err');
    }
  };

  const filteredTasks = useMemo(() => filterProjectTasks(tasks, filter), [tasks, filter]);
  const frontierCount = useMemo(
    () => tasks.filter((t) => t.status === 'ready' && !t.is_blocked).length,
    [tasks]
  );

  const selectedTaskSummary = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) || null,
    [tasks, selectedTaskId]
  );

  const detailQuery = useProjectTaskDetail(projectId, selectedTaskId);
  const drawerTask = detailQuery.data || selectedTaskSummary;

  const handleRunTask = async (task: ProjectTaskRecord) => {
    try {
      await runTask(task.id);
      showBanner(`Started agent run for ${task.key}.`);
    } catch (err) {
      showBanner(err instanceof Error ? err.message : 'Failed to run task', 'err');
    }
  };

  const handleSyncGitHub = async (target?: { repo: string; target_repo?: string } | 'all') => {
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
        showBanner(`Synced ${githubRepos.length} GitHub repos: ${parts.join(', ')}.`);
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
      showBanner(`GitHub synced (${res.repo}): ${parts.join(', ')}.`);
    } catch (err) {
      showBanner(err instanceof Error ? err.message : 'GitHub sync failed', 'err');
    }
  };

  const handleExportFootprint = async () => {
    try {
      const res = await exportFootprint();
      showBanner(`Exported ${res.exported} markdown tickets to ${res.dir}/`);
    } catch (err) {
      showBanner(err instanceof Error ? err.message : 'Export failed', 'err');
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

  return (
    <div
      className={`flex flex-col flex-1 min-h-0 bg-[var(--bg-canvas)] ${
        embedded ? 'h-full' : 'h-full'
      }`}
    >
      {/* Top Mission Control Toolbar */}
      <div className="flex flex-col gap-2.5 px-5 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 backdrop-blur-sm">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Left: Optional Project Picker + Segmented View Switcher */}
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
                  { id: 'kanban', label: 'Kanban', icon: KanbanSquare },
                  { id: 'list', label: 'List', icon: ListChecks },
                  { id: 'graph', label: 'Graph', icon: Network },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={viewMode === id}
                  onClick={() => setViewMode(id)}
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

            <span className="text-[11.5px] font-mono tabular-nums text-[var(--text-muted)]">
              {filteredTasks.length}/{tasks.length} tickets
            </span>
          </div>

          {/* Right: Auto-run, GitHub Sync, Export, Generate AI, New Task */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={toggleAutoRun}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] text-[11.5px] font-medium border transition-colors ${
                autoRunEnabled
                  ? 'border-[var(--status-ok)]/50 bg-[rgba(34,197,94,0.12)] text-[var(--status-ok)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
              title="Automatically dispatch unblocked ready tasks when an approved task completes"
            >
              <Zap className="w-3.5 h-3.5" />
              Auto-run {autoRunEnabled ? 'ON' : 'OFF'}
            </button>

            {project.root && (
              <button
                type="button"
                disabled={isExportingFootprint}
                onClick={handleExportFootprint}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] text-[11.5px] font-medium border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
                title="Export deterministic Markdown tickets to .eay/tasks/"
              >
                {isExportingFootprint ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                Export .eay
              </button>
            )}

            {githubRepos.length === 0 ? (
              project.root ? (
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] text-[11px] font-mono border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]"
                  title="No GitHub remote detected in this project folder — tasks are stored locally in SQLite."
                >
                  <FolderGit2 className="w-3 h-3" />
                  Local only
                </span>
              ) : null
            ) : !githubConnected ? (
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] text-[11px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]"
                title={`Detected ${githubRepos.map((r) => r.full_name).join(', ')} — connect GitHub in /github to enable 2-way sync.`}
              >
                <GitBranch className="w-3 h-3" />
                GitHub disconnected
              </span>
            ) : githubRepos.length === 1 ? (
              <button
                type="button"
                disabled={isSyncingGitHub}
                onClick={() => handleSyncGitHub()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] text-[11.5px] font-medium border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
                title={`2-way sync with ${githubRepos[0].full_name}`}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingGitHub ? 'animate-spin' : ''}`} />
                Sync GitHub
              </button>
            ) : (
              <div className="min-w-[152px]">
                <CustomSelect
                  value=""
                  disabled={isSyncingGitHub}
                  size="sm"
                  align="right"
                  ariaLabel="Sync GitHub repository"
                  options={[
                    {
                      value: '',
                      label: isSyncingGitHub
                        ? 'Syncing…'
                        : `Sync GitHub (${githubRepos.length})`,
                      icon: (
                        <RefreshCw
                          className={`w-3.5 h-3.5 text-[var(--accent-secondary)] ${
                            isSyncingGitHub ? 'animate-spin' : ''
                          }`}
                        />
                      ),
                    },
                    {
                      value: '__all__',
                      label: `Sync All (${githubRepos.length} repos)`,
                      sublabel: 'Scoped per target_repo',
                      icon: <RefreshCw className="w-3.5 h-3.5 text-[var(--status-ok)]" />,
                    },
                    ...githubRepos.map((r) => ({
                      value: r.path,
                      label: r.path,
                      sublabel: r.full_name,
                      icon: <GitBranch className="w-3.5 h-3.5 text-[#38bdf8]" />,
                    })),
                  ]}
                  onChange={(v) => {
                    if (!v) return;
                    if (v === '__all__') {
                      handleSyncGitHub('all');
                    } else {
                      const found = githubRepos.find((r) => r.path === v);
                      if (found) {
                        handleSyncGitHub({
                          repo: found.full_name,
                          target_repo: found.path !== '.' ? found.path : undefined,
                        });
                      }
                    }
                  }}
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => setAiGenOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-[12px] font-medium border border-[var(--accent-secondary)]/45 bg-[var(--accent-secondary-soft)] text-[var(--text-primary)] hover:border-[var(--accent-secondary)] transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />
              Generate with AI
            </button>

            <button
              type="button"
              onClick={() => setNewTaskOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-[12px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90"
            >
              <Plus className="w-3.5 h-3.5" />
              New Task
            </button>
          </div>
        </div>

        {/* Second Row: Search & Quick Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={filter.query}
              onChange={(e) => setFilter((f) => ({ ...f, query: e.target.value }))}
              placeholder="Search key, title, label…"
              className="w-full pl-8 pr-2.5 py-1 text-[12px] rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
            />
          </div>

          <button
            type="button"
            onClick={() => setFilter((f) => ({ ...f, frontierOnly: !f.frontierOnly }))}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] text-[11.5px] font-medium border transition-colors ${
              filter.frontierOnly
                ? 'border-[#38bdf8]/60 bg-[rgba(56,189,248,0.14)] text-[#38bdf8]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Sparkles className="w-3 h-3" />
            Frontier Only
            <span className="font-mono tabular-nums text-[10.5px] opacity-80">
              ({frontierCount})
            </span>
          </button>

          <div className="min-w-[136px]">
            <CustomSelect
              value={filter.priority}
              onChange={(v) => setFilter((f) => ({ ...f, priority: v as 'all' | TaskPriority }))}
              options={priorityFilterOptions}
              size="sm"
              ariaLabel="Filter priority"
            />
          </div>

          <div className="min-w-[148px]">
            <CustomSelect
              value={filter.assignee}
              onChange={(v) => setFilter((f) => ({ ...f, assignee: v }))}
              options={assigneeFilterOptions}
              size="sm"
              ariaLabel="Filter assignee"
            />
          </div>

          {repoNames.length > 0 && (
            <div className="min-w-[132px]">
              <CustomSelect
                value={filter.repo}
                onChange={(v) => setFilter((f) => ({ ...f, repo: v }))}
                options={repoFilterOptions}
                size="sm"
                ariaLabel="Filter target repo"
              />
            </div>
          )}
        </div>

        {banner && (
          <div
            className={`px-3 py-1.5 rounded-[8px] text-[12px] border ${
              banner.kind === 'err'
                ? 'border-[var(--status-err)]/40 bg-[rgba(239,68,68,0.1)] text-[var(--status-err)]'
                : 'border-[var(--status-ok)]/35 bg-[rgba(34,197,94,0.1)] text-[var(--status-ok)]'
            }`}
          >
            {banner.text}
          </div>
        )}
      </div>

      {/* Main Content Area */}
      {isLoading ? (
        <div className="flex-1 flex items-center justify-center gap-2 text-[12.5px] text-[var(--text-muted)]">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading project tasks…
        </div>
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
      ) : viewMode === 'kanban' ? (
        <TaskKanbanBoard
          tasks={filteredTasks}
          selectedTaskId={selectedTaskId}
          onSelectTask={setSelectedTaskId}
          onMoveTask={(id, status) => moveTask(id, status)}
          onQuickCreate={async (status, title) => {
            await createTask({ title, status });
          }}
          onRunTask={handleRunTask}
        />
      ) : viewMode === 'list' ? (
        <TaskListView
          tasks={filteredTasks}
          selectedTaskId={selectedTaskId}
          onSelectTask={setSelectedTaskId}
          onBulkStatus={async (ids, status: TaskStatus) => {
            await Promise.all(ids.map((id) => moveTask(id, status)));
          }}
          onBulkRun={async (selected) => {
            await Promise.all(selected.map((t) => runTask(t.id)));
            showBanner(`Dispatched ${selected.length} agent run(s).`);
          }}
          onBulkDelete={async (ids) => {
            await Promise.all(ids.map((id) => deleteTask(id)));
          }}
          onRunTask={handleRunTask}
        />
      ) : (
        <TaskDependencyGraph
          tasks={filteredTasks}
          selectedTaskId={selectedTaskId}
          onSelectTask={setSelectedTaskId}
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
          onClose={() => setSelectedTaskId(null)}
          onUpdate={async (patch) => {
            await updateTask(drawerTask.id, patch);
          }}
          onDelete={async () => {
            await deleteTask(drawerTask.id);
            setSelectedTaskId(null);
            showBanner(`Deleted ${drawerTask.key}.`);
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
          onApprove={async (opts) => {
            const res = await approveTask(drawerTask.id, opts);
            showBanner(
              res.auto_dispatched.length > 0
                ? `Approved ${drawerTask.key} — auto-dispatched ${res.auto_dispatched.length} unblocked ticket(s).`
                : `Approved ${drawerTask.key}.`
            );
          }}
          onRequestChanges={async (fb) => {
            await requestChanges(drawerTask.id, fb);
            showBanner(`Requested changes on ${drawerTask.key} — agent resumed.`);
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
        onClose={() => setNewTaskOpen(false)}
        onCreate={async (input) => {
          const created = await createTask(input);
          showBanner(`Created ${created.key}.`);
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
          showBanner(`Created ${created.length} linked tickets.`);
        }}
      />
    </div>
  );
};
