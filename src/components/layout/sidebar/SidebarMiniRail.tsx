import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeftRight,
  Code2,
  Compass,
  Database,
  FolderPlus,
  Layers,
  MessageSquare,
  Palette,
  PanelLeftOpen,
  PanelRightOpen,
  PenLine,
  Plus,
  Search,
  Server,
  Settings2,
  SquarePen,
  Terminal,
  X,
} from 'lucide-react';
import {
  GatewayEvent,
  GatewayHealth,
  GatewayProject,
  GatewaySessionSummary,
  NavSection,
  WorkspaceMode,
  WorkspaceSession,
} from '../../../types/gateway';
import { EayLogo, EayLogoState } from '../../ui/EayLogo';
import { SessionStatusInfo, StatusIndicator } from './sidebarStatus';
import { SidebarProjectGroupItem } from './SidebarProjectGroup';
import { NAME_PRIVACY_CLASS, emailPrivacyClass } from '../../../lib/ui/privacy';
import { ProjectIcon } from '../../projects/ProjectIcon';
import { AssistantLiveState, Eya } from '../../assistant/Eya';
import type { EyaRoamPhase } from '../../assistant/EyaRoamer';
import type { EyaSessionNotice } from '../../../hooks/workspace/useEyaSessionNotice';

const SESSION_MODE_META: Record<
  WorkspaceMode,
  { icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>; color: string }
> = {
  vibe: { icon: Code2, color: 'var(--icon-code)' },
  research: { icon: Compass, color: 'var(--icon-research)' },
  writing: { icon: PenLine, color: 'var(--icon-writing)' },
  general: { icon: MessageSquare, color: 'var(--icon-chat)' },
};

export interface MiniRailNavItem {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  iconColor: string;
}

interface SidebarMiniRailProps {
  navItems: readonly MiniRailNavItem[];
  navSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onExpand?: () => void;
  side?: 'left' | 'right';
  onSwapSidebars?: () => void;
  isTerminal: boolean;
  themeName: string;
  health: GatewayHealth;
  approvalsCount: number;
  groups: SidebarProjectGroupItem[];
  activeProjectId: string | null;
  sessions: WorkspaceSession[];
  activeSessionId: string;
  gatewaySessions: GatewaySessionSummary[];
  sessionStatusMap: Map<string, SessionStatusInfo>;
  onSelectProject: (id: string | null) => void;
  onSelectSession: (projectId: string | null, sessionId: string) => void;
  onNewSession: (projectId: string | null) => void;
  onOpenGatewaySession: (summary: GatewaySessionSummary) => void;
  onOpenProjectModal: (project: GatewayProject | null) => void;
  onOpenThemeStudio: () => void;
  onToggleTerminalMode: (origin: { x: number; y: number }) => void;
  isAscii?: boolean;
  assistantOpen?: boolean;
  assistantState?: AssistantLiveState | null;
  onToggleAssistant?: () => void;
  eyaRoamPhase?: EyaRoamPhase;
  onToggleEyaRoaming?: () => void;
  eyaSessionNotice?: EyaSessionNotice | null;
  onDismissEyaSessionNotice?: () => void;
  activeRunsCount?: number;
  hasSessionError?: boolean;
  liveEvents?: GatewayEvent[];
  reducedMotion?: boolean;
}

type FlyoutTarget =
  | { kind: 'all'; top: number }
  | { kind: 'project'; projectId: string | null; top: number };

