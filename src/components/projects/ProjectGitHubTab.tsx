import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  CheckCircle2,
  CircleDot,
  Clock,
  Copy,
  ExternalLink,
  GitBranch,
  GitFork,
  GitMerge,
  GitPullRequest,
  GitPullRequestClosed,
  Loader2,
  Lock,
  MessageSquare,
  PlayCircle,
  RefreshCw,
  Search,
  Shield,
  Star,
  XCircle,
} from 'lucide-react';
import { GatewayConfig, GatewayProject } from '../../types/gateway';
import {
  getGitHubStatus,
  getProjectGitHubSummary,
  GitHubStatus,
  ProjectGitHubPR,
} from '../../lib/gateway';
import { gwKey } from '../../hooks/gateway/gatewayQueries';
import { openExternalUrl } from '../../lib/tauri';
import { GitHubConnectPanel } from './GitHubConnectPanel';
import {
  formatRelativeTime,
  GitHubDetailSelection,
  GitHubLabelChip,
  ProjectGitHubDetailDrawer,
} from './ProjectGitHubDetailDrawer';

interface ProjectGitHubTabProps {
  config: GatewayConfig;
  project: GatewayProject;
}

type SectionTab = 'overview' | 'prs' | 'issues' | 'branches' | 'actions';
type PrStateFilter = 'all' | 'open' | 'merged' | 'closed' | 'draft';
type IssueStateFilter = 'all' | 'open' | 'closed';
type BranchFilter = 'all' | 'protected';
type ActionFilter = 'all' | 'success' | 'failure' | 'active';

function classifyPr(pr: ProjectGitHubPR): 'open' | 'merged' | 'closed' | 'draft' {
  if (pr.merged_at) return 'merged';
  if (pr.state === 'closed') return 'closed';
  if (pr.draft) return 'draft';
  return 'open';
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
              )}

              {(section === 'overview' || section === 'issues') && (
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
              )}
            </div>
          )}

          {/* Branches */}
          {(section === 'overview' || section === 'branches') && (
            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                  <GitBranch className="w-3.5 h-3.5 text-[var(--accent)]" />
                  Branches ({filteredBranches.length})
                </span>

                <div className="flex items-center gap-1 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                  {(
                    [
                      { id: 'all', label: `All (${branches.length})` },
                      { id: 'protected', label: `Protected (${protectedBranchCount})` },
                    ] as Array<{ id: BranchFilter; label: string }>
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setBranchFilter(f.id)}
                      className={`px-2 py-0.5 text-[10.5px] font-medium rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                        branchFilter === f.id
                          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {section === 'branches' && (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={branchSearch}
                    onChange={(e) => setBranchSearch(e.target.value)}
                    placeholder="Filter branches by name or commit SHA…"
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
              )}

              {filteredBranches.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] m-0">No branches found.</p>
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)]/60 list-none p-0 m-0">
                  {(section === 'overview' ? filteredBranches.slice(0, 6) : filteredBranches).map((b) => {
                    const shortSha = b.commit_sha.slice(0, 7);
                    return (
                      <li
                        key={b.name}
                        className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <GitBranch className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                          <span className="text-xs font-mono text-[var(--text-primary)] truncate">
                            {b.name}
                          </span>
                          {b.is_default && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[var(--accent)]/15 text-[var(--accent)] shrink-0">
                              default
                            </span>
                          )}
                          {b.protected && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-mono bg-amber-500/15 text-amber-400 shrink-0">
                              <Shield className="w-2.5 h-2.5" /> protected
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {shortSha && (
                            <button
                              type="button"
                              onClick={() => handleCopySha(b.commit_sha)}
                              title={`Copy commit ${b.commit_sha}`}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10.5px] font-mono bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                            >
                              <span>{shortSha}</span>
                              {copiedSha === b.commit_sha ? (
                                <Check className="w-2.5 h-2.5 text-emerald-500" />
                              ) : (
                                <Copy className="w-2.5 h-2.5" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void openExternalUrl(b.html_url)}
                            title={`Open ${b.name} on GitHub`}
                            className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {section === 'overview' && filteredBranches.length > 6 && (
                <button
                  type="button"
                  onClick={() => setSection('branches')}
                  className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                >
                  View all {filteredBranches.length} branches →
                </button>
              )}
            </div>
          )}

          {/* GitHub Actions */}
          {(section === 'overview' || section === 'actions') && (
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
