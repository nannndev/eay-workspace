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
} from './lib/gateway';
import { ContextMenuProvider } from './components/ui/ContextMenuProvider';
import { ToastProvider } from './components/ui/ToastProvider';
import { SafeDndProvider } from './components/ui/SafeDndProvider';
import { EayLogo } from './components/ui/EayLogo';
import { QuickOpenFileModal } from './components/layout/QuickOpenFileModal';
import { ProviderQuotaFooterBar } from './components/layout/ProviderQuotaFooterBar';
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
import { newUiActions, type UiAction } from './lib/workspace/uiAction';
import { AssistantPanel } from './components/assistant/AssistantPanel';
import type { AssistantLiveState } from './components/assistant/Eya';
import { EyaRoamer, type EyaRoamPhase } from './components/assistant/EyaRoamer';
import { hydrateWorkspacePrefs } from './lib/workspace/prefSync';
import { BUILTIN_THEMES } from './lib/theme/themePresets';
import { useWorkspaceSessions } from './hooks/workspace/useWorkspaceSessions';
import { useProjectWorkspaceFiles } from './hooks/files/useProjectWorkspaceFiles';
import { useAppZoom } from './hooks/useAppZoom';
import { useChatStream } from './hooks/workspace/useChatStream';
import { useEyaSessionNotice } from './hooks/workspace/useEyaSessionNotice';
import { useApprovalWatcher } from './hooks/workspace/useApprovalWatcher';
import { useResizablePanel } from './hooks/ui/useResizablePanel';
import { ResizeHandle } from './components/ui/ResizeHandle';
import { AppSidebar } from './components/layout/AppSidebar';
import { AppTopBar } from './components/layout/AppTopBar';
import { FloatingApprovalToast } from './components/layout/FloatingApprovalToast';
import { DesktopUpdateBanner } from './components/layout/DesktopUpdateBanner';
import { DesktopSplashOverlay } from './components/layout/DesktopSplashOverlay';
import {
  WelcomeOnboardingModal,
  hasCompletedOnboarding,
} from './components/layout/WelcomeOnboardingModal';
import { FloatingQuestionPrompt } from './components/ui/FloatingQuestionPrompt';
import { useDesktopUpdater } from './hooks/useDesktopUpdater';
import { buildGlobalContextMenu } from './components/layout/buildGlobalContextMenu';
import {
  APP_SHORTCUTS,
  AppShortcutActionId,
  matchAppShortcut,
} from './lib/workspace/keyboardShortcuts';
import { WorkspaceView } from './components/workspace/WorkspaceView';
import { buildSessionOverridesFromProject } from './components/projects/projectDefaults';

const AgentsTeamsView = lazy(() =>
  import('./components/agents/AgentsTeamsView').then((m) => ({ default: m.AgentsTeamsView }))
);
const ActivityView = lazy(() =>
  import('./components/agentTree/ActivityView').then((m) => ({ default: m.ActivityView }))
);
const GatewayConsoleView = lazy(() =>
  import('./components/gateway/GatewayConsoleView').then((m) => ({ default: m.GatewayConsoleView }))
);
const SkillsView = lazy(() =>
  import('./components/agents/SkillsView').then((m) => ({ default: m.SkillsView }))
);
const McpView = lazy(() =>
  import('./components/gateway/McpView').then((m) => ({ default: m.McpView }))
);
const GitHubView = lazy(() =>
  import('./components/github/GitHubView').then((m) => ({ default: m.GitHubView }))
);
const ProjectTasksView = lazy(() =>
  import('./components/tasks/ProjectTasksView').then((m) => ({ default: m.ProjectTasksView }))
);
const ThemeStudioModal = lazy(() =>
  import('./components/theme/ThemeStudioModal').then((m) => ({ default: m.ThemeStudioModal }))
);
const ProjectModal = lazy(() =>
  import('./components/layout/ProjectModal').then((m) => ({ default: m.ProjectModal }))
);
const ProjectDetailView = lazy(() =>
  import('./components/projects/ProjectDetailView').then((m) => ({ default: m.ProjectDetailView }))
);
const ProjectFilesTree = lazy(() =>
  import('./components/files/ProjectFilesTree').then((m) => ({ default: m.ProjectFilesTree }))
);
const CommandPalette = lazy(() =>
  import('./components/layout/CommandPalette').then((m) => ({ default: m.CommandPalette }))
);
const GlobalSearchModal = lazy(() =>
  import('./components/layout/GlobalSearchModal').then((m) => ({ default: m.GlobalSearchModal }))
);
const KeyboardShortcutsModal = lazy(() =>
  import('./components/layout/KeyboardShortcutsModal').then((m) => ({
    default: m.KeyboardShortcutsModal,
  }))
);

