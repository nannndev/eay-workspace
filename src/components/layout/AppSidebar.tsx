import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  Bot,
  ChevronDown,
  ChevronRight,
  Database,
  Folder,
  FolderOpen,
  FolderPlus,
  MessageSquare,
  Palette,
  PanelLeftClose,
  Pencil,
  Plus,
  Search,
  Server,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  GatewayHealth,
  GatewayProject,
  GatewaySessionSummary,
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

export const AppSidebar: React.FC<AppSidebarProps> = (props) => {
  const { navSection, health, projects, activeProjectId } = props;
  const [query, setQuery] = useState('');
  const [source, setSource] = useState<'local' | 'gateway'>('local');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  // `local:<id>` for browser chats, `gw:<id>` for gateway sessions.
  const [renaming, setRenaming] = useState<{ key: string; value: string } | null>(null);

  const q = query.trim().toLowerCase();
  const localSessions = useMemo(
    () =>
      props.sessions.filter(
        (s) => !q || s.title.toLowerCase().includes(q) || s.model.toLowerCase().includes(q)
      ),
    [props.sessions, q]
  );
  const gwSessions = useMemo(
    () =>
      props.gatewaySessions.filter(
        (s) =>
          !q ||
          [s.session, s.id, s.owner].some((v) => (v || '').toLowerCase().includes(q))
      ),
    [props.gatewaySessions, q]
  );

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
    ...projects.map((p) => ({ id: p.id as string | null, name: p.name, project: p as GatewayProject | null })),
    { id: null as string | null, name: 'No project', project: null as GatewayProject | null },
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
              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <Database className="w-2.5 h-2.5" />
              {source}
            </button>
            <button
              type="button"
              onClick={() => props.onOpenProjectModal(null)}
              title="Open a folder as a project"
              className="p-1 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <FolderPlus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="relative mb-2">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter chats..."
            className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--border-strong)]"
          />
        </div>

        <div className="flex-1 overflow-y-auto space-y-0.5">
          {groups.map((group) => {
            const open = collapsed[group.id ?? ''] !== true;
            const isActiveGroup = activeProjectId === group.id;
            const localRows = localSessions.filter((x) => (x.projectId ?? null) === group.id);
            const gwRows = gwSessions.filter((x) => (x.project ?? null) === group.id);
            const count = source === 'local' ? localRows.length : gwRows.length;
            if (group.id === null && count === 0) return null;
            return (
              <div key={group.id ?? 'none'}>
                <div
                  className={`group flex items-center gap-1 px-1.5 py-1.5 rounded-[var(--radius-sm)] ${
                    isActiveGroup ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
                  } hover:bg-[var(--bg-hover)]`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      // First click selects (and opens) a project; clicking the active one folds it.
                      setCollapsed((c) => ({ ...c, [group.id ?? '']: isActiveGroup ? open : false }));
                      props.onSelectProject(group.id);
                    }}
                    className="flex-1 min-w-0 flex items-center gap-1.5 text-left text-xs font-medium"
                    title={group.project?.root || group.name}
                  >
                    {open ? <ChevronDown className="w-3 h-3 shrink-0" /> : <ChevronRight className="w-3 h-3 shrink-0" />}
                    {open ? (
                      <FolderOpen className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                    ) : (
                      <Folder className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                    )}
                    <span className="truncate">{group.name}</span>
                    <span className="ml-auto text-[10px] font-mono text-[var(--text-muted)]">{count || ''}</span>
                  </button>
                  {group.project && (
                    <button
                      type="button"
                      onClick={() => props.onOpenProjectModal(group.project)}
                      aria-label={`Edit ${group.name}`}
                      className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] opacity-0 group-hover:opacity-100"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  )}
                  {source === 'local' && (
                    <button
                      type="button"
                      onClick={() => props.onNewSession(group.id)}
                      aria-label={`New chat in ${group.name}`}
                      className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] opacity-0 group-hover:opacity-100"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {open && (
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
                          const isSelected = navSection === 'workspace' && sess.id === props.activeSessionId;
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
                                  className="flex-1 min-w-0 text-left"
                                >
                                  <div className="text-xs truncate">{sess.title}</div>
                                  <div className="text-[10px] font-mono text-[var(--text-muted)] truncate">
                                    {MODE_SHORT[sess.mode as WorkspaceMode]} · {sess.model}
                                  </div>
                                </button>
                              )}
                              {rowActions(key, sess.title, sess.title, () => props.onDeleteSession(sess.id))}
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
                                  className="flex-1 min-w-0 text-left"
                                >
                                  <div className={`text-xs truncate ${gs.title ? '' : 'font-mono'}`}>{label}</div>
                                  <div className="text-[10px] font-mono text-[var(--text-muted)] truncate tabular-nums">
                                    {gs.message_count ?? gs.messages_count ?? 0} msgs{gs.team ? ` · ${gs.team}` : ''}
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
