import React, { useRef, useState } from 'react';
import { useDrag, useDrop } from 'react-dnd';
import { Columns2, MessageSquare, X } from 'lucide-react';
import { ProjectWorkspaceFilesController } from '../../hooks/files/useProjectWorkspaceFiles';
import { OpenEditorFile, renderFileIcon } from '../../lib/files/fileIcons';
import {
  DND_ITEM_TYPES,
  TreeEntryDragItem,
  WorkspaceTabDragItem,
} from '../../lib/files/dndTypes';
import { SafeDndProvider } from '../ui/SafeDndProvider';
import { NAME_PRIVACY_CLASS } from '../../lib/ui/privacy';

interface WorkspaceTabBarProps {
  sessionTitle: string;
  isStreaming: boolean;
  workspaceFiles: ProjectWorkspaceFilesController;
  activeFileTab: OpenEditorFile | null;
  onSplitFile?: (path: string) => void;
}

interface DraggableFileTabProps {
  file: OpenEditorFile;
  isSelected: boolean;
  isSplitDocked: boolean;
  workspaceFiles: ProjectWorkspaceFilesController;
  onSplitFile?: (path: string) => void;
}

const DraggableFileTab: React.FC<DraggableFileTabProps> = ({
  file,
  isSelected,
  isSplitDocked,
  workspaceFiles,
  onSplitFile,
}) => {
  const tabRef = useRef<HTMLDivElement | null>(null);
  const [dropEdge, setDropEdge] = useState<'before' | 'after' | null>(null);

  const fileName = file.path.split('/').pop() || file.path;
  const isDirty = !file.isBinary && file.draftContent !== file.diskContent;
  const chg = workspaceFiles.changeByPath.get(file.path);

  const [{ isDragging }, dragRef] = useDrag(
    () => ({
      type: DND_ITEM_TYPES.WORKSPACE_TAB,
      item: (): WorkspaceTabDragItem => ({
        type: DND_ITEM_TYPES.WORKSPACE_TAB,
        path: file.path,
      }),
      collect: (monitor) => ({
        isDragging: monitor.isDragging(),
      }),
    }),
    [file.path]
  );

  const [{ isOver }, dropRef] = useDrop(
    () => ({
      accept: [DND_ITEM_TYPES.WORKSPACE_TAB, DND_ITEM_TYPES.TREE_ENTRY],
      canDrop: (item: WorkspaceTabDragItem | TreeEntryDragItem) => {
        if (item.type === DND_ITEM_TYPES.TREE_ENTRY) {
          return !item.isDir;
        }
        return item.path !== file.path;
      },
      hover: (item: WorkspaceTabDragItem | TreeEntryDragItem, monitor) => {
        if (item.type === DND_ITEM_TYPES.WORKSPACE_TAB && item.path === file.path) {
          setDropEdge(null);
          return;
        }
        const rect = tabRef.current?.getBoundingClientRect();
        const clientOffset = monitor.getClientOffset();
        if (!rect || !clientOffset) {
          setDropEdge('before');
          return;
        }
        const midX = rect.left + rect.width / 2;
        setDropEdge(clientOffset.x >= midX ? 'after' : 'before');
      },
      drop: (item: WorkspaceTabDragItem | TreeEntryDragItem, monitor) => {
        const rect = tabRef.current?.getBoundingClientRect();
        const clientOffset = monitor.getClientOffset();
        const edge: 'before' | 'after' =
          rect && clientOffset && clientOffset.x >= rect.left + rect.width / 2
            ? 'after'
            : 'before';
        setDropEdge(null);

        if (item.type === DND_ITEM_TYPES.WORKSPACE_TAB) {
          if (item.path !== file.path) {
            workspaceFiles.reorderFileTabs?.(item.path, file.path, edge);
          }
          return;
        }

        if (item.type === DND_ITEM_TYPES.TREE_ENTRY && !item.isDir) {
          void workspaceFiles
            .openFile(item.path, { preferDiff: false, activateTab: true })
            .then(() => {
              if (item.path !== file.path) {
                workspaceFiles.reorderFileTabs?.(item.path, file.path, edge);
              }
            });
        }
      },
      collect: (monitor) => ({
        isOver: monitor.isOver({ shallow: true }) && monitor.canDrop(),
      }),
    }),
    [file.path, workspaceFiles]
  );

  const attachRef = (node: HTMLDivElement | null) => {
    tabRef.current = node;
    dragRef(dropRef(node));
  };

  const activeEdge = isOver ? dropEdge || 'before' : null;

  return (
    <div
      ref={attachRef}
      role="tab"
      aria-selected={isSelected}
      data-tab-path={file.path}
      data-drop-edge={activeEdge || undefined}
      title={isSplitDocked ? `${file.path} (docked beside Chat · drag to reorder)` : `${file.path} · Drag to reorder`}
      onAuxClick={(e) => {
        if (e.button === 1) {
          e.preventDefault();
          workspaceFiles.closeFileTab(file.path);
        }
      }}
      className={`group relative h-7 pl-2.5 pr-1 rounded-[var(--radius-sm)] text-[11.5px] inline-flex items-center gap-1 transition-colors shrink-0 max-w-[225px] select-none cursor-grab active:cursor-grabbing ${
        isDragging ? 'opacity-40' : 'opacity-100'
      } ${
        isSelected
          ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] font-medium border border-[var(--border-subtle)] shadow-2xs'
          : isSplitDocked
          ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium border border-[var(--accent)]/40'
          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
      }`}
    >
      {/* VS Code style vertical drop insertion indicator */}
      {activeEdge === 'before' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -left-[3px] top-1 bottom-1 w-[2px] rounded-full bg-[var(--accent)] z-20"
        />
      )}
      {activeEdge === 'after' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-[3px] top-1 bottom-1 w-[2px] rounded-full bg-[var(--accent)] z-20"
        />
      )}

      <button
        type="button"
        onClick={() => workspaceFiles.selectWorkspaceTab(file.path)}
        className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer"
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
          className={`p-0.5 rounded transition-opacity cursor-pointer ${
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
        className={`p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-opacity cursor-pointer ${
          isSelected || isSplitDocked
            ? 'opacity-80 hover:opacity-100'
            : 'opacity-0 group-hover:opacity-100'
        }`}
      >
        <X className="w-3 h-3" />
      </button>
    </div>
  );
};

const WorkspaceTabBarInner: React.FC<WorkspaceTabBarProps> = ({
  sessionTitle,
  isStreaming,
  workspaceFiles,
  activeFileTab,
  onSplitFile,
}) => {
  const openFileTabs = workspaceFiles.openFiles;

  // Allow dropping a tree file onto empty tab bar space to open it
  const [{ isOverBar }, barDropRef] = useDrop(
    () => ({
      accept: [DND_ITEM_TYPES.TREE_ENTRY],
      canDrop: (item: TreeEntryDragItem) => !item.isDir,
      drop: (item: TreeEntryDragItem, monitor) => {
        if (monitor.didDrop() || item.isDir) return;
        void workspaceFiles.openFile(item.path, { preferDiff: false, activateTab: true });
      },
      collect: (monitor) => ({
        isOverBar: monitor.isOver({ shallow: true }) && monitor.canDrop(),
      }),
    }),
    [workspaceFiles]
  );

  if (openFileTabs.length === 0) return null;

  return (
    <div
      ref={(node) => {
        barDropRef(node);
      }}
      role="tablist"
      aria-label="Workspace tabs"
      className={`shrink-0 h-9 px-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center gap-1 overflow-x-auto transition-colors ${
        isOverBar ? 'bg-[var(--accent-soft)]/40' : ''
      }`}
    >
      {/* Pinned Chat Tab */}
      <button
        type="button"
        role="tab"
        aria-selected={!activeFileTab}
        onClick={() => workspaceFiles.selectWorkspaceTab('chat')}
        className={`h-7 px-2.5 rounded-[var(--radius-sm)] text-[11.5px] inline-flex items-center gap-1.5 transition-colors shrink-0 max-w-[190px] cursor-pointer ${
          !activeFileTab
            ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] font-medium border border-[var(--border-subtle)] shadow-2xs'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
        }`}
      >
        <MessageSquare className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" />
        <span className={`truncate ${NAME_PRIVACY_CLASS}`}>{sessionTitle || 'Chat'}</span>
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

      {/* Open Project File Tabs (drag & drop reorderable like VS Code) */}
      {openFileTabs.map((file) => (
        <DraggableFileTab
          key={file.path}
          file={file}
          isSelected={activeFileTab?.path === file.path}
          isSplitDocked={workspaceFiles.splitFilePath === file.path}
          workspaceFiles={workspaceFiles}
          onSplitFile={onSplitFile}
        />
      ))}

      {openFileTabs.length > 1 && (
        <button
          type="button"
          onClick={workspaceFiles.closeAllFileTabs}
          title="Close all file tabs"
          className="ml-auto px-2 h-6 rounded text-[10.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] shrink-0 whitespace-nowrap cursor-pointer"
        >
          Close tabs
        </button>
      )}
    </div>
  );
};

export const WorkspaceTabBar: React.FC<WorkspaceTabBarProps> = (props) => (
  <SafeDndProvider>
    <WorkspaceTabBarInner {...props} />
  </SafeDndProvider>
);
