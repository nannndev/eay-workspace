import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Download,
  ExternalLink,
  FolderGit2,
  GitBranch,
  Globe,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  Star,
} from 'lucide-react';
import { useGateway } from '../../hooks/gateway/useGatewayConnection';
import { gwKey, useProjects } from '../../hooks/gateway/gatewayQueries';
import {
  cloneGitHubRepo,
  getGitHubStatus,
  GitHubRepoSummary,
  GitHubStatus,
  listGatewayDirs,
  listGitHubRepos,
} from '../../lib/gateway';
import { openExternalUrl } from '../../lib/tauri';
import { GitHubConnectPanel } from '../projects/GitHubConnectPanel';
import { FolderBrowserInput } from '../ui/FolderBrowserInput';

interface GitHubViewProps {
  onOpenProject: (projectId: string, tab?: string) => void;
}

type RepoFilter = 'all' | 'linked' | 'private' | 'public';

export const GitHubView: React.FC<GitHubViewProps> = ({ onOpenProject }) => {
  const { config } = useGateway();
  const queryClient = useQueryClient();
  const { data: projects = [] } = useProjects();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<RepoFilter>('all');
  const [destParent, setDestParent] = useState('');
  const [cloningRepoId, setCloningRepoId] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ text: string; kind: 'ok' | 'err' } | null>(null);

  const statusQuery = useQuery({
    queryKey: gwKey(config, 'githubStatus'),
    queryFn: () => getGitHubStatus(config),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const isConnected = Boolean(statusQuery.data?.connected);

  const reposQuery = useQuery({
    queryKey: gwKey(config, 'githubRepos'),
    queryFn: () => listGitHubRepos(config),
    enabled: isConnected,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    let active = true;
    listGatewayDirs(config)
      .then((dir) => {
        if (active && dir.path) setDestParent((prev) => prev || dir.path);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [config.baseUrl]);

  const linkedProjectByRepo = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of projects) {
      const metaRepo = (p.metadata as { github_repo?: string } | undefined)?.github_repo;
      if (metaRepo) map.set(metaRepo.toLowerCase(), p.id);
      if (p.name) map.set(p.name.toLowerCase(), p.id);
    }
    return map;
  }, [projects]);

  const repos = reposQuery.data?.repos ?? [];

  const stats = useMemo(() => {
    let priv = 0;
    let linked = 0;
    for (const r of repos) {
      if (r.private) priv++;
      if (
        linkedProjectByRepo.has(r.full_name.toLowerCase()) ||
        linkedProjectByRepo.has(r.name.toLowerCase())
      ) {
        linked++;
      }
    }
    return { total: repos.length, privateCount: priv, publicCount: repos.length - priv, linked };
  }, [repos, linkedProjectByRepo]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return repos.filter((r) => {
      const isLinked =
        linkedProjectByRepo.has(r.full_name.toLowerCase()) ||
        linkedProjectByRepo.has(r.name.toLowerCase());
      if (filter === 'linked' && !isLinked) return false;
      if (filter === 'private' && !r.private) return false;
      if (filter === 'public' && r.private) return false;
      if (!q) return true;
      return (
        r.full_name.toLowerCase().includes(q) ||
        (r.description || '').toLowerCase().includes(q) ||
        (r.language || '').toLowerCase().includes(q)
      );
    });
  }, [repos, query, filter, linkedProjectByRepo]);

  const handleStatusChange = (next: GitHubStatus) => {
    queryClient.setQueryData(gwKey(config, 'githubStatus'), next);
    if (next.connected) {
      void queryClient.invalidateQueries({ queryKey: gwKey(config, 'githubRepos') });
    } else {
      queryClient.removeQueries({ queryKey: gwKey(config, 'githubRepos') });
    }
  };

  const handleCloneAndOpen = async (repo: GitHubRepoSummary) => {
    if (!destParent.trim()) {
      setNotice({ text: 'Set a destination parent folder first.', kind: 'err' });
      return;
    }
    setCloningRepoId(repo.id);
    setNotice(null);
    try {
      const res = await cloneGitHubRepo(config, {
        full_name: repo.full_name,
        destination_parent: destParent.trim(),
        folder_name: repo.name,
        create_project: true,
      });
      await queryClient.invalidateQueries({ queryKey: gwKey(config, 'projects') });
      setNotice({ text: `Cloned ${repo.full_name} to ${res.path}`, kind: 'ok' });
      if (res.project?.id) {
        onOpenProject(res.project.id, 'github');
      }
    } catch (err) {
      setNotice({
        text: err instanceof Error ? err.message : 'Failed to clone repository.',
        kind: 'err',
      });
    } finally {
      setCloningRepoId(null);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-y-auto bg-[var(--bg-canvas)]">
      <div className="w-full max-w-5xl mx-auto px-6 py-6 space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)] m-0 flex items-center gap-2">
              <GitBranch className="w-4.5 h-4.5 text-[var(--accent)]" />
              GitHub
            </h1>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)] m-0">
              Browse your repositories, clone directly into local projects, and inspect PRs, Issues &amp; Actions per project.
            </p>
          </div>
          {isConnected && (
            <div className="flex items-center gap-2">
              {statusQuery.data?.auth_method === 'oauth_device' && (
                <button
                  type="button"
                  onClick={() =>
                    void openExternalUrl('https://github.com/apps/eay-workspace/installations/new')
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--accent)]/40 bg-[var(--accent)]/10 text-[var(--accent)] hover:bg-[var(--accent)]/20 transition-colors cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  Grant Private Repo Access
                </button>
              )}
              <button
                type="button"
                onClick={() => void reposQuery.refetch()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${reposQuery.isFetching ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
          )}
        </div>

        {/* Account / Connect panel */}
        <GitHubConnectPanel
          config={config}
          status={statusQuery.data ?? null}
          onStatusChange={handleStatusChange}
        />

        {notice && (
          <div
            className={`px-3.5 py-2.5 rounded-[var(--radius-sm)] border text-xs ${
              notice.kind === 'ok'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-500'
            }`}
          >
            {notice.text}
          </div>
        )}

        {isConnected && (
          <>
            {/* Summary metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Repositories', value: stats.total },
                { label: 'Linked Projects', value: stats.linked },
                { label: 'Private', value: stats.privateCount },
                { label: 'Public', value: stats.publicCount },
              ].map((m) => (
                <div
                  key={m.label}
                  className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3"
                >
                  <div className="text-[10.5px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                    {m.label}
                  </div>
                  <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                    {m.value}
                  </div>
                </div>
              ))}
            </div>

            {/* Clone destination + Search + Filters */}
            <div className="flex flex-col md:flex-row md:items-center gap-2.5">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search repositories by name, language, or description…"
                  className="w-full pl-8 pr-3 py-2 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div className="flex items-center gap-1 p-1 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] shrink-0">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'linked', label: 'Linked' },
                    { id: 'private', label: 'Private' },
                    { id: 'public', label: 'Public' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFilter(t.id)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                      filter === t.id
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Default clone folder picker */}
            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
              <FolderBrowserInput
                config={config}
                value={destParent}
                onChange={setDestParent}
                label="Clone destination folder"
              />
            </div>

            {/* Repository grid */}
            {reposQuery.isLoading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs font-mono text-[var(--text-muted)]">
                <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
                Loading your GitHub repositories…
              </div>
            ) : filtered.length === 0 ? (
              <div className="py-12 text-center text-xs text-[var(--text-muted)] rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                No repositories match your current filter.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filtered.map((repo) => {
                  const linkedId =
                    linkedProjectByRepo.get(repo.full_name.toLowerCase()) ||
                    linkedProjectByRepo.get(repo.name.toLowerCase());
                  const isCloning = cloningRepoId === repo.id;
                  return (
                    <div
                      key={repo.id}
                      className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between gap-3 hover:border-[var(--border-strong)] transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => void openExternalUrl(repo.html_url)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold font-mono text-[var(--text-primary)] hover:text-[var(--accent)] truncate cursor-pointer text-left"
                          >
                            <span className="truncate">{repo.full_name}</span>
                            <ExternalLink className="w-3 h-3 shrink-0 opacity-60" />
                          </button>
                          <span className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-muted)]">
                            {repo.private ? <Lock className="w-2.5 h-2.5" /> : <Globe className="w-2.5 h-2.5" />}
                            {repo.private ? 'private' : 'public'}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs text-[var(--text-secondary)] line-clamp-2 m-0 min-h-[2rem]">
                          {repo.description || 'No description provided.'}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]/60">
                        <div className="flex items-center gap-2.5 text-[10.5px] font-mono text-[var(--text-muted)]">
                          {repo.language && <span>{repo.language}</span>}
                          <span>{repo.default_branch}</span>
                          {repo.stargazers_count > 0 && (
                            <span className="inline-flex items-center gap-0.5">
                              <Star className="w-3 h-3" />
                              {repo.stargazers_count}
                            </span>
                          )}
                        </div>

                        {linkedId ? (
                          <button
                            type="button"
                            onClick={() => onOpenProject(linkedId, 'github')}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--accent)]/40 bg-[var(--accent)]/10 text-[var(--accent)] hover:bg-[var(--accent)]/20 transition-colors cursor-pointer"
                          >
                            <FolderGit2 className="w-3 h-3" />
                            Open Project
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isCloning}
                            onClick={() => void handleCloneAndOpen(repo)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50 transition-colors cursor-pointer"
                          >
                            {isCloning ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Download className="w-3 h-3" />
                            )}
                            {isCloning ? 'Cloning…' : 'Clone & Open'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
