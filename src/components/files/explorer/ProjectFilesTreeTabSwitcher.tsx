import React from 'react';
import { Folder, GitCompare, Search } from 'lucide-react';
import { ProjectWorkspaceFilesController } from '../../../hooks/files/useProjectWorkspaceFiles';

interface ProjectFilesTreeTabSwitcherProps {
  sidebarTab: 'files' | 'search' | 'changes';
  setSidebarTab: React.Dispatch<React.SetStateAction<'files' | 'search' | 'changes'>>;
  hasGatewayRoot: boolean;
  isLocalMode: boolean;
  searchFiles: ProjectWorkspaceFilesController['searchFiles'];
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  mergedChanges: ProjectWorkspaceFilesController['mergedChanges'];
}

/** Segmented Files | Search | Changes switcher of ProjectFilesTree. */
export const ProjectFilesTreeTabSwitcher: React.FC<ProjectFilesTreeTabSwitcherProps> = ({
  sidebarTab,
  setSidebarTab,
  hasGatewayRoot,
  isLocalMode,
  searchFiles,
  searchInputRef,
  mergedChanges,
}) => {
  return (
  <div className="flex items-center gap-0.5 p-0.5 mb-2 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
    <button
      type="button"
      onClick={() => setSidebarTab('files')}
      className={`flex-1 flex items-center justify-center gap-1 py-1 text-[11px] font-medium rounded-[calc(var(--radius-sm)-2px)] transition-colors whitespace-nowrap ${
        sidebarTab === 'files'
          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
      }`}
    >
      <Folder className="w-3 h-3" style={{ color: 'var(--icon-folder)' }} />
      <span>Files</span>
    </button>
    {hasGatewayRoot && !isLocalMode && searchFiles && (
      <button
        type="button"
        onClick={() => {
          setSidebarTab('search');
          requestAnimationFrame(() => searchInputRef.current?.focus());
        }}
        title="Global Find-in-Files (Cmd+Shift+F)"
        className={`flex-1 flex items-center justify-center gap-1 py-1 text-[11px] font-medium rounded-[calc(var(--radius-sm)-2px)] transition-colors whitespace-nowrap ${
          sidebarTab === 'search'
            ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
        }`}
      >
        <Search className="w-3 h-3 text-[var(--text-muted)]" />
        <span>Search</span>
      </button>
    )}
    <button
      type="button"
      onClick={() => setSidebarTab('changes')}
      className={`flex-1 flex items-center justify-center gap-1 py-1 text-[11px] font-medium rounded-[calc(var(--radius-sm)-2px)] transition-colors whitespace-nowrap ${
        sidebarTab === 'changes'
          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
      }`}
    >
      <GitCompare className="w-3 h-3" style={{ color: 'var(--icon-changes)' }} />
      <span>Changes</span>
      {mergedChanges.length > 0 && (
        <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
          {mergedChanges.length}
        </span>
      )}
    </button>
  </div>
  );
};
