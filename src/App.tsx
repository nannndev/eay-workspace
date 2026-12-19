import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useMatch, useNavigate } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import {
  GatewayProject,
  GatewaySessionSummary,
  NavSection,
  WorkspaceMode,
  WorkspaceSession,
} from './types/gateway';
import { createProject, updateProject } from './lib/gateway';
import { ContextMenuProvider } from './components/ui/ContextMenuProvider';
import { ToastProvider } from './components/ui/ToastProvider';
import { useGateway } from './hooks/gateway/useGatewayConnection';
import {
  gwKey,
  useAgents,
  useApprovals,
  useGatewaySessions,
  useProjects,
  useSubagentTree,
  useTeams,
} from './hooks/gateway/gatewayQueries';
import { useQueryClient } from '@tanstack/react-query';
import { useThemeState } from './hooks/theme/useThemeState';
import { type UiAction } from './lib/workspace/uiAction';
import type { AssistantLiveState } from './components/assistant/Eya';
import { useWorkspaceSessions } from './hooks/workspace/useWorkspaceSessions';
import { useProjectWorkspaceFiles } from './hooks/files/useProjectWorkspaceFiles';
import { useAppZoom } from './hooks/useAppZoom';
import { useChatStream } from './hooks/workspace/useChatStream';
import { useEyaSessionNotice } from './hooks/workspace/useEyaSessionNotice';
import { useApprovalWatcher } from './hooks/workspace/useApprovalWatcher';
import { AppTopBar } from './components/layout/AppTopBar';
import { hasCompletedOnboarding } from './components/layout/WelcomeOnboardingModal';
import { useDesktopUpdater } from './hooks/useDesktopUpdater';
import { buildSessionOverridesFromProject } from './components/projects/projectDefaults';
import { useAppEyaRoaming } from './hooks/layout/useAppEyaRoaming';
import { useAppSidebarLayout } from './hooks/layout/useAppSidebarLayout';
import { useAppShortcuts } from './hooks/layout/useAppShortcuts';
import { useAppUiActions } from './hooks/layout/useAppUiActions';
import { useAppFileActions } from './hooks/layout/useAppFileActions';
import { useAppMotionTransitions } from './hooks/layout/useAppMotionTransitions';
import { useAppTaskSessionSync } from './hooks/layout/useAppTaskSessionSync';
import { useAppContextMenuPayload } from './components/layout/useAppContextMenuPayload';
import { AppMainSidebar } from './components/layout/sidebar/AppMainSidebar';
import { AppFilesExplorer } from './components/layout/AppFilesExplorer';
import { AppRoutes } from './components/layout/AppRoutes';
import { AppOverlays } from './components/layout/AppOverlays';

const SECTIONS: NavSection[] = ['workspace', 'tasks', 'projects', 'agents', 'activity', 'skills', 'mcp', 'github', 'gateway'];

/** `/agents/...` → 'agents'; anything unknown counts as the workspace. */
export function sectionFromPath(pathname: string): NavSection {
  const first = pathname.split('/')[1] as NavSection;
  return SECTIONS.includes(first) ? first : 'workspace';
}

