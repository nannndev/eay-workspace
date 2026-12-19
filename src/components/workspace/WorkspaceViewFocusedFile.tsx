import React, { Suspense, lazy } from 'react';
import { LayoutPanelLeft, MessageSquare } from 'lucide-react';
import { CanvasArtifact } from '../../types/gateway';
import { ProjectWorkspaceFilesController } from '../../hooks/files/useProjectWorkspaceFiles';
import { detectLanguage } from '../../lib/files/codeHighlighter';
import { isSupportedCsvFile, isSupportedImageFile } from '../../lib/files/filePreviewTypes';
import { OpenEditorFile, renderFileIcon } from '../../lib/files/fileIcons';
import { SplitPlacement, WorkspaceLeafPane } from '../../lib/workspace/layout/workspaceLayout';

const FileEditorView = lazy(() =>
  import('../files/FileEditorView').then((m) => ({ default: m.FileEditorView }))
);

interface WorkspaceViewFocusedFileProps {
  focusedActiveFile: OpenEditorFile;
  workspaceFiles: ProjectWorkspaceFilesController;
  focusedPane: WorkspaceLeafPane;
  totalPanes: number;
  focusChatTabForPrompt: () => void;
  handleToggleSplitLayout: () => void;
  setSplitLayoutVisible: React.Dispatch<React.SetStateAction<boolean>>;
  handleOpenFileInPane: (paneId: string, filePath: string, preferDiff?: boolean) => void;
  handleSplitPane: (paneId: string, placement: SplitPlacement) => void;
  handleOpenArtifact: (art: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
  handleSendFileToChat: (payload: { prompt: string; title?: string }) => void;
}

/** Single-file view shown when the split layout manager is hidden and the focused tab is a file. */
export const WorkspaceViewFocusedFile: React.FC<WorkspaceViewFocusedFileProps> = ({
  focusedActiveFile,
  workspaceFiles,
  focusedPane,
  totalPanes,
  focusChatTabForPrompt,
  handleToggleSplitLayout,
  setSplitLayoutVisible,
  handleOpenFileInPane,
  handleSplitPane,
  handleOpenArtifact,
  handleSendFileToChat,
}) => (
  <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden bg-[var(--bg-canvas)]">
    <div className="shrink-0 h-9 px-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 text-[11.5px]">
      <div className="flex items-center gap-2 min-w-0">
        {renderFileIcon(focusedActiveFile.path, 'w-3.5 h-3.5 shrink-0')}
        <span className="font-mono text-[var(--text-primary)] truncate">
          {focusedActiveFile.path}
        </span>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={focusChatTabForPrompt}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap cursor-pointer"
        >
          <MessageSquare className="w-3 h-3 text-[var(--accent)]" />
          <span>Chat</span>
        </button>
        <button
          type="button"
          onClick={handleToggleSplitLayout}
          aria-pressed={false}
          aria-label="Toggle multi-pane split layout"
          title="Show multi-pane split layout manager"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[11px] font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap cursor-pointer"
        >
          <LayoutPanelLeft className="w-3 h-3 text-[var(--text-muted)]" />
          <span>Split Layout</span>
          {totalPanes > 1 && (
            <span className="text-[9.5px] text-[var(--accent)] tabular-nums">
              {totalPanes}
            </span>
          )}
        </button>
      </div>
    </div>
    <Suspense
      fallback={
        <div className="flex-1 flex items-center justify-center text-xs font-mono text-[var(--text-muted)]">
          Loading file…
        </div>
      }
    >
      <FileEditorView
        activeFile={focusedActiveFile}
        isSplitPane={false}
        viewMode={
          workspaceFiles.fileViewModes[focusedActiveFile.path] ||
          (isSupportedImageFile(focusedActiveFile.path, focusedActiveFile.mimeType) ||
          isSupportedCsvFile(focusedActiveFile.path, focusedActiveFile.mimeType) ||
          detectLanguage(focusedActiveFile.path).previewKind === 'markdown'
            ? 'preview'
            : 'code')
        }
        onViewModeChange={(mode) =>
          workspaceFiles.setFileViewMode(focusedActiveFile.path, mode)
        }
        changes={workspaceFiles.mergedChanges}
        projectName={workspaceFiles.displayTitle}
        dirs={workspaceFiles.dirs}
        onEnsureDirLoaded={workspaceFiles.ensureDirLoaded}
        onSelectFile={(path, preferDiff) =>
          handleOpenFileInPane(focusedPane.id, path, preferDiff)
        }
        onReloadFile={(path) => void workspaceFiles.reloadFile(path)}
        onUpdateDraft={workspaceFiles.updateDraft}
        onRevertDraft={workspaceFiles.revertDraft}
        onSaveFile={workspaceFiles.saveFile}
        onSplitWithChat={() => {
          setSplitLayoutVisible(true);
          handleSplitPane(focusedPane.id, 'right');
        }}
        onOpenInCanvas={handleOpenArtifact}
        onSendToChat={handleSendFileToChat}
      />
    </Suspense>
  </div>
);
