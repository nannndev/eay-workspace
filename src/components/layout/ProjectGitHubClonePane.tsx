import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Download, ExternalLink, GitBranch, Loader2, Lock, Search } from 'lucide-react';
import { GatewayConfig, GatewayProject } from '../../types/gateway';
import {
  cloneGitHubRepo,
  getGitHubStatus,
  GitHubRepoSummary,
  GitHubStatus,
  listGitHubRepos,
  type GatewayDirListing,
} from '../../lib/gateway';
import { gwKey } from '../../hooks/gateway/gatewayQueries';
import { GitHubConnectPanel } from '../projects/GitHubConnectPanel';
import { FolderBrowserInput } from '../ui/FolderBrowserInput';

interface ProjectGitHubClonePaneProps {
  config: GatewayConfig;
  listDirs: (path?: string) => Promise<GatewayDirListing>;
  existingProjects?: GatewayProject[];
  onOpenExistingProject?: (projectId: string) => void;
  onCloned: () => void;
}

export const ProjectGitHubClonePane: React.FC<ProjectGitHubClonePaneProps> = ({
  config,
  listDirs,
  existingProjects = [],
  onOpenExistingProject,
  onCloned,
}) => {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState('');
  const [selectedRepo, setSelectedRepo] = useState<GitHubRepoSummary | null>(null);
  const [destParent, setDestParent] = useState('');
  const [cloning, setCloning] = useState(false);
  const [error, setError] = useState('');

  // Keep listDirs in a ref so inline parent callbacks never re-trigger effects or cause blinking.
  const listDirsRef = useRef(listDirs);
  listDirsRef.current = listDirs;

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
    listDirsRef.current()
      .then((dir) => {
        if (active && dir.path) setDestParent((prev) => prev || dir.path);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [config.baseUrl]);

  const handleStatusChange = (next: GitHubStatus) => {
    queryClient.setQueryData(gwKey(config, 'githubStatus'), next);
    if (next.connected) {
      void queryClient.invalidateQueries({ queryKey: gwKey(config, 'githubRepos') });
    } else {
      queryClient.removeQueries({ queryKey: gwKey(config, 'githubRepos') });
      setSelectedRepo(null);
    }
  };

  const repos = reposQuery.data?.repos ?? [];
  const filtered = query.trim()
    ? repos.filter(
        (r) =>
          r.full_name.toLowerCase().includes(query.trim().toLowerCase()) ||
          (r.description || '').toLowerCase().includes(query.trim().toLowerCase())
      )
    : repos;

  const existingCloneProject = useMemo(() => {
    if (!selectedRepo) return null;
    const norm = (s?: string | null) =>
      (s || '').trim().replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
    const targetPath = destParent.trim()
      ? norm(`${destParent.trim().replace(/[\\/]+$/, '')}/${selectedRepo.name}`)
      : '';
    return (
      existingProjects.find(
        (p) =>
          (targetPath && norm(p.root) === targetPath) ||
          norm(p.name) === selectedRepo.name.toLowerCase()
      ) || null
    );
  }, [selectedRepo, destParent, existingProjects]);

  const handleClone = async () => {
    if (!selectedRepo || !destParent.trim()) return;
    setCloning(true);
    setError('');
    try {
      await cloneGitHubRepo(config, {
        full_name: selectedRepo.full_name,
        destination_parent: destParent.trim(),
        folder_name: selectedRepo.name,
        create_project: true,
      });
      await queryClient.invalidateQueries({ queryKey: gwKey(config, 'projects') });
      onCloned();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clone repository.');
    } finally {
      setCloning(false);
    }
  };

  if (statusQuery.isLoading && !statusQuery.data) {
    return (
      <div className="py-8 flex items-center justify-center gap-2 text-xs font-mono text-[var(--text-muted)]">
        <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
        Checking GitHub connection…
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      <GitHubConnectPanel
        config={config}
        status={statusQuery.data ?? null}
        onStatusChange={handleStatusChange}
        compact
      />

      {isConnected && (
        <>
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter your GitHub repositories…"
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="max-h-52 overflow-y-auto rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] divide-y divide-[var(--border-subtle)]/60">
            {reposQuery.isLoading ? (
              <div className="py-6 flex items-center justify-center gap-2 text-xs font-mono text-[var(--text-muted)]">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" />
                Loading repositories…
              </div>
            ) : reposQuery.isError ? (
              <div className="py-6 px-3 text-center text-xs text-rose-500">
                {reposQuery.error instanceof Error
                  ? reposQuery.error.message
                  : 'Failed to load repositories.'}
              </div>
            ) : filtered.length === 0 ? (
              <div className="py-6 text-center text-xs text-[var(--text-muted)]">
                No matching repositories found.
              </div>
            ) : (
              filtered.map((repo) => {
                const isSelected = selectedRepo?.id === repo.id;
                return (
                  <button
                    key={repo.id}
                    type="button"
                    onClick={() => setSelectedRepo(repo)}
                    className={`w-full text-left px-3 py-2 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--accent)]/12 text-[var(--text-primary)]'
                        : 'hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono font-medium text-[var(--text-primary)] truncate flex items-center gap-1.5">
                        <GitBranch className="w-3 h-3 text-[var(--accent)] shrink-0" />
                        {repo.full_name}
                      </span>
                      <span className="shrink-0 inline-flex items-center gap-1 text-[10px] font-mono text-[var(--text-muted)]">
                        {repo.private && <Lock className="w-2.5 h-2.5" />}
                        {repo.language || repo.default_branch}
                      </span>
                    </div>
                    {repo.description && (
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)] truncate m-0">
                        {repo.description}
                      </p>
                    )}
                  </button>
                );
              })
            )}
          </div>

          <div>
            <FolderBrowserInput
              config={config}
              value={destParent}
              onChange={setDestParent}
              label="Clone into parent folder"
            />
            {selectedRepo && destParent.trim() && (
              <p className="mt-1 text-[10.5px] font-mono text-[var(--text-muted)] truncate m-0">
                Destination: {destParent.trim().replace(/\/$/, '')}/{selectedRepo.name}
              </p>
            )}
            {existingCloneProject && (
              <div className="mt-2 p-2.5 rounded-[var(--radius-sm)] border border-amber-500/40 bg-amber-500/10 flex items-center justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0 text-xs">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                  <span className="text-[var(--text-primary)]">
                    Project <span className="font-mono font-medium">{existingCloneProject.name}</span> already exists at this repo/folder.
                  </span>
                </div>
                {onOpenExistingProject && (
                  <button
                    type="button"
                    onClick={() => onOpenExistingProject(existingCloneProject.id)}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-[var(--radius-sm)] bg-amber-500 text-black hover:opacity-90 cursor-pointer"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Open Existing</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {error && <p className="text-xs text-rose-500 m-0">{error}</p>}

          <div className="flex justify-end pt-1">
            <button
              type="button"
              disabled={cloning || !selectedRepo || !destParent.trim()}
              onClick={() => void handleClone()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg,#fff)] hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
            >
              {cloning ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Cloning…</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" />
                  <span>Clone &amp; Create Project</span>
                </>
              )}
            </button>
          </div>
        </>
      )}
    </div>
  );
};
