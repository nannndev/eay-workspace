import React from 'react';
import { Search, X } from 'lucide-react';
import { ProjectWorkspaceFilesController } from '../../../hooks/files/useProjectWorkspaceFiles';
import { TreeFilterResults } from './gitStatusVisuals';

interface ProjectFilesTreeQuickFindProps {
  filterQuery: string;
  setFilterQuery: React.Dispatch<React.SetStateAction<string>>;
  q: string;
  sidebarTab: 'files' | 'search' | 'changes';
  searchResults: TreeFilterResults;
  filteredChanges: ProjectWorkspaceFilesController['mergedChanges'];
  openFile: ProjectWorkspaceFilesController['openFile'];
}

/** Quick-find search bar of ProjectFilesTree. */
export const ProjectFilesTreeQuickFind: React.FC<ProjectFilesTreeQuickFindProps> = ({
  filterQuery,
  setFilterQuery,
  q,
  sidebarTab,
  searchResults,
  filteredChanges,
  openFile,
}) => {
  return (
    <div className="relative mb-2">
      <Search
        className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
        style={{ color: filterQuery ? 'var(--icon-search)' : 'var(--text-muted)' }}
      />
      <input
        type="search"
        role="searchbox"
        value={filterQuery}
        onChange={(e) => setFilterQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && filterQuery) {
            e.preventDefault();
            setFilterQuery('');
          } else if (e.key === 'Enter' && q) {
            if (sidebarTab === 'files' && searchResults.matchedFilePaths.length > 0) {
              e.preventDefault();
              void openFile(searchResults.matchedFilePaths[0], {
                preferDiff: false,
                activateTab: true,
              });
            } else if (sidebarTab === 'changes' && filteredChanges.length > 0) {
              e.preventDefault();
              void openFile(filteredChanges[0].path, {
                preferDiff: true,
                activateTab: true,
              });
            }
          }
        }}
        aria-label={
          sidebarTab === 'files'
            ? 'Quick-find files and folders'
            : 'Quick-find changed files'
        }
        placeholder={
          sidebarTab === 'files' ? 'Quick-find files & folders...' : 'Quick-find changes...'
        }
        className={`w-full pl-7 py-1 text-[11px] rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--border-strong)] [&::-webkit-search-cancel-button]:hidden ${
          filterQuery ? 'pr-12' : 'pr-2.5'
        }`}
      />
      {filterQuery && (
        <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
          <span
            aria-live="polite"
            className="font-mono text-[10px] tabular-nums text-[var(--text-muted)] px-1"
            title={
              sidebarTab === 'files'
                ? `${searchResults.directMatches.size} matching items`
                : `${filteredChanges.length} matching changes`
            }
          >
            {sidebarTab === 'files'
              ? searchResults.directMatches.size
              : filteredChanges.length}
          </span>
          <button
            type="button"
            onClick={() => setFilterQuery('')}
            aria-label="Clear quick-find"
            title="Clear quick-find (Esc)"
            className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  );
};
