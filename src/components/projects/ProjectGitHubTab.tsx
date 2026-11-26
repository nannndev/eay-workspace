import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  CircleDot,
  Clock,
  ExternalLink,
  GitPullRequest,
  Loader2,
  PlayCircle,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { GatewayConfig, GatewayProject } from '../../types/gateway';
import {
  getGitHubStatus,
  getProjectGitHubSummary,
  GitHubStatus,
} from '../../lib/gateway';
import { gwKey } from '../../hooks/gateway/gatewayQueries';
import { openExternalUrl } from '../../lib/tauri';
import { GitHubConnectPanel } from './GitHubConnectPanel';

interface ProjectGitHubTabProps {
  config: GatewayConfig;
  project: GatewayProject;
}

type SectionFilter = 'all' | 'prs' | 'issues' | 'actions';

export const ProjectGitHubTab: React.FC<ProjectGitHubTabProps> = ({ config, project }) => {
  const queryClient = useQueryClient();
  const [section, setSection] = useState<SectionFilter>('all');

  const statusQuery = useQuery({
    queryKey: gwKey(config, 'githubStatus'),
    queryFn: () => getGitHubStatus(config),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const summaryQuery = useQuery({
    queryKey: [...gwKey(config, 'projectGitHub'), project.id] as const,
    queryFn: () => getProjectGitHubSummary(config, project.id),
    enabled: Boolean(project.id),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  const handleStatusChange = (next: GitHubStatus) => {
    queryClient.setQueryData(gwKey(config, 'githubStatus'), next);
    void queryClient.invalidateQueries({ queryKey: [...gwKey(config, 'projectGitHub'), project.id] });
  };

  const summary = summaryQuery.data;
  const latestRun = summary?.workflow_runs?.[0];

  return (
    <div className="space-y-5">
      <GitHubConnectPanel
        config={config}
        status={statusQuery.data ?? null}
        onStatusChange={handleStatusChange}
      />

      {summaryQuery.isLoading && !summary ? (
        <div className="flex items-center gap-2 py-8 text-xs font-mono text-[var(--text-muted)]">
          <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
          Loading repository pull requests, issues, and CI runs…
        </div>
      ) : !summary?.detected || !summary.repo ? (
        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-xs text-[var(--text-secondary)]">
          No GitHub <code className="font-mono">origin</code> remote detected for this project folder. Attach a git repository hosted on GitHub to view live PRs, Issues, and GitHub Actions runs here.
        </div>
      ) : (
        <>
          {/* Detected repo header + section filter */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
            <div className="min-w-0">
              <div className="text-[10.5px] font-mono text-[var(--text-muted)]">Linked GitHub Repository</div>
              <button
                type="button"
                onClick={() => void openExternalUrl(summary.repo!.html_url)}
                className="mt-0.5 inline-flex items-center gap-1.5 text-sm font-semibold font-mono text-[var(--text-primary)] hover:text-[var(--accent)] cursor-pointer"
              >
                <span>{summary.repo.full_name}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'prs', label: `PRs (${summary.pull_requests.length})` },
                    { id: 'issues', label: `Issues (${summary.issues.length})` },
                    { id: 'actions', label: `CI (${summary.workflow_runs.length})` },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSection(t.id)}
                    className={`px-2 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                      section === t.id
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => void summaryQuery.refetch()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${summaryQuery.isFetching ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
          </div>

          {/* Compact stats strip */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">Open PRs</div>
              <div className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                {summary.pull_requests.length}
              </div>
            </div>
            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">Open Issues</div>
              <div className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                {summary.issues.length}
              </div>
            </div>
            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">Latest CI</div>
              <div className="mt-0.5 text-xs font-semibold font-mono truncate flex items-center gap-1.5">
                {!latestRun ? (
                  <span className="text-[var(--text-muted)]">No runs</span>
                ) : latestRun.conclusion === 'success' ? (
                  <span className="text-emerald-500 inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> Passing
                  </span>
                ) : latestRun.conclusion === 'failure' ? (
                  <span className="text-rose-500 inline-flex items-center gap-1">
                    <XCircle className="w-3.5 h-3.5 shrink-0" /> Failed
                  </span>
                ) : (
                  <span className="text-amber-500 inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 shrink-0" /> {latestRun.status}
                  </span>
                )}
              </div>
            </div>
          </div>

          {(section === 'all' || section === 'prs' || section === 'issues') && (
            <div className={`grid grid-cols-1 ${section === 'all' ? 'lg:grid-cols-2' : ''} gap-4`}>
              {(section === 'all' || section === 'prs') && (
                <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                  <div className="flex items-center justify-between mb-3">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                      <GitPullRequest className="w-3.5 h-3.5 text-[var(--accent)]" />
                      Open Pull Requests ({summary.pull_requests.length})
                    </span>
                  </div>
                  {summary.pull_requests.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)] m-0">No open pull requests.</p>
                  ) : (
                    <ul className="space-y-2 list-none p-0 m-0">
                      {summary.pull_requests.map((pr) => (
                        <li key={pr.number}>
                          <button
                            type="button"
                            onClick={() => void openExternalUrl(pr.html_url)}
                            className="w-full text-left p-2.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)]/70 bg-[var(--bg-canvas)] hover:border-[var(--accent)]/50 transition-colors cursor-pointer"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-medium text-[var(--text-primary)] line-clamp-1">
                                #{pr.number} {pr.title}
                              </span>
                              {pr.draft && (
                                <span className="shrink-0 px-1.5 py-0.5 text-[10px] font-mono rounded bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                                  draft
                                </span>
                              )}
                            </div>
                            <div className="mt-1 text-[10.5px] font-mono text-[var(--text-muted)] truncate">
                              {pr.head_ref} → {pr.base_ref} · @{pr.user}
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {(section === 'all' || section === 'issues') && (
                <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                  <div className="flex items-center justify-between mb-3">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                      <CircleDot className="w-3.5 h-3.5 text-emerald-500" />
                      Open Issues ({summary.issues.length})
                    </span>
                  </div>
                  {summary.issues.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)] m-0">No open issues.</p>
                  ) : (
                    <ul className="space-y-2 list-none p-0 m-0">
                      {summary.issues.map((issue) => (
                        <li key={issue.number}>
                          <button
                            type="button"
                            onClick={() => void openExternalUrl(issue.html_url)}
                            className="w-full text-left p-2.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)]/70 bg-[var(--bg-canvas)] hover:border-[var(--accent)]/50 transition-colors cursor-pointer"
                          >
                            <div className="text-xs font-medium text-[var(--text-primary)] line-clamp-1">
                              #{issue.number} {issue.title}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10.5px] font-mono text-[var(--text-muted)]">
                              <span>@{issue.user}</span>
                              {issue.labels.slice(0, 3).map((label) => (
                                <span
                                  key={label}
                                  className="px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[10px]"
                                >
                                  {label}
                                </span>
                              ))}
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}

          {(section === 'all' || section === 'actions') && (
            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <div className="flex items-center justify-between mb-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                  <PlayCircle className="w-3.5 h-3.5 text-[var(--accent)]" />
                  Recent GitHub Actions ({summary.workflow_runs.length})
                </span>
              </div>
              {summary.workflow_runs.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] m-0">No workflow runs found.</p>
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)]/60 list-none p-0 m-0">
                  {summary.workflow_runs.map((run) => {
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
                            <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                              {run.display_title || run.name}
                            </span>
                          </div>
                          <span className="shrink-0 text-[10.5px] font-mono text-[var(--text-muted)]">
                            {run.name} · {run.head_branch}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
