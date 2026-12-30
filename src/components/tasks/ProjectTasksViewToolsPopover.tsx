import React from 'react';
import { Download, FolderGit2, GitBranch, RefreshCw, Zap } from 'lucide-react';
import { AnchoredPopover } from '../ui/AnchoredPopover';
import { GatewayProject } from '../../types/gateway';
import { ProjectGitHubDetectedRepo } from '../../lib/gateway/github';
import { useProjectTasksGitHubPull } from '../../hooks/tasks/useProjectTasksGitHubPull';
import { formatRelativeTaskTime, useProjectTasks } from '../../hooks/tasks/useProjectTasks';

type ProjectTasksApi = ReturnType<typeof useProjectTasks>;

interface ProjectTasksViewToolsPopoverProps {
  toolsMenuOpen: boolean;
  toolsAnchorRef: React.RefObject<HTMLButtonElement | null>;
  setToolsMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  toggleAutoRun: () => Promise<void>;
  autoRunEnabled: boolean;
  unassignedReady: number;
  githubPull: ReturnType<typeof useProjectTasksGitHubPull>;
  githubRepos: ProjectGitHubDetectedRepo[];
  githubConnected: boolean;
  isSyncingGitHub: boolean;
  handleSyncGitHub: (target?: { repo: string; target_repo?: string } | 'all') => Promise<void>;
  project: GatewayProject;
  isExportingFootprint: boolean;
  handleExportFootprint: () => Promise<void>;
  refetch: ProjectTasksApi['refetch'];
  isFetching: boolean;
}

export const ProjectTasksViewToolsPopover: React.FC<ProjectTasksViewToolsPopoverProps> = ({
  toolsMenuOpen,
  toolsAnchorRef,
  setToolsMenuOpen,
  toggleAutoRun,
  autoRunEnabled,
  unassignedReady,
  githubPull,
  githubRepos,
  githubConnected,
  isSyncingGitHub,
  handleSyncGitHub,
  project,
  isExportingFootprint,
  handleExportFootprint,
  refetch,
  isFetching,
}) => {
  return (
    <AnchoredPopover
      open={toolsMenuOpen}
      anchorRef={toolsAnchorRef}
      onClose={() => setToolsMenuOpen(false)}
      width={268}
      ariaLabel="Task workflow actions"
    >
      <div className="p-2 space-y-1.5 text-[12px]">
        {/* Auto-run Frontier */}
        <button
          type="button"
          onClick={toggleAutoRun}
          className="w-full flex items-start justify-between gap-2 px-2.5 py-2 rounded-[7px] text-left hover:bg-[var(--bg-hover)] transition-colors"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
              <Zap
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: autoRunEnabled ? 'var(--status-ok)' : 'var(--text-muted)' }}
              />
              Auto-run Frontier
            </div>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-snug">
              When you approve a ticket, the next ready tickets with an agent start on their own.
            </p>
            {autoRunEnabled && unassignedReady > 0 && (
              <p className="text-[11px] text-[var(--status-warn)] mt-0.5 leading-snug">
                {unassignedReady} ready ticket{unassignedReady > 1 ? 's have' : ' has'} no agent and
                will be skipped. Select them in the list view to assign one.
              </p>
            )}
          </div>
          <span
            className={`shrink-0 text-[10.5px] font-mono font-semibold mt-0.5 ${
              autoRunEnabled ? 'text-[var(--status-ok)]' : 'text-[var(--text-muted)]'
            }`}
          >
            {autoRunEnabled ? 'ON' : 'OFF'}
          </span>
        </button>

        <div className="border-t border-[var(--border-subtle)]/70 my-1" />

        {/* GitHub Sync section */}
        {githubRepos.length === 0 ? (
          <div className="px-2.5 py-1.5 text-[11px] text-[var(--text-muted)] flex items-center gap-2">
            <FolderGit2 className="w-3.5 h-3.5 shrink-0" />
            <span>Local SQLite only — no GitHub remote detected.</span>
          </div>
        ) : !githubConnected ? (
          <div className="px-2.5 py-1.5 text-[11px] text-[var(--text-muted)] flex items-center gap-2">
            <GitBranch className="w-3.5 h-3.5 shrink-0" />
            <span>
              Detected {githubRepos.length} repo{githubRepos.length > 1 ? 's' : ''} — connect
              GitHub to enable 2-way sync.
            </span>
          </div>
        ) : githubRepos.length === 1 ? (
          <button
            type="button"
            disabled={isSyncingGitHub}
            onClick={() => handleSyncGitHub()}
            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[7px] text-left hover:bg-[var(--bg-hover)] disabled:opacity-40"
          >
            <span className="inline-flex items-center gap-2 text-[var(--text-primary)] truncate">
              <RefreshCw
                className={`w-3.5 h-3.5 text-[var(--accent-secondary)] shrink-0 ${
                  isSyncingGitHub ? 'animate-spin' : ''
                }`}
              />
              <span className="truncate">Sync {githubRepos[0].full_name}</span>
            </span>
          </button>
        ) : (
          <div className="space-y-0.5">
            <div className="px-2.5 pt-1 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              GitHub 2-Way Sync
            </div>
            <button
              type="button"
              disabled={isSyncingGitHub}
              onClick={() => handleSyncGitHub('all')}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[7px] text-left text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[var(--status-ok)] shrink-0" />
              <span>Sync all ({githubRepos.length} repos)</span>
            </button>
            {githubRepos.map((r) => (
              <button
                key={r.path}
                type="button"
                disabled={isSyncingGitHub}
                onClick={() =>
                  handleSyncGitHub({
                    repo: r.full_name,
                    target_repo: r.path !== '.' ? r.path : undefined,
                  })
                }
                className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[7px] text-left text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40"
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <GitBranch className="w-3 h-3 text-[#38bdf8] shrink-0" />
                  <span className="truncate">{r.path}</span>
                </span>
                <span className="text-[10px] font-mono text-[var(--text-muted)] truncate max-w-[110px]">
                  {r.full_name}
                </span>
              </button>
            ))}
          </div>
        )}

        {(githubPull.pulledAt || githubPull.pullError) && (
          <p
            role="status"
            className={`px-2.5 text-[11px] leading-snug ${
              githubPull.pullError ? 'text-[var(--status-err)]' : 'text-[var(--text-muted)]'
            }`}
          >
            {githubPull.pullError
              ? `Could not check GitHub: ${githubPull.pullError.message}`
              : `Issues checked ${formatRelativeTaskTime(githubPull.pulledAt!)}`}
          </p>
        )}

        {/* Export .eay & Refresh */}
        {project.root && (
          <button
            type="button"
            disabled={isExportingFootprint}
            onClick={handleExportFootprint}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[7px] text-left text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            Export Markdown (.eay/tasks/)
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            refetch();
            setToolsMenuOpen(false);
          }}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[7px] text-left text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
        >
          <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${isFetching ? 'animate-spin' : ''}`} />
          Refresh board
        </button>

        <div className="border-t border-[var(--border-subtle)]/70 pt-2 px-2.5 pb-1 text-[10.5px] font-mono text-[var(--text-muted)] flex items-center justify-between">
          <span>N new · / search</span>
          <span>1–3 views</span>
        </div>
      </div>
    </AnchoredPopover>
  );
};
