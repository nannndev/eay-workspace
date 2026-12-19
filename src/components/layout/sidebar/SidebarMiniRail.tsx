import React from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import {
  ArrowLeftRight,
  FolderPlus,
  Layers,
  MessageSquare,
  Palette,
  PanelLeftOpen,
  PanelRightOpen,
  Server,
  SquarePen,
  Terminal,
} from 'lucide-react';
import {
  GatewayEvent,
  GatewayHealth,
  GatewayProject,
  GatewaySessionSummary,
  NavSection,
  WorkspaceSession,
} from '../../../types/gateway';
import { EayLogo, EayLogoState } from '../../ui/EayLogo';
import { SessionStatusInfo } from './sidebarStatus';
import { SidebarProjectGroupItem } from './SidebarProjectGroup';
import { ProjectIcon } from '../../projects/ProjectIcon';
import { AssistantLiveState, Eya } from '../../assistant/Eya';
import type { EyaRoamPhase } from '../../assistant/EyaRoamer';
import type { EyaSessionNotice } from '../../../hooks/workspace/useEyaSessionNotice';
import { useSidebarMiniRailFlyout } from '../../../hooks/layout/useSidebarMiniRailFlyout';
import { projectMonogram } from '../../../lib/layout/sidebarMiniRailUtils';
import { SidebarMiniRailFlyout } from './SidebarMiniRailFlyout';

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
  const {
    flyout,
    setFlyout,
    flyoutQuery,
    setFlyoutQuery,
    flyoutRef,
    visibleGroups,
    cancelClose,
    scheduleClose,
    closeNow,
    openAllFlyout,
    openProjectFlyout,
    getGroupStatus,
    flyoutGroups,
    focusedProjectGroup,
  } = useSidebarMiniRailFlyout({ groups, sessions, gatewaySessions, sessionStatusMap });

  const flyoutPortal =
    typeof document !== 'undefined'
      ? createPortal(
          <SidebarMiniRailFlyout
            flyout={flyout}
            setFlyout={setFlyout}
            flyoutRef={flyoutRef}
            flyoutQuery={flyoutQuery}
            setFlyoutQuery={setFlyoutQuery}
            flyoutGroups={flyoutGroups}
            focusedProjectGroup={focusedProjectGroup}
            cancelClose={cancelClose}
            scheduleClose={scheduleClose}
            closeNow={closeNow}
            side={side}
            navSection={navSection}
            health={health}
            activeProjectId={activeProjectId}
            sessions={sessions}
            activeSessionId={activeSessionId}
            sessionStatusMap={sessionStatusMap}
            onSelectProject={onSelectProject}
            onSelectSession={onSelectSession}
            onNewSession={onNewSession}
            onOpenGatewaySession={onOpenGatewaySession}
            onOpenProjectModal={onOpenProjectModal}
            onExpand={onExpand}
          />,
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
