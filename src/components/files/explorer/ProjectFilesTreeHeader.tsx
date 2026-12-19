import React from 'react';
import {
  ArrowLeftRight,
  FilePlus,
  FolderPlus,
  FolderUp,
  Minimize2,
  RefreshCw,
} from 'lucide-react';
import { ProjectWorkspaceFilesController } from '../../../hooks/files/useProjectWorkspaceFiles';
import { ExplorerFsActionState } from './gitStatusVisuals';
import { NAME_PRIVACY_CLASS } from '../../../lib/ui/privacy';

interface ProjectFilesTreeHeaderProps {
  displayTitle: string;
  localFolderName: ProjectWorkspaceFilesController['localFolderName'];
  hasGatewayRoot: boolean;
  isLocalMode: boolean;
  createFile: ProjectWorkspaceFilesController['createFile'];
  createFolder: ProjectWorkspaceFilesController['createFolder'];
  expanded: Set<string>;
  collapseAllDirs: () => void;
  loadingRoot: boolean;
  refreshingChanges: boolean;
  sidebarTab: 'files' | 'search' | 'changes';
  setSidebarTab: React.Dispatch<React.SetStateAction<'files' | 'search' | 'changes'>>;
  setFsAction: React.Dispatch<React.SetStateAction<ExplorerFsActionState | null>>;
  folderInputRef: React.RefObject<HTMLInputElement | null>;
  handleRefreshAll: () => void;
  side: 'left' | 'right';
  onSwapSidebars?: () => void;
}

/** Header of ProjectFilesTree: project title and quick actions. */
export const ProjectFilesTreeHeader: React.FC<ProjectFilesTreeHeaderProps> = ({
  displayTitle,
  localFolderName,
  hasGatewayRoot,
  isLocalMode,
  createFile,
  createFolder,
  expanded,
  collapseAllDirs,
  loadingRoot,
  refreshingChanges,
  sidebarTab,
  setSidebarTab,
  setFsAction,
  folderInputRef,
  handleRefreshAll,
  side,
  onSwapSidebars,
}) => {
  return (
  <div className="flex items-center justify-between gap-1.5 px-1 pb-2">
    <span
      className={`text-[11px] font-medium text-[var(--text-primary)] truncate ${NAME_PRIVACY_CLASS}`}
      title={localFolderName ? `Local folder: ${localFolderName}` : displayTitle}
    >
      {displayTitle}
    </span>
    <div className="flex items-center gap-0.5 shrink-0">
      {hasGatewayRoot && !isLocalMode && createFile && (
        <button
          type="button"
          onClick={() => {
            setSidebarTab('files');
            setFsAction({ kind: 'new_file', basePath: '', value: '' });
          }}
          title="New File"
          aria-label="New file"
          className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
        >
          <FilePlus className="w-3 h-3" />
        </button>
      )}
      {hasGatewayRoot && !isLocalMode && createFolder && (
        <button
          type="button"
          onClick={() => {
            setSidebarTab('files');
            setFsAction({ kind: 'new_folder', basePath: '', value: '' });
          }}
          title="New Folder"
          aria-label="New folder"
          className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
        >
          <FolderPlus className="w-3 h-3" />
        </button>
      )}
      <button
        type="button"
        onClick={() => folderInputRef.current?.click()}
        title="Open a local folder in browser"
        aria-label="Open local folder"
        className="p-1 rounded-[var(--radius-sm)] hover:bg-[var(--bg-hover)] transition-colors"
        style={{ color: 'var(--icon-folder)' }}
      >
        <FolderUp className="w-3 h-3" />
      </button>
      {sidebarTab === 'files' && expanded.size > 0 && (
        <button
          type="button"
          onClick={collapseAllDirs}
          title="Collapse all folders"
          aria-label="Collapse all folders"
          className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
        >
          <Minimize2 className="w-3 h-3" />
        </button>
      )}
      {hasGatewayRoot && !isLocalMode && (
        <button
          type="button"
          onClick={handleRefreshAll}
          title="Refresh files & changes"
          aria-label="Refresh files and changes"
          className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
        >
          <RefreshCw
            className={`w-3 h-3 ${loadingRoot || refreshingChanges ? 'animate-spin' : ''}`}
          />
        </button>
      )}
      {onSwapSidebars && (
        <button
          type="button"
          onClick={onSwapSidebars}
          title={
            side === 'left'
              ? 'Swap sidebars (move files to right & main sidebar to left)'
              : 'Swap sidebars (move files to left & main sidebar to right)'
          }
          aria-label={
            side === 'left'
              ? 'Move files sidebar to right'
              : 'Move files sidebar to left'
          }
          className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
        >
          <ArrowLeftRight className="w-3 h-3" />
        </button>
      )}
    </div>
  </div>
  );
};
