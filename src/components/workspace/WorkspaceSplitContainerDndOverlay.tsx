import React from 'react';
import { useDroppable } from '@dnd-kit/core';
import { ArrowLeftRight, Move } from 'lucide-react';
import { WorkspaceLeafPane } from '../../lib/workspace/layout/workspaceLayout';
import {
  PaneDropZonePlacement,
  WorkspaceDndActiveData,
  WorkspaceDndOverData,
  makePaneZoneDndId,
} from '../../lib/workspace/layout/workspaceDnd';
import {
  DROP_OVERLAY_LABEL,
  DROP_OVERLAY_POSITION,
} from '../../lib/workspace/layout/workspaceSplitContainerDropOverlay';

interface PaneDroppableZoneProps {
  paneId: string;
  placement: PaneDropZonePlacement;
  className: string;
  children?: React.ReactNode;
}

const PaneDroppableZone: React.FC<PaneDroppableZoneProps> = ({
  paneId,
  placement,
  className,
  children,
}) => {
  const { setNodeRef } = useDroppable({
    id: makePaneZoneDndId(paneId, placement),
    data: {
      kind: 'pane-zone',
      paneId,
      placement,
    } satisfies WorkspaceDndOverData,
  });

  return (
    <div
      ref={setNodeRef}
      data-dnd-zone={placement}
      data-dnd-pane={paneId}
      className={className}
    >
      {children}
    </div>
  );
};

interface PaneSpatialDndOverlayProps {
  pane: WorkspaceLeafPane;
  activeDndItem: WorkspaceDndActiveData;
  overDndTarget?: WorkspaceDndOverData | null;
  swapModifierActive: boolean;
}

/**
 * Mounted ONLY while a dnd-kit drag is active so idle panes stay lightweight.
 * Exposes explicit Move, Swap, and 4-way Split docking targets via dnd-kit `useDroppable`.
 */
export const PaneSpatialDndOverlay: React.FC<PaneSpatialDndOverlayProps> = ({
  pane,
  activeDndItem,
  overDndTarget,
  swapModifierActive,
}) => {
  const isSamePane = activeDndItem.paneId === pane.id;

  // Prevent no-op self-split when dragging the sole tab of this pane
  if (
    activeDndItem.kind === 'pane-tab' &&
    isSamePane &&
    pane.tabs.length <= 1
  ) {
    return null;
  }

  // Dragging a pane grip onto itself is a no-op
  if (activeDndItem.kind === 'pane-handle' && isSamePane) {
    return null;
  }

  const activeZone: PaneDropZonePlacement | null =
    overDndTarget?.kind === 'pane-zone' && overDndTarget.paneId === pane.id
      ? overDndTarget.placement
      : null;

  // Full-pane swap mode when dragging another pane's grip handle
  if (activeDndItem.kind === 'pane-handle') {
    const isOverSwap = activeZone === 'swap';
    return (
      <div className="absolute inset-0 z-30">
        <PaneDroppableZone
          paneId={pane.id}
          placement="swap"
          className={`absolute inset-2 rounded-[var(--radius-sm)] border-2 border-dashed flex items-center justify-center transition-all duration-100 ${
            isOverSwap
              ? 'border-[var(--accent)] bg-[var(--accent-soft)]/80 backdrop-blur-[1px]'
              : 'border-[var(--border-strong)]/70 bg-[var(--bg-canvas)]/35'
          }`}
        >
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-sm)] border text-xs font-mono font-medium shadow-sm transition-colors ${
              isOverSwap
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                : 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border-[var(--border-strong)]'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>Swap Panes</span>
          </span>
        </PaneDroppableZone>
      </div>
    );
  }

  // Tab drag: expose 4 edge split targets + cross-pane Move & Swap targets
  const showCrossPaneCenter = !isSamePane;
  const activePreviewPlacement = activeZone;
  const previewLabel =
    activePreviewPlacement === 'center' && swapModifierActive
      ? 'Swap Sessions'
      : activePreviewPlacement === 'swap'
      ? 'Swap Sessions'
      : activePreviewPlacement
      ? DROP_OVERLAY_LABEL[activePreviewPlacement]
      : null;

  return (
    <div className="absolute inset-0 z-30">
      {/* Visual spatial preview highlight */}
      {activePreviewPlacement && (
        <div
          aria-hidden="true"
          data-drop-zone-preview={activePreviewPlacement}
          className={`pointer-events-none absolute z-10 rounded-[var(--radius-sm)] border-2 border-[var(--accent)] bg-[var(--accent-soft)]/70 backdrop-blur-[1px] flex items-center justify-center transition-all duration-100 ${DROP_OVERLAY_POSITION[activePreviewPlacement]}`}
        >
          {activePreviewPlacement !== 'swap' && previewLabel && (
            <span className="px-2.5 py-1 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[11px] font-mono font-medium text-[var(--text-primary)] shadow-sm inline-flex items-center gap-1.5">
              {activePreviewPlacement === 'center' && !swapModifierActive ? (
                <Move className="w-3 h-3 text-[var(--accent)]" />
              ) : activePreviewPlacement === 'center' && swapModifierActive ? (
                <ArrowLeftRight className="w-3 h-3 text-[var(--accent)]" />
              ) : null}
              <span>{previewLabel}</span>
            </span>
          )}
        </div>
      )}

      {/* Center Move target (cross-pane) */}
      {showCrossPaneCenter && (
        <PaneDroppableZone
          paneId={pane.id}
          placement="center"
          className="absolute inset-[22%] z-20"
        />
      )}

      {/* Dedicated Swap docking badge in cross-pane center */}
      {showCrossPaneCenter && pane.tabs.length > 0 && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
          <PaneDroppableZone
            paneId={pane.id}
            placement="swap"
            className={`pointer-events-auto px-3 py-1.5 rounded-[var(--radius-sm)] border text-[11px] font-mono font-medium shadow-md inline-flex items-center gap-1.5 transition-all duration-100 ${
              activeZone === 'swap'
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] scale-105'
                : 'bg-[var(--bg-elevated)]/95 text-[var(--text-primary)] border-[var(--border-strong)] opacity-90'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>Swap</span>
          </PaneDroppableZone>
        </div>
      )}

      {/* 4 Edge Split targets */}
      <PaneDroppableZone
        paneId={pane.id}
        placement="left"
        className="absolute inset-y-0 left-0 w-[22%] z-20"
      />
      <PaneDroppableZone
        paneId={pane.id}
        placement="right"
        className="absolute inset-y-0 right-0 w-[22%] z-20"
      />
      <PaneDroppableZone
        paneId={pane.id}
        placement="top"
        className="absolute inset-x-[22%] top-0 h-[22%] z-20"
      />
      <PaneDroppableZone
        paneId={pane.id}
        placement="bottom"
        className="absolute inset-x-[22%] bottom-0 h-[22%] z-20"
      />
    </div>
  );
};
