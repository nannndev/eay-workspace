import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, FolderOpen } from 'lucide-react';
import {
  GatewayProject,
  GatewaySessionSummary,
  WorkspaceSession,
} from '../../types/gateway';
import {
  deleteProject,
  getProjectDetail,
  getProjectFootprint,
  getProjectGitStatus,
  getProjectUsage,
  updateProject,
} from '../../lib/gateway';
import { useGateway } from '../../hooks/gateway/useGatewayConnection';
import {
  gwKey,
  useAgents,
  useCombos,
  useMcpServers,
  useModels,
  useProjects,
  useSkills,
  useTeams,
} from '../../hooks/gateway/gatewayQueries';
import {
  mergeProjectDefaultsIntoMetadata,
  ProjectDefaults,
} from './projectDefaults';
import { ProjectOverviewTab } from './ProjectOverviewTab';
import { ProjectInstructionsTab } from './ProjectInstructionsTab';
import { ProjectDefaultsTab } from './ProjectDefaultsTab';
import { ProjectTeamsAccessTab } from './ProjectTeamsAccessTab';
import { ProjectUsageTab } from './ProjectUsageTab';
import { ProjectSettingsTab } from './ProjectSettingsTab';
import { ProjectGitHubTab } from './ProjectGitHubTab';
import { ProjectCortexView } from './cortex/ProjectCortexView';
import { ProjectTasksView } from '../tasks/ProjectTasksView';
import {
  ProjectIconConfig,
  mergeProjectIconIntoMetadata,
} from '../../lib/projects/projectIcon';
import { PROJECT_TABS, ProjectDetailViewHeader } from './ProjectDetailViewHeader';
import type { ProjectTabId } from './ProjectDetailViewHeader';

export type { ProjectTabId };

const VALID_TABS = new Set<string>(PROJECT_TABS.map((t) => t.id));

interface ProjectDetailViewProps {
  sessions: WorkspaceSession[];
  onBackToWorkspace: () => void;
  onNewChatInProject: (projectId: string) => void;
  onOpenLocalSession: (projectId: string, sessionId: string) => void;
  onOpenGatewaySession: (summary: GatewaySessionSummary) => void;
  onToggleFiles?: () => void;
  onOpenProjectFile?: (projectId: string, path: string, options?: { split?: boolean }) => void;
  onAskAgentInProject?: (projectId: string, prompt: string) => void;
  onProjectDeleted: (projectId: string) => void;
}

