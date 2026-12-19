import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  GripVertical,
  KanbanSquare,
  LayoutDashboard,
  Plus,
  Settings,
} from 'lucide-react';
import {
  GatewayHealth,
  GatewayProject,
  GatewaySessionSummary,
  NavSection,
  WorkspaceSession,
} from '../../../types/gateway';
import { useContextMenu } from '../../ui/ContextMenuProvider';
import { SessionStatusInfo, StatusIndicator } from './sidebarStatus';
import { NAME_PRIVACY_CLASS } from '../../../lib/ui/privacy';
import { ProjectIcon } from '../../projects/ProjectIcon';
import { SidebarProjectGroupSessionList } from './SidebarProjectGroupSessionList';

export interface SidebarProjectGroupItem {
  id: string | null;
  name: string;
  project: GatewayProject | null;
  isHidden: boolean;
}

interface SidebarProjectGroupProps {
  group: SidebarProjectGroupItem;
  localRows: WorkspaceSession[];
  gwRows: GatewaySessionSummary[];
  allSessions: WorkspaceSession[];
  groupStatus: SessionStatusInfo;
  sessionStatusMap: Map<string, SessionStatusInfo>;
  filterMode: 'all' | 'active' | 'hidden';
  navSection: NavSection;
  activeSessionId: string;
  health: GatewayHealth;
  open: boolean;
  isActiveGroup: boolean;
  draggingProjectId: string | null;
  dragOverProjectId: string | null;
  renaming: { key: string; value: string } | null;
  onSetRenaming: React.Dispatch<React.SetStateAction<{ key: string; value: string } | null>>;
  onCommitRename: () => void;
  onToggleCollapse: () => void;
  onSelectProject: (id: string | null) => void;
  onOpenProjectDetail?: (projectId: string) => void;
  isDetailActive?: boolean;
  onOpenProjectTasks?: (projectId: string) => void;
  isTasksActive?: boolean;
  onToggleHideProject: (projectId: string) => void;
  onOpenProjectModal: (project: GatewayProject | null) => void;
  onNewSession: (projectId: string | null) => void;
  onSelectSession: (projectId: string | null, sessionId: string) => void;
  onForkSession?: (sessionId: string) => void;
  onDeleteSession: (id: string) => void;
  onOpenGatewaySession: (summary: GatewaySessionSummary) => void;
  onDeleteGatewaySession: (id: string) => void;
  onDragStartProject: (projectId: string) => void;
  onDragOverProject: (projectId: string) => void;
  onDragLeaveProject: (projectId: string) => void;
  onDropProject: (targetId: string) => void;
  onDragEndProject: () => void;
}

