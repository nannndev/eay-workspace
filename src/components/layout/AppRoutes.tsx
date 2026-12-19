import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import type { Location, NavigateFunction, PathMatch } from 'react-router';
import type {
  GatewayProject,
  GatewaySessionSummary,
  WorkspaceSession,
} from '../../types/gateway';
import type { ProjectWorkspaceFilesController } from '../../hooks/files/useProjectWorkspaceFiles';
import type { useAppFileActions } from '../../hooks/layout/useAppFileActions';
import { EayLogo } from '../ui/EayLogo';
import { WorkspaceView } from '../workspace/WorkspaceView';
import type {
  AppChatStream,
  AppNewSession,
  AppOpenGatewaySession,
  AppPendingPrompt,
  AppSetNavSection,
  AppSetState,
  AppThemeState,
  AppWorkspaceSessions,
} from '../../lib/layout/appTypes';

const AgentsTeamsView = lazy(() =>
  import('../agents/AgentsTeamsView').then((m) => ({ default: m.AgentsTeamsView }))
);
const ActivityView = lazy(() =>
  import('../agentTree/ActivityView').then((m) => ({ default: m.ActivityView }))
);
const GatewayConsoleView = lazy(() =>
  import('../gateway/GatewayConsoleView').then((m) => ({ default: m.GatewayConsoleView }))
);
const SkillsView = lazy(() =>
  import('../agents/skills/SkillsView').then((m) => ({ default: m.SkillsView }))
);
const McpView = lazy(() =>
  import('../gateway/mcp/McpView').then((m) => ({ default: m.McpView }))
);
const GitHubView = lazy(() =>
  import('../github/GitHubView').then((m) => ({ default: m.GitHubView }))
);
const ProjectTasksView = lazy(() =>
  import('../tasks/ProjectTasksView').then((m) => ({ default: m.ProjectTasksView }))
);
const ProjectDetailView = lazy(() =>
  import('../projects/ProjectDetailView').then((m) => ({ default: m.ProjectDetailView }))
);

const ViewLoadingFallback = (
  <div className="flex-1 flex flex-col items-center justify-center gap-3 bg-[var(--bg-canvas)] text-xs font-mono text-[var(--text-muted)]">
    <EayLogo size={44} state="loading" interactive={false} />
    <span>Loading view…</span>
  </div>
);

type AppFileActions = ReturnType<typeof useAppFileActions>;

interface AppRoutesProps {
  location: Location;
  navigate: NavigateFunction;
  sessionMatch: PathMatch<string> | null;
  setNavSection: AppSetNavSection;
  theme: AppThemeState;
  appearance: AppThemeState['appearance'];
  ws: AppWorkspaceSessions;
  activeSession: WorkspaceSession;
  updateActiveSession: AppWorkspaceSessions['updateActiveSession'];
  gatewaySessions: GatewaySessionSummary[];
  chatStream: AppChatStream;
  activeProject: GatewayProject | null;
  activeProjectId: string | null;
  setActiveProjectId: AppSetState<string | null>;
  openProjectPage: (projectId: string, tab?: string) => void;
  openProjectModal: (editing: GatewayProject | null) => void;
  selectSession: (id: string) => void;
  openSession: (id: string) => void;
  newSession: AppNewSession;
  launchChat: (model: string, teamId?: string | null) => string;
  openGatewaySession: AppOpenGatewaySession;
  showCanvas: boolean;
  setShowCanvas: AppSetState<boolean>;
  setShowFiles: AppSetState<boolean>;
  pendingPrompt: AppPendingPrompt;
  consumePendingPrompt: AppFileActions['consumePendingPrompt'];
  workspaceFiles: ProjectWorkspaceFilesController;
  openFileInCanvas: AppFileActions['openFileInCanvas'];
  sendFileToChat: AppFileActions['sendFileToChat'];
  handleGlobalSelectFile: AppFileActions['handleGlobalSelectFile'];
}

