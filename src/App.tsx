import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useMatch, useNavigate } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import {
  CanvasArtifact,
  GatewayProject,
  GatewaySessionSummary,
  NavSection,
  WorkspaceMode,
  WorkspaceSession,
} from './types/gateway';
import {
  answerApproval,
  createProject,
  deleteGatewaySession,
  listGatewayDirs,
  renameGatewaySession,
  updateProject,
} from './lib/gatewayClient';
import {
  Check,
  Command,
  FolderOpen,
  MessageSquarePlus,
  Palette,
  PanelLeft,
  PanelRight,
  RefreshCw,
  ShieldAlert,
  Terminal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ContextMenuPayload,
  ContextMenuProvider,
} from './components/ui/ContextMenuProvider';
import {
  approvalRemainingSeconds,
  isApprovalActive,
  playApprovalChime,
} from './lib/approvalTimer';
import { useGateway } from './hooks/useGatewayConnection';
import {
  gwKey,
  useAgents,
  useApprovals,
  useGatewaySessions,
  useProjects,
  useSubagentTree,
  useTeams,
} from './hooks/gatewayQueries';
import { useQueryClient } from '@tanstack/react-query';
import { useThemeState } from './hooks/useThemeState';
import { useWorkspaceSessions } from './hooks/useWorkspaceSessions';
import { useProjectWorkspaceFiles } from './hooks/useProjectWorkspaceFiles';
import { useChatStream } from './hooks/useChatStream';
import { useResizablePanel } from './hooks/useResizablePanel';
import { ResizeHandle } from './components/ui/ResizeHandle';
import { AppSidebar } from './components/layout/AppSidebar';
import { AppTopBar } from './components/layout/AppTopBar';
import { WorkspaceView } from './components/WorkspaceView';

const AgentsTeamsView = lazy(() =>
  import('./components/AgentsTeamsView').then((m) => ({ default: m.AgentsTeamsView }))
);
const ActivityView = lazy(() =>
  import('./components/ActivityView').then((m) => ({ default: m.ActivityView }))
);
const GatewayConsoleView = lazy(() =>
  import('./components/GatewayConsoleView').then((m) => ({ default: m.GatewayConsoleView }))
);
const ThemeStudioModal = lazy(() =>
  import('./components/ThemeStudioModal').then((m) => ({ default: m.ThemeStudioModal }))
);
const ProjectModal = lazy(() =>
  import('./components/ProjectModal').then((m) => ({ default: m.ProjectModal }))
);
const ProjectFilesTree = lazy(() =>
  import('./components/ProjectFilesTree').then((m) => ({ default: m.ProjectFilesTree }))
);
const CommandPalette = lazy(() =>
  import('./components/CommandPalette').then((m) => ({ default: m.CommandPalette }))
);

const ViewLoadingFallback = (
  <div className="flex-1 flex items-center justify-center bg-[var(--bg-canvas)] text-xs font-mono text-[var(--text-muted)]">
    Loading view…
  </div>
);

