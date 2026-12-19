import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, PanelLeftClose, PanelRightClose } from 'lucide-react';
import { DesktopUpdaterState } from '../../../hooks/useDesktopUpdater';
import {
  GatewayApproval,
  GatewayEvent,
  GatewayHealth,
  GatewayProject,
  GatewaySessionSummary,
  GatewaySubagentRun,
  NavSection,
  WorkspaceSession,
} from '../../../types/gateway';
import { EayLogo, EayLogoState } from '../../ui/EayLogo';
import {
  computeLiveAgentActivity,
  computeSessionStatusMap,
  HIDDEN_PROJECTS_KEY,
  loadStringArray,
  PROJECT_ORDER_KEY,
} from './sidebarStatus';
import { SidebarProjectGroupItem } from './SidebarProjectGroup';
import { SidebarMiniRail } from './SidebarMiniRail';
import { externalGatewaySessions } from '../../../lib/workspace/sessionSync';
import { AboutAppModal } from '../AboutAppModal';
import { AssistantLiveState, Eya } from '../../assistant/Eya';
import type { EyaRoamPhase } from '../../assistant/EyaRoamer';
import type { EyaSessionNotice } from '../../../hooks/workspace/useEyaSessionNotice';
import { AppSidebarNav, NAV_ITEMS } from './AppSidebarNav';
import { AppSidebarProjects } from './AppSidebarProjects';
import { AppSidebarFooter } from './AppSidebarFooter';
import { buildAppSidebarVisibleGroupKeys } from '../../../lib/layout/appSidebarVisibleGroupKeys';

interface AppSidebarProps {
  navSection: NavSection;
  onNavigate: (section: NavSection) => void;
  collapsed?: boolean;
  onCollapse: () => void;
  onExpand?: () => void;
  side?: 'left' | 'right';
  onSwapSidebars?: () => void;
  isTerminal: boolean;
  isAscii?: boolean;
  themeName: string;
  health: GatewayHealth;
  approvalsCount: number;
  approvals?: GatewayApproval[];
  liveEvents?: GatewayEvent[];
  subagentTree?: GatewaySubagentRun[];
  activeRunsBySession?: Record<string, string>;
  projects: GatewayProject[];
  activeProjectId: string | null;
  sessions: WorkspaceSession[];
  activeSessionId: string;
  gatewaySessions: GatewaySessionSummary[];
  onSelectProject: (id: string | null) => void;
  onOpenProjectDetail?: (projectId: string) => void;
  activeProjectDetailId?: string | null;
  onOpenProjectTasks?: (projectId: string) => void;
  activeProjectTasksId?: string | null;
  onSelectSession: (projectId: string | null, sessionId: string) => void;
  onNewSession: (projectId: string | null) => void;
  onForkSession?: (sessionId: string) => void;
  onRenameSession: (id: string, title: string) => void;
  onDeleteSession: (id: string) => void;
  onOpenGatewaySession: (summary: GatewaySessionSummary) => void;
  onRenameGatewaySession: (id: string, title: string) => void;
  onDeleteGatewaySession: (id: string) => void;
  onOpenProjectModal: (project: GatewayProject | null) => void;
  onOpenThemeStudio: () => void;
  onOpenWelcome?: () => void;
  onToggleTerminalMode: (origin: { x: number; y: number }) => void;
  onToggleAsciiMode?: (origin: { x: number; y: number }) => void;
  updater?: DesktopUpdaterState;
  assistantOpen?: boolean;
  assistantState?: AssistantLiveState | null;
  onToggleAssistant?: () => void;
  eyaRoamPhase?: EyaRoamPhase;
  onToggleEyaRoaming?: () => void;
  eyaSessionNotice?: EyaSessionNotice | null;
  onDismissEyaSessionNotice?: () => void;
  activeProjectName?: string;
  reducedMotion?: boolean;
  /** Compact provider quota popover trigger docked cleanly in the sidebar footer */
  quotaSlot?: React.ReactNode;
}

const NAV_COLLAPSED_KEY = 'eay_sidebar_nav_collapsed';

