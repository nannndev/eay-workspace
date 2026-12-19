import { Suspense, lazy } from 'react';
import type { useResizablePanel } from '../../hooks/ui/useResizablePanel';
import type { ProjectWorkspaceFilesController } from '../../hooks/files/useProjectWorkspaceFiles';
import type { GatewayProject } from '../../types/gateway';
import { ResizeHandle } from '../ui/ResizeHandle';

const ProjectFilesTree = lazy(() =>
  import('../files/explorer/ProjectFilesTree').then((m) => ({ default: m.ProjectFilesTree }))
);

interface AppFilesExplorerProps {
  sidebarsSwapped: boolean;
  filesSidebarSide: 'left' | 'right';
  filesResize: ReturnType<typeof useResizablePanel>;
  workspaceFiles: ProjectWorkspaceFilesController;
  sendFileToChat: (payload: { prompt: string; title?: string }) => void;
  openProjectModal: (editing: GatewayProject | null) => void;
  toggleSwapSidebars: () => void;
}

/** Files explorer side panel of the App shell, with its resize handle on the inner edge. */
export function AppFilesExplorer({
  sidebarsSwapped,
  filesSidebarSide,
  filesResize,
  workspaceFiles,
  sendFileToChat,
  openProjectModal,
  toggleSwapSidebars,
}: AppFilesExplorerProps) {
  return (
    <>
      {!sidebarsSwapped && (
        <ResizeHandle
          orientation="vertical"
          isDragging={filesResize.isDragging}
          {...filesResize.handleProps}
          label="Resize files explorer (double-click to reset)"
        />
      )}
      <aside
        style={{ width: filesResize.size }}
        data-resizing={filesResize.isDragging ? 'true' : undefined}
        data-files-side={filesSidebarSide}
        className={`workspace-files-aside shrink-0 bg-[var(--bg-surface)] p-2.5 flex flex-col min-h-0 ${
          sidebarsSwapped
            ? 'border-r border-[var(--border-subtle)]'
            : 'border-l border-[var(--border-subtle)]'
        }`}
      >
        <Suspense
          fallback={
            <div className="p-3 text-xs font-mono text-[var(--text-muted)]">
              Loading explorer…
            </div>
          }
        >
          <ProjectFilesTree
            controller={workspaceFiles}
            onSendToChat={sendFileToChat}
            onOpenProjectModal={() => openProjectModal(null)}
            side={filesSidebarSide}
            onSwapSidebars={toggleSwapSidebars}
          />
        </Suspense>
      </aside>
      {sidebarsSwapped && (
        <ResizeHandle
          orientation="vertical"
          isDragging={filesResize.isDragging}
          {...filesResize.handleProps}
          label="Resize files explorer (double-click to reset)"
        />
      )}
    </>
  );
}
