import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  ArrowLeftRight,
  Bot,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  FolderPlus,
  GitBranch,
  Info,
  KanbanSquare,
  MessageSquare,
  Palette,
  PanelLeftClose,
  PanelRightClose,
  Plug,
  Search,
  Server,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import { DesktopUpdaterState } from '../../hooks/useDesktopUpdater';
import {
  GatewayApproval,
  GatewayEvent,
  GatewayHealth,
  GatewayProject,
  GatewaySessionSummary,
  GatewaySubagentRun,
  NavSection,
  WorkspaceSession,
} from '../../types/gateway';
import { EayLogo, EayLogoState } from '../ui/EayLogo';
import {
  computeLiveAgentActivity,
  computeSessionStatusMap,
  HIDDEN_PROJECTS_KEY,
  loadStringArray,
  PROJECT_ORDER_KEY,
  SessionStatusInfo,
} from './sidebarStatus';
import { SidebarProjectGroup, SidebarProjectGroupItem } from './SidebarProjectGroup';
import { SidebarMiniRail } from './SidebarMiniRail';
import { externalGatewaySessions } from '../../lib/workspace/sessionSync';
import { AboutAppModal } from './AboutAppModal';
import { AssistantLiveState, Eya } from '../assistant/Eya';
import type { EyaRoamPhase } from '../assistant/EyaRoamer';
import type { EyaSessionNotice } from '../../hooks/workspace/useEyaSessionNotice';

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
}

const NAV_COLLAPSED_KEY = 'eay_sidebar_nav_collapsed';

