import React from 'react';
import { Check, Copy, ExternalLink, GitBranch, Search, Shield } from 'lucide-react';
import type { ProjectGitHubBranch } from '../../lib/gateway';
import { openExternalUrl } from '../../lib/tauri';
import { BranchFilter, SectionTab } from '../../lib/projects/projectGitHubTabFilters';

interface ProjectGitHubTabBranchesSectionProps {
  section: SectionTab;
  setSection: (section: SectionTab) => void;
  branches: ProjectGitHubBranch[];
  filteredBranches: ProjectGitHubBranch[];
  protectedBranchCount: number;
  branchFilter: BranchFilter;
  setBranchFilter: (filter: BranchFilter) => void;
  branchSearch: string;
  setBranchSearch: (search: string) => void;
  copiedSha: string | null;
  handleCopySha: (sha: string) => void;
}

export const ProjectGitHubTabBranchesSection: React.FC<ProjectGitHubTabBranchesSectionProps> = ({
  section,
  setSection,
  branches,
  filteredBranches,
  protectedBranchCount,
  branchFilter,
  setBranchFilter,
  branchSearch,
  setBranchSearch,
  copiedSha,
  handleCopySha,
}) => (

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
);
