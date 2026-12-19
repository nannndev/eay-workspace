import React from 'react';
import { CheckCircle2, CircleDot, ExternalLink, MessageSquare, Search } from 'lucide-react';
import type { ProjectGitHubIssue } from '../../lib/gateway';
import { openExternalUrl } from '../../lib/tauri';
import { IssueStateFilter, SectionTab } from '../../lib/projects/projectGitHubTabFilters';
import {
  formatRelativeTime,
  GitHubDetailSelection,
  GitHubLabelChip,
} from './ProjectGitHubDetailDrawer';

interface ProjectGitHubTabIssuesSectionProps {
  section: SectionTab;
  setSection: (section: SectionTab) => void;
  filteredIssues: ProjectGitHubIssue[];
  issueCounts: { all: number; open: number; closed: number };
  issueFilter: IssueStateFilter;
  setIssueFilter: (filter: IssueStateFilter) => void;
  issueSearch: string;
  setIssueSearch: (search: string) => void;
  issueLabel: string;
  setIssueLabel: (label: string) => void;
  allIssueLabels: string[];
  setDetailSelection: (selection: GitHubDetailSelection | null) => void;
}

export const ProjectGitHubTabIssuesSection: React.FC<ProjectGitHubTabIssuesSectionProps> = ({
  section,
  setSection,
  filteredIssues,
  issueCounts,
  issueFilter,
  setIssueFilter,
  issueSearch,
  setIssueSearch,
  issueLabel,
  setIssueLabel,
  allIssueLabels,
  setDetailSelection,
}) => (

    <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
          <CircleDot className="w-3.5 h-3.5 text-emerald-500" />
          Issues ({filteredIssues.length})
        </span>

        <div className="flex flex-wrap items-center gap-1 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
          {(
            [
              { id: 'open', label: `Open (${issueCounts.open})` },
              { id: 'closed', label: `Closed (${issueCounts.closed})` },
              { id: 'all', label: `All (${issueCounts.all})` },
            ] as Array<{ id: IssueStateFilter; label: string }>
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setIssueFilter(f.id)}
              className={`px-2 py-0.5 text-[10.5px] font-medium rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                issueFilter === f.id
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {section === 'issues' && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={issueSearch}
              onChange={(e) => setIssueSearch(e.target.value)}
              placeholder="Filter issues by #number, title, author, or label…"
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
          {allIssueLabels.length > 0 && (
            <select
              aria-label="Filter by label"
              value={issueLabel}
              onChange={(e) => setIssueLabel(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            >
              <option value="all">All labels</option>
              {allIssueLabels.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {filteredIssues.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)] m-0 py-2">
          No issues match the current filter.
        </p>
      ) : (
        <ul className="space-y-2 list-none p-0 m-0">
          {(section === 'overview' ? filteredIssues.slice(0, 6) : filteredIssues).map((issue) => {
            const labelList =
              issue.label_details && issue.label_details.length > 0
                ? issue.label_details
                : issue.labels;
            return (
              <li key={issue.number}>
                <div
                  onClick={() => setDetailSelection({ kind: 'issue', number: issue.number })}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setDetailSelection({ kind: 'issue', number: issue.number });
                    }
                  }}
                  className="group w-full text-left p-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)]/75 bg-[var(--bg-canvas)] hover:border-[var(--accent)]/60 hover:bg-[var(--bg-hover)]/40 transition-colors cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      {issue.state === 'closed' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-violet-400 shrink-0 mt-0.5" />
                      ) : (
                        <CircleDot className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors line-clamp-1">
                          <span className="font-mono text-[var(--text-muted)] mr-1.5">
                            #{issue.number}
                          </span>
                          {issue.title}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10.5px] font-mono text-[var(--text-muted)]">
                          <span>@{issue.user}</span>
                          {issue.updated_at && <span>· {formatRelativeTime(issue.updated_at)}</span>}
                          {issue.comments > 0 && (
                            <span className="inline-flex items-center gap-0.5">
                              · <MessageSquare className="w-2.5 h-2.5" /> {issue.comments}
                            </span>
                          )}
                        </div>
                        {labelList.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-1">
                            {labelList.slice(0, 4).map((label) => (
                              <GitHubLabelChip
                                key={typeof label === 'string' ? label : label.name}
                                label={label}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-mono rounded capitalize ${
                          issue.state === 'closed'
                            ? 'bg-violet-500/15 text-violet-400'
                            : 'bg-emerald-500/15 text-emerald-400'
                        }`}
                      >
                        {issue.state}
                      </span>
                      <button
                        type="button"
                        title="Open on GitHub"
                        aria-label={`Open issue #${issue.number} on GitHub`}
                        onClick={(e) => {
                          e.stopPropagation();
                          void openExternalUrl(issue.html_url);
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
          })}
        </ul>
      )}

      {section === 'overview' && filteredIssues.length > 6 && (
        <button
          type="button"
          onClick={() => setSection('issues')}
          className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
        >
          View all {filteredIssues.length} issues →
        </button>
      )}
    </div>
);
