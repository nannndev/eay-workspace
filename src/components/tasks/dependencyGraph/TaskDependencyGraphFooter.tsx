import React from 'react';
import { Link2, Unlink, X } from 'lucide-react';
import { ProjectTaskRecord } from '../../../types/tasks';
import { DagEdgeLayout } from '../../../lib/tasks/dagLayout';
import { LayoutPresetOption } from '../../../lib/tasks/taskDependencyGraphConstants';

interface TaskDependencyGraphFooterProps {
  linkSourceTask: ProjectTaskRecord | null | undefined;
  linkBusy: boolean;
  setLinkSourceId: React.Dispatch<React.SetStateAction<string | null>>;
  selectedEdge: (DagEdgeLayout & { pathD: string }) | null;
  taskById: Map<string, ProjectTaskRecord>;
  onRemoveDependency?: (taskId: string, blockerId: string) => Promise<void>;
  handleRemoveSelectedEdge: () => Promise<void>;
  setSelectedEdgeId: React.Dispatch<React.SetStateAction<string | null>>;
  isForceMode: boolean;
  activePresetMeta: LayoutPresetOption;
}

export const TaskDependencyGraphFooter: React.FC<TaskDependencyGraphFooterProps> = ({
  linkSourceTask,
  linkBusy,
  setLinkSourceId,
  selectedEdge,
  taskById,
  onRemoveDependency,
  handleRemoveSelectedEdge,
  setSelectedEdgeId,
  isForceMode,
  activePresetMeta,
}) => {
  return (
    <>
      {/* Bottom Contextual Bar: Link Creation Mode or Selected Edge Inspector */}
      {linkSourceTask && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 px-3.5 py-2 rounded-[10px] bg-[var(--bg-elevated)] border border-[#38bdf8]/60 shadow-xl text-[12px]">
          <Link2 className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
          <span className="text-[var(--text-primary)]">
            Click a downstream task that{' '}
            <span className="font-mono font-semibold">{linkSourceTask.key}</span> blocks
          </span>
          <button
            type="button"
            disabled={linkBusy}
            onClick={() => setLinkSourceId(null)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <X className="w-3 h-3" />
            Cancel
          </button>
        </div>
      )}

      {!linkSourceTask && selectedEdge && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 px-3.5 py-2 rounded-[10px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] shadow-xl text-[12px]">
          <span className="font-mono font-semibold text-[var(--text-primary)]">
            {taskById.get(selectedEdge.fromId)?.key || selectedEdge.fromId}
          </span>
          <span
            className="text-[11px] font-medium"
            style={{
              color: selectedEdge.resolved ? 'var(--status-ok)' : 'var(--status-warn)',
            }}
          >
            {selectedEdge.resolved ? 'resolved →' : 'blocks →'}
          </span>
          <span className="font-mono font-semibold text-[var(--text-primary)]">
            {taskById.get(selectedEdge.toId)?.key || selectedEdge.toId}
          </span>

          {onRemoveDependency && (
            <button
              type="button"
              disabled={linkBusy}
              onClick={handleRemoveSelectedEdge}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11px] font-medium text-[var(--status-err)] hover:bg-[rgba(239,68,68,0.12)] disabled:opacity-40"
            >
              <Unlink className="w-3 h-3" />
              Remove link
            </button>
          )}
          <button
            type="button"
            onClick={() => setSelectedEdgeId(null)}
            className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            aria-label="Close edge inspector"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Subtle Bottom-Left Interaction Hint */}
      {!linkSourceTask && !selectedEdge && (
        <div className="pointer-events-none absolute bottom-3 left-4 z-10 text-[10.5px] font-mono text-[var(--text-muted)] opacity-80">
          {isForceMode
            ? `${activePresetMeta.label} force · Drag nodes to arrange · Scroll to zoom · Drag canvas to pan`
            : 'Scroll to zoom · Drag canvas to pan · Hover node to trace lineage'}
        </div>
      )}
    </>
  );
};
