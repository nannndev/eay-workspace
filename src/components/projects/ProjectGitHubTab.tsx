import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  GitBranch,
  GitFork,
  Loader2,
  Lock,
  RefreshCw,
  Star,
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
import {
  GitHubDetailSelection,
  ProjectGitHubDetailDrawer,
} from './ProjectGitHubDetailDrawer';
import {
  ActionFilter,
  BranchFilter,
  classifyPr,
  IssueStateFilter,
  PrStateFilter,
  SectionTab,
} from '../../lib/projects/projectGitHubTabFilters';
import { ProjectGitHubTabPrSection } from './ProjectGitHubTabPrSection';
import { ProjectGitHubTabIssuesSection } from './ProjectGitHubTabIssuesSection';
import { ProjectGitHubTabBranchesSection } from './ProjectGitHubTabBranchesSection';
import { ProjectGitHubTabActionsSection } from './ProjectGitHubTabActionsSection';


interface ProjectGitHubTabProps {
  config: GatewayConfig;
  project: GatewayProject;
}


export const ProjectGitHubTab: React.FC<ProjectGitHubTabProps> = ({ config, project }) => {
  const queryClient = useQueryClient();
  const [section, setSection] = useState<SectionTab>('overview');
  const [selectedRepo, setSelectedRepo] = useState<string>('');
  const [prFilter, setPrFilter] = useState<PrStateFilter>('open');
  const [prSearch, setPrSearch] = useState('');
  const [issueFilter, setIssueFilter] = useState<IssueStateFilter>('open');
  const [issueLabel, setIssueLabel] = useState<string>('all');
  const [issueSearch, setIssueSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState<BranchFilter>('all');
  const [branchSearch, setBranchSearch] = useState('');
  const [actionFilter, setActionFilter] = useState<ActionFilter>('all');
  const [actionSearch, setActionSearch] = useState('');
  const [copiedSha, setCopiedSha] = useState<string | null>(null);
  const [detailSelection, setDetailSelection] = useState<GitHubDetailSelection | null>(null);

  const statusQuery = useQuery({
    queryKey: gwKey(config, 'githubStatus'),
    queryFn: () => getGitHubStatus(config),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const summaryQuery = useQuery({
    queryKey: [...gwKey(config, 'projectGitHub'), project.id, selectedRepo] as const,
    queryFn: () =>
      getProjectGitHubSummary(config, project.id, {
        repo: selectedRepo || undefined,
        prState: 'all',
        issueState: 'all',
      }),
    enabled: Boolean(project.id),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  const handleStatusChange = (next: GitHubStatus) => {
    queryClient.setQueryData(gwKey(config, 'githubStatus'), next);
    void queryClient.invalidateQueries({ queryKey: [...gwKey(config, 'projectGitHub'), project.id] });
  };

  const summary = summaryQuery.data;
  const prs = summary?.pull_requests ?? [];
  const issues = summary?.issues ?? [];
  const branches = summary?.branches ?? [];
  const runs = summary?.workflow_runs ?? [];
  const latestRun = runs[0];

  const prCounts = useMemo(() => {
    const c = { all: prs.length, open: 0, merged: 0, closed: 0, draft: 0 };
    for (const pr of prs) {
      const k = classifyPr(pr);
      if (k === 'open') c.open += 1;
      else if (k === 'draft') {
        c.open += 1;
        c.draft += 1;
      } else if (k === 'merged') c.merged += 1;
      else c.closed += 1;
    }
    return c;
  }, [prs]);

  const filteredPrs = useMemo(() => {
    const q = prSearch.trim().toLowerCase();
    return prs.filter((pr) => {
      const kind = classifyPr(pr);
      if (prFilter === 'open' && kind !== 'open' && kind !== 'draft') return false;
      if (prFilter === 'draft' && kind !== 'draft') return false;
      if (prFilter === 'merged' && kind !== 'merged') return false;
      if (prFilter === 'closed' && kind !== 'closed') return false;
      if (!q) return true;
      return (
        String(pr.number).includes(q) ||
        pr.title.toLowerCase().includes(q) ||
        pr.user.toLowerCase().includes(q) ||
        pr.head_ref.toLowerCase().includes(q) ||
        pr.base_ref.toLowerCase().includes(q) ||
        (pr.labels ?? []).some((l) => l.toLowerCase().includes(q))
      );
    });
  }, [prs, prFilter, prSearch]);

  const issueCounts = useMemo(() => {
    const c = { all: issues.length, open: 0, closed: 0 };
    for (const i of issues) {
      if (i.state === 'closed') c.closed += 1;
      else c.open += 1;
    }
    return c;
  }, [issues]);

  const allIssueLabels = useMemo(() => {
    const set = new Set<string>();
    for (const i of issues) {
      for (const l of i.labels) set.add(l);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [issues]);

  const filteredIssues = useMemo(() => {
    const q = issueSearch.trim().toLowerCase();
    return issues.filter((issue) => {
      if (issueFilter === 'open' && issue.state !== 'open') return false;
      if (issueFilter === 'closed' && issue.state !== 'closed') return false;
      if (issueLabel !== 'all' && !issue.labels.includes(issueLabel)) return false;
      if (!q) return true;
      return (
        String(issue.number).includes(q) ||
        issue.title.toLowerCase().includes(q) ||
        issue.user.toLowerCase().includes(q) ||
        issue.labels.some((l) => l.toLowerCase().includes(q))
      );
    });
  }, [issues, issueFilter, issueLabel, issueSearch]);

  const protectedBranchCount = useMemo(
    () => branches.filter((b) => b.protected).length,
    [branches]
  );

  const filteredBranches = useMemo(() => {
    const q = branchSearch.trim().toLowerCase();
    return branches.filter((b) => {
      if (branchFilter === 'protected' && !b.protected) return false;
      if (!q) return true;
      return b.name.toLowerCase().includes(q) || b.commit_sha.toLowerCase().includes(q);
    });
  }, [branches, branchFilter, branchSearch]);

  const filteredRuns = useMemo(() => {
    const q = actionSearch.trim().toLowerCase();
    return runs.filter((run) => {
      if (actionFilter === 'success' && run.conclusion !== 'success') return false;
      if (actionFilter === 'failure' && run.conclusion !== 'failure') return false;
      if (actionFilter === 'active' && run.conclusion !== null) return false;
      if (!q) return true;
      return (
        (run.display_title || run.name).toLowerCase().includes(q) ||
        run.name.toLowerCase().includes(q) ||
        run.head_branch.toLowerCase().includes(q) ||
        (run.actor ?? '').toLowerCase().includes(q)
      );
    });
  }, [runs, actionFilter, actionSearch]);

  const handleCopySha = (sha: string) => {
    void navigator.clipboard?.writeText(sha).catch(() => {});
    setCopiedSha(sha);
    window.setTimeout(() => setCopiedSha((cur) => (cur === sha ? null : cur)), 1400);
  };

  return (
    <div className="space-y-4">
      <GitHubConnectPanel
        config={config}
        status={statusQuery.data ?? null}
        onStatusChange={handleStatusChange}
      />

      {summaryQuery.isLoading && !summary ? (
        <div className="flex items-center gap-2 py-8 text-xs font-mono text-[var(--text-muted)]">
          <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
          Loading repository pull requests, issues, branches, and CI runs…
        </div>
      ) : !summary?.detected || !summary.repo ? (
        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-xs text-[var(--text-secondary)]">
          No GitHub <code className="font-mono">origin</code> remote detected for this project folder. Attach a git repository hosted on GitHub to view live PRs, Issues, Branches, and GitHub Actions runs here.
        </div>
      ) : (
        <>
          {/* Linked repository header + multi-repo picker + section nav */}
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void openExternalUrl(summary.repo!.html_url)}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold font-mono text-[var(--text-primary)] hover:text-[var(--accent)] cursor-pointer"
                  >
                    <span>{summary.repo.full_name}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                  {summary.repo.private && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-subtle)]">
                      <Lock className="w-2.5 h-2.5" /> private
                    </span>
                  )}
                  {summary.repo.default_branch && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono bg-[var(--bg-canvas)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                      <GitBranch className="w-2.5 h-2.5 text-[var(--accent)]" />
                      {summary.repo.default_branch}
                    </span>
                  )}
                  {(summary.repo.stargazers_count ?? 0) > 0 && (
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-mono text-[var(--text-muted)]">
                      <Star className="w-3 h-3" /> {summary.repo.stargazers_count}
                    </span>
                  )}
                  {(summary.repo.forks_count ?? 0) > 0 && (
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-mono text-[var(--text-muted)]">
                      <GitFork className="w-3 h-3" /> {summary.repo.forks_count}
                    </span>
                  )}
                </div>
                {summary.repo.description && (
                  <p className="m-0 text-xs text-[var(--text-muted)] line-clamp-1">
                    {summary.repo.description}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {summary.repos && summary.repos.length > 1 && (
                  <select
                    aria-label="Select repository"
                    value={selectedRepo || summary.repo.full_name}
                    onChange={(e) => {
                      setSelectedRepo(e.target.value);
                      setDetailSelection(null);
                    }}
                    className="px-2.5 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                  >
                    {summary.repos.map((r) => (
                      <option key={r.full_name} value={r.full_name}>
                        {r.path !== '.' ? `${r.path} (${r.full_name})` : r.full_name}
                      </option>
                    ))}
                  </select>
                )}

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

            {/* Section tabs */}
            <div className="flex flex-wrap items-center gap-1 pt-2 border-t border-[var(--border-subtle)]/70">
              {(
                [
                  { id: 'overview', label: 'Overview' },
                  { id: 'prs', label: `PRs (${prCounts.open}/${prCounts.all})` },
                  { id: 'issues', label: `Issues (${issueCounts.open}/${issueCounts.all})` },
                  { id: 'branches', label: `Branches (${branches.length})` },
                  { id: 'actions', label: `Actions (${runs.length})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSection(t.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                    section === t.id
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-strong)]/60'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]/50 border border-transparent'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Overview stats strip */}
          {section === 'overview' && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <button
                type="button"
                onClick={() => {
                  setPrFilter('open');
                  setSection('prs');
                }}
                className="text-left rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent)]/50 px-3.5 py-2.5 transition-colors cursor-pointer"
              >
                <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                  Pull Requests
                </div>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <span className="text-lg font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                    {prCounts.open}
                  </span>
                  <span className="text-[10.5px] font-mono text-[var(--text-muted)]">
                    open · {prCounts.merged} merged
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIssueFilter('open');
                  setSection('issues');
                }}
                className="text-left rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent)]/50 px-3.5 py-2.5 transition-colors cursor-pointer"
              >
                <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                  Issues
                </div>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <span className="text-lg font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                    {issueCounts.open}
                  </span>
                  <span className="text-[10.5px] font-mono text-[var(--text-muted)]">
                    open · {issueCounts.closed} closed
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSection('branches')}
                className="text-left rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent)]/50 px-3.5 py-2.5 transition-colors cursor-pointer"
              >
                <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                  Branches
                </div>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <span className="text-lg font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                    {branches.length}
                  </span>
                  <span className="text-[10.5px] font-mono text-[var(--text-muted)]">
                    {protectedBranchCount} protected
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSection('actions')}
                className="text-left rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent)]/50 px-3.5 py-2.5 transition-colors cursor-pointer"
              >
                <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                  Latest CI
                </div>
                <div className="mt-1 text-xs font-semibold font-mono truncate flex items-center gap-1.5">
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
              </button>
            </div>
          )}

          {/* PRs & Issues (Overview shows 2-column compact; dedicated tabs show full filter toolbar) */}
          {(section === 'overview' || section === 'prs' || section === 'issues') && (
            <div className={`grid grid-cols-1 ${section === 'overview' ? 'lg:grid-cols-2' : ''} gap-4`}>
              {(section === 'overview' || section === 'prs') && (
                <ProjectGitHubTabPrSection
                  section={section}
                  setSection={setSection}
                  filteredPrs={filteredPrs}
                  prCounts={prCounts}
                  prFilter={prFilter}
                  setPrFilter={setPrFilter}
                  prSearch={prSearch}
                  setPrSearch={setPrSearch}
                  setDetailSelection={setDetailSelection}
                />
              )}

              {(section === 'overview' || section === 'issues') && (
                <ProjectGitHubTabIssuesSection
                  section={section}
                  setSection={setSection}
                  filteredIssues={filteredIssues}
                  issueCounts={issueCounts}
                  issueFilter={issueFilter}
                  setIssueFilter={setIssueFilter}
                  issueSearch={issueSearch}
                  setIssueSearch={setIssueSearch}
                  issueLabel={issueLabel}
                  setIssueLabel={setIssueLabel}
                  allIssueLabels={allIssueLabels}
                  setDetailSelection={setDetailSelection}
                />
              )}
            </div>
          )}

          {/* Branches */}
          {(section === 'overview' || section === 'branches') && (
            <ProjectGitHubTabBranchesSection
              section={section}
              setSection={setSection}
              branches={branches}
              filteredBranches={filteredBranches}
              protectedBranchCount={protectedBranchCount}
              branchFilter={branchFilter}
              setBranchFilter={setBranchFilter}
              branchSearch={branchSearch}
              setBranchSearch={setBranchSearch}
              copiedSha={copiedSha}
              handleCopySha={handleCopySha}
            />
          )}

          {/* GitHub Actions */}
          {(section === 'overview' || section === 'actions') && (
            <ProjectGitHubTabActionsSection
              section={section}
              filteredRuns={filteredRuns}
              actionFilter={actionFilter}
              setActionFilter={setActionFilter}
              actionSearch={actionSearch}
              setActionSearch={setActionSearch}
            />
          )}
        </>
      )}

      <ProjectGitHubDetailDrawer
        config={config}
        projectId={project.id}
        repoFullName={summary?.repo?.full_name}
        connected={Boolean(statusQuery.data?.connected)}
        selection={detailSelection}
        onClose={() => setDetailSelection(null)}
      />
    </div>
  );
};
