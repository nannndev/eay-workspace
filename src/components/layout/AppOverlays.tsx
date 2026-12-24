import { Suspense, lazy } from 'react';
import type { ComponentProps, RefObject } from 'react';
import type { NavigateFunction } from 'react-router';
import type { QueryClient } from '@tanstack/react-query';
import type {
  GatewayConfig,
  GatewayProject,
  GatewaySessionSummary,
  NavSection,
  WorkspaceSession,
} from '../../types/gateway';
import { answerApproval, listGatewayDirs } from '../../lib/gateway';
import { gwKey } from '../../hooks/gateway/gatewayQueries';
import { useLocalCoreUpdateNotice } from '../../hooks/gateway/useLocalCoreUpdate';
import type { useAppZoom } from '../../hooks/useAppZoom';
import type { useApprovalWatcher } from '../../hooks/workspace/useApprovalWatcher';
import type { ProjectWorkspaceFilesController } from '../../hooks/files/useProjectWorkspaceFiles';
import type { useAppFileActions } from '../../hooks/layout/useAppFileActions';
import { BUILTIN_THEMES } from '../../lib/theme/themePresets';
import { APP_SHORTCUTS, AppShortcutActionId } from '../../lib/workspace/keyboardShortcuts';
import { AssistantPanel } from '../assistant/AssistantPanel';
import type { AssistantLiveState } from '../assistant/Eya';
import { EyaRoamer, type EyaRoamPhase } from '../assistant/EyaRoamer';
import { FloatingQuestionPrompt } from '../ui/FloatingQuestionPrompt';
import { QuickOpenFileModal } from './search/QuickOpenFileModal';
import { WelcomeOnboardingModal } from './WelcomeOnboardingModal';
import { FloatingApprovalToast } from './FloatingApprovalToast';
import { DesktopUpdateBanner } from './DesktopUpdateBanner';
import { DesktopSplashOverlay } from './DesktopSplashOverlay';
import { isLocalCoreSetupVisible, LocalCoreSetup } from './LocalCoreSetup';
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
} from '../../lib/layout/appTypes';

const ThemeStudioModal = lazy(() =>
  import('../theme/ThemeStudioModal').then((m) => ({ default: m.ThemeStudioModal }))
);
const ProjectModal = lazy(() =>
  import('./ProjectModal').then((m) => ({ default: m.ProjectModal }))
);
const CommandPalette = lazy(() =>
  import('./search/CommandPalette').then((m) => ({ default: m.CommandPalette }))
);
const GlobalSearchModal = lazy(() =>
  import('./search/GlobalSearchModal').then((m) => ({ default: m.GlobalSearchModal }))
);
const KeyboardShortcutsModal = lazy(() =>
  import('./KeyboardShortcutsModal').then((m) => ({
    default: m.KeyboardShortcutsModal,
  }))
);

type AppApprovalWatcher = ReturnType<typeof useApprovalWatcher>;
type AppProjectModalState = { open: boolean; editing: GatewayProject | null };

