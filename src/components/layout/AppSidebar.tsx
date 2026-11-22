import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  Bot,
  ChevronRight,
  Code2,
  Compass,
  Copy,
  Database,
  Eye,
  EyeOff,
  FileJson,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  GitBranch,
  GripVertical,
  Loader2,
  MessageSquare,
  Palette,
  PanelLeftClose,
  Pencil,
  PenLine,
  Plus,
  Search,
  Server,
  ShieldAlert,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import {
  GatewayApproval,
  GatewayEvent,
  GatewayHealth,
  GatewayProject,
  GatewaySessionSummary,
  GatewaySubagentRun,
  NavSection,
  WorkspaceMode,
  WorkspaceSession,
} from '../../types/gateway';
import { EayLogo } from '../EayLogo';
import { MODE_SHORT } from './modes';
import { useContextMenu } from '../ui/ContextMenuProvider';
import {
  buildExportFilename,
  downloadTextFile,
  formatSessionAsJson,
  formatSessionAsMarkdown,
} from '../../lib/sessionExport';

interface AppSidebarProps {
  navSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onCollapse: () => void;
  isTerminal: boolean;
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
  onToggleTerminalMode: (origin: { x: number; y: number }) => void;
}

type SessionStatusKind = 'approval' | 'running' | 'error' | 'done' | 'idle';

interface SessionStatusInfo {
  kind: SessionStatusKind;
  label?: string;
}

const PROJECT_ORDER_KEY = 'eay_project_order_v1';
const HIDDEN_PROJECTS_KEY = 'eay_hidden_projects_v1';

const TERMINAL_PHASES = new Set([
  'done',
  'completed',
  'complete',
  'error',
  'failed',
  'cancelled',
  'canceled',
  'timeout',
]);

const NAV_ITEMS = [
  { id: 'workspace', label: 'Workspace', icon: MessageSquare, iconColor: 'var(--icon-workspace)' },
  { id: 'agents', label: 'Agents & Teams', icon: Bot, iconColor: 'var(--icon-agents)' },
  { id: 'activity', label: 'Agent Tree', icon: Activity, iconColor: 'var(--icon-tree)' },
  { id: 'gateway', label: 'Gateway & Routing', icon: Server, iconColor: 'var(--icon-gateway)' },
] as const;

const SESSION_MODE_META: Record<
  WorkspaceMode,
  { icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>; color: string }
> = {
  vibe: { icon: Code2, color: 'var(--icon-code)' },
  research: { icon: Compass, color: 'var(--icon-research)' },
  writing: { icon: PenLine, color: 'var(--icon-writing)' },
  general: { icon: MessageSquare, color: 'var(--icon-chat)' },
};

const ROW_ACTION =
  'p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-[var(--bg-canvas)]/70 transition-all shrink-0 cursor-pointer';
const FOOTER_BUTTON =
  'w-full flex items-center justify-between gap-2 px-3 py-2 text-xs rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer';