const SECTIONS: NavSection[] = ['workspace', 'agents', 'activity', 'gateway'];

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
  const navSection = sectionFromPath(location.pathname);

  const gw = useGateway();
  const queryClient = useQueryClient();
  const { data: projects = [] } = useProjects();
  const { data: gatewaySessions = [] } = useGatewaySessions();
  const { data: rawApprovals = [], refetch: refetchApprovals } = useApprovals();
  const { data: agents = [] } = useAgents();
  const { data: teams = [] } = useTeams();
  const { data: subagentTree = [] } = useSubagentTree();
  const theme = useThemeState();
  const ws = useWorkspaceSessions(sessionMatch?.params.sessionId);
  const { config } = gw;
  const { appearance } = theme;
  const { activeSession } = ws;

  const [approvalSoundOn, setApprovalSoundOn] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const seenApprovalIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (rawApprovals.length === 0) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      if (rawApprovals.some((a) => !isApprovalActive(a, t))) {
        void refetchApprovals();
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [rawApprovals, refetchApprovals]);

  const approvals = useMemo(
    () => rawApprovals.filter((a) => isApprovalActive(a, nowMs)),
    [rawApprovals, nowMs]
  );

  // Play a gentle chime whenever a new approval gate arrives
  useEffect(() => {
    let hasNew = false;
    for (const app of approvals) {
      if (!seenApprovalIdsRef.current.has(app.id)) {
        seenApprovalIdsRef.current.add(app.id);
        hasNew = true;
      }
    }
    if (hasNew && approvalSoundOn) {
      playApprovalChime();
    }
  }, [approvals, approvalSoundOn]);

  const openSession = useCallback((id: string) => navigate(`/workspace/${id}`), [navigate]);
  const setNavSection = useCallback(
    (section: NavSection) =>
      section === 'workspace' ? openSession(activeSession.id) : navigate(`/${section}`),
    [navigate, openSession, activeSession.id]
  );

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [showCanvas, setShowCanvas] = useState(false);
  const [showFiles, setShowFiles] = useState(false);
  const sidebarResize = useResizablePanel({
    storageKey: 'sidebar',
    defaultSize: 264,
    min: 200,
    max: 440,
    edge: 'right',
  });
  const filesResize = useResizablePanel({
    storageKey: 'files',
    defaultSize: 288,
    min: 220,
    max: 540,
    edge: 'left',
  });
  const [themeModalOpen, setThemeModalOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [projectModal, setProjectModal] = useState<{ open: boolean; editing: GatewayProject | null }>({
    open: false,
    editing: null,
  });
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [projectChangesCount, setProjectChangesCount] = useState(0);
  const [pendingPrompt, setPendingPrompt] = useState<{ id: number; prompt: string } | null>(null);

  const activeProject = projects.find((p) => p.id === activeProjectId) || null;
  const openProjectModal = (editing: GatewayProject | null) => setProjectModal({ open: true, editing });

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

  // Keyboard shortcuts
  const { toggleTerminalMode } = theme;
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const key = e.key.toLowerCase();
      const action =
        key === 'k' && !e.shiftKey ? () => setCommandPaletteOpen((v) => !v)
        : key === 'b' ? () => setSidebarOpen((v) => !v)
        : key === '.' ? () => setShowCanvas((v) => !v)
        : key === 'k' && e.shiftKey ? () => setThemeModalOpen((v) => !v)
        : key === 't' && e.shiftKey ? () => toggleTerminalMode()
        : null;
      if (!action) return;
      e.preventDefault();
      action();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleTerminalMode]);

  const newSession = (
    mode: WorkspaceMode = activeSession?.mode || 'vibe',
    overrides: Partial<WorkspaceSession> = {}
  ) => {
    openSession(ws.addSession(mode, activeProjectId, overrides));
  };

  const launchChat = (model: string, teamId?: string | null) =>
    newSession(activeSession.mode, {
      model,
      teamId: teamId || null,
      title: teamId ? `Team · ${model}` : model,
    });

  const { updateActiveSession } = ws;
  const selectProject = useCallback(
    (projectId: string | null) => {
      setActiveProjectId(projectId);
      setProjectChangesCount(0);
      if (activeSession && activeSession.messages.length === 0) {
        updateActiveSession((prev) => ({ ...prev, projectId }));
      }
    },
    [activeSession, updateActiveSession]
  );

  const openFileInCanvas = useCallback(
    (artifact: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => {
      const id = `art_${Math.random().toString(36).slice(2, 9)}`;
      updateActiveSession((prev) => ({
        ...prev,
        artifacts: [...prev.artifacts, { ...artifact, id, updatedAt: Date.now() }],
        activeArtifactId: id,
        updatedAt: Date.now(),
      }));
      setNavSection('workspace');
      setShowCanvas(true);
    },
    [updateActiveSession, setNavSection]
  );

  const sendFileToChat = useCallback(
    (payload: { prompt: string; title?: string }) => {
      workspaceFiles.selectWorkspaceTab('chat');
      setNavSection('workspace');
      setPendingPrompt({ id: Date.now(), prompt: payload.prompt });
    },
    [setNavSection, workspaceFiles]
  );
  const consumePendingPrompt = useCallback(() => setPendingPrompt(null), []);

  const openGatewaySession = async (summary: GatewaySessionSummary) => {
    const id = await ws.importGatewaySession(config, summary);
    if (id) openSession(id);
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

  const sidebarTransition =
    appearance.motionPreset === 'snappy'
      ? { type: 'spring' as const, stiffness: 480, damping: 38, mass: 0.85 }
      : appearance.motionPreset === 'reduced'
      ? { duration: 0.01 }
      : { type: 'spring' as const, stiffness: 340, damping: 32, mass: 0.9 };
  const viewDuration =
    appearance.motionPreset === 'snappy' ? 0.12 : appearance.motionPreset === 'reduced' ? 0.01 : 0.18;

  const getDefaultContextMenuPayload = useCallback((): ContextMenuPayload => ({
    title: 'Eay Workspace',
    subtitle: activeProject?.name || activeSession.title,
    items: [
      {
        id: 'global-command-palette',
        label: 'Command Palette',
        shortcut: 'Ctrl+K',
        icon: <Command className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
        onSelect: () => setCommandPaletteOpen(true),
      },
      {
        id: 'global-new-chat',
        label: 'New Chat Session',
        icon: <MessageSquarePlus className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
        onSelect: () => newSession(activeSession?.mode || 'vibe', { projectId: activeProjectId }),
      },
      { type: 'separator', id: 'sep-global-panels' },
      {
        id: 'global-toggle-sidebar',
        label: sidebarOpen ? 'Hide Sidebar' : 'Show Sidebar',
        shortcut: 'Ctrl+B',
        icon: <PanelLeft className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
        onSelect: () => setSidebarOpen((v) => !v),
      },
      {
        id: 'global-toggle-files',
        label: showFiles ? 'Hide Files Explorer' : 'Show Files Explorer',
        icon: <FolderOpen className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
        onSelect: () => setShowFiles((v) => !v),
      },
      {
        id: 'global-toggle-canvas',
        label: showCanvas ? 'Hide Split Canvas' : 'Show Split Canvas',
        shortcut: 'Ctrl+.',
        icon: <PanelRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
        onSelect: () => setShowCanvas((v) => !v),
      },
      { type: 'separator', id: 'sep-global-appearance' },
      {
        id: 'global-theme-studio',
        label: 'Theme & Appearance Studio',
        shortcut: 'Ctrl+Shift+K',
        icon: <Palette className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
        onSelect: () => setThemeModalOpen(true),
      },
      {
        id: 'global-terminal-ui-mode',
        label: theme.isTerminal ? 'Switch to Standard UI' : 'Switch to Terminal UI',
        shortcut: 'Ctrl+Shift+T',
        icon: <Terminal className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
        onSelect: () => theme.toggleTerminalMode(),
      },
      {
        id: 'global-refresh-gateway',
        label: 'Refresh Gateway State',
        icon: <RefreshCw className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
        onSelect: () => void refreshAll(),
      },
    ],
  }), [
    activeProject?.name,
    activeProjectId,
    activeSession.mode,
    activeSession.title,
    refreshAll,
    showCanvas,
    showFiles,
    sidebarOpen,
    theme,
  ]);

  return (
    <ContextMenuProvider getDefaultPayload={getDefaultContextMenuPayload}>
    <div className="h-screen w-screen flex overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <AnimatePresence initial={false}>
        {sidebarOpen && (
          <motion.aside
            key="workspace-sidebar"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: sidebarResize.size, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={sidebarResize.isDragging ? { duration: 0 } : sidebarTransition}
            className="shrink-0 overflow-hidden border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          >
            <motion.div
              initial={{ x: -16 }}
              animate={{ x: 0 }}
              exit={{ x: -16 }}
              transition={sidebarTransition}
              className="h-full w-full min-w-0"
            >
              <AppSidebar
                navSection={navSection}
                onNavigate={setNavSection}
                onCollapse={() => setSidebarOpen(false)}
                isTerminal={theme.isTerminal}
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
                onSelectSession={(projectId, sessionId) => {
                  setActiveProjectId(projectId);
                  selectSession(sessionId);
                }}
                onNewSession={(projectId) => {
                  selectProject(projectId);
                  newSession(activeSession?.mode || 'vibe', { projectId });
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
                onToggleTerminalMode={theme.toggleTerminalMode}
              />
            </motion.div>
          </motion.aside>
        )}
      </AnimatePresence>
      {sidebarOpen && (
        <ResizeHandle
          orientation="vertical"
          isDragging={sidebarResize.isDragging}
          {...sidebarResize.handleProps}
          label="Resize sidebar (double-click to reset)"
        />
      )}

      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        <AppTopBar
          navSection={navSection}
          sidebarOpen={sidebarOpen}
          onOpenSidebar={() => setSidebarOpen(true)}
          isTerminal={theme.isTerminal}
          projectName={activeProject?.name}
          sessionTitle={activeSession.title}
          artifactCount={activeSession.artifacts.length}
          showCanvas={showCanvas}
          onToggleCanvas={() => setShowCanvas((v) => !v)}
          showFiles={showFiles}
          onToggleFiles={() => setShowFiles((v) => !v)}
          changesCount={projectChangesCount}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          onOpenThemeStudio={() => setThemeModalOpen(true)}
          activeTheme={theme.activeTheme}
          customThemes={theme.customThemes}
          appearance={appearance}
          onSelectTheme={theme.selectTheme}
          onToggleTerminalMode={theme.toggleTerminalMode}
          onSelectTransitionPattern={(pattern) => theme.updateAppearance({ themeTransition: pattern })}
        />

        <div className="flex-1 flex min-h-0">
          <AnimatePresence mode="wait">
            <motion.div
              key={navSection}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: viewDuration, ease: [0.16, 1, 0.3, 1] }}
              className="flex-1 flex flex-col min-h-0 overflow-hidden"
            >
              <Routes>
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
                  onForkSession={(opts) => {
                    const branchId = ws.forkSession(activeSession.id, opts);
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
                  path="/gateway/:tab?"
                  element={
                    <Suspense fallback={ViewLoadingFallback}>
                      <GatewayConsoleView onOpenProjectModal={openProjectModal} />
                    </Suspense>
                  }
                />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </motion.div>
          </AnimatePresence>
          {showFiles && (
            <>
              <ResizeHandle
                orientation="vertical"
                isDragging={filesResize.isDragging}
                {...filesResize.handleProps}
                label="Resize files explorer (double-click to reset)"
              />
              <aside
                style={{ width: filesResize.size }}
                className="shrink-0 border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 flex flex-col min-h-0"
              >
                <Suspense
                  fallback={
                    <div className="p-3 text-xs font-mono text-[var(--text-muted)]">
                      Loading explorer…
                    </div>
                  }
                >
                  <ProjectFilesTree
                    controller={workspaceFiles}
                    onSendToChat={sendFileToChat}
                    onOpenProjectModal={() => openProjectModal(null)}
                  />
                </Suspense>
              </aside>
            </>
          )}
        </div>
      </div>

      {themeModalOpen && (
        <Suspense fallback={null}>
          <ThemeStudioModal
            isOpen={themeModalOpen}
            onClose={() => setThemeModalOpen(false)}
            activeTheme={theme.activeTheme}
            customThemes={theme.customThemes}
            appearance={appearance}
            onSelectTheme={theme.selectTheme}
            onUpdateAppearance={theme.updateAppearance}
            onPreviewTransition={theme.previewTransition}
            onSaveCustomTheme={theme.saveCustomTheme}
            onDeleteCustomTheme={theme.deleteCustomTheme}
          />
        </Suspense>
      )}

      {projectModal.open && (
        <Suspense fallback={null}>
          <ProjectModal
            isOpen={projectModal.open}
            editingProject={projectModal.editing}
            config={config}
            onClose={() => setProjectModal({ open: false, editing: null })}
            onSave={saveProject}
            listDirs={(path) => listGatewayDirs(config, path)}
          />
        </Suspense>
      )}

      {commandPaletteOpen && (
        <Suspense fallback={null}>
          <CommandPalette
            isOpen={commandPaletteOpen}
            onClose={() => setCommandPaletteOpen(false)}
            navSection={navSection}
            sidebarOpen={sidebarOpen}
            showCanvas={showCanvas}
            activeProjectId={activeProjectId}
            projects={projects}
            sessions={ws.sessions}
            activeSession={activeSession}
            gatewaySessions={gatewaySessions}
            agents={agents}
            teams={teams}
            subagentTree={subagentTree}
            activeTheme={theme.activeTheme}
            customThemes={theme.customThemes}
            appearance={appearance}
            onSelectProject={selectProject}
            onCreateProject={() => openProjectModal(null)}
            onSelectSession={selectSession}
            onOpenGatewaySession={openGatewaySession}
            onNewSession={newSession}
            onNavigate={setNavSection}
            onToggleSidebar={() => setSidebarOpen((v) => !v)}
            onToggleCanvas={() => setShowCanvas((v) => !v)}
            onOpenThemeStudio={() => setThemeModalOpen(true)}
            onSelectTheme={theme.selectTheme}
            onUpdateAppearance={theme.updateAppearance}
            onUpdateActiveSession={updateActiveSession}
            onRefreshGateway={refreshAll}
          />
        </Suspense>
      )}

      {/* Global Floating Approval Alert when user is outside Workspace / Activity views */}
      <AnimatePresence>
        {approvals.length > 0 && navSection !== 'workspace' && navSection !== 'activity' && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            className="fixed bottom-4 right-4 z-50 w-88 max-w-[calc(100vw-32px)] p-3.5 rounded-[var(--radius-base)] border border-amber-500/50 bg-[var(--bg-surface)]/95 backdrop-blur-md shadow-2xl space-y-2.5 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-amber-400">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>
                  {approvals.length} Tool Call{approvals.length > 1 ? 's' : ''} Awaiting Approval
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {(() => {
                  const rem = approvalRemainingSeconds(approvals[0], nowMs);
                  return rem !== null ? (
                    <span
                      className={`px-1.5 py-0.5 rounded font-mono text-[10px] tabular-nums ${
                        rem <= 15
                          ? 'bg-red-500/20 text-red-300 animate-pulse'
                          : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {rem}s
                    </span>
                  ) : null;
                })()}
                <button
                  type="button"
                  onClick={() => setApprovalSoundOn((v) => !v)}
                  title={approvalSoundOn ? 'Mute approval chime' : 'Unmute approval chime'}
                  className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {approvalSoundOn ? (
                    <Volume2 className="w-3.5 h-3.5" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setNavSection('activity')}
                  className="text-[11px] font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline cursor-pointer"
                >
                  Inspect
                </button>
              </div>
            </div>
            <div className="font-mono text-[11px] text-[var(--text-primary)] truncate">
              {approvals[0].tool}
              {approvals[0].agent ? ` · ${approvals[0].agent}` : ''}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await answerApproval(config, approvals[0].id, false).catch(() => {});
                  await queryClient.invalidateQueries({ queryKey: gwKey(config, 'approvals') });
                }}
                className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-red-400 font-medium cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Deny</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  await answerApproval(config, approvals[0].id, true).catch(() => {});
                  await queryClient.invalidateQueries({ queryKey: gwKey(config, 'approvals') });
                }}
                className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold hover:opacity-90 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Approve</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
    </ContextMenuProvider>
  );
}