interface AppOverlaysProps {
  navigate: NavigateFunction;
  navSection: NavSection;
  setNavSection: AppSetNavSection;
  gw: AppGateway;
  config: GatewayConfig;
  queryClient: QueryClient;
  refreshAll: AppGateway['refresh'];
  updater: AppUpdater;
  appZoom: ReturnType<typeof useAppZoom>;
  theme: AppThemeState;
  appearance: AppThemeState['appearance'];
  ws: AppWorkspaceSessions;
  activeSession: WorkspaceSession;
  updateActiveSession: AppWorkspaceSessions['updateActiveSession'];
  gatewaySessions: GatewaySessionSummary[];
  chatStream: AppChatStream;
  agents: ComponentProps<typeof CommandPalette>['agents'];
  teams: ComponentProps<typeof CommandPalette>['teams'];
  subagentTree: ComponentProps<typeof CommandPalette>['subagentTree'];
  approvals: AppApprovals;
  nowMs: AppApprovalWatcher['nowMs'];
  approvalSoundOn: AppApprovalWatcher['approvalSoundOn'];
  toggleApprovalSound: AppApprovalWatcher['toggleApprovalSound'];
  projects: GatewayProject[];
  activeProject: GatewayProject | null;
  activeProjectId: string | null;
  setActiveProjectId: AppSetState<string | null>;
  selectProject: (projectId: string | null) => void;
  openProjectPage: (projectId: string, tab?: string) => void;
  openProjectModal: (editing: GatewayProject | null) => void;
  projectModal: AppProjectModalState;
  setProjectModal: AppSetState<AppProjectModalState>;
  saveProject: ComponentProps<typeof ProjectModal>['onSave'];
  selectSession: (id: string) => void;
  openSession: (id: string) => void;
  newSession: AppNewSession;
  openGatewaySession: AppOpenGatewaySession;
  workspaceFiles: ProjectWorkspaceFilesController;
  handleGlobalSelectFile: ReturnType<typeof useAppFileActions>['handleGlobalSelectFile'];
  skipNextSessionProjectSyncRef: RefObject<boolean>;
  runAppShortcutAction: (actionId: AppShortcutActionId) => void;
  sidebarOpen: boolean;
  setSidebarOpen: AppSetState<boolean>;
  showCanvas: boolean;
  setShowCanvas: AppSetState<boolean>;
  themeModalOpen: boolean;
  setThemeModalOpen: AppSetState<boolean>;
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: AppSetState<boolean>;
  globalSearchOpen: boolean;
  setGlobalSearchOpen: AppSetState<boolean>;
  quickOpenOpen: boolean;
  setQuickOpenOpen: AppSetState<boolean>;
  shortcutsModalOpen: boolean;
  setShortcutsModalOpen: AppSetState<boolean>;
  welcomeOpen: boolean;
  setWelcomeOpen: AppSetState<boolean>;
  assistantOpen: boolean;
  setAssistantOpen: AppSetState<boolean>;
  assistantState: AssistantLiveState | null;
  setAssistantState: AppSetState<AssistantLiveState | null>;
  eyaRoamPhase: EyaRoamPhase;
  requestEyaReturn: () => void;
  finishEyaDock: () => void;
  eyaSessionNotice: AppEyaSessionNotice['sessionNotice'];
  dismissEyaSessionNotice: AppEyaSessionNotice['dismissSessionNotice'];
}

/** Modals, HUDs and floating layers rendered above the App shell layout. */
export function AppOverlays({
  navigate,
  navSection,
  setNavSection,
  gw,
  config,
  queryClient,
  refreshAll,
  updater,
  appZoom,
  theme,
  appearance,
  ws,
  activeSession,
  updateActiveSession,
  gatewaySessions,
  chatStream,
  agents,
  teams,
  subagentTree,
  approvals,
  nowMs,
  approvalSoundOn,
  toggleApprovalSound,
  projects,
  activeProject,
  activeProjectId,
  setActiveProjectId,
  selectProject,
  openProjectPage,
  openProjectModal,
  projectModal,
  setProjectModal,
  saveProject,
  selectSession,
  openSession,
  newSession,
  openGatewaySession,
  workspaceFiles,
  handleGlobalSelectFile,
  skipNextSessionProjectSyncRef,
  runAppShortcutAction,
  sidebarOpen,
  setSidebarOpen,
  showCanvas,
  setShowCanvas,
  themeModalOpen,
  setThemeModalOpen,
  commandPaletteOpen,
  setCommandPaletteOpen,
  globalSearchOpen,
  setGlobalSearchOpen,
  quickOpenOpen,
  setQuickOpenOpen,
  shortcutsModalOpen,
  setShortcutsModalOpen,
  welcomeOpen,
  setWelcomeOpen,
  assistantOpen,
  setAssistantOpen,
  assistantState,
  setAssistantState,
  eyaRoamPhase,
  requestEyaReturn,
  finishEyaDock,
  eyaSessionNotice,
  dismissEyaSessionNotice,
}: AppOverlaysProps) {
  useLocalCoreUpdateNotice();
  return (
    <>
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
        isOpen={welcomeOpen && !isLocalCoreSetupVisible(gw)}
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

      <LocalCoreSetup
        onUseRemote={() => {
          setWelcomeOpen(false);
          navigate('/gateway/connection');
        }}
      />
      <DesktopUpdateBanner updater={updater} />
      <DesktopSplashOverlay health={gw.health} isAscii={theme.isAscii} />
    </>
  );
}