const ViewLoadingFallback = (
  <div className="flex-1 flex flex-col items-center justify-center gap-3 bg-[var(--bg-canvas)] text-xs font-mono text-[var(--text-muted)]">
    <EayLogo size={44} state="loading" interactive={false} />
    <span>Loading view…</span>
  </div>
);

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

  // Mirror server-created task chat sessions into the sidebar & chat UI whenever a task starts/finishes.
  const lastTaskSessionSyncRef = useRef<number>(0);
  useEffect(() => {
    const latest = gw.liveEvents[0];
    if (!latest) return;
    if (latest.phase === 'task_run_started' || latest.phase === 'task_run_finished') {
      const evTs = latest.ts ?? 0;
      if (evTs !== lastTaskSessionSyncRef.current) {
        lastTaskSessionSyncRef.current = evTs;
        void ws.refreshFromGateway();
      }
    }
  }, [gw.liveEvents, ws.refreshFromGateway]);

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
  const [eyaRoamPhase, setEyaRoamPhase] = useState<EyaRoamPhase>(() => {
    try {
      return localStorage.getItem('eay_eya_roaming_v1') === '1' ? 'roaming' : 'docked';
    } catch {
      return 'docked';
    }
  });
  useEffect(() => {
    if (eyaRoamPhase === 'returning') return;
    try {
      localStorage.setItem('eay_eya_roaming_v1', eyaRoamPhase === 'roaming' ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [eyaRoamPhase]);
  const toggleEyaRoaming = useCallback(() => {
    setEyaRoamPhase((cur) => (cur === 'docked' ? 'roaming' : 'returning'));
  }, []);
  const requestEyaReturn = useCallback(() => {
    setEyaRoamPhase((cur) => (cur === 'roaming' ? 'returning' : cur));
  }, []);
  const finishEyaDock = useCallback(() => {
    setEyaRoamPhase('docked');
  }, []);
  const [showCanvas, setShowCanvas] = useState(false);
  const [showFiles, setShowFiles] = useState(false);
  const [sidebarsSwapped, setSidebarsSwapped] = useState<boolean>(() => {
    try {
      return localStorage.getItem('eay_sidebars_swapped') === '1';
    } catch {
      return false;
    }
  });
  const ideLayout = sidebarsSwapped && showFiles && !sidebarOpen;
  const toggleIdeLayout = useCallback(() => {
    if (ideLayout) {
      setSidebarsSwapped(false);
      setSidebarOpen(true);
    } else {
      setSidebarsSwapped(true);
      setShowFiles(true);
      setSidebarOpen(false);
    }
  }, [ideLayout]);
  useEffect(() => {
    try {
      localStorage.setItem('eay_sidebars_swapped', sidebarsSwapped ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [sidebarsSwapped]);
  const toggleSwapSidebars = useCallback(() => setSidebarsSwapped((v) => !v), []);

  const sidebarShellRef = useRef<HTMLElement | null>(null);
  const viewStageRef = useRef<HTMLDivElement | null>(null);
  const sidebarResize = useResizablePanel({
    storageKey: 'sidebar',
    defaultSize: 264,
    min: 200,
    max: 440,
    edge: sidebarsSwapped ? 'left' : 'right',
  });
  const filesResize = useResizablePanel({
    storageKey: 'files',
    defaultSize: 288,
    min: 220,
    max: 540,
    edge: sidebarsSwapped ? 'right' : 'left',
  });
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

  // Global keyboard shortcuts (single source of truth shared with KeyboardShortcutsModal)
  const { toggleTerminalMode } = theme;
  const runAppShortcutAction = useCallback(
    (actionId: AppShortcutActionId) => {
      switch (actionId) {
        case 'global-search':
          setCommandPaletteOpen(false);
          setQuickOpenOpen(false);
          setGlobalSearchOpen((v) => !v);
          break;
        case 'command-palette':
          setGlobalSearchOpen(false);
          setQuickOpenOpen(false);
          setCommandPaletteOpen((v) => !v);
          break;
        case 'quick-open-file':
          setGlobalSearchOpen(false);
          setCommandPaletteOpen(false);
          setQuickOpenOpen((v) => !v);
          break;
        case 'toggle-sidebar':
          setSidebarOpen((v) => !v);
          break;
        case 'toggle-canvas':
          setShowCanvas((v) => !v);
          break;
        case 'theme-studio':
          setThemeModalOpen((v) => !v);
          break;
        case 'terminal-mode':
          toggleTerminalMode();
          break;
        case 'shortcuts-help':
          setShortcutsModalOpen((v) => !v);
          break;
        case 'assistant':
          setAssistantOpen((v) => !v);
          break;
        case 'nav-1':
          setNavSection('workspace');
          break;
        case 'nav-2':
          setNavSection('agents');
          break;
        case 'nav-3':
          setNavSection('activity');
          break;
        case 'nav-4':
          setNavSection('skills');
          break;
        case 'nav-5':
          setNavSection('mcp');
          break;
        case 'nav-6':
          setNavSection('gateway');
          break;
      }
    },
    [toggleTerminalMode, setNavSection]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const matched = matchAppShortcut(e, APP_SHORTCUTS);
      if (!matched?.appAction) return;
      e.preventDefault();
      runAppShortcutAction(matched.appAction);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [runAppShortcutAction]);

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

  // Workspace Assistant: apply the UI actions its eay_control tools send over /gateway/events.
  uiActionHandlerRef.current = (action: UiAction) => {
    switch (action.kind) {
      case 'set_theme': {
        const next = [...BUILTIN_THEMES, ...theme.customThemes].find((t) => t.id === action.theme);
        if (next) theme.selectTheme(next);
        break;
      }
      case 'navigate':
        navigate(action.path, { flushSync: true });
        break;
      case 'open_project':
        if (projects.some((p) => p.id === action.projectId)) {
          setActiveProjectId(action.projectId);
          newSession(undefined, { projectId: action.projectId });
        }
        break;
      case 'open_session':
        openSession(action.sessionId);
        break;
      case 'reload_prefs':
        void hydrateWorkspacePrefs(config).then((changed) => {
          if (changed.includes('eay_workspace_custom_themes_v1')) theme.reloadCustomThemes();
        });
        break;
      case 'reload_data': {
        const resource =
          action.what === 'projects'
            ? 'projects'
            : action.what === 'agents'
              ? 'agents'
              : action.what === 'teams'
                ? 'teams'
                : 'gatewaySessions';
        void queryClient.invalidateQueries({ queryKey: gwKey(config, resource) });
        if (action.what === 'sessions') void ws.refreshFromGateway();
        break;
      }
    }
  };
  useEffect(() => {
    const { actions, lastTs } = newUiActions(gw.liveEvents, uiActionCursorRef.current);
    uiActionCursorRef.current = lastTs;
    actions.forEach((a) => uiActionHandlerRef.current(a));
  }, [gw.liveEvents]);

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
      if (navSection === 'workspace' && activeSession && activeSession.messages.length === 0) {
        updateActiveSession((prev) => ({ ...prev, projectId }));
      }
    },
    [navSection, activeSession, updateActiveSession]
  );

  // Fulfill cross-project file open requests after activeProject switches over.
  useEffect(() => {
    if (!pendingGlobalFile) return;
    const targetProjectId = pendingGlobalFile.projectId;
    const ready =
      targetProjectId === null || activeProject?.id === targetProjectId;
    if (!ready) return;

    const { path, split } = pendingGlobalFile;
    setPendingGlobalFile(null);
    setNavSection('workspace');
    if (split && workspaceFiles.openFileInSplit) {
      void workspaceFiles.openFileInSplit(path);
    } else {
      void workspaceFiles.openFile(path, { activateTab: true });
    }
  }, [pendingGlobalFile, activeProject?.id, setNavSection, workspaceFiles]);

  const handleGlobalSelectFile = useCallback(
    (projectId: string | null, path: string, options?: { split?: boolean }) => {
      const targetSplit = Boolean(options?.split);
      if (projectId && projectId !== activeProject?.id) {
        if (navSection !== 'workspace') {
          skipNextSessionProjectSyncRef.current = true;
        }
        setActiveProjectId(projectId);
        setProjectChangesCount(0);
        setNavSection('workspace');
        setPendingGlobalFile({ projectId, path, split: targetSplit });
        return;
      }
      setNavSection('workspace');
      if (targetSplit && workspaceFiles.openFileInSplit) {
        void workspaceFiles.openFileInSplit(path);
      } else {
        void workspaceFiles.openFile(path, { activateTab: true });
      }
    },
    [activeProject?.id, navSection, setNavSection, workspaceFiles]
  );

  const openFileInCanvas = useCallback(
    (artifact: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => {
      const id = `art_${Math.random().toString(36).slice(2, 9)}`;
      updateActiveSession((prev) => {
        const existing = prev.artifacts.find(
          (a) => a.title === artifact.title && a.content === artifact.content
        );
        if (existing) {
          return { ...prev, activeArtifactId: existing.id };
        }
        const existingByTitle = prev.artifacts.find(
          (a) => a.title.toLowerCase() === artifact.title.toLowerCase()
        );
        if (existingByTitle) {
          const now = Date.now();
          return {
            ...prev,
            artifacts: prev.artifacts.map((a) =>
              a.id === existingByTitle.id ? { ...a, ...artifact, updatedAt: now } : a
            ),
            activeArtifactId: existingByTitle.id,
            updatedAt: now,
          };
        }
        return {
          ...prev,
          artifacts: [...prev.artifacts, { ...artifact, id, updatedAt: Date.now() }],
          activeArtifactId: id,
          updatedAt: Date.now(),
        };
      });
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

  // Use a finite, critically damped cubic-bezier tween for sidebar width so it never
  // leaves a long sub-pixel spring tail that triggers repeated layout reflows.
  const sidebarTransition = useMemo(
    () =>
      appearance.motionPreset === 'snappy'
        ? { type: 'tween' as const, duration: 0.14, ease: [0.22, 1, 0.36, 1] as const }
        : appearance.motionPreset === 'reduced'
          ? { type: 'tween' as const, duration: 0.01 }
          : { type: 'tween' as const, duration: 0.2, ease: [0.22, 1, 0.36, 1] as const },
    [appearance.motionPreset]
  );

  const viewTransition = useMemo(
    () => ({
      duration:
        appearance.motionPreset === 'snappy'
          ? 0.12
          : appearance.motionPreset === 'reduced'
            ? 0.01
            : 0.18,
      ease: [0.16, 1, 0.3, 1] as const,
    }),
    [appearance.motionPreset]
  );

  const getDefaultContextMenuPayload = useCallback(
    () =>
      buildGlobalContextMenu({
        subtitle: activeProject?.name || activeSession.title,
        sidebarOpen,
        showFiles,
        showCanvas,
        sidebarsSwapped,
        isTerminal: theme.isTerminal,
        onOpenGlobalSearch: () => setGlobalSearchOpen(true),
        onOpenCommandPalette: () => setCommandPaletteOpen(true),
        onNewChat: () => newSession(activeSession?.mode || 'vibe', { projectId: activeProjectId }),
        onToggleSidebar: () => setSidebarOpen((v) => !v),
        onToggleFiles: () => setShowFiles((v) => !v),
        onSwapSidebars: toggleSwapSidebars,
        onToggleCanvas: () => setShowCanvas((v) => !v),
        onOpenThemeStudio: () => setThemeModalOpen(true),
        onOpenShortcutsModal: () => setShortcutsModalOpen(true),
        onToggleTerminalMode: () => theme.toggleTerminalMode(),
        onRefreshGateway: () => void refreshAll(),
      }),
    [
      activeProject?.name,
      activeProjectId,
      activeSession.mode,
      activeSession.title,
      refreshAll,
      showCanvas,
      showFiles,
      sidebarOpen,
      sidebarsSwapped,
      theme,
      toggleSwapSidebars,
    ]
  );

  const mainSidebarSide = sidebarsSwapped ? 'right' : 'left';
  const filesSidebarSide = sidebarsSwapped ? 'left' : 'right';

  const mainSidebarNode = (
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

  const filesExplorerNode = showFiles ? (
    <>
      {!sidebarsSwapped && (
        <ResizeHandle
          orientation="vertical"
          isDragging={filesResize.isDragging}
          {...filesResize.handleProps}
          label="Resize files explorer (double-click to reset)"
        />
      )}
      <aside
        style={{ width: filesResize.size }}
        data-resizing={filesResize.isDragging ? 'true' : undefined}
        data-files-side={filesSidebarSide}
        className={`workspace-files-aside shrink-0 bg-[var(--bg-surface)] p-2.5 flex flex-col min-h-0 ${
          sidebarsSwapped
            ? 'border-r border-[var(--border-subtle)]'
            : 'border-l border-[var(--border-subtle)]'
        }`}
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
            side={filesSidebarSide}
            onSwapSidebars={toggleSwapSidebars}
          />
        </Suspense>
      </aside>
      {sidebarsSwapped && (
        <ResizeHandle
          orientation="vertical"
          isDragging={filesResize.isDragging}
          {...filesResize.handleProps}
          label="Resize files explorer (double-click to reset)"
        />
      )}
    </>
  ) : null;

  return (
    <ToastProvider
      preferences={theme.appearance.toast}
      interfaceMode={theme.appearance.interfaceMode}
    >
      <SafeDndProvider>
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
                </motion.div>
              </AnimatePresence>
              {!sidebarsSwapped && filesExplorerNode}
            </div>
          </div>
          {sidebarsSwapped && mainSidebarNode}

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
                existingProjects={projects}
                onOpenExistingProject={openProjectPage}
                config={config}
                onClose={() => setProjectModal({ open: false, editing: null })}
                onSave={saveProject}
                listDirs={(path) => listGatewayDirs(config, path)}
              />
            </Suspense>
          )}

          {appZoom.showHud && (
            <div
              role="status"
              aria-live="polite"
              className="fixed top-3 right-4 z-[90] flex items-center gap-2 px-3 py-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 backdrop-blur-md shadow-xl text-xs font-mono text-[var(--text-primary)]"
            >
              <span>Zoom {appZoom.zoomPercent}%</span>
              {appZoom.zoom !== 1 && (
                <button
                  type="button"
                  onClick={appZoom.resetZoom}
                  className="text-[10.5px] px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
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
                onOpenGlobalSearch={() => setGlobalSearchOpen(true)}
                onOpenShortcutsModal={() => setShortcutsModalOpen(true)}
                onOpenWelcome={() => setWelcomeOpen(true)}
                onSelectTheme={theme.selectTheme}
                onUpdateAppearance={theme.updateAppearance}
                onUpdateActiveSession={updateActiveSession}
                onRefreshGateway={refreshAll}
              />
            </Suspense>
          )}

          {globalSearchOpen && (
            <Suspense fallback={null}>
              <GlobalSearchModal
                isOpen={globalSearchOpen}
                onClose={() => setGlobalSearchOpen(false)}
                config={config}
                projects={projects}
                activeProjectId={activeProjectId}
                sessions={ws.sessions}
                activeSessionId={activeSession.id}
                gatewaySessions={gatewaySessions}
                workspaceFiles={workspaceFiles}
                appearance={appearance}
                onSelectFile={handleGlobalSelectFile}
                onSelectProject={(projectId) => {
                  if (navSection !== 'workspace') {
                    skipNextSessionProjectSyncRef.current = true;
                  }
                  selectProject(projectId);
                  setNavSection('workspace');
                }}
                onOpenProjectDetails={(projectId) => openProjectPage(projectId)}
                onSelectSession={(projectId, sessionId) => {
                  setActiveProjectId(projectId);
                  selectSession(sessionId);
                }}
                onOpenGatewaySession={openGatewaySession}
              />
            </Suspense>
          )}

          {shortcutsModalOpen && (
            <Suspense fallback={null}>
              <KeyboardShortcutsModal
                isOpen={shortcutsModalOpen}
                onClose={() => setShortcutsModalOpen(false)}
                appShortcuts={APP_SHORTCUTS}
                onRunAction={runAppShortcutAction}
                motionPreset={appearance.motionPreset}
              />
            </Suspense>
          )}

          <WelcomeOnboardingModal
            isOpen={welcomeOpen}
            onComplete={() => setWelcomeOpen(false)}
            onCreateFirstProject={() => openProjectModal(null)}
            onOpenGateway={() => setNavSection('gateway')}
            onRefreshGateway={refreshAll}
            health={gw.health}
            gatewayUrl={config.baseUrl}
            activeTheme={theme.activeTheme}
            appearance={appearance}
            onSelectTheme={theme.selectTheme}
            onUpdateAppearance={theme.updateAppearance}
          />

          <QuickOpenFileModal
            isOpen={quickOpenOpen}
            onClose={() => setQuickOpenOpen(false)}
            workspaceFiles={workspaceFiles}
            onSelectFile={(path) => {
              setNavSection('workspace');
              void workspaceFiles.openFile(path, { activateTab: true });
            }}
          />

          <AssistantPanel
            open={assistantOpen}
            onClose={() => setAssistantOpen(false)}
            uiContext={{
              page: navSection,
              projectId: activeProject?.id ?? null,
              projectName: activeProject?.name,
              theme: theme.activeTheme.id,
              themes: [...BUILTIN_THEMES, ...theme.customThemes].map((t) => ({ id: t.id, name: t.name })),
            }}
            approvals={approvals}
            liveEvents={gw.liveEvents}
            isAscii={theme.isAscii}
            motionPreset={appearance.motionPreset}
            onStateChange={setAssistantState}
            onApprovalAnswered={() => void queryClient.invalidateQueries({ queryKey: gwKey(config, 'approvals') })}
            onOpenSettings={() => {
              setAssistantOpen(false);
              navigate('/gateway/assistant');
            }}
          />

          <EyaRoamer
            phase={eyaRoamPhase}
            assistantOpen={assistantOpen}
            assistantState={assistantState}
            health={gw.health}
            approvalsCount={approvals.length}
            activeRunsCount={Object.keys(chatStream.activeRunsBySession).length}
            liveEvents={gw.liveEvents}
            projectName={activeProject?.name}
            isAscii={theme.isAscii}
            reducedMotion={appearance.motionPreset === 'reduced'}
            sessionNotice={eyaSessionNotice}
            onOpenSession={(projectId, sessionId) => {
              setActiveProjectId(projectId);
              selectSession(sessionId);
            }}
            onDismissSessionNotice={dismissEyaSessionNotice}
            onOpenAssistant={() => setAssistantOpen(true)}
            onRequestReturnToDock={requestEyaReturn}
            onArrivedAtDock={finishEyaDock}
          />

          <FloatingApprovalToast
            visible={navSection !== 'workspace' && navSection !== 'activity' && !assistantOpen}
            approvals={approvals}
            nowMs={nowMs}
            approvalSoundOn={approvalSoundOn}
            onToggleSound={toggleApprovalSound}
            onInspect={() => setNavSection('activity')}
            onAnswer={async (id, approved) => {
              await answerApproval(config, id, approved).catch(() => { });
              await queryClient.invalidateQueries({ queryKey: gwKey(config, 'approvals') });
            }}
          />

          <FloatingQuestionPrompt
            mode="floating"
            visible={navSection !== 'workspace'}
            config={config}
            connected={gw.health.status === 'ok'}
            liveEvents={gw.liveEvents}
            allSessions={ws.sessions}
            projects={projects}
            onSelectSession={(sid) => {
              const target = ws.sessions.find((s) => s.id === sid);
              if (target) setActiveProjectId(target.projectId);
              openSession(sid);
            }}
          />

          <DesktopUpdateBanner updater={updater} />
          <DesktopSplashOverlay health={gw.health} isAscii={theme.isAscii} />
        </div>
      </ContextMenuProvider>
      </SafeDndProvider>
    </ToastProvider>
  );
}
