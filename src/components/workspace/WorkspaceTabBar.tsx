import React from 'react';
import { Columns2, MessageSquare, X } from 'lucide-react';
import { ProjectWorkspaceFilesController } from '../../hooks/files/useProjectWorkspaceFiles';
import { OpenEditorFile, renderFileIcon } from '../../lib/files/fileIcons';

interface WorkspaceTabBarProps {
  sessionTitle: string;
  isStreaming: boolean;
  workspaceFiles: ProjectWorkspaceFilesController;
  activeFileTab: OpenEditorFile | null;
  onSplitFile?: (path: string) => void;
}

export const WorkspaceTabBar: React.FC<WorkspaceTabBarProps> = ({
  sessionTitle,
  isStreaming,
  workspaceFiles,
  activeFileTab,
  onSplitFile,
}) => {
  const openFileTabs = workspaceFiles.openFiles;
  if (openFileTabs.length === 0) return null;

  return (
    <div
      role="tablist"
      aria-label="Workspace tabs"
      className="shrink-0 h-9 px-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center gap-1 overflow-x-auto"
    >
      {/* Pinned Chat Tab */}
      <button
        type="button"
        role="tab"
        aria-selected={!activeFileTab}
        onClick={() => workspaceFiles.selectWorkspaceTab('chat')}
        className={`h-7 px-2.5 rounded-[var(--radius-sm)] text-[11.5px] inline-flex items-center gap-1.5 transition-colors shrink-0 max-w-[190px] ${
          !activeFileTab
            ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] font-medium border border-[var(--border-subtle)] shadow-2xs'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
        }`}
      >
        <MessageSquare className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" />
        <span className="truncate">{sessionTitle || 'Chat'}</span>
        {isStreaming && activeFileTab && (
          <span
            title="Assistant streaming in Chat"
            className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0"
          />
        )}
      </button>

      <span
        aria-hidden="true"
        className="h-4 w-px bg-[var(--border-subtle)] mx-0.5 shrink-0"
      />

      {/* Open Project File Tabs */}
      {openFileTabs.map((file) => {
        const isSelected = activeFileTab?.path === file.path;
        const isSplitDocked = workspaceFiles.splitFilePath === file.path;
        const fileName = file.path.split('/').pop() || file.path;
        const isDirty = !file.isBinary && file.draftContent !== file.diskContent;
        const chg = workspaceFiles.changeByPath.get(file.path);
        return (
          <div
            key={file.path}
            role="tab"
            aria-selected={isSelected}
            title={isSplitDocked ? `${file.path} (docked beside Chat)` : file.path}
            onAuxClick={(e) => {
              if (e.button === 1) {
                e.preventDefault();
                workspaceFiles.closeFileTab(file.path);
              }
            }}
            className={`group h-7 pl-2.5 pr-1 rounded-[var(--radius-sm)] text-[11.5px] inline-flex items-center gap-1 transition-colors shrink-0 max-w-[225px] ${
              isSelected
                ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] font-medium border border-[var(--border-subtle)] shadow-2xs'
                : isSplitDocked
                ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium border border-[var(--accent)]/40'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <button
              type="button"
              onClick={() => workspaceFiles.selectWorkspaceTab(file.path)}
              className="flex items-center gap-1.5 min-w-0 flex-1 text-left"
            >
              {renderFileIcon(file.path, 'w-3.5 h-3.5 shrink-0')}
              <span className="truncate">{fileName}</span>
              {isDirty ? (
                <span title="Unsaved changes" className="text-[10px] text-amber-500 shrink-0">
                  ●
                </span>
              ) : chg ? (
                <span
                  className={`font-mono text-[9.5px] font-semibold shrink-0 ${
                    chg.status === 'A'
                      ? 'text-emerald-500'
                      : chg.status === 'D'
                      ? 'text-red-400'
                      : 'text-amber-500'
                  }`}
                >
                  {chg.status}
                </span>
              ) : null}
            </button>
            {onSplitFile && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (isSplitDocked) {
                    workspaceFiles.closeSplitFile?.();
                  } else {
                    onSplitFile(file.path);
                  }
                }}
                title={isSplitDocked ? 'Close split view' : 'Split beside Chat'}
                aria-label={isSplitDocked ? `Unsplit ${fileName}` : `Split ${fileName} beside Chat`}
                className={`p-0.5 rounded transition-opacity ${
                  isSplitDocked
                    ? 'text-[var(--accent)] opacity-100'
                    : isSelected
                    ? 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] opacity-75 hover:opacity-100'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] opacity-0 group-hover:opacity-100'
                }`}
              >
                <Columns2 className="w-3 h-3" />
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                workspaceFiles.closeFileTab(file.path);
              }}
              aria-label={`Close ${fileName}`}
              className={`p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-opacity ${
                isSelected || isSplitDocked
                  ? 'opacity-80 hover:opacity-100'
                  : 'opacity-0 group-hover:opacity-100'
              }`}
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        );
      })}

      {openFileTabs.length > 1 && (
        <button
          type="button"
          onClick={workspaceFiles.closeAllFileTabs}
          title="Close all file tabs"
          className="ml-auto px-2 h-6 rounded text-[10.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] shrink-0 whitespace-nowrap"
        >
          Close tabs
        </button>
      )}
    </div>
  );
};
