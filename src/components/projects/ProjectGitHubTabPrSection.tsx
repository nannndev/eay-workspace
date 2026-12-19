import React from 'react';
import { ExternalLink, GitMerge, GitPullRequest, GitPullRequestClosed, Search } from 'lucide-react';
import type { ProjectGitHubPR } from '../../lib/gateway';
import { openExternalUrl } from '../../lib/tauri';
import {
  classifyPr,
  PrStateFilter,
  SectionTab,
} from '../../lib/projects/projectGitHubTabFilters';
import {
  formatRelativeTime,
  GitHubDetailSelection,
  GitHubLabelChip,
} from './ProjectGitHubDetailDrawer';

interface ProjectGitHubTabPrSectionProps {
  section: SectionTab;
  setSection: (section: SectionTab) => void;
  filteredPrs: ProjectGitHubPR[];
  prCounts: { all: number; open: number; merged: number; closed: number; draft: number };
  prFilter: PrStateFilter;
  setPrFilter: (filter: PrStateFilter) => void;
  prSearch: string;
  setPrSearch: (search: string) => void;
  setDetailSelection: (selection: GitHubDetailSelection | null) => void;
}

export const ProjectGitHubTabPrSection: React.FC<ProjectGitHubTabPrSectionProps> = ({
  section,
  setSection,
  filteredPrs,
  prCounts,
  prFilter,
  setPrFilter,
  prSearch,
  setPrSearch,
  setDetailSelection,
}) => {

  const renderPrIcon = (pr: ProjectGitHubPR) => {
    const kind = classifyPr(pr);
    if (kind === 'merged') return <GitMerge className="w-3.5 h-3.5 text-violet-400 shrink-0 mt-0.5" />;
    if (kind === 'closed') return <GitPullRequestClosed className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />;
    if (kind === 'draft') return <GitPullRequest className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 mt-0.5" />;
    return <GitPullRequest className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />;
  };

  const renderPrRow = (pr: ProjectGitHubPR) => {
    const kind = classifyPr(pr);
    const labelList = pr.label_details && pr.label_details.length > 0 ? pr.label_details : pr.labels ?? [];
    return (
      <li key={pr.number}>
        <div
          onClick={() => setDetailSelection({ kind: 'pr', number: pr.number })}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setDetailSelection({ kind: 'pr', number: pr.number });
            }
          }}
          className="group w-full text-left p-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)]/75 bg-[var(--bg-canvas)] hover:border-[var(--accent)]/60 hover:bg-[var(--bg-hover)]/40 transition-colors cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              {renderPrIcon(pr)}
              <div className="min-w-0">
                <div className="text-xs font-medium text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors line-clamp-1">
                  <span className="font-mono text-[var(--text-muted)] mr-1.5">#{pr.number}</span>
                  {pr.title}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10.5px] font-mono text-[var(--text-muted)]">
                  <span className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)]/70 text-[10px] truncate max-w-[260px]">
                    {pr.head_ref} → {pr.base_ref}
                  </span>
                  <span>@{pr.user}</span>
                  {pr.updated_at && <span>· {formatRelativeTime(pr.updated_at)}</span>}
                </div>
                {labelList.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                    {labelList.slice(0, 4).map((l) => (
                      <GitHubLabelChip key={typeof l === 'string' ? l : l.name} label={l} />
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className={`px-1.5 py-0.5 text-[10px] font-mono rounded capitalize ${
                  kind === 'merged'
                    ? 'bg-violet-500/15 text-violet-400'
                    : kind === 'closed'
                      ? 'bg-rose-500/15 text-rose-400'
                      : kind === 'draft'
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                        : 'bg-emerald-500/15 text-emerald-400'
                }`}
              >
                {kind}
              </span>
              <button
                type="button"
                title="Open on GitHub"
                aria-label={`Open PR #${pr.number} on GitHub`}
                onClick={(e) => {
                  e.stopPropagation();
                  void openExternalUrl(pr.html_url);
                }}
                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] opacity-60 group-hover:opacity-100 cursor-pointer"
              >
                <ExternalLink className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      </li>
    );
  };

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
          <GitPullRequest className="w-3.5 h-3.5 text-[var(--accent)]" />
          Pull Requests ({filteredPrs.length})
        </span>

        <div className="flex flex-wrap items-center gap-1 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
          {(
            [
              { id: 'open', label: `Open (${prCounts.open})` },
              { id: 'merged', label: `Merged (${prCounts.merged})` },
              { id: 'closed', label: `Closed (${prCounts.closed})` },
              ...(prCounts.draft > 0 ? [{ id: 'draft' as const, label: `Draft (${prCounts.draft})` }] : []),
              { id: 'all', label: `All (${prCounts.all})` },
            ] as Array<{ id: PrStateFilter; label: string }>
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setPrFilter(f.id)}
              className={`px-2 py-0.5 text-[10.5px] font-medium rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                prFilter === f.id
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {section === 'prs' && (
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={prSearch}
            onChange={(e) => setPrSearch(e.target.value)}
            placeholder="Filter PRs by #number, title, branch, author, or label…"
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
          />
        </div>
      )}

      {filteredPrs.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)] m-0 py-2">
          No pull requests match the current filter.
        </p>
      ) : (
        <ul className="space-y-2 list-none p-0 m-0">
          {(section === 'overview' ? filteredPrs.slice(0, 6) : filteredPrs).map(renderPrRow)}
        </ul>
      )}

      {section === 'overview' && filteredPrs.length > 6 && (
        <button
          type="button"
          onClick={() => setSection('prs')}
          className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
        >
          View all {filteredPrs.length} pull requests →
        </button>
      )}
    </div>
  );
};
