import type { ComponentProps, RefObject } from 'react';
import type { Location, NavigateFunction, PathMatch } from 'react-router';
import { motion } from 'motion/react';
import type { QueryClient } from '@tanstack/react-query';
import type {
  GatewayConfig,
  GatewayProject,
  GatewaySessionSummary,
  NavSection,
  WorkspaceSession,
} from '../../../types/gateway';
import { deleteGatewaySession, renameGatewaySession } from '../../../lib/gateway';
import { gwKey } from '../../../hooks/gateway/gatewayQueries';
import type { useResizablePanel } from '../../../hooks/ui/useResizablePanel';
import type { useAppMotionTransitions } from '../../../hooks/layout/useAppMotionTransitions';
import type { AssistantLiveState } from '../../assistant/Eya';
import type { EyaRoamPhase } from '../../assistant/EyaRoamer';
import { ResizeHandle } from '../../ui/ResizeHandle';
import { AppSidebar } from './AppSidebar';
import { ProviderQuotaFooterBar } from './ProviderQuotaFooterBar';
import type {
  AppApprovals,
  AppChatStream,
  AppEyaSessionNotice,
  AppGateway,
  AppNewSession,
  AppOpenGatewaySession,
  AppSetNavSection,
  AppSetState,
  AppThemeState,
  AppUpdater,
  AppWorkspaceSessions,
} from '../../../lib/layout/appTypes';

interface AppMainSidebarProps {
  location: Location;
  navigate: NavigateFunction;
  projectRouteMatch: PathMatch<string> | null;
  tasksRouteMatch: PathMatch<string> | null;
  navSection: NavSection;
  setNavSection: AppSetNavSection;
  gw: AppGateway;
  config: GatewayConfig;
  queryClient: QueryClient;
  updater: AppUpdater;
  theme: AppThemeState;
  appearance: AppThemeState['appearance'];
  ws: AppWorkspaceSessions;
  activeSession: WorkspaceSession;
  gatewaySessions: GatewaySessionSummary[];
  chatStream: AppChatStream;
  subagentTree: ComponentProps<typeof AppSidebar>['subagentTree'];
  approvals: AppApprovals;
  projects: GatewayProject[];
  activeProject: GatewayProject | null;
  activeProjectId: string | null;
  setActiveProjectId: AppSetState<string | null>;
  setProjectChangesCount: AppSetState<number>;
  selectProject: (projectId: string | null) => void;
  openProjectPage: (projectId: string, tab?: string) => void;
  openProjectModal: (editing: GatewayProject | null) => void;
  selectSession: (id: string) => void;
  openSession: (id: string) => void;
  newSession: AppNewSession;
  openGatewaySession: AppOpenGatewaySession;
  sidebarOpen: boolean;
  setSidebarOpen: AppSetState<boolean>;
  sidebarsSwapped: boolean;
  toggleSwapSidebars: () => void;
  mainSidebarSide: 'left' | 'right';
  sidebarShellRef: RefObject<HTMLElement | null>;
  sidebarResize: ReturnType<typeof useResizablePanel>;
  sidebarTransition: ReturnType<typeof useAppMotionTransitions>['sidebarTransition'];
  setThemeModalOpen: AppSetState<boolean>;
  setWelcomeOpen: AppSetState<boolean>;
  assistantOpen: boolean;
  setAssistantOpen: AppSetState<boolean>;
  assistantState: AssistantLiveState | null;
  eyaRoamPhase: EyaRoamPhase;
  toggleEyaRoaming: () => void;
  eyaSessionNotice: AppEyaSessionNotice['sessionNotice'];
  dismissEyaSessionNotice: AppEyaSessionNotice['dismissSessionNotice'];
}