const NAV_ITEMS = [
  { id: 'workspace', label: 'Workspace', code: 'WRK', icon: MessageSquare, iconColor: 'var(--icon-workspace)' },
  { id: 'tasks', label: 'Tasks', code: 'TSK', icon: KanbanSquare, iconColor: 'var(--accent-secondary)' },
  { id: 'agents', label: 'Agents & Teams', code: 'AGT', icon: Bot, iconColor: 'var(--icon-agents)' },
  { id: 'activity', label: 'Agent Tree', code: 'TRE', icon: Activity, iconColor: 'var(--icon-tree)' },
  { id: 'skills', label: 'Skills', code: 'SKL', icon: Sparkles, iconColor: 'var(--accent)' },
  { id: 'mcp', label: 'MCP', code: 'MCP', icon: Plug, iconColor: 'var(--icon-gateway)' },
  { id: 'github', label: 'GitHub', code: 'GIT', icon: GitBranch, iconColor: 'var(--accent)' },
  { id: 'gateway', label: 'Gateway & Routing', code: 'GWY', icon: Server, iconColor: 'var(--icon-gateway)' },
] as const;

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

  const visibleGroupKeys = useMemo(() => {
    const keys: string[] = [];
    for (const group of groups) {
      if (filterMode === 'hidden') {
        if (!group.isHidden) continue;
      } else if (group.isHidden) {
        continue;
      }

      const projectMatchesQuery = !q || group.name.toLowerCase().includes(q);
      const allLocalRows = props.sessions.filter((x) => (x.projectId ?? null) === group.id);
      const allGwRows = externalSessions.filter((x) => (x.project ?? null) === group.id);

      let localRows = allLocalRows.filter(
        (s) =>
          projectMatchesQuery ||
          s.title.toLowerCase().includes(q) ||
          s.model.toLowerCase().includes(q)
      );
      const gwRows = allGwRows.filter(
        (s) =>
          projectMatchesQuery ||
          [s.session, s.id, s.owner, s.title].some((v) =>
            (v || '').toLowerCase().includes(q)
          )
      );

      if (filterMode === 'active') {
        localRows = localRows.filter((s) => {
          const st = sessionStatusMap.get(s.id);
          return st?.kind === 'running' || st?.kind === 'approval';
        });
        if (localRows.length === 0) continue;
      }

      const count = localRows.length + (filterMode === 'active' ? 0 : gwRows.length);
      if (q && !projectMatchesQuery && count === 0) continue;
      if (group.id === null && count === 0) continue;

      keys.push(group.id ?? '');
    }
    return keys;
  }, [groups, filterMode, q, props.sessions, externalSessions, sessionStatusMap]);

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
      <div className="h-13 px-3.5 flex items-center justify-between border-b border-[var(--border-subtle)] shrink-0">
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
      <nav
        aria-label="Primary navigation"
        className="px-2.5 py-2 border-b border-[var(--border-subtle)] shrink-0"
      >
        <button
          type="button"
          onClick={() => setNavCollapsed((v) => !v)}
          aria-expanded={!navCollapsed}
          aria-label={navCollapsed ? 'Expand navigation' : 'Collapse navigation'}
          title={navCollapsed ? 'Expand navigation menu' : 'Collapse navigation to compact icon bar'}
          className="w-full flex items-center justify-between gap-2 px-1 py-1 mb-1 rounded-[var(--radius-sm)] text-left text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]/60 transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5 min-w-0">
            {navCollapsed ? (
              <ChevronRight className="w-3 h-3 shrink-0" />
            ) : (
              <ChevronDown className="w-3 h-3 shrink-0" />
            )}
            <span className="text-[10px] font-semibold uppercase tracking-[0.08em]">
              {props.isAscii ? '+-- NAVIGATION --+' : 'Navigation'}
            </span>
            {navCollapsed && (
              <span className="text-[11px] font-medium normal-case tracking-normal text-[var(--text-secondary)] truncate">
                · {NAV_ITEMS.find((i) => i.id === navSection)?.label || 'Workspace'}
              </span>
            )}
          </span>
          {navCollapsed && props.approvalsCount > 0 && (
            <span className="text-[10px] font-mono tabular-nums text-[var(--status-warn)] shrink-0">
              {props.approvalsCount}
            </span>
          )}
        </button>

        {navCollapsed ? (
          <div
            className="grid grid-cols-8 gap-0.5 pt-0.5"
            data-nav-mode="compact"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = navSection === item.id;
              const hasApprovals = item.id === 'activity' && props.approvalsCount > 0;
              const label = hasApprovals
                ? `${item.label} (${props.approvalsCount})`
                : item.label;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => props.onNavigate(item.id)}
                  title={label}
                  aria-label={label}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative h-7 flex items-center justify-center rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                    isActive
                      ? props.isAscii
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)] border border-[var(--accent)]'
                        : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)]'
                      : 'border border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {props.isAscii ? (
                    <span
                      aria-hidden="true"
                      className="font-mono text-[9.5px] font-bold leading-none"
                    >
                      {item.code.slice(0, 2)}
                    </span>
                  ) : (
                    <Icon
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: item.iconColor }}
                    />
                  )}
                  {hasApprovals && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-amber-500"
                    />
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="space-y-0.5" data-nav-mode="expanded">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = navSection === item.id;
              const label =
                item.id === 'activity' && props.approvalsCount > 0
                  ? `${item.label} (${props.approvalsCount})`
                  : item.label;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => props.onNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative w-full flex items-center gap-2.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? props.isAscii
                        ? 'text-[var(--accent-fg)] font-semibold'
                        : 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="sidebar-nav-active"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className={
                        props.isAscii
                          ? 'absolute inset-0 bg-[var(--accent)] border border-[var(--accent)]'
                          : 'absolute inset-0 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)]'
                      }
                    />
                  )}
                  {props.isAscii ? (
                    <span
                      aria-hidden="true"
                      className="relative z-10 font-mono text-[11px] tracking-wider shrink-0 inline-flex items-center gap-1.5"
                      style={{
                        color: isActive ? 'var(--accent-fg)' : 'var(--text-muted)',
                      }}
                    >
                      <span className="w-2 inline-block">{isActive ? '>' : ''}</span>
                      <span>{item.code}</span>
                    </span>
                  ) : (
                    <Icon
                      className="relative z-10 w-4 h-4 shrink-0 transition-transform duration-150"
                      style={{ color: item.iconColor }}
                    />
                  )}
                  <span className="relative z-10 truncate">{label}</span>
                </button>
              );
            })}
          </div>
        )}
      </nav>

      {/* Projects → sessions */}
      <div className="flex-1 flex flex-col min-h-0 px-2.5 pt-3 pb-2">
        {/* Section header: title + collapse all + add folder button */}
        <div className="flex items-center justify-between gap-2 px-1 mb-2.5">
          <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
            {props.isAscii ? '+-- PROJECTS --+' : 'Projects'}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={toggleCollapseAllProjects}
              disabled={visibleGroupKeys.length === 0}
              title={allProjectsCollapsed ? 'Expand all projects' : 'Collapse all projects'}
              aria-label={allProjectsCollapsed ? 'Expand all projects' : 'Collapse all projects'}
              aria-pressed={allProjectsCollapsed}
              className="p-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {allProjectsCollapsed ? (
                <ChevronsUpDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronsDownUp className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => props.onOpenProjectModal(null)}
              title="Open a folder as a project"
              aria-label="Open a folder as a project"
              className="p-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" style={{ color: 'var(--icon-add)' }} />
            </button>
          </div>
        </div>

        {/* Search input */}
        <div className="relative mb-2">
          <Search
            className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none transition-opacity"
            style={{ color: query ? 'var(--icon-search)' : 'var(--text-muted)' }}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter projects or chats..."
            className="w-full pl-8 pr-7 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)] transition-colors"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear filter"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Full-width 3-column animated segmented filter control */}
        <div className="grid grid-cols-3 p-0.5 mb-2.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
          {(
            [
              { id: 'all', label: 'All', count: 0 },
              { id: 'active', label: 'Active', count: activeSessionsCount },
              { id: 'hidden', label: 'Hidden', count: hiddenProjectsCount },
            ] as const
          ).map((f) => {
            const selected = filterMode === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterMode(f.id)}
                className={`relative flex items-center justify-center gap-1 py-1 text-[11px] font-medium rounded-[calc(var(--radius-sm)-2px)] transition-colors cursor-pointer whitespace-nowrap ${
                  selected
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {selected && (
                  <motion.span
                    layoutId="sidebar-project-filter-bg"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-[calc(var(--radius-sm)-2px)] bg-[var(--bg-elevated)] border border-[var(--border-strong)]/70 shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                  />
                )}
                <span className="relative z-10">{f.label}</span>
                {f.count > 0 && (
                  <span className="relative z-10 text-[10px] font-mono tabular-nums text-[var(--accent)]">
                    {f.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Project groups list with smooth layout & collapse animations */}
        <div className="flex-1 overflow-y-auto pr-0.5 space-y-1.5">
          {groups.map((group) => {
            if (filterMode === 'hidden') {
              if (!group.isHidden) return null;
            } else if (group.isHidden) {
              return null;
            }

            const projectMatchesQuery = !q || group.name.toLowerCase().includes(q);
            const allLocalRows = props.sessions.filter((x) => (x.projectId ?? null) === group.id);
            const allGwRows = externalSessions.filter((x) => (x.project ?? null) === group.id);

            let localRows = allLocalRows.filter(
              (s) =>
                projectMatchesQuery ||
                s.title.toLowerCase().includes(q) ||
                s.model.toLowerCase().includes(q)
            );
            const gwRows = allGwRows.filter(
              (s) =>
                projectMatchesQuery ||
                [s.session, s.id, s.owner, s.title].some((v) =>
                  (v || '').toLowerCase().includes(q)
                )
            );

            // Compute rolled-up project live status (approval > running > error)
            let groupStatus: SessionStatusInfo = { kind: 'idle' };
            for (const s of allLocalRows) {
              const st = sessionStatusMap.get(s.id);
              if (st?.kind === 'approval') {
                groupStatus = st;
                break;
              }
              if (st?.kind === 'running' && groupStatus.kind !== 'running') {
                groupStatus = st;
              } else if (st?.kind === 'error' && groupStatus.kind === 'idle') {
                groupStatus = st;
              }
            }

            if (filterMode === 'active') {
              localRows = localRows.filter((s) => {
                const st = sessionStatusMap.get(s.id);
                return st?.kind === 'running' || st?.kind === 'approval';
              });
              if (localRows.length === 0) return null;
            }

            const count = localRows.length + (filterMode === 'active' ? 0 : gwRows.length);
            if (q && !projectMatchesQuery && count === 0) return null;
            if (group.id === null && count === 0) return null;

            const open = collapsed[group.id ?? ''] !== true;
            const isActiveGroup = activeProjectId === group.id;

            return (
              <SidebarProjectGroup
                key={group.id ?? 'none'}
                group={group}
                localRows={localRows}
                gwRows={filterMode === 'active' ? [] : gwRows}
                allSessions={props.sessions}
                groupStatus={groupStatus}
                sessionStatusMap={sessionStatusMap}
                filterMode={filterMode}
                navSection={navSection}
                activeSessionId={props.activeSessionId}
                health={health}
                open={open}
                isActiveGroup={isActiveGroup}
                draggingProjectId={draggingProjectId}
                dragOverProjectId={dragOverProjectId}
                renaming={renaming}
                onSetRenaming={setRenaming}
                onCommitRename={commitRename}
                onToggleCollapse={() =>
                  setCollapsed((c) => ({ ...c, [group.id ?? '']: open }))
                }
                onSelectProject={props.onSelectProject}
                onOpenProjectDetail={props.onOpenProjectDetail}
                isDetailActive={Boolean(
                  group.project && props.activeProjectDetailId === group.project.id
                )}
                onOpenProjectTasks={props.onOpenProjectTasks}
                isTasksActive={Boolean(
                  group.project && props.activeProjectTasksId === group.project.id
                )}
                onToggleHideProject={toggleHideProject}
                onOpenProjectModal={props.onOpenProjectModal}
                onNewSession={props.onNewSession}
                onSelectSession={props.onSelectSession}
                onForkSession={props.onForkSession}
                onDeleteSession={props.onDeleteSession}
                onOpenGatewaySession={props.onOpenGatewaySession}
                onDeleteGatewaySession={props.onDeleteGatewaySession}
                onDragStartProject={setDraggingProjectId}
                onDragOverProject={setDragOverProjectId}
                onDragLeaveProject={() => setDragOverProjectId(null)}
                onDropProject={handleDropProject}
                onDragEndProject={() => {
                  setDraggingProjectId(null);
                  setDragOverProjectId(null);
                }}
              />
            );
          })}

          {filterMode === 'active' && activeSessionsCount === 0 && (
            <div className="px-2 py-5 text-center text-[11px] text-[var(--text-muted)]">
              No active runs right now.
            </div>
          )}

          {filterMode === 'hidden' && hiddenProjectsCount === 0 && (
            <div className="px-2 py-5 text-center text-[11px] text-[var(--text-muted)]">
              No hidden projects. Hover a project and click the eye icon to hide it without deleting.
            </div>
          )}
        </div>
      </div>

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

      {/* Compact unified footer bar: Gateway status + Version/About + quick Theme/Terminal toggles */}
      <div className="px-2.5 py-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1 min-w-0 overflow-hidden">
          <button
            type="button"
            onClick={() => props.onNavigate('gateway')}
            title={
              health.status === 'ok'
                ? `Gateway Online (v${health.version || '0.5'}) — Open Gateway & Routing`
                : 'Gateway Offline — Open Gateway & Routing'
            }
            className="inline-flex items-center gap-1.5 px-1.5 py-1 rounded-[var(--radius-sm)] text-[11px] font-mono tabular-nums hover:bg-[var(--bg-hover)] transition-colors cursor-pointer min-w-0"
          >
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                health.status === 'ok'
                  ? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.6)]'
                  : 'bg-amber-500'
              }`}
            />
            <span
              className={`truncate ${
                health.status === 'ok'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {health.status === 'ok' ? `v${health.version || '0.5'}` : 'Offline'}
            </span>
          </button>

          <span className="text-[var(--border-strong)] text-[10px] select-none">·</span>

          <button
            type="button"
            onClick={() => setAboutOpen(true)}
            title={
              props.updater?.status === 'available'
                ? `Update v${props.updater.availableVersion} available — About & Community`
                : `EAY Workspace v${props.updater?.currentVersion || '0.3.0'} — About, GitHub & Discord`
            }
            className={`inline-flex items-center gap-1 px-1.5 py-1 rounded-[var(--radius-sm)] text-[11px] font-mono tabular-nums hover:bg-[var(--bg-hover)] transition-colors cursor-pointer shrink-0 ${
              props.updater?.status === 'available'
                ? 'text-[var(--accent)] font-semibold'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            {props.updater?.status === 'available' ? (
              <span>↑ v{props.updater.availableVersion}</span>
            ) : (
              <span>v{props.updater?.currentVersion || '0.3.0'}</span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={props.onOpenThemeStudio}
            title={`Appearance: ${props.themeName}`}
            aria-label="Open Appearance & Theme Studio"
            className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            <Palette className="w-3.5 h-3.5" style={{ color: 'var(--icon-palette)' }} />
          </button>

          {props.onToggleAsciiMode && (
            <button
              type="button"
              onClick={(e) => props.onToggleAsciiMode?.({ x: e.clientX, y: e.clientY })}
              title={`Fully ASCII Mode: ${props.isAscii ? 'On (100%)' : 'Off'}`}
              aria-label="Toggle Fully ASCII Mode"
              className={`px-1.5 py-1 rounded-[var(--radius-sm)] font-mono text-[10.5px] font-bold leading-none transition-colors cursor-pointer ${
                props.isAscii
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              [#]
            </button>
          )}

          <button
            type="button"
            onClick={(e) => props.onToggleTerminalMode({ x: e.clientX, y: e.clientY })}
            title={`Terminal Mode: ${props.isTerminal ? 'On' : 'Off'} (Cmd+Shift+T)`}
            aria-label="Toggle Terminal Mode"
            className={`p-1.5 rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
              props.isTerminal
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" style={{ color: 'var(--icon-terminal)' }} />
          </button>

          <button
            type="button"
            onClick={() => setAboutOpen(true)}
            title="About EAY Workspace, GitHub & Discord Community"
            aria-label="About EAY Workspace & Community"
            className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            <Info className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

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
