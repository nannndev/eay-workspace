import { useCallback, useEffect, useState } from 'react';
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
  createProject,
  deleteGatewaySession,
  listGatewayDirs,
  renameGatewaySession,
  updateProject,
} from './lib/gatewayClient';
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
import { AppSidebar } from './components/layout/AppSidebar';
import { AppTopBar } from './components/layout/AppTopBar';
import { WorkspaceView } from './components/WorkspaceView';
import { AgentsTeamsView } from './components/AgentsTeamsView';
import { ActivityView } from './components/ActivityView';
import { GatewayConsoleView } from './components/GatewayConsoleView';
import { ThemeStudioModal } from './components/ThemeStudioModal';
import { ProjectModal } from './components/ProjectModal';
import { ProjectFilesTree } from './components/ProjectFilesTree';
import { CommandPalette } from './components/CommandPalette';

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
  const { data: approvals = [] } = useApprovals();
  const { data: agents = [] } = useAgents();
  const { data: teams = [] } = useTeams();
  const { data: subagentTree = [] } = useSubagentTree();
  const theme = useThemeState();
  const ws = useWorkspaceSessions(sessionMatch?.params.sessionId);
  const { config } = gw;
  const { appearance } = theme;
  const { activeSession } = ws;

  const openSession = useCallback((id: string) => navigate(`/workspace/${id}`), [navigate]);
  const setNavSection = useCallback(
    (section: NavSection) =>
      section === 'workspace' ? openSession(activeSession.id) : navigate(`/${section}`),
    [navigate, openSession, activeSession.id]
  );

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [showCanvas, setShowCanvas] = useState(false);
  const [showFiles, setShowFiles] = useState(false);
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
      setNavSection('workspace');
      setPendingPrompt({ id: Date.now(), prompt: payload.prompt });
    },
    [setNavSection]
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

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <AnimatePresence initial={false}>
        {sidebarOpen && (
          <motion.aside
            key="workspace-sidebar"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 264, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={sidebarTransition}
            className="shrink-0 overflow-hidden border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          >
            <motion.div
              initial={{ x: -16 }}
              animate={{ x: 0 }}
              exit={{ x: -16 }}
              transition={sidebarTransition}
              className="h-full"
            >
              <AppSidebar
                navSection={navSection}
                onNavigate={setNavSection}
                onCollapse={() => setSidebarOpen(false)}
                isTerminal={theme.isTerminal}
                themeName={theme.activeTheme.name}
                health={gw.health}
                approvalsCount={approvals.length}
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

      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        <AppTopBar
          navSection={navSection}
          sidebarOpen={sidebarOpen}
          onOpenSidebar={() => setSidebarOpen(true)}
          isTerminal={theme.isTerminal}
          projectName={activeProject?.name}
          sessionTitle={activeSession.title}
          sessionMode={activeSession.mode}
          onChangeMode={(m) =>
            updateActiveSession((prev) => ({
              ...prev,
              mode: m,
              reasoningEffort:
                m === 'research' && prev.reasoningEffort === 'off' ? 'high' : prev.reasoningEffort,
            }))
          }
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
                  appearance={appearance}
                  showCanvas={showCanvas}
                  onToggleCanvas={setShowCanvas}
                  onUpdateSession={updateActiveSession}
                  onOpenGatewaySettings={() => setNavSection('gateway')}
                  pendingPrompt={pendingPrompt}
                  onConsumePendingPrompt={consumePendingPrompt}
                />
                    )
                  }
                />
                <Route
                  path="/agents"
                  element={
                <AgentsTeamsView
                  onLaunchAgentSession={launchChat}
                />
                  }
                />
                <Route
                  path="/activity"
                  element={
                <ActivityView
                  onLaunchChat={launchChat}
                />
                  }
                />
                <Route
                  path="/gateway/:tab?"
                  element={
                <GatewayConsoleView
                  onOpenProjectModal={openProjectModal}
                />
                  }
                />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </motion.div>
          </AnimatePresence>
          {showFiles && (
            <aside className="w-72 shrink-0 border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 flex flex-col min-h-0">
              <ProjectFilesTree
                key={activeProject?.id || 'local-explorer'}
                config={config}
                project={activeProject}
                liveEvents={gw.liveEvents}
                onOpenInCanvas={openFileInCanvas}
                onSendToChat={sendFileToChat}
                onChangesCountChange={setProjectChangesCount}
                onOpenProjectModal={() => openProjectModal(null)}
              />
            </aside>
          )}
        </div>
      </div>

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

      <ProjectModal
        isOpen={projectModal.open}
        editingProject={projectModal.editing}
        onClose={() => setProjectModal({ open: false, editing: null })}
        onSave={saveProject}
        listDirs={(path) => listGatewayDirs(config, path)}
      />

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
    </div>
  );
}