function loadStringArray(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function flattenRuns(runs: GatewaySubagentRun[]): GatewaySubagentRun[] {
  const out: GatewaySubagentRun[] = [];
  const walk = (list: GatewaySubagentRun[]) => {
    for (const r of list) {
      out.push(r);
      if (r.children && r.children.length > 0) walk(r.children);
    }
  };
  walk(runs);
  return out;
}

function shortPhaseLabel(phase?: string): string {
  const p = (phase || '').toLowerCase();
  if (p.includes('approval')) return 'approval';
  if (p.includes('tool')) return 'tool';
  if (p.includes('think') || p.includes('reason')) return 'thinking';
  if (p.includes('delegat')) return 'delegating';
  if (p.includes('stream')) return 'streaming';
  if (p.includes('rout')) return 'routing';
  return 'running';
}

const StatusIndicator: React.FC<{ status: SessionStatusInfo; compact?: boolean }> = ({
  status,
  compact = false,
}) => {
  if (status.kind === 'idle') return null;

  if (status.kind === 'approval') {
    return (
      <span
        className="inline-flex items-center justify-center shrink-0 text-amber-400"
        title="Waiting for tool approval"
      >
        <ShieldAlert className={compact ? 'w-3 h-3 animate-pulse' : 'w-3.5 h-3.5 animate-pulse'} />
      </span>
    );
  }

  if (status.kind === 'running') {
    return (
      <span
        className="inline-flex items-center justify-center shrink-0 text-sky-400"
        title={`Active: ${status.label || 'running'}`}
      >
        <Loader2 className={compact ? 'w-3 h-3 animate-spin' : 'w-3.5 h-3.5 animate-spin'} />
      </span>
    );
  }

  if (status.kind === 'error') {
    return (
      <span
        className="inline-flex items-center shrink-0"
        title="Last run ended with an error"
      >
        <span className="inline-flex rounded-full h-1.5 w-1.5 bg-red-500 dark:bg-red-400" />
      </span>
    );
  }

  if (status.kind === 'done') {
    return (
      <span
        className="inline-flex rounded-full h-1.5 w-1.5 bg-emerald-400/85 shrink-0"
        title="Recently completed"
      />
    );
  }

  return null;
};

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
  const { openContextMenu } = useContextMenu();
  const [query, setQuery] = useState('');
  const [source, setSource] = useState<'local' | 'gateway'>('local');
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
  const [draggingProjectId, setDraggingProjectId] = useState<string | null>(null);
  const [dragOverProjectId, setDragOverProjectId] = useState<string | null>(null);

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

  // Live activity signals by run_id and agent name (from subagentTree, approvals, and recent SSE events)
  const liveAgentActivity = useMemo(() => {
    const approvalAgents = new Set<string>();
    const approvalRunIds = new Set<string>();
    for (const ap of approvals) {
      if (ap.agent) approvalAgents.add(ap.agent);
      if (ap.run_id) approvalRunIds.add(ap.run_id);
    }

    const activeRunPhaseByAgent = new Map<string, string>();
    const activeRunPhaseById = new Map<string, string>();
    const activeRuns = flattenRuns(subagentTree).filter((r) => {
      const st = (r.status || r.phase || '').toLowerCase();
      return st && !TERMINAL_PHASES.has(st);
    });
    for (const r of activeRuns) {
      const phase = shortPhaseLabel(r.phase || r.status);
      const ag = r.agent || r.role || '';
      if (ag) activeRunPhaseByAgent.set(ag, phase);
      if (r.id) activeRunPhaseById.set(r.id, phase);
    }

    // Also inspect latest SSE event per run_id (within last 25s)
    const now = Date.now();
    const latestEventByRun = new Map<string, GatewayEvent>();
    for (const ev of liveEvents) {
      const rid = ev.run_id || ev.id;
      if (!rid) continue;
      latestEventByRun.set(rid, ev);
    }
    for (const [rid, ev] of latestEventByRun.entries()) {
      const phase = (ev.phase || '').toLowerCase();
      if (!phase || TERMINAL_PHASES.has(phase)) continue;
      const evTs = ev.ts ? (ev.ts < 1e12 ? ev.ts * 1000 : ev.ts) : now;
      if (now - evTs > 25_000) continue;
      const label = shortPhaseLabel(phase);
      activeRunPhaseById.set(rid, label);
      if (ev.agent) {
        activeRunPhaseByAgent.set(ev.agent, label);
      }
    }

    return { approvalAgents, approvalRunIds, activeRunPhaseByAgent, activeRunPhaseById };
  }, [approvals, subagentTree, liveEvents]);

  // Compute live status for every local session
  const sessionStatusMap = useMemo(() => {
    const map = new Map<string, SessionStatusInfo>();
    const now = Date.now();
    for (const sess of props.sessions) {
      const agentName = sess.model.startsWith('agent/') ? sess.model.slice(6) : null;
      const lastMsg = sess.messages[sess.messages.length - 1];
      const localActiveRunId = activeRunsBySession[sess.id];
      const activeRunId = localActiveRunId || lastMsg?.runId;
      const isLocallyStreaming = Boolean(localActiveRunId);
      const isLocallyFinished =
        !isLocallyStreaming &&
        lastMsg?.role === 'assistant' &&
        (lastMsg.durationMs !== undefined || Boolean(lastMsg.error));
      const isInFlightAssistant =
        isLocallyStreaming ||
        (lastMsg?.role === 'assistant' &&
          lastMsg.durationMs === undefined &&
          !lastMsg.error &&
          now - lastMsg.createdAt < 120_000);

      if (
        (!isLocallyFinished && activeRunId && liveAgentActivity.approvalRunIds.has(activeRunId)) ||
        (!isLocallyFinished && agentName && liveAgentActivity.approvalAgents.has(agentName)) ||
        (isInFlightAssistant && approvals.length > 0)
      ) {
        map.set(sess.id, { kind: 'approval', label: 'approval' });
        continue;
      }

      if (!isLocallyFinished && activeRunId && liveAgentActivity.activeRunPhaseById.has(activeRunId)) {
        map.set(sess.id, {
          kind: 'running',
          label: liveAgentActivity.activeRunPhaseById.get(activeRunId),
        });
        continue;
      }

      if (isInFlightAssistant) {
        const lastTool = lastMsg?.toolEvents?.[lastMsg.toolEvents.length - 1];
        const phase = lastTool ? shortPhaseLabel(lastTool.phase) : 'streaming';
        map.set(sess.id, { kind: 'running', label: phase });
        continue;
      }

      if (
        !isLocallyFinished &&
        agentName &&
        liveAgentActivity.activeRunPhaseByAgent.has(agentName) &&
        (sess.id === props.activeSessionId || now - sess.updatedAt < 60_000)
      ) {
        map.set(sess.id, {
          kind: 'running',
          label: liveAgentActivity.activeRunPhaseByAgent.get(agentName),
        });
        continue;
      }

      if (lastMsg?.role === 'assistant' && lastMsg.error) {
        map.set(sess.id, { kind: 'error', label: 'err' });
        continue;
      }

      if (lastMsg?.role === 'assistant' && now - sess.updatedAt < 120_000) {
        map.set(sess.id, { kind: 'done' });
        continue;
      }

      map.set(sess.id, { kind: 'idle' });
    }
    return map;
  }, [props.sessions, props.activeSessionId, liveAgentActivity, approvals.length, activeRunsBySession]);

  const activeSessionsCount = useMemo(() => {
    let n = 0;
    for (const info of sessionStatusMap.values()) {
      if (info.kind === 'running' || info.kind === 'approval') n++;
    }
    return n;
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

  const renameInput = (
    <input
      autoFocus
      value={renaming?.value ?? ''}
      onChange={(e) => setRenaming((r) => (r ? { ...r, value: e.target.value } : r))}
      onBlur={commitRename}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commitRename();
        if (e.key === 'Escape') setRenaming(null);
      }}
      aria-label="Rename chat"
      className="flex-1 min-w-0 px-1.5 py-1 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--accent)] text-[var(--text-primary)] outline-none"
    />
  );

  const rowActions = (key: string, value: string, label: string, onDelete: () => void) => (
    <>
      <button
        type="button"
        onClick={() => setRenaming({ key, value })}
        aria-label={`Rename ${label}`}
        className={`${ROW_ACTION} hover:text-[var(--text-primary)]`}
      >
        <Pencil className="w-3 h-3" />
      </button>
      <button
        type="button"
        onClick={onDelete}
        aria-label={`Delete ${label}`}
        className={`${ROW_ACTION} hover:text-red-400`}
      >
        <Trash2 className="w-3 h-3" />
      </button>
    </>
  );

  const groups = [
    ...orderedProjects.map((p) => ({
      id: p.id as string | null,
      name: p.name,
      project: p as GatewayProject | null,
      isHidden: hiddenSet.has(p.id),
    })),
    {
      id: null as string | null,
      name: 'No project',
      project: null as GatewayProject | null,
      isHidden: false,
    },
  ];

  return (
    <div className="w-full h-full min-w-0 flex flex-col">
      {/* Brand header */}
      <div className="h-13 px-3.5 flex items-center justify-between border-b border-[var(--border-subtle)] shrink-0">
        <button
          type="button"
          onClick={() => props.onNavigate('workspace')}
          className="inline-flex items-center gap-2.5 min-w-0 text-left group focus-visible:outline-none"
        >
          <EayLogo
            size={24}
            terminal={props.isTerminal}
            className="transition-transform duration-200 group-hover:scale-105"
          />
          <span className="text-sm font-semibold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
            {props.isTerminal ? 'eay@workspace' : 'eay workspace'}
          </span>
        </button>
        <button
          type="button"
          onClick={props.onCollapse}
          title="Collapse sidebar (Cmd+B)"
          className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
        >
          <PanelLeftClose className="w-4 h-4" />
        </button>
      </div>

      {/* Primary navigation */}
      <nav className="p-2.5 space-y-0.5 border-b border-[var(--border-subtle)]">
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
              className={`relative w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-[var(--radius-sm)] transition-colors whitespace-nowrap ${
                isActive
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="sidebar-nav-active"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
                />
              )}
              <Icon
                className="relative z-10 w-4 h-4 shrink-0 transition-transform duration-150"
                style={{ color: item.iconColor }}
              />
              <span className="relative z-10 truncate">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Projects → sessions */}
      <div className="flex-1 flex flex-col min-h-0 px-2.5 pt-3 pb-2">
        {/* Section header: cleanly aligned title + source toggle + add folder button */}
        <div className="flex items-center justify-between gap-2 px-1 mb-2.5">
          <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
            Projects
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSource(source === 'local' ? 'gateway' : 'local')}
              title={
                source === 'local'
                  ? 'Showing chats saved in this browser (click for gateway sessions)'
                  : 'Showing sessions saved on the gateway (click for local chats)'
              }
              className="inline-flex items-center gap-1.5 px-2 py-1 text-[10px] font-mono rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Database className="w-3 h-3 shrink-0" style={{ color: 'var(--icon-db)' }} />
              <span>{source}</span>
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
            // Apply hidden filter
            if (filterMode === 'hidden') {
              if (!group.isHidden) return null;
            } else {
              if (group.isHidden) return null;
            }

            const projectMatchesQuery = !q || group.name.toLowerCase().includes(q);
            const allLocalRows = props.sessions.filter((x) => (x.projectId ?? null) === group.id);
            const allGwRows = props.gatewaySessions.filter((x) => (x.project ?? null) === group.id);

            let localRows = allLocalRows.filter(
              (s) =>
                projectMatchesQuery ||
                s.title.toLowerCase().includes(q) ||
                s.model.toLowerCase().includes(q)
            );
            let gwRows = allGwRows.filter(
              (s) =>
                projectMatchesQuery ||
                [s.session, s.id, s.owner, s.title].some((v) =>
                  (v || '').toLowerCase().includes(q)
                )
            );

            // Compute rolled-up project live status
            let groupStatus: SessionStatusInfo = { kind: 'idle' };
            for (const s of allLocalRows) {
              const st = sessionStatusMap.get(s.id);
              if (st?.kind === 'approval') {
                groupStatus = st;
                break;
              }
              if (st?.kind === 'running' && groupStatus.kind !== 'running') {
                groupStatus = st;
              }
            }

            if (filterMode === 'active') {
              localRows = localRows.filter((s) => {
                const st = sessionStatusMap.get(s.id);
                return st?.kind === 'running' || st?.kind === 'approval';
              });
              if (source === 'local' && localRows.length === 0) return null;
            }

            const count = source === 'local' ? localRows.length : gwRows.length;
            if (q && !projectMatchesQuery && count === 0) return null;
            if (group.id === null && count === 0) return null;

            const open = collapsed[group.id ?? ''] !== true;
            const isActiveGroup = activeProjectId === group.id;
            const isDraggable = Boolean(group.project && filterMode !== 'hidden');
            const isDropTarget = Boolean(
              group.project && dragOverProjectId === group.project.id && draggingProjectId !== group.project.id
            );

            return (
              <motion.div
                key={group.id ?? 'none'}
                layout="position"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                draggable={isDraggable}
                onDragStart={() => {
                  if (group.project) setDraggingProjectId(group.project.id);
                }}
                onDragOver={(e) => {
                  if (group.project && draggingProjectId) {
                    e.preventDefault();
                    setDragOverProjectId(group.project.id);
                  }
                }}
                onDragLeave={() => {
                  if (group.project && dragOverProjectId === group.project.id) {
                    setDragOverProjectId(null);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (group.project) handleDropProject(group.project.id);
                }}
                onDragEnd={() => {
                  setDraggingProjectId(null);
                  setDragOverProjectId(null);
                }}
                className={`relative transition-opacity duration-150 ${
                  draggingProjectId === group.id ? 'opacity-45' : 'opacity-100'
                }`}
              >
                {/* Animated drag-drop insertion bar */}
                <AnimatePresence>
                  {isDropTarget && (
                    <motion.div
                      initial={{ scaleX: 0.4, opacity: 0 }}
                      animate={{ scaleX: 1, opacity: 1 }}
                      exit={{ scaleX: 0.4, opacity: 0 }}
                      transition={{ duration: 0.14 }}
                      className="h-0.5 mb-1 mx-1 rounded-full bg-[var(--accent)] origin-left"
                    />
                  )}
                </AnimatePresence>

                {/* Project Header Row */}
                <div
                  className={`group relative flex items-center gap-1 px-1.5 py-1.5 rounded-[var(--radius-sm)] transition-colors ${
                    isActiveGroup
                      ? 'text-[var(--text-primary)] bg-[var(--bg-hover)]/55'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]/80 hover:text-[var(--text-primary)]'
                  }`}
                >
                  {isDraggable && (
                    <span
                      title="Drag to reorder project"
                      className="text-[var(--text-muted)] opacity-0 group-hover:opacity-75 hover:!opacity-100 cursor-grab active:cursor-grabbing shrink-0 -ml-0.5 transition-opacity"
                    >
                      <GripVertical className="w-3 h-3" />
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setCollapsed((c) => ({ ...c, [group.id ?? '']: isActiveGroup ? open : false }));
                      props.onSelectProject(group.id);
                    }}
                    className="flex-1 min-w-0 flex items-center gap-1.5 text-left text-xs font-medium cursor-pointer"
                    title={group.project?.root || group.name}
                  >
                    <ChevronRight
                      className={`w-3.5 h-3.5 shrink-0 text-[var(--text-muted)] transition-transform duration-200 ease-out ${
                        open ? 'rotate-90 text-[var(--text-secondary)]' : ''
                      }`}
                    />
                    {open ? (
                      <FolderOpen
                        className="w-3.5 h-3.5 shrink-0 transition-transform duration-150"
                        style={{ color: 'var(--icon-folder-open)' }}
                      />
                    ) : (
                      <Folder
                        className="w-3.5 h-3.5 shrink-0 transition-transform duration-150"
                        style={{ color: 'var(--icon-folder)' }}
                      />
                    )}
                    <span className="truncate">{group.name}</span>
                    {group.project?.root && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] shrink-0 opacity-75"
                        title={`Dual-Store active: auto-syncs .eay/ footprint in ${group.project.root}`}
                      />
                    )}
                    {groupStatus.kind !== 'idle' && (
                      <StatusIndicator status={groupStatus} compact />
                    )}
                  </button>

                  {/* Right slot: count fades cleanly on hover when project actions reveal */}
                  <div className="relative flex items-center shrink-0">
                    {count > 0 && (
                      <span
                        className={`text-[10px] font-mono tabular-nums text-[var(--text-muted)] px-1 transition-opacity duration-150 ${
                          group.project || source === 'local' ? 'group-hover:opacity-0' : ''
                        }`}
                      >
                        {count}
                      </span>
                    )}
                    <div
                      className={`flex items-center gap-0.5 transition-opacity duration-150 ${
                        group.isHidden
                          ? 'opacity-100'
                          : 'absolute right-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                      }`}
                    >
                      {group.project && (
                        <button
                          type="button"
                          onClick={() => toggleHideProject(group.project!.id)}
                          aria-label={group.isHidden ? `Show ${group.name}` : `Hide ${group.name}`}
                          title={group.isHidden ? 'Unhide project' : 'Hide project from list'}
                          className="p-1 rounded-[var(--radius-sm)] hover:bg-[var(--bg-canvas)]/80 transition-colors cursor-pointer"
                          style={{ color: group.isHidden ? 'var(--icon-eye)' : 'var(--text-muted)' }}
                        >
                          {group.isHidden ? (
                            <Eye className="w-3 h-3" />
                          ) : (
                            <EyeOff className="w-3 h-3" />
                          )}
                        </button>
                      )}
                      {group.project && !group.isHidden && (
                        <button
                          type="button"
                          onClick={() => props.onOpenProjectModal(group.project)}
                          aria-label={`Edit ${group.name}`}
                          title="Edit project settings"
                          className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--icon-edit)] hover:bg-[var(--bg-canvas)]/80 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      )}
                      {source === 'local' && !group.isHidden && (
                        <button
                          type="button"
                          onClick={() => props.onNewSession(group.id)}
                          aria-label={`New chat in ${group.name}`}
                          title={`New chat in ${group.name}`}
                          className="p-1 rounded-[var(--radius-sm)] hover:bg-[var(--bg-canvas)]/80 transition-colors cursor-pointer"
                          style={{ color: 'var(--icon-add)' }}
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Smooth Animated Accordion for Nested Sessions */}
                <AnimatePresence initial={false}>
                  {open && !group.isHidden && (
                    <motion.div
                      key="sessions-panel"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="ml-7 pl-2.5 mt-0.5 pb-1 border-l border-[var(--border-subtle)]/80 space-y-0.5">
                        {count === 0 && (
                          <div className="px-2 py-1 text-[11px] text-[var(--text-muted)]">
                            {source === 'local'
                              ? 'No chats yet'
                              : health.status === 'ok'
                              ? 'No gateway sessions'
                              : 'Gateway offline'}
                          </div>
                        )}
                        {source === 'local'
                          ? localRows.map((sess) => {
                              const key = `local:${sess.id}`;
                              const isSelected =
                                navSection === 'workspace' && sess.id === props.activeSessionId;
                              const status = sessionStatusMap.get(sess.id) || { kind: 'idle' };
                              const modeMeta =
                                SESSION_MODE_META[sess.mode as WorkspaceMode] ||
                                SESSION_MODE_META.general;
                              const ModeIcon = modeMeta.icon;
                              const isBranch = Boolean(sess.parentSessionId);
                              const branchCount = props.sessions.filter(
                                (child) => child.parentSessionId === sess.id
                              ).length;

                              const handleSessionContextMenu = (ev: React.MouseEvent) => {
                                openContextMenu(ev, {
                                  title: sess.title,
                                  subtitle: `${MODE_SHORT[sess.mode as WorkspaceMode]} · ${sess.messages.length} msgs`,
                                  headerIcon: isBranch ? (
                                    <GitBranch className="w-3.5 h-3.5 text-[var(--accent)]" />
                                  ) : (
                                    <ModeIcon
                                      className="w-3.5 h-3.5"
                                      style={{ color: modeMeta.color }}
                                    />
                                  ),
                                  items: [
                                    {
                                      id: 'sess-open',
                                      label: 'Open Chat',
                                      icon: <MessageSquare className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
                                      onSelect: () => props.onSelectSession(group.id, sess.id),
                                    },
                                    ...(props.onForkSession
                                      ? [
                                          {
                                            id: 'sess-fork',
                                            label: 'Branch / Fork Session',
                                            disabled: sess.messages.length === 0,
                                            icon: <GitBranch className="w-3.5 h-3.5 text-[var(--accent)]" />,
                                            onSelect: () => props.onForkSession?.(sess.id),
                                          },
                                        ]
                                      : []),
                                    { type: 'separator', id: 'sep-sess-export' },
                                    {
                                      id: 'sess-export-md',
                                      label: 'Export as Markdown (.md)',
                                      disabled: sess.messages.length === 0,
                                      icon: <FileText className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
                                      onSelect: () => {
                                        const md = formatSessionAsMarkdown(sess, {
                                          projectName: group.project?.name,
                                        });
                                        downloadTextFile(
                                          buildExportFilename(sess.title, 'md'),
                                          md,
                                          'text/markdown;charset=utf-8'
                                        );
                                      },
                                    },
                                    {
                                      id: 'sess-export-json',
                                      label: 'Export as JSON (.json)',
                                      disabled: sess.messages.length === 0,
                                      icon: <FileJson className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
                                      onSelect: () => {
                                        const json = formatSessionAsJson(sess, {
                                          projectName: group.project?.name,
                                        });
                                        downloadTextFile(
                                          buildExportFilename(sess.title, 'json'),
                                          json,
                                          'application/json;charset=utf-8'
                                        );
                                      },
                                    },
                                    { type: 'separator', id: 'sep-sess-manage' },
                                    {
                                      id: 'sess-rename',
                                      label: 'Rename Chat',
                                      icon: <Pencil className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
                                      onSelect: () => setRenaming({ key, value: sess.title }),
                                    },
                                    {
                                      id: 'sess-copy-title',
                                      label: 'Copy Title',
                                      icon: <Copy className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
                                      onSelect: () => {
                                        void navigator.clipboard?.writeText(sess.title).catch(() => {});
                                      },
                                    },
                                    {
                                      id: 'sess-delete',
                                      label: 'Delete Chat',
                                      danger: true,
                                      icon: <Trash2 className="w-3.5 h-3.5" />,
                                      onSelect: () => props.onDeleteSession(sess.id),
                                    },
                                  ],
                                });
                              };

                              return (
                                <div
                                  key={sess.id}
                                  onContextMenu={handleSessionContextMenu}
                                  className={`group relative flex items-center gap-1.5 px-2 py-1.5 rounded-[var(--radius-sm)] transition-colors ${
                                    isBranch ? 'ml-2.5' : ''
                                  } ${
                                    isSelected
                                      ? 'text-[var(--text-primary)]'
                                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]/80 hover:text-[var(--text-primary)]'
                                  }`}
                                >
                                  {isSelected && (
                                    <motion.span
                                      layoutId="sidebar-active-session"
                                      transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                                      className="absolute inset-0 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-strong)]/80 shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                                    >
                                      <span className="absolute left-0 top-1 bottom-1 w-[2px] rounded-full bg-[var(--accent)]" />
                                    </motion.span>
                                  )}

                                  {renaming?.key === key ? (
                                    <div className="relative z-10 flex-1 min-w-0 flex items-center">
                                      {renameInput}
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => props.onSelectSession(group.id, sess.id)}
                                      onDoubleClick={() => setRenaming({ key, value: sess.title })}
                                      title={
                                        isBranch
                                          ? `Branched from ${sess.parentSessionTitle || 'parent thread'}${
                                              typeof sess.forkedAtMessageCount === 'number'
                                                ? ` at message #${sess.forkedAtMessageCount}`
                                                : ''
                                            }`
                                          : sess.title
                                      }
                                      className="relative z-10 flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
                                    >
                                      {isBranch ? (
                                        <GitBranch className="w-3 h-3 shrink-0 text-[var(--accent)]" />
                                      ) : (
                                        <ModeIcon
                                          className="w-3 h-3 shrink-0"
                                          style={{ color: modeMeta.color }}
                                        />
                                      )}
                                      <div className="flex-1 min-w-0">
                                        <div
                                          className={`text-[11.5px] truncate leading-tight ${
                                            isSelected ? 'font-semibold' : 'font-medium'
                                          }`}
                                        >
                                          {sess.title}
                                        </div>
                                        <div className="text-[9.5px] font-mono text-[var(--text-muted)] truncate leading-tight mt-px flex items-center gap-1">
                                          <span className="truncate">
                                            {MODE_SHORT[sess.mode as WorkspaceMode]} · {sess.model}
                                          </span>
                                          {branchCount > 0 && (
                                            <span
                                              className="inline-flex items-center gap-0.5 text-[var(--accent)] shrink-0"
                                              title={`${branchCount} child branch${branchCount === 1 ? '' : 'es'}`}
                                            >
                                              <GitBranch className="w-2.5 h-2.5" />
                                              {branchCount}
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                      {status.kind !== 'idle' && (
                                        <span className="shrink-0 flex items-center justify-center group-hover:opacity-0 transition-opacity duration-150">
                                          <StatusIndicator status={status} />
                                        </span>
                                      )}
                                    </button>
                                  )}
                                  {renaming?.key !== key && (
                                    <div className="absolute right-1 top-1/2 -translate-y-1/2 z-20 flex items-center gap-0.5 pl-2 pr-0.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)]/95 backdrop-blur-[2px] opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto transition-opacity duration-150">
                                      {rowActions(key, sess.title, sess.title, () =>
                                        props.onDeleteSession(sess.id)
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })
                          : gwRows.map((gs) => {
                              const key = `gw:${gs.id}`;
                              const label = gs.title || gs.session || gs.id;
                              return (
                                <div
                                  key={gs.id}
                                  className="group relative flex items-center gap-1.5 px-2 py-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]/80 hover:text-[var(--text-primary)] transition-colors"
                                >
                                  {renaming?.key === key ? (
                                    renameInput
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => props.onOpenGatewaySession(gs)}
                                      onDoubleClick={() => setRenaming({ key, value: gs.title || '' })}
                                      className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
                                    >
                                      <Database
                                        className="w-3 h-3 shrink-0"
                                        style={{ color: 'var(--icon-db)' }}
                                      />
                                      <div className="flex-1 min-w-0">
                                        <div
                                          className={`text-[11.5px] font-medium truncate leading-tight ${
                                            gs.title ? '' : 'font-mono'
                                          }`}
                                        >
                                          {label}
                                        </div>
                                        <div className="text-[9.5px] font-mono text-[var(--text-muted)] truncate tabular-nums mt-px leading-tight">
                                          {gs.message_count ?? gs.messages_count ?? 0} msgs
                                          {gs.team ? ` · ${gs.team}` : ''}
                                        </div>
                                      </div>
                                    </button>
                                  )}
                                  {renaming?.key !== key && (
                                    <div className="absolute right-1 top-1/2 -translate-y-1/2 z-20 flex items-center gap-0.5 pl-2 pr-0.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)]/95 backdrop-blur-[2px] opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto transition-opacity duration-150">
                                      {rowActions(key, gs.title || '', `gateway session ${label}`, () =>
                                        props.onDeleteGatewaySession(gs.id)
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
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

      {/* Footer: appearance, terminal mode, gateway status */}
      <div className="p-2.5 border-t border-[var(--border-subtle)] space-y-1">
        <button type="button" onClick={props.onOpenThemeStudio} className={FOOTER_BUTTON}>
          <span className="inline-flex items-center gap-2 min-w-0">
            <Palette className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--icon-palette)' }} />
            <span className="truncate">Appearance</span>
          </span>
          <span className="text-[11px] font-mono text-[var(--text-muted)] truncate max-w-[110px]">
            {props.themeName}
          </span>
        </button>

        <button
          type="button"
          onClick={(e) => props.onToggleTerminalMode({ x: e.clientX, y: e.clientY })}
          title="Toggle Terminal Mode (Cmd+Shift+T)"
          className={FOOTER_BUTTON}
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <Terminal className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--icon-terminal)' }} />
            <span className="truncate">Terminal Mode</span>
          </span>
          <span
            className={`text-[11px] font-mono ${
              props.isTerminal ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
            }`}
          >
            {props.isTerminal ? 'On' : 'Off'}
          </span>
        </button>

        <button type="button" onClick={() => props.onNavigate('gateway')} className={FOOTER_BUTTON}>
          <span className="inline-flex items-center gap-2">
            <Server className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--icon-gateway)' }} />
            <span>Gateway</span>
          </span>
          <span
            className={`text-[11px] font-mono tabular-nums ${
              health.status === 'ok'
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'
            }`}
          >
            {health.status === 'ok' ? `v${health.version || '0.5'}` : 'Offline'}
          </span>
        </button>
      </div>
    </div>
  );
};
