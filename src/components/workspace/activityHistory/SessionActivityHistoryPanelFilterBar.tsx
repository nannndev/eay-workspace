import React from 'react';
import { Search, X } from 'lucide-react';
import { WorkspaceMode } from '../../../types/gateway';
import { MODE_LABELS } from '../../../lib/workspace/activityHistory/sessionActivityHistoryPanelOptions';

export interface SessionActivityHistoryPanelFilterBarProps {
  searchQuery: string;
  setSearchQuery: React.Dispatch<React.SetStateAction<string>>;
  modeFilter: 'all' | WorkspaceMode;
  setModeFilter: React.Dispatch<React.SetStateAction<'all' | WorkspaceMode>>;
}

/** Fullscreen search & mode filter bar. */
export const SessionActivityHistoryPanelFilterBar: React.FC<SessionActivityHistoryPanelFilterBarProps> = ({
  searchQuery,
  setSearchQuery,
  modeFilter,
  setModeFilter,
}) => {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 p-2.5 rounded-[var(--radius-base)] bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
      <div className="flex items-center gap-2 flex-1 min-w-[220px]">
        <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 ml-1" />
        <input
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Filter sessions by title, prompt snippet, or mode…"
          className="flex-1 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="flex items-center gap-1">
        {(['all', 'vibe', 'research', 'writing', 'general'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setModeFilter(m)}
            className={`px-2.5 py-1 rounded-[var(--radius-sm)] text-[11px] font-medium transition-colors cursor-pointer ${
              modeFilter === m
                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            {m === 'all' ? 'All Modes' : MODE_LABELS[m]}
          </button>
        ))}
      </div>
    </div>
  );
};
