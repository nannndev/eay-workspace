import React, { useState } from 'react';
import { Search } from 'lucide-react';
import { ProjectSearchMatch } from '../../../lib/gateway';

interface ExplorerSearchTabProps {
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  searchFiles?: (
    query: string,
    caseInsensitive?: boolean
  ) => Promise<{ matches: ProjectSearchMatch[]; truncated: boolean }>;
  onOpenFile: (path: string, options?: { preferDiff?: boolean; activateTab?: boolean }) => Promise<void>;
}

export const ExplorerSearchTab: React.FC<ExplorerSearchTabProps> = ({
  searchInputRef,
  searchFiles,
  onOpenFile,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchCaseSensitive, setSearchCaseSensitive] = useState(false);
  const [searchMatches, setSearchMatches] = useState<ProjectSearchMatch[]>([]);
  const [searchTruncated, setSearchTruncated] = useState(false);
  const [searchingFiles, setSearchingFiles] = useState(false);

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!searchFiles || !searchQuery.trim()) return;
          setSearchingFiles(true);
          try {
            const res = await searchFiles(searchQuery.trim(), !searchCaseSensitive);
            setSearchMatches(res.matches);
            setSearchTruncated(res.truncated);
          } finally {
            setSearchingFiles(false);
          }
        }}
        className="shrink-0 mb-2 flex items-center gap-1"
      >
        <div className="relative flex-1 min-w-0">
          <Search className="w-3 h-3 text-[var(--text-muted)] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search across files..."
            className="w-full pl-6 pr-2 py-1 text-[11px] rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
          />
        </div>
        <button
          type="button"
          onClick={() => setSearchCaseSensitive((v) => !v)}
          title={searchCaseSensitive ? 'Case-sensitive ON' : 'Case-sensitive OFF'}
          className={`px-1.5 py-1 rounded-[var(--radius-sm)] text-[10.5px] font-mono border cursor-pointer shrink-0 ${
            searchCaseSensitive
              ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
              : 'bg-[var(--bg-canvas)] text-[var(--text-muted)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
          }`}
        >
          Aa
        </button>
        <button
          type="submit"
          disabled={searchingFiles || !searchQuery.trim()}
          className="px-2 py-1 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] text-[10.5px] font-medium disabled:opacity-40 cursor-pointer shrink-0"
        >
          {searchingFiles ? '…' : 'Find'}
        </button>
      </form>
      <div className="flex-1 min-h-0 overflow-y-auto space-y-1">
        {searchingFiles ? (
          <div className="py-6 text-center text-[11px] font-mono text-[var(--text-muted)]">
            Searching project…
          </div>
        ) : searchMatches.length === 0 ? (
          <div className="py-6 px-2 text-center text-[11px] text-[var(--text-muted)]">
            {searchQuery.trim()
              ? 'Press Enter to search across all project files.'
              : 'Global Find-in-Files (Cmd+Shift+F). Skips node_modules, .git, target, dist.'}
          </div>
        ) : (
          <>
            <div className="px-1 text-[10px] font-mono text-[var(--text-muted)]">
              {searchMatches.length} match{searchMatches.length === 1 ? '' : 'es'}
              {searchTruncated ? ' (truncated)' : ''}
            </div>
            {searchMatches.map((m, idx) => (
              <button
                key={`${m.path}:${m.line}:${idx}`}
                type="button"
                onClick={() => void onOpenFile(m.path, { preferDiff: false, activateTab: true })}
                title={`${m.path}:${m.line}`}
                className="w-full text-left px-2 py-1.5 rounded-[var(--radius-sm)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-1.5 min-w-0">
                  <span className="text-[11px] font-medium text-[var(--text-primary)] truncate">
                    {m.path}
                  </span>
                  <span className="font-mono text-[9.5px] text-[var(--accent)] shrink-0">
                    :{m.line}
                  </span>
                </div>
                <div className="font-mono text-[10px] text-[var(--text-muted)] truncate mt-0.5">
                  {m.text}
                </div>
              </button>
            ))}
          </>
        )}
      </div>
    </div>
  );
};
