import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { KanbanSquare } from 'lucide-react';
import { useToast } from '../ui/ToastProvider';
import { GatewayProject } from '../../types/gateway';
import { TaskFilterState, TaskQuickFilter, TaskSortBy, TaskViewMode } from '../../types/tasks';
import {
  computeTaskMetrics,
  filterProjectTasks,
  sortProjectTasks,
  useProjectTaskDetail,
  useProjectTasks,
} from '../../hooks/tasks/useProjectTasks';
import {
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
import {
  DEFAULT_FILTER,
  SORT_STORAGE_KEY,
  VIEW_STORAGE_KEY,
  readStoredSort,
  readStoredView,
} from '../../lib/tasks/projectTasksViewDefaults';
import { useProjectTasksViewRepos } from '../../hooks/tasks/useProjectTasksViewRepos';
import { useProjectTasksGitHubPull } from '../../hooks/tasks/useProjectTasksGitHubPull';
import { useProjectTasksViewAutoRun } from '../../hooks/tasks/useProjectTasksViewAutoRun';
import { buildProjectTasksViewHandlers } from '../../hooks/tasks/buildProjectTasksViewHandlers';
import { useProjectTasksViewFilterOptions } from './useProjectTasksViewFilterOptions';
import { ProjectTasksViewHeader } from './ProjectTasksViewHeader';
import { ProjectTasksViewToolsPopover } from './ProjectTasksViewToolsPopover';
import { ProjectTasksViewContent } from './ProjectTasksViewContent';
import { TaskDetailDrawer } from './detailDrawer/TaskDetailDrawer';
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

  const { githubConnected, githubRepos, repoNames, allLabels } = useProjectTasksViewRepos(
    config,
    isConnected,
    projectId,
    project,
    tasks
  );

  const githubPull = useProjectTasksGitHubPull(
    config,
    health,
    projectId,
    githubConnected,
    githubRepos,
    tasks
  );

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

  const { autoRunEnabled, toggleAutoRun } = useProjectTasksViewAutoRun(
    project,
    projectId,
    config,
    toast
  );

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

  const {
    handleRunTask,
    handleDuplicateTask,
    handleCopyKey,
    handleDeleteTask,
    handleSyncGitHub,
    handleExportFootprint,
  } = buildProjectTasksViewHandlers({
    runTask,
    createTask,
    deleteTask,
    syncGitHub,
    exportFootprint,
    selectedTaskId,
    setSelectedTaskId,
    setToolsMenuOpen,
    githubRepos,
    toast,
  });

  const {
    projectOptions,
    priorityFilterOptions,
    assigneeFilterOptions,
    labelFilterOptions,
    repoFilterOptions,
    sortOptions,
  } = useProjectTasksViewFilterOptions(projects, agents, teams, allLabels, repoNames);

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
      <ProjectTasksViewHeader
        embedded={embedded}
        projects={projects}
        project={project}
        setPickedProjectId={setPickedProjectId}
        setSelectedTaskId={setSelectedTaskId}
        onSelectProject={onSelectProject}
        projectOptions={projectOptions}
        viewMode={viewMode}
        updateViewMode={updateViewMode}
        toolsAnchorRef={toolsAnchorRef}
        setToolsMenuOpen={setToolsMenuOpen}
        autoRunEnabled={autoRunEnabled}
        toolsMenuOpen={toolsMenuOpen}
        isSyncingGitHub={isSyncingGitHub}
        isExportingFootprint={isExportingFootprint}
        setAiGenOpen={setAiGenOpen}
        setNewTaskOpen={setNewTaskOpen}
        tasks={tasks}
        metrics={metrics}
        activeQuickFilter={activeQuickFilter}
        setQuickFilter={setQuickFilter}
        searchInputRef={searchInputRef}
        filter={filter}
        setFilter={setFilter}
        priorityFilterOptions={priorityFilterOptions}
        assigneeFilterOptions={assigneeFilterOptions}
        allLabels={allLabels}
        labelFilterOptions={labelFilterOptions}
        repoNames={repoNames}
        repoFilterOptions={repoFilterOptions}
        sortBy={sortBy}
        updateSortBy={updateSortBy}
        sortOptions={sortOptions}
        hasActiveFilters={hasActiveFilters}
        resetFilters={resetFilters}
        filteredTasks={filteredTasks}
      />

      {/* Workflow & Integrations Popover */}
      <ProjectTasksViewToolsPopover
        toolsMenuOpen={toolsMenuOpen}
        toolsAnchorRef={toolsAnchorRef}
        setToolsMenuOpen={setToolsMenuOpen}
        toggleAutoRun={toggleAutoRun}
        autoRunEnabled={autoRunEnabled}
        unassignedReady={metrics.unassignedReady}
        githubPull={githubPull}
        githubRepos={githubRepos}
        githubConnected={githubConnected}
        isSyncingGitHub={isSyncingGitHub}
        handleSyncGitHub={handleSyncGitHub}
        project={project}
        isExportingFootprint={isExportingFootprint}
        handleExportFootprint={handleExportFootprint}
        refetch={refetch}
        isFetching={isFetching}
      />

      {/* Main Content Area */}
      <ProjectTasksViewContent
        isLoading={isLoading}
        viewMode={viewMode}
        tasks={tasks}
        filteredTasks={filteredTasks}
        project={project}
        selectedTaskId={selectedTaskId}
        setSelectedTaskId={setSelectedTaskId}
        sortBy={sortBy}
        assigneeOptions={assigneeFilterOptions.filter((o) => o.value !== 'all')}
        setAiGenOpen={setAiGenOpen}
        setNewTaskOpen={setNewTaskOpen}
        resetFilters={resetFilters}
        moveTask={moveTask}
        createTask={createTask}
        updateTask={updateTask}
        runTask={runTask}
        deleteTask={deleteTask}
        addDependency={addDependency}
        removeDependency={removeDependency}
        handleRunTask={handleRunTask}
        handleDuplicateTask={handleDuplicateTask}
        handleDeleteTask={handleDeleteTask}
        handleCopyKey={handleCopyKey}
        toast={toast}
      />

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
