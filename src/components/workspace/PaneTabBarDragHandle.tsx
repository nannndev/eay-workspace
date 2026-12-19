import React from 'react';
import { useDraggable } from '@dnd-kit/core';
import { GripVertical } from 'lucide-react';
import { WorkspaceLeafPane } from '../../lib/workspace/layout/workspaceLayout';
import { WorkspaceDndActiveData, makePaneHandleDndId } from '../../lib/workspace/layout/workspaceDnd';

interface PaneDragHandleProps {
  pane: WorkspaceLeafPane;
}
export const PaneDragHandle: React.FC<PaneDragHandleProps> = ({ pane }) => {
  const activeTab =
    pane.tabs.find((t) => t.id === pane.activeTabId) || pane.tabs[0] || null;

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: makePaneHandleDndId(pane.id),
    data: {
      kind: 'pane-handle',
      paneId: pane.id,
      tabCount: pane.tabs.length,
      activeTab,
    } satisfies WorkspaceDndActiveData,
  });

  return (
    <button
      ref={setNodeRef}
      type="button"
      {...attributes}
      {...listeners}
      aria-label="Drag pane to swap"
      title="Drag onto another split pane to swap positions"
      className={`h-6 w-5 -ml-0.5 rounded-[var(--radius-sm)] inline-flex items-center justify-center shrink-0 cursor-grab active:cursor-grabbing touch-none transition-colors ${
        isDragging
          ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
      }`}
    >
      <GripVertical className="w-3.5 h-3.5" />
    </button>
  );
};