export const AppSidebar: React.FC<AppSidebarProps> = (props) => {
  const {
    navSection,
    health,
    projects,
    activeProjectId,
    approvals = [],
    liveEvents = [],
    subagentTree = [],
    activeRunsBySession = {},
  } = props;
  const [query, setQuery] = useState('');
  // One list per project: workspace chats plus gateway sessions started elsewhere (CLI, scripts).
  const externalSessions = useMemo(
    () => externalGatewaySessions(props.gatewaySessions, props.sessions),
    [props.gatewaySessions, props.sessions]
  );
  const [filterMode, setFilterMode] = useState<'all' | 'active' | 'hidden'>('all');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [renaming, setRenaming] = useState<{ key: string; value: string } | null>(null);

  // Persistent project order & hidden project IDs
  const [projectOrder, setProjectOrder] = useState<string[]>(() =>
    loadStringArray(PROJECT_ORDER_KEY)
  );
  const [hiddenProjectIds, setHiddenProjectIds] = useState<string[]>(() =>
    loadStringArray(HIDDEN_PROJECTS_KEY)
  );
  const [navCollapsed, setNavCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(NAV_COLLAPSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [draggingProjectId, setDraggingProjectId] = useState<string | null>(null);
  const [dragOverProjectId, setDragOverProjectId] = useState<string | null>(null);
  const [brandReplay, setBrandReplay] = useState(0);
  const [aboutOpen, setAboutOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(NAV_COLLAPSED_KEY, navCollapsed ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [navCollapsed]);

  useEffect(() => {
    try {
      localStorage.setItem(PROJECT_ORDER_KEY, JSON.stringify(projectOrder));
    } catch {
      // ignore storage errors
    }
  }, [projectOrder]);

  useEffect(() => {
    try {
      localStorage.setItem(HIDDEN_PROJECTS_KEY, JSON.stringify(hiddenProjectIds));
    } catch {
      // ignore storage errors
    }
  }, [hiddenProjectIds]);

  const hiddenSet = useMemo(() => new Set(hiddenProjectIds), [hiddenProjectIds]);

  // Sort projects according to user's drag-and-drop order
  const orderedProjects = useMemo(() => {
    const rank = new Map<string, number>();
    projectOrder.forEach((id, idx) => rank.set(id, idx));
    return [...projects].sort((a, b) => {
      const ra = rank.has(a.id) ? rank.get(a.id)! : Number.MAX_SAFE_INTEGER;
      const rb = rank.has(b.id) ? rank.get(b.id)! : Number.MAX_SAFE_INTEGER;
      if (ra !== rb) return ra - rb;
      return a.name.localeCompare(b.name);
    });
  }, [projects, projectOrder]);

  const toggleHideProject = (projectId: string) => {
    setHiddenProjectIds((prev) =>
      prev.includes(projectId) ? prev.filter((id) => id !== projectId) : [...prev, projectId]
    );
  };

  const handleDropProject = (targetId: string) => {
    if (!draggingProjectId || draggingProjectId === targetId) {
      setDraggingProjectId(null);
      setDragOverProjectId(null);
      return;
    }
    const currentIds = orderedProjects.map((p) => p.id);
    const fromIdx = currentIds.indexOf(draggingProjectId);
    const toIdx = currentIds.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const next = [...currentIds];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setProjectOrder(next);
    setDraggingProjectId(null);
    setDragOverProjectId(null);
  };

  // Live activity signals & session statuses
  const liveAgentActivity = useMemo(
    () => computeLiveAgentActivity(approvals, subagentTree, liveEvents),
    [approvals, subagentTree, liveEvents]
  );

  const sessionStatusMap = useMemo(
    () =>
      computeSessionStatusMap(
        props.sessions,
        props.activeSessionId,
        liveAgentActivity,
        approvals.length,
        activeRunsBySession
      ),
    [props.sessions, props.activeSessionId, liveAgentActivity, approvals.length, activeRunsBySession]
  );

  const activeSessionsCount = useMemo(() => {
    let n = 0;
    for (const info of sessionStatusMap.values()) {
      if (info.kind === 'running' || info.kind === 'approval') n++;
    }
    return n;
  }, [sessionStatusMap]);

  const hasSessionError = useMemo(() => {
    for (const info of sessionStatusMap.values()) {
      if (info.kind === 'error') return true;
    }
    return false;
  }, [sessionStatusMap]);

  const hiddenProjectsCount = useMemo(
    () => projects.filter((p) => hiddenSet.has(p.id)).length,
    [projects, hiddenSet]
  );

  const q = query.trim().toLowerCase();

  const commitRename = () => {
    if (!renaming) return;
    const { key, value } = renaming;
    setRenaming(null);
    const title = value.trim();
    if (key.startsWith('local:')) {
      if (title) props.onRenameSession(key.slice(6), title);
    } else {
      props.onRenameGatewaySession(key.slice(3), title);
    }
  };

  const groups: SidebarProjectGroupItem[] = [
    ...orderedProjects.map((p) => ({
      id: p.id as string | null,
      name: p.name,
      project: p as GatewayProject | null,
      isHidden: hiddenSet.has(p.id),
    })),
    {
      id: null,
      name: 'General',
      project: null,
      isHidden: false,
    },
  ];

  const visibleGroupKeys = useMemo(
    () =>
      buildAppSidebarVisibleGroupKeys(
        groups,
        filterMode,
        q,
        props.sessions,
        externalSessions,
        sessionStatusMap
      ),
    [groups, filterMode, q, props.sessions, externalSessions, sessionStatusMap]
  );

  const allProjectsCollapsed =
    visibleGroupKeys.length > 0 && visibleGroupKeys.every((k) => collapsed[k] === true);

  const toggleCollapseAllProjects = () => {
    if (visibleGroupKeys.length === 0) return;
    const nextCollapsed = !allProjectsCollapsed;
    setCollapsed((prev) => {
      const next = { ...prev };
      for (const k of visibleGroupKeys) {
        next[k] = nextCollapsed;
      }
      return next;
    });
  };

  const brandState: EayLogoState = useMemo(() => {
    let hasApproval = props.approvalsCount > 0;
    let hasRunning = Object.keys(props.activeRunsBySession || {}).length > 0;
    for (const info of sessionStatusMap.values()) {
      if (info.kind === 'approval') hasApproval = true;
      else if (info.kind === 'running') hasRunning = true;
    }
    if (hasApproval) return 'waiting';
    if (hasRunning) return 'thinking';
    return 'idle';
  }, [props.approvalsCount, props.activeRunsBySession, sessionStatusMap]);

  if (props.collapsed) {
    return (
      <SidebarMiniRail
        navItems={NAV_ITEMS}
        navSection={navSection}
        onNavigate={props.onNavigate}
        onExpand={props.onExpand}
        side={props.side}
        onSwapSidebars={props.onSwapSidebars}
        isTerminal={props.isTerminal}
        themeName={props.themeName}
        health={health}
        approvalsCount={props.approvalsCount}
        groups={groups}
        activeProjectId={activeProjectId}
        sessions={props.sessions}
        activeSessionId={props.activeSessionId}
        gatewaySessions={externalSessions}
        sessionStatusMap={sessionStatusMap}
        onSelectProject={props.onSelectProject}
        onSelectSession={props.onSelectSession}
        onNewSession={props.onNewSession}
        onOpenGatewaySession={props.onOpenGatewaySession}
        onOpenProjectModal={props.onOpenProjectModal}
        onOpenThemeStudio={props.onOpenThemeStudio}
        onToggleTerminalMode={props.onToggleTerminalMode}
        isAscii={props.isAscii}
        assistantOpen={props.assistantOpen}
        assistantState={props.assistantState}
        onToggleAssistant={props.onToggleAssistant}
        eyaRoamPhase={props.eyaRoamPhase}
        onToggleEyaRoaming={props.onToggleEyaRoaming}
        eyaSessionNotice={props.eyaSessionNotice}
        onDismissEyaSessionNotice={props.onDismissEyaSessionNotice}
        activeRunsCount={activeSessionsCount}
        hasSessionError={hasSessionError}
        liveEvents={liveEvents}
        reducedMotion={props.reducedMotion}
      />
    );
  }

  return (
    <div className="w-full h-full min-w-0 flex flex-col">
      {/* Brand header */}
      <div className="h-11 px-3.5 flex items-center justify-between border-b border-[var(--border-subtle)] shrink-0">
        <button
          type="button"
          onMouseEnter={() => setBrandReplay((n) => n + 1)}
          onClick={() => {
            setBrandReplay((n) => n + 1);
            props.onNavigate('workspace');
          }}
          className="inline-flex items-center gap-2.5 min-w-0 text-left group cursor-pointer focus-visible:outline-none"
        >
          <EayLogo
            size={24}
            terminal={props.isTerminal}
            state={brandState}
            ambient={brandState === 'idle'}
            interactive={false}
            replayTrigger={brandReplay}
            className="transition-transform duration-200 group-hover:scale-105"
          />
          <span className="text-sm font-semibold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
            {props.isTerminal ? 'eay@workspace' : 'eay workspace'}
          </span>
        </button>
        <div className="flex items-center gap-0.5 shrink-0">
          {props.onSwapSidebars && (
            <button
              type="button"
              onClick={props.onSwapSidebars}
              title={
                props.side === 'right'
                  ? 'Swap sidebars (move main sidebar to left & files to right)'
                  : 'Swap sidebars (move main sidebar to right & files to left)'
              }
              aria-label={
                props.side === 'right'
                  ? 'Move main sidebar to left'
                  : 'Move main sidebar to right'
              }
              className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={props.onCollapse}
            title="Collapse sidebar (Cmd+B)"
            aria-label="Collapse sidebar"
            className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            {props.side === 'right' ? (
              <PanelRightClose className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Collapsible primary navigation */}
      <AppSidebarNav
        navSection={navSection}
        onNavigate={props.onNavigate}
        isAscii={props.isAscii}
        approvalsCount={props.approvalsCount}
        navCollapsed={navCollapsed}
        setNavCollapsed={setNavCollapsed}
      />

      {/* Projects → sessions */}
      <AppSidebarProjects
        isAscii={props.isAscii}
        sessions={props.sessions}
        activeSessionId={props.activeSessionId}
        activeProjectDetailId={props.activeProjectDetailId}
        activeProjectTasksId={props.activeProjectTasksId}
        onSelectProject={props.onSelectProject}
        onOpenProjectDetail={props.onOpenProjectDetail}
        onOpenProjectTasks={props.onOpenProjectTasks}
        onSelectSession={props.onSelectSession}
        onNewSession={props.onNewSession}
        onForkSession={props.onForkSession}
        onDeleteSession={props.onDeleteSession}
        onOpenGatewaySession={props.onOpenGatewaySession}
        onDeleteGatewaySession={props.onDeleteGatewaySession}
        onOpenProjectModal={props.onOpenProjectModal}
        navSection={navSection}
        health={health}
        activeProjectId={activeProjectId}
        query={query}
        setQuery={setQuery}
        q={q}
        filterMode={filterMode}
        setFilterMode={setFilterMode}
        collapsed={collapsed}
        setCollapsed={setCollapsed}
        renaming={renaming}
        setRenaming={setRenaming}
        commitRename={commitRename}
        groups={groups}
        externalSessions={externalSessions}
        sessionStatusMap={sessionStatusMap}
        activeSessionsCount={activeSessionsCount}
        hiddenProjectsCount={hiddenProjectsCount}
        visibleGroupKeys={visibleGroupKeys}
        allProjectsCollapsed={allProjectsCollapsed}
        toggleCollapseAllProjects={toggleCollapseAllProjects}
        toggleHideProject={toggleHideProject}
        handleDropProject={handleDropProject}
        draggingProjectId={draggingProjectId}
        setDraggingProjectId={setDraggingProjectId}
        dragOverProjectId={dragOverProjectId}
        setDragOverProjectId={setDragOverProjectId}
      />

      {/* Interactive 3D Eya workspace companion */}
      <Eya
        variant="sidebar"
        assistantOpen={props.assistantOpen}
        assistantState={props.assistantState}
        health={health}
        approvalsCount={props.approvalsCount}
        activeRunsCount={activeSessionsCount}
        hasSessionError={hasSessionError}
        liveEvents={liveEvents}
        projectName={props.activeProjectName}
        isAscii={props.isAscii}
        reducedMotion={props.reducedMotion}
        onToggleAssistant={props.onToggleAssistant}
        roamPhase={props.eyaRoamPhase}
        onToggleRoaming={props.onToggleEyaRoaming}
        sessionNotice={props.eyaSessionNotice}
        onOpenSession={props.onSelectSession}
        onDismissSessionNotice={props.onDismissEyaSessionNotice}
      />

      {/* Minimal footer bar: Gateway status + compact Provider Quotas + Version/About */}
      <AppSidebarFooter
        health={health}
        onNavigate={props.onNavigate}
        quotaSlot={props.quotaSlot}
        updater={props.updater}
        setAboutOpen={setAboutOpen}
      />

      <AboutAppModal
        open={aboutOpen}
        onClose={() => setAboutOpen(false)}
        onReplayWelcome={props.onOpenWelcome}
        health={health}
        updater={props.updater}
      />
    </div>
  );
};
