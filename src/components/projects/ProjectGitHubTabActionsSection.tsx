import React from 'react';
import { CheckCircle2, Clock, PlayCircle, Search, XCircle } from 'lucide-react';
import type { ProjectGitHubRun } from '../../lib/gateway';
import { openExternalUrl } from '../../lib/tauri';
import { ActionFilter, SectionTab } from '../../lib/projects/projectGitHubTabFilters';
import { formatRelativeTime } from './ProjectGitHubDetailDrawer';

interface ProjectGitHubTabActionsSectionProps {
  section: SectionTab;
  filteredRuns: ProjectGitHubRun[];
  actionFilter: ActionFilter;
  setActionFilter: (filter: ActionFilter) => void;
  actionSearch: string;
  setActionSearch: (search: string) => void;
}

export const ProjectGitHubTabActionsSection: React.FC<ProjectGitHubTabActionsSectionProps> = ({
  section,
  filteredRuns,
  actionFilter,
  setActionFilter,
  actionSearch,
  setActionSearch,
}) => (

    <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
          <PlayCircle className="w-3.5 h-3.5 text-[var(--accent)]" />
          GitHub Actions ({filteredRuns.length})
        </span>

        <div className="flex items-center gap-1 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'success', label: 'Passed' },
              { id: 'failure', label: 'Failed' },
              { id: 'active', label: 'Running' },
            ] as Array<{ id: ActionFilter; label: string }>
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setActionFilter(f.id)}
              className={`px-2 py-0.5 text-[10.5px] font-medium rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                actionFilter === f.id
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {section === 'actions' && (
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={actionSearch}
            onChange={(e) => setActionSearch(e.target.value)}
            placeholder="Filter workflow runs by title, workflow, branch, or actor…"
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
          />
        </div>
      )}

      {filteredRuns.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)] m-0">No workflow runs match the current filter.</p>
      ) : (
        <ul className="divide-y divide-[var(--border-subtle)]/60 list-none p-0 m-0">
          {(section === 'overview' ? filteredRuns.slice(0, 6) : filteredRuns).map((run) => {
            const isSuccess = run.conclusion === 'success';
            const isFailure = run.conclusion === 'failure';
            return (
              <li key={run.id} className="py-2.5 first:pt-0 last:pb-0">
                <button
                  type="button"
                  onClick={() => void openExternalUrl(run.html_url)}
                  className="w-full flex items-center justify-between gap-3 text-left hover:text-[var(--accent)] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {isSuccess ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    ) : isFailure ? (
                      <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {run.display_title || run.name}
                      </div>
                      <div className="text-[10.5px] font-mono text-[var(--text-muted)] truncate">
                        {run.name}
                        {run.run_number ? ` #${run.run_number}` : ''} · {run.event}
                        {run.actor ? ` · @${run.actor}` : ''}
                        {run.updated_at ? ` · ${formatRelativeTime(run.updated_at)}` : ''}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[10.5px] font-mono text-[var(--text-muted)]">
                    {run.head_branch}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
);