/** Route table of the App shell: one view per nav section, secondary views lazy-loaded. */
export function AppRoutes({
  location,
  navigate,
  sessionMatch,
  setNavSection,
  theme,
  appearance,
  ws,
  activeSession,
  updateActiveSession,
  gatewaySessions,
  chatStream,
  activeProject,
  activeProjectId,
  setActiveProjectId,
  openProjectPage,
  openProjectModal,
  selectSession,
  openSession,
  newSession,
  launchChat,
  openGatewaySession,
  showCanvas,
  setShowCanvas,
  setShowFiles,
  pendingPrompt,
  consumePendingPrompt,
  workspaceFiles,
  openFileInCanvas,
  sendFileToChat,
  handleGlobalSelectFile,
}: AppRoutesProps) {
  return (
    <Routes location={location}>
      <Route path="/" element={<Navigate to={`/workspace/${activeSession.id}`} replace />} />
      <Route
        path="/workspace/:sessionId?"
        element={
          // Unknown or missing id → canonical URL of the session actually shown.
          sessionMatch?.params.sessionId !== activeSession.id ? (
            <Navigate to={`/workspace/${activeSession.id}`} replace />
          ) : (
            <WorkspaceView
              session={activeSession}
              allSessions={ws.sessions}
              gatewaySessions={gatewaySessions}
              projectName={activeProject?.name ?? null}
              appearance={appearance}
              onUpdateAppearance={theme.updateAppearance}
              showCanvas={showCanvas}
              onToggleCanvas={setShowCanvas}
              onUpdateSession={updateActiveSession}
              onUpdateSessionById={ws.updateSessionById}
              onSelectSession={(sessionId) => {
                const target = ws.sessions.find((s) => s.id === sessionId);
                if (target) setActiveProjectId(target.projectId);
                selectSession(sessionId);
              }}
              onCreateSessionInProject={() =>
                newSession(undefined, { projectId: activeSession.projectId })
              }
              onOpenGatewaySession={openGatewaySession}
              onForkSession={(opts) => {
                const branchId = ws.forkSession(
                  opts?.sourceSessionId || activeSession.id,
                  opts
                );
                if (branchId) openSession(branchId);
              }}
              onImportJsonSession={(imported) => {
                const nextId = ws.importJsonSession(imported);
                setActiveProjectId(imported.projectId);
                openSession(nextId);
              }}
              chatStream={chatStream}
              onOpenGatewaySettings={() => setNavSection('gateway')}
              pendingPrompt={pendingPrompt}
              onConsumePendingPrompt={consumePendingPrompt}
              workspaceFiles={workspaceFiles}
              onOpenFileInCanvas={openFileInCanvas}
              onSendFileToChat={sendFileToChat}
            />
          )
        }
      />
      <Route
        path="/projects/:projectId/:tab?"
        element={
          <Suspense fallback={ViewLoadingFallback}>
            <ProjectDetailView
              sessions={ws.sessions}
              onBackToWorkspace={() => openSession(activeSession.id)}
              onNewChatInProject={(pid) => {
                setActiveProjectId(pid);
                newSession(undefined, { projectId: pid });
              }}
              onOpenLocalSession={(pid, sessionId) => {
                setActiveProjectId(pid);
                selectSession(sessionId);
              }}
              onOpenGatewaySession={openGatewaySession}
              onToggleFiles={() => setShowFiles((v) => !v)}
              onOpenProjectFile={(pid, path, opts) =>
                handleGlobalSelectFile(pid, path, opts)
              }
              onAskAgentInProject={(pid, prompt) => {
                setActiveProjectId(pid);
                newSession(undefined, { projectId: pid });
                sendFileToChat({ prompt });
              }}
              onProjectDeleted={(deletedId) => {
                if (activeProjectId === deletedId) setActiveProjectId(null);
                openSession(activeSession.id);
              }}
            />
          </Suspense>
        }
      />
      <Route
        path="/agents"
        element={
          <Suspense fallback={ViewLoadingFallback}>
            <AgentsTeamsView onLaunchAgentSession={launchChat} />
          </Suspense>
        }
      />
      <Route
        path="/activity"
        element={
          <Suspense fallback={ViewLoadingFallback}>
            <ActivityView onLaunchChat={launchChat} />
          </Suspense>
        }
      />
      <Route
        path="/tasks/:projectId?"
        element={
          <Suspense fallback={ViewLoadingFallback}>
            <ProjectTasksView
              activeProjectId={activeProjectId}
              onSelectProject={(pid) => {
                setActiveProjectId(pid);
                navigate(`/tasks/${pid}`);
              }}
              onOpenSession={(sid) => openSession(sid)}
            />
          </Suspense>
        }
      />
      <Route
        path="/skills"
        element={
          <Suspense fallback={ViewLoadingFallback}>
            <SkillsView />
          </Suspense>
        }
      />
      <Route
        path="/mcp"
        element={
          <Suspense fallback={ViewLoadingFallback}>
            <McpView />
          </Suspense>
        }
      />
      <Route
        path="/github"
        element={
          <Suspense fallback={ViewLoadingFallback}>
            <GitHubView onOpenProject={openProjectPage} />
          </Suspense>
        }
      />
      <Route
        path="/gateway/mcp"
        element={<Navigate to="/mcp" replace />}
      />
      <Route
        path="/gateway/:tab?"
        element={
          <Suspense fallback={ViewLoadingFallback}>
            <GatewayConsoleView onOpenProjectModal={openProjectModal} />
          </Suspense>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
