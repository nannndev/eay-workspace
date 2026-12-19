import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Code2,
  Compass,
  Database,
  FolderPlus,
  Layers,
  MessageSquare,
  PenLine,
  Plus,
  Search,
  Settings2,
  X,
} from 'lucide-react';
import {
  GatewayHealth,
  GatewayProject,
  GatewaySessionSummary,
  NavSection,
  WorkspaceMode,
  WorkspaceSession,
} from '../../../types/gateway';
import { SessionStatusInfo, StatusIndicator } from './sidebarStatus';
import { SidebarProjectGroupItem } from './SidebarProjectGroup';
import { NAME_PRIVACY_CLASS, emailPrivacyClass } from '../../../lib/ui/privacy';
import { ProjectIcon } from '../../projects/ProjectIcon';
import type {
  FlyoutTarget,
  useSidebarMiniRailFlyout,
} from '../../../hooks/layout/useSidebarMiniRailFlyout';

const SESSION_MODE_META: Record<
  WorkspaceMode,
  { icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>; color: string }
> = {
  vibe: { icon: Code2, color: 'var(--icon-code)' },
  research: { icon: Compass, color: 'var(--icon-research)' },
  writing: { icon: PenLine, color: 'var(--icon-writing)' },
  general: { icon: MessageSquare, color: 'var(--icon-chat)' },
};

interface SidebarMiniRailFlyoutProps {
  flyout: FlyoutTarget | null;
  setFlyout: React.Dispatch<React.SetStateAction<FlyoutTarget | null>>;
  flyoutRef: React.RefObject<HTMLDivElement | null>;
  flyoutQuery: string;
  setFlyoutQuery: React.Dispatch<React.SetStateAction<string>>;
  flyoutGroups: ReturnType<typeof useSidebarMiniRailFlyout>['flyoutGroups'];
  focusedProjectGroup: SidebarProjectGroupItem | null;
  cancelClose: () => void;
  scheduleClose: () => void;
  closeNow: () => void;
  side: 'left' | 'right';
  navSection: NavSection;
  health: GatewayHealth;
  activeProjectId: string | null;
  sessions: WorkspaceSession[];
  activeSessionId: string;
  sessionStatusMap: Map<string, SessionStatusInfo>;
  onSelectProject: (id: string | null) => void;
  onSelectSession: (projectId: string | null, sessionId: string) => void;
  onNewSession: (projectId: string | null) => void;
  onOpenGatewaySession: (summary: GatewaySessionSummary) => void;
  onOpenProjectModal: (project: GatewayProject | null) => void;
  onExpand?: () => void;
}

/** Hover flyout of the collapsed sidebar rail: projects and their chats, portaled to body by the rail. */
export const SidebarMiniRailFlyout: React.FC<SidebarMiniRailFlyoutProps> = ({
  flyout,
  setFlyout,
  flyoutRef,
  flyoutQuery,
  setFlyoutQuery,
  flyoutGroups,
  focusedProjectGroup,
  cancelClose,
  scheduleClose,
  closeNow,
  side,
  navSection,
  health,
  activeProjectId,
  sessions,
  activeSessionId,
  sessionStatusMap,
  onSelectProject,
  onSelectSession,
  onNewSession,
  onOpenGatewaySession,
  onOpenProjectModal,
  onExpand,
}) => (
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
  </AnimatePresence>
);
