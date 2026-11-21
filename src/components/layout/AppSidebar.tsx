import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  Bot,
  ChevronDown,
  ChevronRight,
  Database,
  Eye,
  EyeOff,
  Folder,
  FolderOpen,
  FolderPlus,
  GripVertical,
  MessageSquare,
  Palette,
  PanelLeftClose,
  Pencil,
  Plus,
  Search,
  Server,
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
  projects: GatewayProject[];
  activeProjectId: string | null;
  sessions: WorkspaceSession[];
  activeSessionId: string;
  gatewaySessions: GatewaySessionSummary[];
  onSelectProject: (id: string | null) => void;
  onSelectSession: (projectId: string | null, sessionId: string) => void;
  onNewSession: (projectId: string | null) => void;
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
  { id: 'workspace', label: 'Workspace', icon: MessageSquare },
  { id: 'agents', label: 'Agents & Teams', icon: Bot },
  { id: 'activity', label: 'Agent Tree', icon: Activity },
  { id: 'gateway', label: 'Gateway & Routing', icon: Server },
] as const;

const ROW_ACTION =
  'p-1 text-[var(--text-muted)] opacity-0 group-hover:opacity-100 transition-opacity shrink-0';
const FOOTER_BUTTON =
  'w-full flex items-center justify-between gap-2 px-3 py-2 text-xs rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors';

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
        className="inline-flex items-center gap-1 shrink-0"
        title="Waiting for tool approval"
      >
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-400" />
        </span>
        {!compact && (
          <span className="text-[9px] font-mono px-1 py-px rounded bg-amber-500/15 border border-amber-500/35 text-amber-300">
            approval
          </span>
        )}
      </span>
    );
  }

  if (status.kind === 'running') {
    return (
      <span
        className="inline-flex items-center gap-1 shrink-0"
        title={`Active: ${status.label || 'running'}`}
      >
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-sky-400" />
        </span>
        {!compact && (
          <span className="text-[9px] font-mono px-1 py-px rounded bg-sky-500/15 border border-sky-500/35 text-sky-300">
            {status.label || 'running'}
          </span>
        )}
      </span>
    );
  }

  if (status.kind === 'error') {
    return (
      <span
        className="inline-flex items-center gap-1 shrink-0"
        title="Last run ended with an error"
      >
        <span className="inline-flex rounded-full h-1.5 w-1.5 bg-red-400" />
        {!compact && (
          <span className="text-[9px] font-mono text-red-400">err</span>
        )}
      </span>
    );
  }

  if (status.kind === 'done') {
    return (
      <span
        className="inline-flex rounded-full h-1.5 w-1.5 bg-emerald-400/80 shrink-0"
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
  } = props;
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
      const activeRunId = lastMsg?.runId;
      const isInFlightAssistant =
        lastMsg?.role === 'assistant' &&
        lastMsg.durationMs === undefined &&
        !lastMsg.error &&
        now - lastMsg.createdAt < 120_000;

      if (
        (activeRunId && liveAgentActivity.approvalRunIds.has(activeRunId)) ||
        (agentName && liveAgentActivity.approvalAgents.has(agentName)) ||
        (isInFlightAssistant && approvals.length > 0)
      ) {
        map.set(sess.id, { kind: 'approval', label: 'approval' });
        continue;
      }

      if (activeRunId && liveAgentActivity.activeRunPhaseById.has(activeRunId)) {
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
  }, [props.sessions, props.activeSessionId, liveAgentActivity, approvals.length]);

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
    <div className="w-[264px] h-full flex flex-col">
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
                  className="absolute inset-0 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)]"
                />
              )}
              <Icon className="relative z-10 w-4 h-4 shrink-0 text-[var(--text-muted)]" />
              <span className="relative z-10 truncate">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Projects → sessions */}
      <div className="flex-1 flex flex-col min-h-0 p-2.5">
        <div className="flex items-center justify-between gap-2 px-1 pb-2">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Projects
          </span>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => setSource(source === 'local' ? 'gateway' : 'local')}
              title={
                source === 'local'
                  ? 'Showing chats saved in this browser'
                  : 'Showing sessions saved on the gateway'
              }
              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Database className="w-2.5 h-2.5" />
              {source}
            </button>
            <button
              type="button"
              onClick={() => props.onOpenProjectModal(null)}
              title="Open a folder as a project"
              className="p-1 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Search input */}
        <div className="relative mb-1.5">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter projects or chats..."
            className="w-full pl-8 pr-7 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--border-strong)]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear filter"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Filter pills: All / Active / Hidden */}
        <div className="flex items-center gap-1 mb-2 px-0.5">
          {(
            [
              { id: 'all', label: 'All' },
              {
                id: 'active',
                label: activeSessionsCount > 0 ? `Active (${activeSessionsCount})` : 'Active',
              },
              {
                id: 'hidden',
                label: hiddenProjectsCount > 0 ? `Hidden (${hiddenProjectsCount})` : 'Hidden',
              },
            ] as const
          ).map((f) => {
            const selected = filterMode === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterMode(f.id)}
                className={`px-2 py-0.5 text-[10px] font-mono rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                  selected
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto space-y-0.5">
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
              <div
                key={group.id ?? 'none'}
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
                className={`${
                  isDropTarget ? 'border-t-2 border-[var(--accent)] pt-0.5' : ''
                } ${draggingProjectId === group.id ? 'opacity-50' : ''}`}
              >
                <div
                  className={`group flex items-center gap-0.5 px-1 py-1.5 rounded-[var(--radius-sm)] ${
                    isActiveGroup ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
                  } hover:bg-[var(--bg-hover)]`}
                >
                  {isDraggable && (
                    <span
                      title="Drag to reorder project"
                      className="text-[var(--text-muted)] opacity-0 group-hover:opacity-70 hover:!opacity-100 cursor-grab active:cursor-grabbing shrink-0"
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
                    {open ? (
                      <ChevronDown className="w-3 h-3 shrink-0" />
                    ) : (
                      <ChevronRight className="w-3 h-3 shrink-0" />
                    )}
                    {open ? (
                      <FolderOpen className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                    ) : (
                      <Folder className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                    )}
                    <span className="truncate">{group.name}</span>
                    {groupStatus.kind !== 'idle' && (
                      <StatusIndicator status={groupStatus} compact />
                    )}
                    <span className="ml-auto text-[10px] font-mono text-[var(--text-muted)]">
                      {count || ''}
                    </span>
                  </button>
                  {group.project && (
                    <button
                      type="button"
                      onClick={() => toggleHideProject(group.project!.id)}
                      aria-label={group.isHidden ? `Show ${group.name}` : `Hide ${group.name}`}
                      title={group.isHidden ? 'Unhide project' : 'Hide project from list'}
                      className={`p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer ${
                        group.isHidden ? 'opacity-100 text-[var(--accent)]' : 'opacity-0 group-hover:opacity-100'
                      }`}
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
                      className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] opacity-0 group-hover:opacity-100 cursor-pointer"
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
                      className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] opacity-0 group-hover:opacity-100 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {open && !group.isHidden && (
                  <div className="ml-3 pl-2 border-l border-[var(--border-subtle)] space-y-0.5">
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
                          return (
                            <div
                              key={sess.id}
                              className={`group flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-[var(--radius-sm)] transition-colors ${
                                isSelected
                                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              {renaming?.key === key ? (
                                renameInput
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => props.onSelectSession(group.id, sess.id)}
                                  onDoubleClick={() => setRenaming({ key, value: sess.title })}
                                  className="flex-1 min-w-0 text-left cursor-pointer"
                                >
                                  <div className="flex items-center justify-between gap-1.5">
                                    <span className="text-xs truncate">{sess.title}</span>
                                    <StatusIndicator status={status} />
                                  </div>
                                  <div className="text-[10px] font-mono text-[var(--text-muted)] truncate">
                                    {MODE_SHORT[sess.mode as WorkspaceMode]} · {sess.model}
                                  </div>
                                </button>
                              )}
                              {rowActions(key, sess.title, sess.title, () =>
                                props.onDeleteSession(sess.id)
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
                              className="group flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors"
                            >
                              {renaming?.key === key ? (
                                renameInput
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => props.onOpenGatewaySession(gs)}
                                  onDoubleClick={() => setRenaming({ key, value: gs.title || '' })}
                                  className="flex-1 min-w-0 text-left cursor-pointer"
                                >
                                  <div className={`text-xs truncate ${gs.title ? '' : 'font-mono'}`}>
                                    {label}
                                  </div>
                                  <div className="text-[10px] font-mono text-[var(--text-muted)] truncate tabular-nums">
                                    {gs.message_count ?? gs.messages_count ?? 0} msgs
                                    {gs.team ? ` · ${gs.team}` : ''}
                                  </div>
                                </button>
                              )}
                              {rowActions(key, gs.title || '', `gateway session ${label}`, () =>
                                props.onDeleteGatewaySession(gs.id)
                              )}
                            </div>
                          );
                        })}
                  </div>
                )}
              </div>
            );
          })}

          {filterMode === 'active' && activeSessionsCount === 0 && (
            <div className="px-2 py-4 text-center text-[11px] text-[var(--text-muted)]">
              No active runs right now.
            </div>
          )}

          {filterMode === 'hidden' && hiddenProjectsCount === 0 && (
            <div className="px-2 py-4 text-center text-[11px] text-[var(--text-muted)]">
              No hidden projects. Hover a project and click the eye icon to hide it without deleting.
            </div>
          )}
        </div>
      </div>

      {/* Footer: appearance, terminal mode, gateway status */}
      <div className="p-2.5 border-t border-[var(--border-subtle)] space-y-1">
        <button type="button" onClick={props.onOpenThemeStudio} className={FOOTER_BUTTON}>
          <span className="inline-flex items-center gap-2 min-w-0">
            <Palette className="w-3.5 h-3.5 shrink-0" />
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
            <Terminal className="w-3.5 h-3.5 shrink-0" />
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
            <Server className="w-3.5 h-3.5 shrink-0" />
            <span>Gateway</span>
          </span>
          <span
            className={`text-[11px] font-mono tabular-nums ${
              health.status === 'ok' ? 'text-emerald-400' : 'text-amber-400'
            }`}
          >
            {health.status === 'ok' ? `v${health.version || '0.5'}` : 'Offline'}
          </span>
        </button>
      </div>
    </div>
  );
};