/** Main navigation sidebar of the App shell, with its resize handle on the inner edge. */
export function AppMainSidebar({
  location,
  navigate,
  projectRouteMatch,
  tasksRouteMatch,
  navSection,
  setNavSection,
  gw,
  config,
  queryClient,
  updater,
  theme,
  appearance,
  ws,
  activeSession,
  gatewaySessions,
  chatStream,
  subagentTree,
  approvals,
  projects,
  activeProject,
  activeProjectId,
  setActiveProjectId,
  setProjectChangesCount,
  selectProject,
  openProjectPage,
  openProjectModal,
  selectSession,
  openSession,
  newSession,
  openGatewaySession,
  sidebarOpen,
  setSidebarOpen,
  sidebarsSwapped,
  toggleSwapSidebars,
  mainSidebarSide,
  sidebarShellRef,
  sidebarResize,
  sidebarTransition,
  setThemeModalOpen,
  setWelcomeOpen,
  assistantOpen,
  setAssistantOpen,
  assistantState,
  eyaRoamPhase,
  toggleEyaRoaming,
  eyaSessionNotice,
  dismissEyaSessionNotice,
}: AppMainSidebarProps) {
  return (
    <>
      {sidebarsSwapped && sidebarOpen && (
        <ResizeHandle
          orientation="vertical"
          isDragging={sidebarResize.isDragging}
          {...sidebarResize.handleProps}
          label="Resize sidebar (double-click to reset)"
        />
      )}
      <motion.aside
        ref={sidebarShellRef}
        key="workspace-sidebar"
        initial={false}
        animate={{ width: sidebarOpen ? sidebarResize.size : 56 }}
        transition={sidebarResize.isDragging ? { duration: 0 } : sidebarTransition}
        onAnimationStart={() => sidebarShellRef.current?.setAttribute('data-animating', 'true')}
        onAnimationComplete={() => sidebarShellRef.current?.removeAttribute('data-animating')}
        data-resizing={sidebarResize.isDragging ? 'true' : undefined}
        data-sidebar-side={mainSidebarSide}
        className={`workspace-sidebar-shell shrink-0 overflow-hidden bg-[var(--bg-surface)] ${
          sidebarsSwapped
            ? 'border-l border-[var(--border-subtle)]'
            : 'border-r border-[var(--border-subtle)]'
        }`}
      >
        <div className="h-full w-full min-w-0">
          <AppSidebar
            navSection={navSection}
            onNavigate={setNavSection}
            collapsed={!sidebarOpen}
            onCollapse={() => setSidebarOpen(false)}
            onExpand={() => setSidebarOpen(true)}
            side={mainSidebarSide}
            onSwapSidebars={toggleSwapSidebars}
            isTerminal={theme.isTerminal}
            isAscii={theme.isAscii}
            themeName={theme.activeTheme.name}
            health={gw.health}
            approvalsCount={approvals.length}
            approvals={approvals}
            liveEvents={gw.liveEvents}
            subagentTree={subagentTree}
            activeRunsBySession={chatStream.activeRunsBySession}
            projects={projects}
            activeProjectId={activeProjectId}
            sessions={ws.sessions}
            activeSessionId={activeSession.id}
            gatewaySessions={gatewaySessions}
            onSelectProject={selectProject}
            onOpenProjectDetail={(projectId) => openProjectPage(projectId)}
            activeProjectDetailId={
              navSection === 'projects' &&
              projectRouteMatch?.params.projectId &&
              !location.pathname.endsWith('/tasks')
                ? projectRouteMatch.params.projectId
                : null
            }
            onOpenProjectTasks={(projectId) => {
              setActiveProjectId(projectId);
              navigate(`/tasks/${projectId}`, { flushSync: true });
            }}
            activeProjectTasksId={
              tasksRouteMatch?.params.projectId ||
              (location.pathname.endsWith('/tasks') && projectRouteMatch?.params.projectId
                ? projectRouteMatch.params.projectId
                : null)
            }
            onSelectSession={(projectId, sessionId) => {
              setActiveProjectId(projectId);
              selectSession(sessionId);
            }}
            onNewSession={(projectId) => {
              setActiveProjectId(projectId);
              setProjectChangesCount(0);
              newSession(undefined, { projectId });
            }}
            onForkSession={(sessionId) => {
              const branchId = ws.forkSession(sessionId);
              if (branchId) openSession(branchId);
            }}
            onRenameSession={ws.renameSession}
            onDeleteSession={(id) => {
              const next = ws.deleteSession(id, activeProjectId);
              if (next) navigate(`/workspace/${next}`, { replace: true });
            }}
            onOpenGatewaySession={openGatewaySession}
            onRenameGatewaySession={async (id, title) => {
              await renameGatewaySession(config, id, title).catch(() => {});
              queryClient.invalidateQueries({ queryKey: gwKey(config, 'gatewaySessions') });
            }}
            onDeleteGatewaySession={async (id) => {
              await deleteGatewaySession(config, id).catch(() => {});
              queryClient.invalidateQueries({ queryKey: gwKey(config, 'gatewaySessions') });
            }}
            onOpenProjectModal={openProjectModal}
            onOpenThemeStudio={() => setThemeModalOpen(true)}
            onOpenWelcome={() => setWelcomeOpen(true)}
            onToggleTerminalMode={theme.toggleTerminalMode}
            onToggleAsciiMode={theme.toggleAsciiMode}
            updater={updater}
            assistantOpen={assistantOpen}
            assistantState={assistantState}
            onToggleAssistant={() => setAssistantOpen((v) => !v)}
            eyaRoamPhase={eyaRoamPhase}
            onToggleEyaRoaming={toggleEyaRoaming}
            eyaSessionNotice={eyaSessionNotice}
            onDismissEyaSessionNotice={dismissEyaSessionNotice}
            activeProjectName={activeProject?.name}
            reducedMotion={appearance.motionPreset === 'reduced'}
            quotaSlot={
              <ProviderQuotaFooterBar
                variant="compact"
                onOpenGatewayProviders={() => navigate('/gateway/providers')}
              />
            }
          />
        </div>
      </motion.aside>
      {!sidebarsSwapped && sidebarOpen && (
        <ResizeHandle
          orientation="vertical"
          isDragging={sidebarResize.isDragging}
          {...sidebarResize.handleProps}
          label="Resize sidebar (double-click to reset)"
        />
      )}
    </>
  );
}
