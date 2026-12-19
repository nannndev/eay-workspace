import React from 'react';
import {
  FilterX,
  KanbanSquare,
  ListChecks,
  Loader2,
  MoreHorizontal,
  Network,
  Plus,
  Search,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { CustomSelect, SelectOption } from '../ui/CustomSelect';
import { GatewayProject } from '../../types/gateway';
import {
  ProjectTaskRecord,
  TaskBoardMetrics,
  TaskFilterState,
  TaskPriority,
  TaskQuickFilter,
  TaskSortBy,
  TaskViewMode,
} from '../../types/tasks';

interface ProjectTasksViewHeaderProps {
  embedded: boolean;
  projects: GatewayProject[];
  project: GatewayProject;
  setPickedProjectId: React.Dispatch<React.SetStateAction<string | null>>;
  setSelectedTaskId: React.Dispatch<React.SetStateAction<string | null>>;
  onSelectProject?: (projectId: string) => void;
  projectOptions: SelectOption[];
  viewMode: TaskViewMode;
  updateViewMode: (next: TaskViewMode) => void;
  toolsAnchorRef: React.RefObject<HTMLButtonElement | null>;
  setToolsMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  autoRunEnabled: boolean;
  toolsMenuOpen: boolean;
  isSyncingGitHub: boolean;
  isExportingFootprint: boolean;
  setAiGenOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setNewTaskOpen: React.Dispatch<React.SetStateAction<boolean>>;
  tasks: ProjectTaskRecord[];
  metrics: TaskBoardMetrics;
  activeQuickFilter: TaskQuickFilter;
  setQuickFilter: (next: TaskQuickFilter) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  filter: TaskFilterState;
  setFilter: React.Dispatch<React.SetStateAction<TaskFilterState>>;
  priorityFilterOptions: SelectOption[];
  assigneeFilterOptions: SelectOption[];
  allLabels: string[];
  labelFilterOptions: SelectOption[];
  repoNames: string[];
  repoFilterOptions: SelectOption[];
  sortBy: TaskSortBy;
  updateSortBy: (next: TaskSortBy) => void;
  sortOptions: SelectOption[];
  hasActiveFilters: boolean;
  resetFilters: () => void;
  filteredTasks: ProjectTaskRecord[];
}

export const ProjectTasksViewHeader: React.FC<ProjectTasksViewHeaderProps> = ({
  embedded,
  projects,
  project,
  setPickedProjectId,
  setSelectedTaskId,
  onSelectProject,
  projectOptions,
  viewMode,
  updateViewMode,
  toolsAnchorRef,
  setToolsMenuOpen,
  autoRunEnabled,
  toolsMenuOpen,
  isSyncingGitHub,
  isExportingFootprint,
  setAiGenOpen,
  setNewTaskOpen,
  tasks,
  metrics,
  activeQuickFilter,
  setQuickFilter,
  searchInputRef,
  filter,
  setFilter,
  priorityFilterOptions,
  assigneeFilterOptions,
  allLabels,
  labelFilterOptions,
  repoNames,
  repoFilterOptions,
  sortBy,
  updateSortBy,
  sortOptions,
  hasActiveFilters,
  resetFilters,
  filteredTasks,
}) => {
  return (
    <div className="flex flex-col border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 backdrop-blur-sm">
      {/* Row 1: Project + View Switcher + Focused Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-5 pt-3 pb-2.5">
        <div className="flex items-center gap-2.5 flex-wrap">
          {!embedded && projects.length > 0 && (
            <div className="min-w-[172px]">
              <CustomSelect
                value={project.id}
                onChange={(v) => {
                  setPickedProjectId(v);
                  setSelectedTaskId(null);
                  onSelectProject?.(v);
                }}
                options={projectOptions}
                size="sm"
                ariaLabel="Select project"
              />
            </div>
          )}

          <div
            className="inline-flex items-center p-0.5 rounded-[9px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]"
            role="tablist"
            aria-label="Task views"
          >
            {(
              [
                { id: 'kanban', label: 'Kanban', icon: KanbanSquare, keyHint: '1' },
                { id: 'list', label: 'List', icon: ListChecks, keyHint: '2' },
                { id: 'graph', label: 'Graph', icon: Network, keyHint: '3' },
              ] as const
            ).map(({ id, label, icon: Icon, keyHint }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={viewMode === id}
                onClick={() => updateViewMode(id)}
                title={`${label} view (${keyHint})`}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] text-[12px] font-medium transition-colors ${
                  viewMode === id
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Compact Workflow & Integrations Popover Trigger */}
          <button
            ref={toolsAnchorRef}
            type="button"
            onClick={() => setToolsMenuOpen((o) => !o)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] text-[12px] font-medium border transition-colors ${
              autoRunEnabled
                ? 'border-[var(--status-ok)]/45 bg-[rgba(34,197,94,0.10)] text-[var(--status-ok)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
            }`}
            title="Automation, GitHub Sync & Export"
            aria-label="Workflow actions"
            aria-expanded={toolsMenuOpen}
          >
            {isSyncingGitHub || isExportingFootprint ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : autoRunEnabled ? (
              <Zap className="w-3.5 h-3.5" />
            ) : (
              <MoreHorizontal className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">
              {autoRunEnabled ? 'Auto-run ON' : 'Actions'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setAiGenOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] text-[12px] font-medium border border-[var(--accent-secondary)]/45 bg-[var(--accent-secondary-soft)] text-[var(--text-primary)] hover:border-[var(--accent-secondary)] transition-colors"
            title="Break down a feature into linked tickets with AI"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />
            <span className="hidden sm:inline">AI Slice</span>
          </button>

          <button
            type="button"
            onClick={() => setNewTaskOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-[12px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity"
            title="Create new task (N)"
          >
            <Plus className="w-3.5 h-3.5" />
            New Task
          </button>
        </div>
      </div>

      {/* Row 2: Interactive Unboxed Progress & Quick-Filter Strip */}
      {tasks.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-1.5 border-t border-[var(--border-subtle)]/60 text-[11.5px]">
          <div className="flex items-center gap-1 sm:gap-2 flex-wrap" role="group" aria-label="Quick status filters">
            {(
              [
                { id: 'all', label: 'All', count: metrics.total, tone: undefined },
                {
                  id: 'frontier',
                  label: 'Frontier',
                  count: metrics.frontier,
                  tone: '#38bdf8',
                },
                {
                  id: 'running',
                  label: 'Running',
                  count: metrics.running,
                  tone: 'var(--accent-secondary)',
                  live: metrics.running > 0,
                },
                {
                  id: 'review',
                  label: 'In Review',
                  count: metrics.inReview,
                  tone: 'var(--status-warn)',
                },
                {
                  id: 'blocked',
                  label: 'Blocked',
                  count: metrics.blocked,
                  tone: 'var(--status-err)',
                },
              ] as Array<{
                id: TaskQuickFilter;
                label: string;
                count: number;
                tone?: string;
                live?: boolean;
              }>
            ).map((item) => {
              const active = activeQuickFilter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    setQuickFilter(active && item.id !== 'all' ? 'all' : item.id)
                  }
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] transition-colors ${
                    active
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]/60'
                  }`}
                >
                  {item.live && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-secondary)] animate-pulse" />
                  )}
                  <span>{item.label}</span>
                  <span
                    className="font-mono tabular-nums text-[11px]"
                    style={{
                      color:
                        active || item.count > 0
                          ? item.tone || 'var(--text-secondary)'
                          : 'var(--text-muted)',
                    }}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Right: Clean Inline Progress Bar & Completion Readout */}
          <div className="flex items-center gap-2.5 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
            <div className="w-20 h-[4px] rounded-full bg-[var(--border-subtle)] overflow-hidden">
              <div
                className="h-full rounded-full transition-[width] duration-300"
                style={{
                  width: `${metrics.completionPct}%`,
                  background:
                    metrics.completionPct === 100
                      ? 'var(--status-ok)'
                      : 'var(--accent-secondary)',
                }}
              />
            </div>
            <span className="text-[var(--text-secondary)]">
              {metrics.completionPct}%
            </span>
            <span className="hidden sm:inline">
              ({metrics.done}/{metrics.total - metrics.cancelled} done)
            </span>
          </div>
        </div>
      )}

      {/* Row 3: Search, Facets & Sort */}
      <div className="flex flex-wrap items-center gap-2 px-5 py-2 border-t border-[var(--border-subtle)]/60">
        <div className="relative flex-1 min-w-[190px] max-w-xs">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchInputRef}
            value={filter.query}
            onChange={(e) => setFilter((f) => ({ ...f, query: e.target.value }))}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                if (filter.query) setFilter((f) => ({ ...f, query: '' }));
                else searchInputRef.current?.blur();
              }
            }}
            placeholder="Search key, title, #label… (/)"
            className="w-full pl-8 pr-7 py-1 text-[12px] rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
          />
          {filter.query && (
            <button
              type="button"
              onClick={() => setFilter((f) => ({ ...f, query: '' }))}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              aria-label="Clear search"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="min-w-[128px]">
          <CustomSelect
            value={filter.priority}
            onChange={(v) => setFilter((f) => ({ ...f, priority: v as 'all' | TaskPriority }))}
            options={priorityFilterOptions}
            size="sm"
            ariaLabel="Filter priority"
          />
        </div>

        <div className="min-w-[138px]">
          <CustomSelect
            value={filter.assignee}
            onChange={(v) => setFilter((f) => ({ ...f, assignee: v }))}
            options={assigneeFilterOptions}
            size="sm"
            ariaLabel="Filter assignee"
          />
        </div>

        {allLabels.length > 0 && (
          <div className="min-w-[122px]">
            <CustomSelect
              value={filter.label || 'all'}
              onChange={(v) => setFilter((f) => ({ ...f, label: v }))}
              options={labelFilterOptions}
              size="sm"
              ariaLabel="Filter label"
            />
          </div>
        )}

        {repoNames.length > 0 && (
          <div className="min-w-[126px]">
            <CustomSelect
              value={filter.repo}
              onChange={(v) => setFilter((f) => ({ ...f, repo: v }))}
              options={repoFilterOptions}
              size="sm"
              ariaLabel="Filter target repo"
            />
          </div>
        )}

        <div className="min-w-[134px] ml-auto">
          <CustomSelect
            value={sortBy}
            onChange={(v) => updateSortBy(v as TaskSortBy)}
            options={sortOptions}
            size="sm"
            align="right"
            ariaLabel="Sort tasks"
          />
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-[7px] text-[11.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            title="Reset all active filters"
          >
            <FilterX className="w-3.5 h-3.5" />
            Reset
            <span className="font-mono tabular-nums text-[10.5px] text-[var(--text-muted)]">
              ({filteredTasks.length}/{tasks.length})
            </span>
          </button>
        )}
      </div>
    </div>
  );
};