export const ProjectDetailView: React.FC<ProjectDetailViewProps> = ({
  sessions,
  onBackToWorkspace,
  onNewChatInProject,
  onOpenLocalSession,
  onOpenGatewaySession,
  onToggleFiles,
  onOpenProjectFile,
  onAskAgentInProject,
  onProjectDeleted,
}) => {
  const { projectId, tab } = useParams<{ projectId: string; tab?: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { config, isConnected } = useGateway();

  const { data: projects = [] } = useProjects();
  const { data: models = [] } = useModels();
  const { data: combos = {} } = useCombos();
  const { data: agents = [] } = useAgents();
  const { data: skills = [] } = useSkills();
  const { data: mcpServers = [] } = useMcpServers();
  const { data: allTeams = [] } = useTeams();

  const [usageDays, setUsageDays] = useState(7);
  const [notice, setNotice] = useState<{ message: string; kind: 'success' | 'error' } | null>(null);
  const [iconPopoverOpen, setIconPopoverOpen] = useState(false);
  const [cortexFullView, setCortexFullView] = useState(false);
  const iconPopoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!iconPopoverOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (iconPopoverRef.current && !iconPopoverRef.current.contains(e.target as Node)) {
        setIconPopoverOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIconPopoverOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [iconPopoverOpen]);

  const activeTab: ProjectTabId =
    tab && VALID_TABS.has(tab) ? (tab as ProjectTabId) : 'overview';

  useEffect(() => {
    setCortexFullView(false);
  }, [projectId, activeTab]);

  const projectFromList = useMemo(
    () => projects.find((p) => p.id === projectId) || null,
    [projects, projectId]
  );

  const detailQuery = useQuery({
    queryKey: [...gwKey(config, 'projectDetail'), projectId] as const,
    queryFn: () => getProjectDetail(config, projectId!),
    enabled: isConnected && Boolean(projectId),
  });

  const project: GatewayProject | null = detailQuery.data?.project || projectFromList;

  const footprintQuery = useQuery({
    queryKey: [...gwKey(config, 'projectFootprint'), projectId] as const,
    queryFn: () => getProjectFootprint(config, projectId!),
    enabled: isConnected && Boolean(projectId),
  });

  const gitQuery = useQuery({
    queryKey: [...gwKey(config, 'projectGit'), projectId] as const,
    queryFn: () => getProjectGitStatus(config, projectId!),
    enabled: isConnected && Boolean(projectId) && Boolean(project?.root),
  });

  const usageQuery = useQuery({
    queryKey: [...gwKey(config, 'projectUsage'), projectId, usageDays] as const,
    queryFn: () => getProjectUsage(config, projectId!, usageDays),
    enabled: isConnected && Boolean(projectId),
  });

  const localSessions = useMemo(
    () => sessions.filter((s) => s.projectId === projectId),
    [sessions, projectId]
  );

  const showNotice = (message: string, kind: 'success' | 'error' = 'success') => {
    setNotice({ message, kind });
    window.setTimeout(() => {
      setNotice((curr) => (curr?.message === message ? null : curr));
    }, 3200);
  };

  const selectTab = (nextTab: string) => {
    if (!projectId) return;
    navigate(nextTab === 'overview' ? `/projects/${projectId}` : `/projects/${projectId}/${nextTab}`);
  };

  const invalidateProjectQueries = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: gwKey(config, 'projects') }),
      queryClient.invalidateQueries({ queryKey: [...gwKey(config, 'projectDetail'), projectId] }),
      queryClient.invalidateQueries({ queryKey: [...gwKey(config, 'projectFootprint'), projectId] }),
      queryClient.invalidateQueries({ queryKey: [...gwKey(config, 'projectGit'), projectId] }),
    ]);
  };

  const handleSaveInstructions = async (instructions: string) => {
    if (!project) return;
    await updateProject(config, project.id, {
      name: project.name,
      instructions,
      metadata: project.metadata || {},
      root: project.root,
    });
    await invalidateProjectQueries();
  };

  const handleSaveDefaults = async (defaults: ProjectDefaults) => {
    if (!project) return;
    const metadata = mergeProjectDefaultsIntoMetadata(project.metadata, defaults);
    await updateProject(config, project.id, {
      name: project.name,
      instructions: project.instructions || '',
      metadata,
      root: project.root,
    });
    await invalidateProjectQueries();
  };

  const handleSaveCortexMetadata = async (metadata: Record<string, unknown>) => {
    if (!project) return;
    await updateProject(config, project.id, {
      name: project.name,
      instructions: project.instructions || '',
      metadata,
      root: project.root,
    });
    await invalidateProjectQueries();
  };

  const handleUpdateSettings = async (payload: {
    name: string;
    root?: string;
    create?: boolean;
    metadata: Record<string, unknown>;
  }) => {
    if (!project) return;
    await updateProject(config, project.id, {
      name: payload.name,
      instructions: project.instructions || '',
      metadata: payload.metadata,
      root: payload.root,
      create: payload.create,
    });
    await invalidateProjectQueries();
  };

  const handleQuickSaveIcon = async (nextIcon: ProjectIconConfig | null) => {
    if (!project) return;
    try {
      const metadata = mergeProjectIconIntoMetadata(project.metadata, nextIcon);
      await updateProject(config, project.id, {
        name: project.name,
        instructions: project.instructions || '',
        metadata,
        root: project.root,
      });
      await invalidateProjectQueries();
      showNotice('Project icon updated.');
    } catch (err) {
      showNotice(
        err instanceof Error ? err.message : 'Failed to update project icon.',
        'error'
      );
    }
  };

  const handleDeleteProject = async () => {
    if (!project) return;
    await deleteProject(config, project.id);
    await queryClient.invalidateQueries({ queryKey: gwKey(config, 'projects') });
    onProjectDeleted(project.id);
  };

  if (!project) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-[var(--bg-canvas)] px-6 text-center">
        <FolderOpen className="w-8 h-8 text-[var(--text-muted)]" />
        <h1 className="mt-3 text-base font-semibold text-[var(--text-primary)]">
          Project not found
        </h1>
        <p className="mt-1 text-xs text-[var(--text-muted)] max-w-sm">
          This project may have been removed or the gateway is still loading your projects list.
        </p>
        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            onClick={onBackToWorkspace}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Workspace
          </button>
        </div>
      </div>
    );
  }

  const linkedTeamCount =
    detailQuery.data?.teams?.length ??
    allTeams.filter((t) => t.project === project.id).length;

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden">
      {/* Page Header & Tab Bar (hidden when Cortex Full View is active) */}
      {!(activeTab === 'cortex' && cortexFullView) && (
      <ProjectDetailViewHeader
        project={project}
        config={config}
        gitStatus={gitQuery.data}
        localSessionCount={localSessions.length}
        linkedTeamCount={linkedTeamCount}
        activeTab={activeTab}
        iconPopoverOpen={iconPopoverOpen}
        setIconPopoverOpen={setIconPopoverOpen}
        iconPopoverRef={iconPopoverRef}
        onBackToWorkspace={onBackToWorkspace}
        onToggleFiles={onToggleFiles}
        onNewChatInProject={onNewChatInProject}
        handleQuickSaveIcon={handleQuickSaveIcon}
        selectTab={selectTab}
      />
      )}

      {/* Main Content */}
      {activeTab === 'tasks' ? (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <ProjectTasksView
            project={project}
            embedded
            onOpenSession={(sessionId) => onOpenLocalSession(project.id, sessionId)}
          />
        </div>
      ) : activeTab === 'cortex' ? (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <ProjectCortexView
            config={config}
            project={project}
            detail={detailQuery.data}
            footprint={footprintQuery.data ?? project.footprint}
            gitStatus={gitQuery.data}
            localSessions={localSessions}
            onSaveProjectMetadata={handleSaveCortexMetadata}
            onFootprintChanged={() => {
              void queryClient.invalidateQueries({
                queryKey: [...gwKey(config, 'projectFootprint'), projectId],
              });
            }}
            onOpenLocalSession={(sessionId) => onOpenLocalSession(project.id, sessionId)}
            onSelectTab={selectTab}
            onOpenProjectFile={
              onOpenProjectFile
                ? (path, opts) => onOpenProjectFile(project.id, path, opts)
                : undefined
            }
            onAskAgentPrompt={
              onAskAgentInProject ? (prompt) => onAskAgentInProject(project.id, prompt) : undefined
            }
            isFullView={cortexFullView}
            onToggleFullView={() => setCortexFullView((v) => !v)}
          />
        </div>
      ) : (
      <main className="flex-1 overflow-y-auto px-5 py-6">
        <div className="w-full space-y-4">
          {notice && (
            <div
              role="status"
              className={`px-3.5 py-2 text-xs rounded-[var(--radius-sm)] border ${
                notice.kind === 'error'
                  ? 'border-[var(--status-err)]/40 bg-[var(--status-err)]/10 text-[var(--status-err)]'
                  : 'border-[var(--accent)]/35 bg-[var(--accent)]/10 text-[var(--text-primary)]'
              }`}
            >
              {notice.message}
            </div>
          )}

          {activeTab === 'overview' && (
            <ProjectOverviewTab
              project={project}
              detail={detailQuery.data}
              footprint={footprintQuery.data ?? project.footprint}
              gitStatus={gitQuery.data}
              usage7d={usageQuery.data}
              localSessions={localSessions}
              onNewChat={() => onNewChatInProject(project.id)}
              onOpenLocalSession={(sessionId) => onOpenLocalSession(project.id, sessionId)}
              onOpenGatewaySession={onOpenGatewaySession}
              onSelectTab={selectTab}
            />
          )}

          {activeTab === 'instructions' && (
            <ProjectInstructionsTab
              config={config}
              project={project}
              footprint={footprintQuery.data ?? project.footprint}
              onSaveInstructions={handleSaveInstructions}
              onFootprintChanged={() => {
                void queryClient.invalidateQueries({
                  queryKey: [...gwKey(config, 'projectFootprint'), projectId],
                });
              }}
              onOpenSettingsTab={() => selectTab('settings')}
              onNotify={showNotice}
            />
          )}

          {activeTab === 'github' && (
            <ProjectGitHubTab config={config} project={project} />
          )}

          {activeTab === 'defaults' && (
            <ProjectDefaultsTab
              project={project}
              models={models}
              combos={combos}
              agents={agents}
              skills={skills}
              mcpServers={mcpServers}
              onSaveDefaults={handleSaveDefaults}
              onNotify={showNotice}
            />
          )}

          {activeTab === 'teams' && (
            <ProjectTeamsAccessTab
              config={config}
              project={project}
              allTeams={allTeams}
              projectKeys={detailQuery.data?.keys || []}
              allProjects={projects}
              onTeamsChanged={() => {
                void queryClient.invalidateQueries({ queryKey: gwKey(config, 'teams') });
                void queryClient.invalidateQueries({
                  queryKey: [...gwKey(config, 'projectDetail'), projectId],
                });
              }}
              onOpenAgentsPage={() => navigate('/agents')}
              onOpenGatewayKeys={() => navigate('/gateway/keys')}
              onNotify={showNotice}
            />
          )}

          {activeTab === 'usage' && (
            <ProjectUsageTab
              projectId={project.id}
              days={usageDays}
              onChangeDays={setUsageDays}
              usage={usageQuery.data}
              loading={usageQuery.isLoading}
            />
          )}

          {activeTab === 'settings' && (
            <ProjectSettingsTab
              config={config}
              project={project}
              onUpdateProject={handleUpdateSettings}
              onDeleteProject={handleDeleteProject}
              onNotify={showNotice}
            />
          )}
        </div>
      </main>
      )}
    </div>
  );
};