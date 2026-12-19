import React from 'react';
import { motion } from 'motion/react';
import { ChevronsDownUp, ChevronsUpDown, FolderPlus, Search, X } from 'lucide-react';
import {
  GatewayHealth,
  GatewayProject,
  GatewaySessionSummary,
  NavSection,
  WorkspaceSession,
} from '../../../types/gateway';
import { SessionStatusInfo } from './sidebarStatus';
import { SidebarProjectGroup, SidebarProjectGroupItem } from './SidebarProjectGroup';

type AppSidebarFilterMode = 'all' | 'active' | 'hidden';
type AppSidebarRenaming = { key: string; value: string } | null;

interface AppSidebarProjectsProps {
  // Parent props passed through unchanged
  isAscii?: boolean;
  sessions: WorkspaceSession[];
  activeSessionId: string;
  activeProjectDetailId?: string | null;
  activeProjectTasksId?: string | null;
  onSelectProject: (id: string | null) => void;
  onOpenProjectDetail?: (projectId: string) => void;
  onOpenProjectTasks?: (projectId: string) => void;
  onSelectSession: (projectId: string | null, sessionId: string) => void;
  onNewSession: (projectId: string | null) => void;
  onForkSession?: (sessionId: string) => void;
  onDeleteSession: (id: string) => void;
  onOpenGatewaySession: (summary: GatewaySessionSummary) => void;
  onDeleteGatewaySession: (id: string) => void;
  onOpenProjectModal: (project: GatewayProject | null) => void;
  // Sidebar state and derived values
  navSection: NavSection;
  health: GatewayHealth;
  activeProjectId: string | null;
  query: string;
  setQuery: React.Dispatch<React.SetStateAction<string>>;
  q: string;
  filterMode: AppSidebarFilterMode;
  setFilterMode: React.Dispatch<React.SetStateAction<AppSidebarFilterMode>>;
  collapsed: Record<string, boolean>;
  setCollapsed: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  renaming: AppSidebarRenaming;
  setRenaming: React.Dispatch<React.SetStateAction<AppSidebarRenaming>>;
  commitRename: () => void;
  groups: SidebarProjectGroupItem[];
  externalSessions: GatewaySessionSummary[];
  sessionStatusMap: Map<string, SessionStatusInfo>;
  activeSessionsCount: number;
  hiddenProjectsCount: number;
  visibleGroupKeys: string[];
  allProjectsCollapsed: boolean;
  toggleCollapseAllProjects: () => void;
  toggleHideProject: (projectId: string) => void;
  handleDropProject: (targetId: string) => void;
  draggingProjectId: string | null;
  setDraggingProjectId: React.Dispatch<React.SetStateAction<string | null>>;
  dragOverProjectId: string | null;
  setDragOverProjectId: React.Dispatch<React.SetStateAction<string | null>>;
}

/** Projects → sessions section: header, filter input, segmented filter and project groups. */
export const AppSidebarProjects: React.FC<AppSidebarProjectsProps> = (props) => {
  const {
    navSection,
    health,
    activeProjectId,
    query,
    setQuery,
    q,
    filterMode,
    setFilterMode,
    collapsed,
    setCollapsed,
    renaming,
    setRenaming,
    commitRename,
    groups,
    externalSessions,
    sessionStatusMap,
    activeSessionsCount,
    hiddenProjectsCount,
    visibleGroupKeys,
    allProjectsCollapsed,
    toggleCollapseAllProjects,
    toggleHideProject,
    handleDropProject,
    draggingProjectId,
    setDraggingProjectId,
    dragOverProjectId,
    setDragOverProjectId,
  } = props;
  return (
    <div className="flex-1 flex flex-col min-h-0 px-2.5 pt-3 pb-2">
      {/* Section header: title + collapse all + add folder button */}
      <div className="flex items-center justify-between gap-2 px-1 mb-2.5">
        <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
          {props.isAscii ? '+-- PROJECTS --+' : 'Projects'}
        </span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={toggleCollapseAllProjects}
            disabled={visibleGroupKeys.length === 0}
            title={allProjectsCollapsed ? 'Expand all projects' : 'Collapse all projects'}
            aria-label={allProjectsCollapsed ? 'Expand all projects' : 'Collapse all projects'}
            aria-pressed={allProjectsCollapsed}
            className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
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
            className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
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
  );
};