function projectMonogram(name: string): string {
  const words = name.trim().split(/[\s\-_/]+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return name.trim().slice(0, 2).toUpperCase() || 'PR';
}

function clampFlyoutTop(rawTop: number): number {
  if (typeof window === 'undefined') return Math.max(12, rawTop);
  const maxTop = Math.max(12, window.innerHeight - 440);
  return Math.min(Math.max(12, rawTop - 8), maxTop);
}

export const SidebarMiniRail: React.FC<SidebarMiniRailProps> = ({
  navItems,
  navSection,
  onNavigate,
  onExpand,
  side = 'left',
  onSwapSidebars,
  isTerminal,
  themeName,
  health,
  approvalsCount,
  groups,
  activeProjectId,
  sessions,
  activeSessionId,
  gatewaySessions,
  sessionStatusMap,
  onSelectProject,
  onSelectSession,
  onNewSession,
  onOpenGatewaySession,
  onOpenProjectModal,
  onOpenThemeStudio,
  onToggleTerminalMode,
  isAscii = false,
  assistantOpen = false,
  assistantState = null,
  onToggleAssistant,
  eyaRoamPhase = 'docked',
  onToggleEyaRoaming,
  eyaSessionNotice = null,
  onDismissEyaSessionNotice,
  activeRunsCount = 0,
  hasSessionError = false,
  liveEvents = [],
  reducedMotion = false,
}) => {
  const [flyout, setFlyout] = useState<FlyoutTarget | null>(null);
  const [flyoutQuery, setFlyoutQuery] = useState('');
  const closeTimerRef = useRef<number | null>(null);
  const flyoutRef = useRef<HTMLDivElement | null>(null);

  const visibleGroups = useMemo(() => {
    return groups.filter((g) => {
      if (g.isHidden) return false;
      if (g.id === null) {
        const count =
          sessions.filter((s) => (s.projectId ?? null) === null).length +
          gatewaySessions.filter((s) => (s.project ?? null) === null).length;
        return count > 0;
      }
      return true;
    });
  }, [groups, sessions, gatewaySessions]);

  const cancelClose = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const scheduleClose = () => {
    cancelClose();
    closeTimerRef.current = window.setTimeout(() => {
      setFlyout(null);
      setFlyoutQuery('');
    }, 170);
  };

  const closeNow = () => {
    cancelClose();
    setFlyout(null);
    setFlyoutQuery('');
  };

  useEffect(() => {
    return () => cancelClose();
  }, []);

  useEffect(() => {
    if (!flyout) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeNow();
    };
    const onMouseDown = (e: MouseEvent) => {
      if (flyoutRef.current && !flyoutRef.current.contains(e.target as Node)) {
        const target = e.target as HTMLElement | null;
        if (!target?.closest('[data-mini-rail-trigger="true"]')) {
          closeNow();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [flyout]);

  const openAllFlyout = (el: HTMLElement) => {
    cancelClose();
    const rect = el.getBoundingClientRect();
    setFlyout({ kind: 'all', top: clampFlyoutTop(rect.top) });
  };

  const openProjectFlyout = (projectId: string | null, el: HTMLElement) => {
    cancelClose();
    const rect = el.getBoundingClientRect();
    setFlyoutQuery('');
    setFlyout({ kind: 'project', projectId, top: clampFlyoutTop(rect.top) });
  };

  const getGroupStatus = (groupId: string | null): SessionStatusInfo => {
    let rolled: SessionStatusInfo = { kind: 'idle' };
    for (const s of sessions) {
      if ((s.projectId ?? null) !== groupId) continue;
      const st = sessionStatusMap.get(s.id);
      if (st?.kind === 'approval') return st;
      if (st?.kind === 'running') rolled = st;
    }
    return rolled;
  };

  const q = flyoutQuery.trim().toLowerCase();

  const flyoutGroups = useMemo(() => {
    if (!flyout) return [];
    const base =
      flyout.kind === 'project'
        ? visibleGroups.filter((g) => g.id === flyout.projectId)
        : visibleGroups;

    return base
      .map((group) => {
        const projectMatches = !q || group.name.toLowerCase().includes(q);
        const localRows = sessions.filter((s) => {
          if ((s.projectId ?? null) !== group.id) return false;
          if (!q || projectMatches) return true;
          return (
            s.title.toLowerCase().includes(q) || s.model.toLowerCase().includes(q)
          );
        });
        const gwRows = gatewaySessions.filter((s) => {
          if ((s.project ?? null) !== group.id) return false;
          if (!q || projectMatches) return true;
          return [s.title, s.session, s.id, s.owner].some((v) =>
            (v || '').toLowerCase().includes(q)
          );
        });
        return { group, localRows, gwRows, projectMatches };
      })
      .filter(({ localRows, gwRows, projectMatches }) => {
        if (!q) return true;
        const count = localRows.length + gwRows.length;
        return projectMatches || count > 0;
      });
  }, [flyout, visibleGroups, q, sessions, gatewaySessions]);

  const focusedProjectGroup =
    flyout?.kind === 'project'
      ? visibleGroups.find((g) => g.id === flyout.projectId) || null
      : null;

  const flyoutPortal =
    typeof document !== 'undefined'
      ? createPortal(
          <AnimatePresence>
            {flyout && (
              <div
                ref={flyoutRef}
                onMouseEnter={cancelClose}
                onMouseLeave={scheduleClose}
                style={
                  side === 'right'
                    ? { top: flyout.top, right: 54 }
                    : { top: flyout.top, left: 54 }
                }
                className={`fixed z-50 ${side === 'right' ? 'pr-2' : 'pl-2'}`}
              >
                <motion.div
                  initial={{ opacity: 0, x: side === 'right' ? 6 : -6, scale: 0.98 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: side === 'right' ? 6 : -6, scale: 0.98 }}
                  transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                  role="dialog"
                  aria-label={
                    focusedProjectGroup
                      ? `${focusedProjectGroup.name} sessions`
                      : 'Projects and sessions'
                  }
                  className="w-72 max-h-[min(430px,calc(100vh-24px))] flex flex-col rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden"
                >
                  {/* Flyout Header */}
                  <div className="px-3 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0">
                    <div className="min-w-0 flex items-center gap-2">
                      {focusedProjectGroup ? (
                        <>
                          <ProjectIcon
                            project={focusedProjectGroup.project}
                            className="w-3.5 h-3.5 shrink-0"
                          />
                          <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            {focusedProjectGroup.name}
                          </span>
                        </>
                      ) : (
                        <>
                          <Layers className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                          <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            Projects &amp; Chats
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {focusedProjectGroup ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              onNewSession(focusedProjectGroup.id);
                              closeNow();
                            }}
                            title={`New chat in ${focusedProjectGroup.name}`}
                            aria-label={`New chat in ${focusedProjectGroup.name}`}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Chat</span>
                          </button>
                          {focusedProjectGroup.project && (
                            <button
                              type="button"
                              onClick={() => {
                                onOpenProjectModal(focusedProjectGroup.project);
                                closeNow();
                              }}
                              title="Project settings"
                              aria-label={`Edit ${focusedProjectGroup.name}`}
                              className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                            >
                              <Settings2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setFlyout({ kind: 'all', top: flyout.top })
                            }
                            className="px-1.5 py-1 text-[10.5px] font-mono text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors cursor-pointer"
                          >
                            All
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              onOpenProjectModal(null);
                              closeNow();
                            }}
                            title="Open a folder as a project"
                            aria-label="New project"
                            className="p-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <FolderPlus className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Quick filter input in All view (or when project has many chats) */}
                  {(flyout.kind === 'all' || sessions.length > 5) && (
                    <div className="px-2.5 py-2 border-b border-[var(--border-subtle)]/70 shrink-0">
                      <div className="relative">
                        <Search className="w-3 h-3 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={flyoutQuery}
                          onChange={(e) => setFlyoutQuery(e.target.value)}
                          placeholder={
                            focusedProjectGroup
                              ? `Filter chats in ${focusedProjectGroup.name}...`
                              : 'Jump to project or chat...'
                          }
                          className="w-full pl-7 pr-6 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
                        />
                        {flyoutQuery && (
                          <button
                            type="button"
                            onClick={() => setFlyoutQuery('')}
                            aria-label="Clear search"
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Sessions list */}
                  <div className="flex-1 overflow-y-auto p-1.5 space-y-2">
                    {flyoutGroups.length === 0 ? (
                      <div className="px-3 py-6 text-center text-xs text-[var(--text-muted)]">
                        No matching sessions.
                      </div>
                    ) : (
                      flyoutGroups.map(({ group, localRows, gwRows }) => {
                        return (
                          <div key={group.id ?? 'none'} className="space-y-0.5">
                            {flyout.kind === 'all' && (
                              <div className="flex items-center justify-between gap-2 px-2 pt-1 pb-0.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onSelectProject(group.id);
                                    closeNow();
                                  }}
                                  className={`inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider truncate cursor-pointer transition-colors ${
                                    activeProjectId === group.id
                                      ? 'text-[var(--accent)]'
                                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                                  }`}
                                >
                                  <ProjectIcon
                                    project={group.project}
                                    className="w-3 h-3 shrink-0"
                                  />
                                  <span className={`truncate ${NAME_PRIVACY_CLASS}`}>{group.name}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onNewSession(group.id);
                                    closeNow();
                                  }}
                                  title={`New chat in ${group.name}`}
                                  className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                            )}

                            {localRows.length + gwRows.length === 0 ? (
                              <div className="px-2 py-2 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                                <span>No chats yet</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onNewSession(group.id);
                                    closeNow();
                                  }}
                                  className="text-[var(--accent)] hover:underline cursor-pointer"
                                >
                                  Start chat
                                </button>
                              </div>
                            ) : (
                              <>
                              {localRows.map((s) => {
                                const isCurrent =
                                  navSection === 'workspace' && s.id === activeSessionId;
                                const modeMeta =
                                  SESSION_MODE_META[s.mode] || SESSION_MODE_META.general;
                                const ModeIcon = modeMeta.icon;
                                const statusInfo = sessionStatusMap.get(s.id);
                                return (
                                  <button
                                    key={s.id}
                                    type="button"
                                    onClick={() => {
                                      onSelectSession(group.id, s.id);
                                      closeNow();
                                    }}
                                    className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-[var(--radius-sm)] text-left transition-colors cursor-pointer ${
                                      isCurrent
                                        ? 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)]'
                                        : 'border border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                                    }`}
                                  >
                                    <ModeIcon
                                      className="w-3.5 h-3.5 shrink-0"
                                      style={{ color: modeMeta.color }}
                                    />
                                    <div className="min-w-0 flex-1">
                                      <div className={`text-xs font-medium truncate leading-tight ${NAME_PRIVACY_CLASS}`}>
                                        {s.title}
                                      </div>
                                      <div className="text-[10px] font-mono text-[var(--text-muted)] break-all mt-0.5" title={s.model}>
                                        {s.model}
                                      </div>
                                    </div>
                                    <StatusIndicator
                                      status={statusInfo || { kind: 'idle' }}
                                      compact
                                      showIdle
                                    />
                                  </button>
                                );
                              })}
                              {gwRows.map((g) => (
                                <button
                                  key={g.id}
                                  type="button"
                                  onClick={() => {
                                    onOpenGatewaySession(g);
                                    closeNow();
                                  }}
                                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-[var(--radius-sm)] text-left text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                                >
                                  <Database
                                    className="w-3.5 h-3.5 shrink-0"
                                    style={{ color: 'var(--icon-db)' }}
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className={`text-xs font-medium truncate leading-tight ${NAME_PRIVACY_CLASS}`}>
                                      {g.title || g.session || g.id}
                                    </div>
                                    {g.owner && (
                                      <div className={`text-[10px] font-mono text-[var(--text-muted)] truncate mt-0.5 ${emailPrivacyClass(g.owner)}`}>
                                        {g.owner}
                                      </div>
                                    )}
                                  </div>
                                  <StatusIndicator
                                    status={{
                                      kind: 'idle',
                                      label:
                                        health.status === 'ok'
                                          ? 'External gateway session · Ready'
                                          : 'Gateway offline',
                                    }}
                                    compact
                                    showIdle
                                  />
                                </button>
                              ))}
                              </>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Subtle Footer */}
                  <div className="px-3 py-1.5 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 flex items-center justify-between text-[10.5px] text-[var(--text-muted)] shrink-0">
                    <span>Click session to switch</span>
                    <button
                      type="button"
                      onClick={() => {
                        closeNow();
                        onExpand?.();
                      }}
                      className="font-mono hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                    >
                      Expand sidebar
                    </button>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )
      : null;

  return (
    <div className="w-full h-full min-w-0 flex flex-col items-center select-none">
      {/* Brand / Expand header (aligned with TopBar h-13) */}
      <div className="h-13 w-full flex items-center justify-center border-b border-[var(--border-subtle)] shrink-0">
        <button
          type="button"
          onClick={() => onExpand?.()}
          aria-label="Expand sidebar"
          title="Expand sidebar (Ctrl+B)"
          className="group relative w-9 h-9 rounded-[var(--radius-sm)] flex items-center justify-center hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
        >
          <span className="transition-opacity duration-150 group-hover:opacity-0">
            <EayLogo
              size={22}
              terminal={isTerminal}
              state={(() => {
                let hasApproval = approvalsCount > 0;
                let hasRunning = false;
                for (const info of sessionStatusMap.values()) {
                  if (info.kind === 'approval') hasApproval = true;
                  else if (info.kind === 'running') hasRunning = true;
                }
                if (hasApproval) return 'waiting' as EayLogoState;
                if (hasRunning) return 'thinking' as EayLogoState;
                return 'idle' as EayLogoState;
              })()}
              interactive={false}
            />
          </span>
          {side === 'right' ? (
            <PanelRightOpen className="w-4 h-4 text-[var(--text-primary)] absolute opacity-0 transition-opacity duration-150 group-hover:opacity-100" />
          ) : (
            <PanelLeftOpen className="w-4 h-4 text-[var(--text-primary)] absolute opacity-0 transition-opacity duration-150 group-hover:opacity-100" />
          )}
        </button>
      </div>

      {/* Primary navigation icon stack */}
      <nav
        aria-label="Primary navigation"
        className="w-full py-2 flex flex-col items-center gap-1 border-b border-[var(--border-subtle)] shrink-0"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = navSection === item.id;
          const hasApprovals = item.id === 'activity' && approvalsCount > 0;
          const title = hasApprovals
            ? `${item.label} (${approvalsCount} pending)`
            : item.label;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-label={item.label}
              aria-current={isActive ? 'page' : undefined}
              title={title}
              className={`relative w-9 h-9 flex items-center justify-center rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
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
                className="relative z-10 w-4 h-4 shrink-0"
                style={{ color: item.iconColor }}
              />
              {hasApprovals && (
                <span className="absolute -top-0.5 -right-0.5 z-20 min-w-[15px] h-[15px] px-1 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-[9px] font-mono font-semibold flex items-center justify-center tabular-nums">
                  {approvalsCount > 9 ? '9+' : approvalsCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Projects & Sessions Hover-Flyout Stack */}
      <div
        className="flex-1 min-h-0 w-full py-2 flex flex-col items-center gap-1.5 overflow-y-auto"
        onMouseLeave={scheduleClose}
      >
        {/* All Projects & Chats switcher trigger */}
        <button
          type="button"
          data-mini-rail-trigger="true"
          onMouseEnter={(e) => openAllFlyout(e.currentTarget)}
          onClick={(e) => openAllFlyout(e.currentTarget)}
          aria-label="Projects and sessions"
          aria-expanded={flyout?.kind === 'all'}
          title="Hover to switch projects & sessions"
          className={`w-9 h-9 flex items-center justify-center rounded-[var(--radius-sm)] transition-colors cursor-pointer shrink-0 ${
            flyout?.kind === 'all'
              ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/40'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          <Layers className="w-4 h-4" />
        </button>

        {/* Individual project tiles — hover any project to switch sessions directly */}
        {visibleGroups.map((group) => {
          const isSelectedProject = activeProjectId === group.id;
          const isHoveredProject =
            flyout?.kind === 'project' && flyout.projectId === group.id;
          const status = getGroupStatus(group.id);
          const count =
            sessions.filter((s) => (s.projectId ?? null) === group.id).length +
            gatewaySessions.filter((s) => (s.project ?? null) === group.id).length;

          return (
            <button
              key={group.id ?? 'none'}
              type="button"
              data-mini-rail-trigger="true"
              onMouseEnter={(e) => openProjectFlyout(group.id, e.currentTarget)}
              onClick={(e) => openProjectFlyout(group.id, e.currentTarget)}
              aria-label={`Project ${group.name} (${count} chats)`}
              aria-expanded={isHoveredProject}
              title={`${group.name} (${count}) — hover to switch session`}
              className={`relative w-9 h-9 flex items-center justify-center rounded-[var(--radius-sm)] border text-[11px] font-mono font-semibold transition-colors cursor-pointer shrink-0 ${
                isHoveredProject
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                  : isSelectedProject
                  ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
              }`}
            >
              {group.id === null ? (
                <MessageSquare className="w-3.5 h-3.5" />
              ) : (
                <ProjectIcon
                  project={group.project}
                  fallback="monogram"
                  monogram={projectMonogram(group.name)}
                  className="w-4 h-4 shrink-0"
                />
              )}
              {status.kind !== 'idle' && (
                <span
                  className={`absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full border border-[var(--bg-surface)] ${
                    status.kind === 'approval' ? 'bg-amber-400' : 'bg-emerald-400'
                  }`}
                />
              )}
            </button>
          );
        })}

        {/* Quick New Chat & New Project */}
        <div className="w-5 h-px bg-[var(--border-subtle)] my-0.5 shrink-0" />
        <button
          type="button"
          onClick={() => onNewSession(activeProjectId)}
          aria-label="New chat"
          title="New chat"
          className="w-9 h-9 flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer shrink-0"
        >
          <SquarePen className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onOpenProjectModal(null)}
          aria-label="Open folder as project"
          title="Open a folder as a project"
          className="w-9 h-9 flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer shrink-0"
        >
          <FolderPlus className="w-4 h-4" style={{ color: 'var(--icon-add)' }} />
        </button>
      </div>

      {/* Footer quick utility icons + mini Eya dock */}
      <div className="mt-auto w-full py-2 border-t border-[var(--border-subtle)] flex flex-col items-center gap-1 shrink-0">
        {onToggleAssistant && (
          <Eya
            variant="rail"
            assistantOpen={assistantOpen}
            assistantState={assistantState}
            health={health}
            approvalsCount={approvalsCount}
            activeRunsCount={activeRunsCount}
            hasSessionError={hasSessionError}
            liveEvents={liveEvents}
            isAscii={isAscii}
            reducedMotion={reducedMotion}
            onToggleAssistant={onToggleAssistant}
            roamPhase={eyaRoamPhase}
            onToggleRoaming={onToggleEyaRoaming}
            sessionNotice={eyaSessionNotice}
            onOpenSession={onSelectSession}
            onDismissSessionNotice={onDismissEyaSessionNotice}
          />
        )}
        {onSwapSidebars && (
          <button
            type="button"
            onClick={onSwapSidebars}
            aria-label={
              side === 'right' ? 'Move main sidebar to left' : 'Move main sidebar to right'
            }
            title={
              side === 'right'
                ? 'Swap sidebars (main left · files right)'
                : 'Swap sidebars (files left · main right)'
            }
            className="w-9 h-9 flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>
        )}
        <button
          type="button"
          onClick={onOpenThemeStudio}
          aria-label="Appearance"
          title={`Appearance · ${themeName}`}
          className="w-9 h-9 flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
        >
          <Palette className="w-4 h-4" style={{ color: 'var(--icon-palette)' }} />
        </button>

        <button
          type="button"
          onClick={(e) => onToggleTerminalMode({ x: e.clientX, y: e.clientY })}
          aria-label="Toggle Terminal Mode"
          title={`Terminal Mode: ${isTerminal ? 'On' : 'Off'} (Ctrl+Shift+T)`}
          className={`w-9 h-9 flex items-center justify-center rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
            isTerminal
              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
          }`}
        >
          <Terminal
            className="w-4 h-4"
            style={{ color: isTerminal ? 'var(--accent)' : 'var(--icon-terminal)' }}
          />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('gateway')}
          aria-label="Gateway status"
          title={
            health.status === 'ok'
              ? `Gateway online · v${health.version || '0.5'}`
              : 'Gateway offline'
          }
          className="relative w-9 h-9 flex items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
        >
          <Server className="w-4 h-4" style={{ color: 'var(--icon-gateway)' }} />
          <span
            className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full border border-[var(--bg-surface)] ${
              health.status === 'ok' ? 'bg-emerald-500' : 'bg-amber-500'
            }`}
          />
        </button>
      </div>

      {flyoutPortal}
    </div>
  );
};