/** App shell: owns layout state, maps the URL to sections, and wires the data hooks into the views. */
export default function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const sessionMatch = useMatch('/workspace/:sessionId');
  const projectRouteMatch = useMatch('/projects/:projectId/*');
  const tasksRouteMatch = useMatch('/tasks/:projectId');
  const navSection = sectionFromPath(location.pathname);

  const gw = useGateway();
  const updater = useDesktopUpdater();
  const queryClient = useQueryClient();
  const { data: projects = [] } = useProjects();
  const { data: gatewaySessions = [] } = useGatewaySessions();
  const { data: rawApprovals = [], refetch: refetchApprovals } = useApprovals();
  const { data: agents = [] } = useAgents();
  const { data: teams = [] } = useTeams();
  const { data: subagentTree = [] } = useSubagentTree();
  const theme = useThemeState();
  const { config } = gw;
  const ws = useWorkspaceSessions(sessionMatch?.params.sessionId, config, gw.isConnected);
  const { appearance } = theme;
  const { activeSession } = ws;

  const { approvals, nowMs, approvalSoundOn, toggleApprovalSound } = useApprovalWatcher(
    rawApprovals,
    refetchApprovals
  );

  useAppTaskSessionSync({ gw, ws });

  const sessionsRef = useRef(ws.sessions);
  sessionsRef.current = ws.sessions;
  const uiActionCursorRef = useRef(Date.now() / 1000);
  const uiActionHandlerRef = useRef<(action: UiAction) => void>(() => {});

  const openSession = useCallback(
    (id: string) => {
      if (!sessionsRef.current.some((s) => s.id === id)) {
        void ws.refreshFromGateway();
      }
      navigate(`/workspace/${id}`, { flushSync: true });
    },
    [navigate, ws.refreshFromGateway]
  );
  const setNavSection = useCallback(
    (section: NavSection) =>
      section === 'workspace'
        ? openSession(activeSession.id)
        : navigate(`/${section}`, { flushSync: true }),
    [navigate, openSession, activeSession.id]
  );

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantState, setAssistantState] = useState<AssistantLiveState | null>(null);
  const { eyaRoamPhase, toggleEyaRoaming, requestEyaReturn, finishEyaDock } = useAppEyaRoaming();
  const {
    showCanvas,
    setShowCanvas,
    showFiles,
    setShowFiles,
    sidebarsSwapped,
    ideLayout,
    toggleIdeLayout,
    toggleSwapSidebars,
    sidebarShellRef,
    viewStageRef,
    sidebarResize,
    filesResize,
  } = useAppSidebarLayout({ sidebarOpen, setSidebarOpen });
  const [themeModalOpen, setThemeModalOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [quickOpenOpen, setQuickOpenOpen] = useState(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const appZoom = useAppZoom();
  const [welcomeOpen, setWelcomeOpen] = useState<boolean>(() => !hasCompletedOnboarding());
  const [projectModal, setProjectModal] = useState<{ open: boolean; editing: GatewayProject | null }>({
    open: false,
    editing: null,
  });
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [projectChangesCount, setProjectChangesCount] = useState(0);
  const [pendingPrompt, setPendingPrompt] = useState<{ id: number; prompt: string } | null>(null);
  const [pendingGlobalFile, setPendingGlobalFile] = useState<{
    projectId: string | null;
    path: string;
    split?: boolean;
  } | null>(null);

  const routeProjectId = projectRouteMatch?.params.projectId ?? null;
  useEffect(() => {
    if (routeProjectId) {
      setActiveProjectId(routeProjectId);
    }
  }, [routeProjectId]);

  const skipNextSessionProjectSyncRef = useRef(false);
  const matchedSessionId = sessionMatch?.params.sessionId;
  useEffect(() => {
    if (skipNextSessionProjectSyncRef.current) {
      skipNextSessionProjectSyncRef.current = false;
      return;
    }
    if (matchedSessionId && activeSession.id === matchedSessionId) {
      setActiveProjectId(activeSession.projectId ?? null);
    }
  }, [matchedSessionId, activeSession.id, activeSession.projectId]);

  const activeProject = projects.find((p) => p.id === (routeProjectId || activeProjectId)) || null;
  const openProjectPage = useCallback(
    (projectId: string, tab?: string) => {
      setActiveProjectId(projectId);
      navigate(tab ? `/projects/${projectId}/${tab}` : `/projects/${projectId}`, {
        flushSync: true,
      });
    },
    [navigate]
  );
  const openProjectModal = useCallback(
    (editing: GatewayProject | null) => {
      if (editing) {
        openProjectPage(editing.id);
        return;
      }
      setProjectModal({ open: true, editing: null });
    },
    [openProjectPage]
  );

  const handleActivateFileTab = useCallback(() => {
    setNavSection('workspace');
  }, [setNavSection]);

  const workspaceFiles = useProjectWorkspaceFiles({
    config,
    project: activeProject,
    liveEvents: gw.liveEvents,
    onChangesCountChange: setProjectChangesCount,
    onActivateFileTab: handleActivateFileTab,
  });

  // Lifted above <Routes> so switching to Agent Tree / Gateway / Agents never unmounts active streams.
  const chatStream = useChatStream(config, ws.updateActiveSession, ws.updateSessionById);

  const { sessionNotice: eyaSessionNotice, dismissSessionNotice: dismissEyaSessionNotice } =
    useEyaSessionNotice({
      sessions: ws.sessions,
      activeSessionId: activeSession.id,
      activeRunsBySession: chatStream.activeRunsBySession,
      liveEvents: gw.liveEvents,
    });

  const { runAppShortcutAction } = useAppShortcuts({
    theme,
    setNavSection,
    setCommandPaletteOpen,
    setQuickOpenOpen,
    setGlobalSearchOpen,
    setSidebarOpen,
    setShowCanvas,
    setThemeModalOpen,
    setShortcutsModalOpen,
    setAssistantOpen,
  });

  const newSession = (
    mode?: WorkspaceMode,
    overrides: Partial<WorkspaceSession> = {}
  ): string => {
    const targetProjectId =
      overrides.projectId !== undefined ? overrides.projectId : activeProjectId;
    const targetProject = targetProjectId
      ? projects.find((p) => p.id === targetProjectId) || null
      : null;
    const projectDefaults = buildSessionOverridesFromProject(targetProject);
    const resolvedMode = mode || projectDefaults.mode || activeSession?.mode || 'vibe';
    const createdId = ws.addSession(resolvedMode, targetProjectId, {
      ...projectDefaults.overrides,
      ...overrides,
    });
    openSession(createdId);
    return createdId;
  };

  useAppUiActions({
    uiActionHandlerRef,
    uiActionCursorRef,
    gw,
    ws,
    theme,
    config,
    queryClient,
    navigate,
    projects,
    setActiveProjectId,
    newSession,
    openSession,
  });

  const launchChat = (model: string, teamId?: string | null) =>
    newSession(activeSession.mode, {
      model,
      teamId: teamId || null,
      title: teamId ? `Team · ${model}` : model,
    });

  const { updateActiveSession } = ws;
  const {
    selectProject,
    handleGlobalSelectFile,
    openFileInCanvas,
    sendFileToChat,
    consumePendingPrompt,
  } = useAppFileActions({
    navSection,
    activeSession,
    activeProject,
    updateActiveSession,
    setActiveProjectId,
    setProjectChangesCount,
    pendingGlobalFile,
    setPendingGlobalFile,
    setPendingPrompt,
    setNavSection,
    setShowCanvas,
    workspaceFiles,
    skipNextSessionProjectSyncRef,
  });

  const openGatewaySession = async (summary: GatewaySessionSummary) => {
    const id = await ws.importGatewaySession(config, summary);
    if (id) {
      setActiveProjectId(summary.project ?? null);
      openSession(id);
    }
  };

  const selectSession = openSession;

  const saveProject = async (payload: {
    id?: string;
    name: string;
    instructions: string;
    metadata: Record<string, unknown>;
    root?: string;
    create?: boolean;
  }) => {
    const { id, ...body } = payload;
    if (id) {
      await updateProject(config, id, body);
    } else {
      const created = await createProject(config, body);
      if (created?.id) setActiveProjectId(created.id);
    }
    await queryClient.invalidateQueries({ queryKey: gwKey(config, 'projects') });
  };

  const refreshAll = gw.refresh;

  const { sidebarTransition, viewTransition } = useAppMotionTransitions(appearance);

  const getDefaultContextMenuPayload = useAppContextMenuPayload({
    theme,
    activeProject,
    activeProjectId,
    activeSession,
    newSession,
    refreshAll,
    sidebarOpen,
    setSidebarOpen,
    showFiles,
    setShowFiles,
    showCanvas,
    setShowCanvas,
    sidebarsSwapped,
    toggleSwapSidebars,
    setGlobalSearchOpen,
    setCommandPaletteOpen,
    setThemeModalOpen,
    setShortcutsModalOpen,
  });

  const mainSidebarSide = sidebarsSwapped ? 'right' : 'left';
  const filesSidebarSide = sidebarsSwapped ? 'left' : 'right';

  const mainSidebarNode = (
    <AppMainSidebar
      location={location}
      navigate={navigate}
      projectRouteMatch={projectRouteMatch}
      tasksRouteMatch={tasksRouteMatch}
      navSection={navSection}
      setNavSection={setNavSection}
      gw={gw}
      config={config}
      queryClient={queryClient}
      updater={updater}
      theme={theme}
      appearance={appearance}
      ws={ws}
      activeSession={activeSession}
      gatewaySessions={gatewaySessions}
      chatStream={chatStream}
      subagentTree={subagentTree}
      approvals={approvals}
      projects={projects}
      activeProject={activeProject}
      activeProjectId={activeProjectId}
      setActiveProjectId={setActiveProjectId}
      setProjectChangesCount={setProjectChangesCount}
      selectProject={selectProject}
      openProjectPage={openProjectPage}
      openProjectModal={openProjectModal}
      selectSession={selectSession}
      openSession={openSession}
      newSession={newSession}
      openGatewaySession={openGatewaySession}
      sidebarOpen={sidebarOpen}
      setSidebarOpen={setSidebarOpen}
      sidebarsSwapped={sidebarsSwapped}
      toggleSwapSidebars={toggleSwapSidebars}
      mainSidebarSide={mainSidebarSide}
      sidebarShellRef={sidebarShellRef}
      sidebarResize={sidebarResize}
      sidebarTransition={sidebarTransition}
      setThemeModalOpen={setThemeModalOpen}
      setWelcomeOpen={setWelcomeOpen}
      assistantOpen={assistantOpen}
      setAssistantOpen={setAssistantOpen}
      assistantState={assistantState}
      eyaRoamPhase={eyaRoamPhase}
      toggleEyaRoaming={toggleEyaRoaming}
      eyaSessionNotice={eyaSessionNotice}
      dismissEyaSessionNotice={dismissEyaSessionNotice}
    />
  );

  const filesExplorerNode = showFiles ? (
    <AppFilesExplorer
      sidebarsSwapped={sidebarsSwapped}
      filesSidebarSide={filesSidebarSide}
      filesResize={filesResize}
      workspaceFiles={workspaceFiles}
      sendFileToChat={sendFileToChat}
      openProjectModal={openProjectModal}
      toggleSwapSidebars={toggleSwapSidebars}
    />
  ) : null;

  return (
    <ToastProvider
      preferences={theme.appearance.toast}
      interfaceMode={theme.appearance.interfaceMode}
    >
      <ContextMenuProvider getDefaultPayload={getDefaultContextMenuPayload}>
        <div className="workspace-app-shell h-screen w-screen flex overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
          {!sidebarsSwapped && mainSidebarNode}

          <div
            data-layout-resizing={
              sidebarResize.isDragging || filesResize.isDragging ? 'true' : undefined
            }
            className="workspace-main-shell flex-1 flex flex-col min-w-0 min-h-0"
          >
            <AppTopBar
              navSection={navSection}
              sidebarOpen={sidebarOpen}
              onOpenSidebar={() => setSidebarOpen(true)}
              isTerminal={theme.isTerminal}
              isAscii={theme.isAscii}
              projectName={activeProject?.name}
              onOpenProjectPage={activeProject ? () => openProjectPage(activeProject.id) : undefined}
              sessionTitle={activeSession.title}
              artifactCount={activeSession.artifacts.length}
              showCanvas={showCanvas}
              onToggleCanvas={() => setShowCanvas((v) => !v)}
              showFiles={showFiles}
              onToggleFiles={() => setShowFiles((v) => !v)}
              ideLayout={ideLayout}
              onToggleIdeLayout={toggleIdeLayout}
              changesCount={projectChangesCount}
              onOpenGlobalSearch={() => setGlobalSearchOpen(true)}
              onOpenCommandPalette={() => setCommandPaletteOpen(true)}
              onOpenShortcutsModal={() => setShortcutsModalOpen(true)}
              onOpenThemeStudio={() => setThemeModalOpen(true)}
              activeTheme={theme.activeTheme}
              customThemes={theme.customThemes}
              appearance={appearance}
              onSelectTheme={theme.selectTheme}
              onToggleTerminalMode={theme.toggleTerminalMode}
              onToggleAsciiMode={theme.toggleAsciiMode}
              onSelectTransitionPattern={(pattern) => theme.updateAppearance({ themeTransition: pattern })}
            />

            <div className="flex-1 flex min-h-0">
              {sidebarsSwapped && filesExplorerNode}
              <AnimatePresence mode="wait">
                <motion.div
                  ref={viewStageRef}
                  key={navSection}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={viewTransition}
                  onAnimationStart={() => viewStageRef.current?.setAttribute('data-animating', 'true')}
                  onAnimationComplete={() => viewStageRef.current?.removeAttribute('data-animating')}
                  className="workspace-view-stage flex-1 flex flex-col min-h-0 overflow-hidden"
                >
                  <AppRoutes
                    location={location}
                    navigate={navigate}
                    sessionMatch={sessionMatch}
                    setNavSection={setNavSection}
                    theme={theme}
                    appearance={appearance}
                    ws={ws}
                    activeSession={activeSession}
                    updateActiveSession={updateActiveSession}
                    gatewaySessions={gatewaySessions}
                    chatStream={chatStream}
                    activeProject={activeProject}
                    activeProjectId={activeProjectId}
                    setActiveProjectId={setActiveProjectId}
                    openProjectPage={openProjectPage}
                    openProjectModal={openProjectModal}
                    selectSession={selectSession}
                    openSession={openSession}
                    newSession={newSession}
                    launchChat={launchChat}
                    openGatewaySession={openGatewaySession}
                    showCanvas={showCanvas}
                    setShowCanvas={setShowCanvas}
                    setShowFiles={setShowFiles}
                    pendingPrompt={pendingPrompt}
                    consumePendingPrompt={consumePendingPrompt}
                    workspaceFiles={workspaceFiles}
                    openFileInCanvas={openFileInCanvas}
                    sendFileToChat={sendFileToChat}
                    handleGlobalSelectFile={handleGlobalSelectFile}
                  />
                </motion.div>
              </AnimatePresence>
              {!sidebarsSwapped && filesExplorerNode}
            </div>
          </div>
          {sidebarsSwapped && mainSidebarNode}

          <AppOverlays
            navigate={navigate}
            navSection={navSection}
            setNavSection={setNavSection}
            gw={gw}
            config={config}
            queryClient={queryClient}
            refreshAll={refreshAll}
            updater={updater}
            appZoom={appZoom}
            theme={theme}
            appearance={appearance}
            ws={ws}
            activeSession={activeSession}
            updateActiveSession={updateActiveSession}
            gatewaySessions={gatewaySessions}
            chatStream={chatStream}
            agents={agents}
            teams={teams}
            subagentTree={subagentTree}
            approvals={approvals}
            nowMs={nowMs}
            approvalSoundOn={approvalSoundOn}
            toggleApprovalSound={toggleApprovalSound}
            projects={projects}
            activeProject={activeProject}
            activeProjectId={activeProjectId}
            setActiveProjectId={setActiveProjectId}
            selectProject={selectProject}
            openProjectPage={openProjectPage}
            openProjectModal={openProjectModal}
            projectModal={projectModal}
            setProjectModal={setProjectModal}
            saveProject={saveProject}
            selectSession={selectSession}
            openSession={openSession}
            newSession={newSession}
            openGatewaySession={openGatewaySession}
            workspaceFiles={workspaceFiles}
            handleGlobalSelectFile={handleGlobalSelectFile}
            skipNextSessionProjectSyncRef={skipNextSessionProjectSyncRef}
            runAppShortcutAction={runAppShortcutAction}
            sidebarOpen={sidebarOpen}
            setSidebarOpen={setSidebarOpen}
            showCanvas={showCanvas}
            setShowCanvas={setShowCanvas}
            themeModalOpen={themeModalOpen}
            setThemeModalOpen={setThemeModalOpen}
            commandPaletteOpen={commandPaletteOpen}
            setCommandPaletteOpen={setCommandPaletteOpen}
            globalSearchOpen={globalSearchOpen}
            setGlobalSearchOpen={setGlobalSearchOpen}
            quickOpenOpen={quickOpenOpen}
            setQuickOpenOpen={setQuickOpenOpen}
            shortcutsModalOpen={shortcutsModalOpen}
            setShortcutsModalOpen={setShortcutsModalOpen}
            welcomeOpen={welcomeOpen}
            setWelcomeOpen={setWelcomeOpen}
            assistantOpen={assistantOpen}
            setAssistantOpen={setAssistantOpen}
            assistantState={assistantState}
            setAssistantState={setAssistantState}
            eyaRoamPhase={eyaRoamPhase}
            requestEyaReturn={requestEyaReturn}
            finishEyaDock={finishEyaDock}
            eyaSessionNotice={eyaSessionNotice}
            dismissEyaSessionNotice={dismissEyaSessionNotice}
          />
        </div>
      </ContextMenuProvider>
    </ToastProvider>
  );
}