export const SidebarProjectGroup: React.FC<SidebarProjectGroupProps> = ({
  group,
  localRows,
  gwRows,
  allSessions,
  groupStatus,
  sessionStatusMap,
  filterMode,
  navSection,
  activeSessionId,
  health,
  open,
  isActiveGroup,
  draggingProjectId,
  dragOverProjectId,
  renaming,
  onSetRenaming,
  onCommitRename,
  onToggleCollapse,
  onSelectProject,
  onOpenProjectDetail,
  isDetailActive = false,
  onOpenProjectTasks,
  isTasksActive = false,
  onToggleHideProject,
  onOpenProjectModal,
  onNewSession,
  onSelectSession,
  onForkSession,
  onDeleteSession,
  onOpenGatewaySession,
  onDeleteGatewaySession,
  onDragStartProject,
  onDragOverProject,
  onDragLeaveProject,
  onDropProject,
  onDragEndProject,
}) => {
  const { openContextMenu } = useContextMenu();
  const count = localRows.length + gwRows.length;
  const isDraggable = Boolean(group.project && filterMode !== 'hidden');
  const isDropTarget = Boolean(
    group.project &&
      dragOverProjectId === group.project.id &&
      draggingProjectId !== group.project.id
  );

  return (
    <motion.div
      layout="position"
      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
      onDragOver={(e) => {
        if (group.project && draggingProjectId) {
          e.preventDefault();
          onDragOverProject(group.project.id);
        }
      }}
      onDragLeave={() => {
        if (group.project && dragOverProjectId === group.project.id) {
          onDragLeaveProject(group.project.id);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        if (group.project) onDropProject(group.project.id);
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
        draggable={isDraggable}
        onDragStart={() => {
          if (group.project) onDragStartProject(group.project.id);
        }}
        onDragEnd={onDragEndProject}
        onContextMenu={(ev) => {
          openContextMenu(ev, {
            title: group.name,
            subtitle: group.project?.root || `${count} session${count === 1 ? '' : 's'}`,
            headerIcon: <ProjectIcon project={group.project} isOpen={open} className="w-3.5 h-3.5" />,
            items: [
              {
                id: 'proj-new-chat',
                label: 'New Chat in Project',
                icon: <Plus className="w-3.5 h-3.5 text-[var(--accent)]" />,
                onSelect: () => onNewSession(group.id),
              },
              ...(group.project && onOpenProjectDetail
                ? [
                    {
                      id: 'proj-details',
                      label: 'Open Project Details',
                      icon: <LayoutDashboard className="w-3.5 h-3.5 text-[var(--accent)]" />,
                      onSelect: () => onOpenProjectDetail(group.project!.id),
                    },
                  ]
                : []),
              ...(group.project && onOpenProjectTasks
                ? [
                    {
                      id: 'proj-tasks',
                      label: 'Open Tasks Board',
                      icon: <KanbanSquare className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />,
                      onSelect: () => onOpenProjectTasks(group.project!.id),
                    },
                  ]
                : []),
              ...(group.project
                ? [
                    {
                      id: 'proj-settings',
                      label: 'Quick Edit Project',
                      icon: <Settings className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
                      onSelect: () => onOpenProjectModal(group.project),
                    },
                  ]
                : []),
              ...(group.project?.root
                ? [
                    {
                      id: 'proj-copy-root',
                      label: 'Copy Root Folder Path',
                      icon: <Copy className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
                      onSelect: () => {
                        void navigator.clipboard?.writeText(group.project!.root!).catch(() => {});
                      },
                    },
                  ]
                : []),
              ...(group.project
                ? [
                    { type: 'separator' as const, id: 'sep-proj-vis' },
                    {
                      id: 'proj-toggle-hide',
                      label: group.isHidden ? 'Unhide Project' : 'Hide Project from Sidebar',
                      icon: group.isHidden ? (
                        <Eye className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                      ),
                      onSelect: () => onToggleHideProject(group.project!.id),
                    },
                  ]
                : []),
            ],
          });
        }}
        data-sticky-project-header="true"
        className={`group sticky top-0 z-30 flex items-center gap-1 px-1.5 py-1.5 rounded-[var(--radius-sm)] transition-colors backdrop-blur-md ${
          open && !group.isHidden ? 'border-b border-[var(--border-subtle)]/70' : ''
        } ${
          isActiveGroup
            ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
            : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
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
            onToggleCollapse();
            onSelectProject(group.id);
          }}
          className="flex-1 min-w-0 flex items-center gap-1.5 text-left text-xs font-medium cursor-pointer"
          title={group.project?.root || group.name}
        >
          <ChevronRight
            className={`w-3.5 h-3.5 shrink-0 text-[var(--text-muted)] transition-transform duration-200 ease-out ${
              open ? 'rotate-90 text-[var(--text-secondary)]' : ''
            }`}
          />
          <ProjectIcon
            project={group.project}
            isOpen={open}
            className="w-3.5 h-3.5 shrink-0 transition-transform duration-150"
          />
          <span className={`truncate ${NAME_PRIVACY_CLASS}`}>{group.name}</span>
          {group.project?.root && (
            <span
              className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] shrink-0 opacity-75"
              title={`Dual-Store active: auto-syncs .eay/ footprint in ${group.project.root}`}
            />
          )}
          {groupStatus.kind !== 'idle' && <StatusIndicator status={groupStatus} compact />}
        </button>

        {/* Right slot: count fades cleanly on hover when project actions reveal */}
        <div className="relative flex items-center shrink-0">
          {count > 0 && (
            <span
              className={`text-[10px] font-mono tabular-nums text-[var(--text-muted)] px-1 transition-opacity duration-150 ${
                'group-hover:opacity-0'
              }`}
            >
              {count}
            </span>
          )}
          <div
            className={`flex items-center gap-0.5 transition-opacity duration-150 ${
              group.isHidden
                ? 'opacity-100'
                : 'absolute right-0 pl-2 pr-0.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)]/95 backdrop-blur-[2px] opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto'
            }`}
          >
            {group.project && (
              <button
                type="button"
                onClick={() => onToggleHideProject(group.project!.id)}
                aria-label={group.isHidden ? `Show ${group.name}` : `Hide ${group.name}`}
                title={group.isHidden ? 'Unhide project' : 'Hide project from list'}
                className="p-1 rounded-[var(--radius-sm)] hover:bg-[var(--bg-canvas)]/80 transition-colors cursor-pointer"
                style={{ color: group.isHidden ? 'var(--icon-eye)' : 'var(--text-muted)' }}
              >
                {group.isHidden ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              </button>
            )}
            {group.project && !group.isHidden && onOpenProjectDetail && (
              <button
                type="button"
                onClick={() => onOpenProjectDetail(group.project!.id)}
                aria-label={`Open project details for ${group.name}`}
                title={`Open ${group.name} Overview & Details`}
                className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--accent)] hover:bg-[var(--bg-canvas)]/80 transition-colors cursor-pointer"
              >
                <LayoutDashboard className="w-3 h-3" />
              </button>
            )}
            {group.project && !group.isHidden && (
              <button
                type="button"
                onClick={() => onOpenProjectModal(group.project)}
                aria-label={`Project settings for ${group.name}`}
                title="Quick edit project"
                className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--icon-edit)] hover:bg-[var(--bg-canvas)]/80 transition-colors cursor-pointer"
              >
                <Settings className="w-3 h-3" />
              </button>
            )}
            {!group.isHidden && (
              <button
                type="button"
                onClick={() => onNewSession(group.id)}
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
              {group.project && (onOpenProjectDetail || onOpenProjectTasks) && (
                <div
                  className={`grid gap-1 mb-1 ${
                    onOpenProjectDetail && onOpenProjectTasks ? 'grid-cols-2' : 'grid-cols-1'
                  }`}
                >
                  {onOpenProjectDetail && (
                    <button
                      type="button"
                      onClick={() => onOpenProjectDetail(group.project!.id)}
                      title={`Open ${group.name} overview, Coretext, files & usage`}
                      className={`flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-[var(--radius-sm)] text-[11.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        isDetailActive
                          ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] border border-[var(--accent)]/45'
                          : 'bg-[var(--bg-canvas)]/60 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]/80 hover:text-[var(--text-primary)] border border-[var(--border-subtle)]/70'
                      }`}
                    >
                      <LayoutDashboard className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" />
                      <span className="truncate">Overview</span>
                    </button>
                  )}
                  {onOpenProjectTasks && (
                    <button
                      type="button"
                      onClick={() => onOpenProjectTasks(group.project!.id)}
                      title={`Open ${group.name} tasks board`}
                      className={`flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-[var(--radius-sm)] text-[11.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        isTasksActive
                          ? 'bg-[var(--accent-secondary-soft)] text-[var(--text-primary)] border border-[var(--accent-secondary)]/45'
                          : 'bg-[var(--bg-canvas)]/60 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]/80 hover:text-[var(--text-primary)] border border-[var(--border-subtle)]/70'
                      }`}
                    >
                      <KanbanSquare className="w-3.5 h-3.5 shrink-0 text-[var(--accent-secondary)]" />
                      <span className="truncate">Tasks</span>
                    </button>
                  )}
                </div>
              )}
              {count === 0 && (
                <div className="px-2 py-1 text-[11px] text-[var(--text-muted)]">
                  {health.status === 'ok' ? 'No chats yet' : 'Gateway offline'}
                </div>
              )}
              <SidebarProjectGroupSessionList
                group={group}
                localRows={localRows}
                gwRows={gwRows}
                allSessions={allSessions}
                sessionStatusMap={sessionStatusMap}
                navSection={navSection}
                activeSessionId={activeSessionId}
                health={health}
                renaming={renaming}
                onSetRenaming={onSetRenaming}
                onCommitRename={onCommitRename}
                onSelectSession={onSelectSession}
                onForkSession={onForkSession}
                onDeleteSession={onDeleteSession}
                onOpenGatewaySession={onOpenGatewaySession}
                onDeleteGatewaySession={onDeleteGatewaySession}
                openContextMenu={openContextMenu}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
