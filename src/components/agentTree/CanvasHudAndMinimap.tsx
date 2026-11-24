import React, { useRef } from 'react';
import {
  ArrowDownUp,
  ArrowLeftRight,
  Crosshair,
  FoldVertical,
  Maximize2,
  Minus,
  Plus,
  UnfoldVertical,
} from 'lucide-react';
import { computeTidyLayout, LayoutOrientation } from '../../lib/agentTree/layout';

interface CanvasHudAndMinimapProps {
  camera: { x: number; y: number; zoom: number };
  viewportSize: { w: number; h: number };
  layout: ReturnType<typeof computeTidyLayout>;
  orientation: LayoutOrientation;
  selectedNodeId: string | null;
  inspectorOpen: boolean;
  hasCollapsedBranches: boolean;
  onZoomDelta: (delta: number) => void;
  onResetZoom: () => void;
  onFitToView: () => void;
  onFocusSelected: (nodeId: string) => void;
  onToggleCollapseAll: () => void;
  onToggleOrientation: () => void;
  onPanToWorldPoint: (worldX: number, worldY: number, dragging?: boolean) => void;
}

const MINIMAP_W = 168;
const MINIMAP_H = 104;

export const CanvasHudAndMinimap: React.FC<CanvasHudAndMinimapProps> = ({
  camera,
  viewportSize,
  layout,
  orientation,
  selectedNodeId,
  inspectorOpen,
  hasCollapsedBranches,
  onZoomDelta,
  onResetZoom,
  onFitToView,
  onFocusSelected,
  onToggleCollapseAll,
  onToggleOrientation,
  onPanToWorldPoint,
}) => {
  const minimapDraggingRef = useRef(false);
  const miniScale = Math.min(
    (MINIMAP_W - 12) / Math.max(1, layout.bounds.width),
    (MINIMAP_H - 12) / Math.max(1, layout.bounds.height)
  );
  const miniOffsetX = (MINIMAP_W - layout.bounds.width * miniScale) / 2;
  const miniOffsetY = (MINIMAP_H - layout.bounds.height * miniScale) / 2;

  const panFromMinimapEvent = (
    e: React.PointerEvent<SVGSVGElement>,
    dragging: boolean
  ) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - rect.left - miniOffsetX;
    const my = e.clientY - rect.top - miniOffsetY;
    const worldX = mx / Math.max(0.001, miniScale);
    const worldY = my / Math.max(0.001, miniScale);
    onPanToWorldPoint(worldX, worldY, dragging);
  };

  return (
    <>
      {/* Floating Bottom-Left Camera & Layout HUD */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className="absolute bottom-4 left-4 z-20 flex items-center gap-2 flex-wrap"
      >
        <div className="flex items-center gap-0.5 p-1 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 backdrop-blur-sm shadow-lg">
          <button
            type="button"
            onClick={() => onZoomDelta(-0.14)}
            title="Zoom out (-)"
            aria-label="Zoom out"
            className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onResetZoom}
            title="Reset zoom to 100% (0)"
            className="px-2 py-1 text-[11px] font-mono tabular-nums text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] rounded-[var(--radius-sm)] cursor-pointer"
          >
            {Math.round(camera.zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => onZoomDelta(0.14)}
            title="Zoom in (+)"
            aria-label="Zoom in"
            className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-4 bg-[var(--border-subtle)] mx-0.5" />
          <button
            type="button"
            onClick={onFitToView}
            title="Fit tree to view (F or double-click canvas)"
            aria-label="Fit tree to view"
            className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          {selectedNodeId && (
            <button
              type="button"
              onClick={() => onFocusSelected(selectedNodeId)}
              title="Center camera on selected node"
              className="p-1.5 rounded-[var(--radius-sm)] text-[var(--accent)] hover:bg-[var(--bg-hover)]"
            >
              <Crosshair className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onToggleCollapseAll}
            title={hasCollapsedBranches ? 'Expand all branches' : 'Collapse sub-branches'}
            className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            {hasCollapsedBranches ? (
              <UnfoldVertical className="w-3.5 h-3.5" />
            ) : (
              <FoldVertical className="w-3.5 h-3.5" />
            )}
          </button>
          <div className="w-px h-4 bg-[var(--border-subtle)] mx-0.5" />
          <button
            type="button"
            onClick={onToggleOrientation}
            title="Switch Vertical / Horizontal tree layout"
            className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] whitespace-nowrap"
          >
            {orientation === 'vertical' ? (
              <ArrowLeftRight className="w-3.5 h-3.5" />
            ) : (
              <ArrowDownUp className="w-3.5 h-3.5" />
            )}
            <span>{orientation === 'vertical' ? 'Horizontal' : 'Vertical'}</span>
          </button>
        </div>
      </div>

      {/* Interactive Spatial Minimap (Bottom-Right) */}
      {!inspectorOpen && layout.nodes.length > 1 && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="hidden md:block absolute bottom-4 right-4 z-20 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 backdrop-blur-sm p-1 shadow-lg"
        >
          <svg
            width={MINIMAP_W}
            height={MINIMAP_H}
            onPointerDown={(e) => {
              e.stopPropagation();
              minimapDraggingRef.current = true;
              e.currentTarget.setPointerCapture?.(e.pointerId);
              panFromMinimapEvent(e, false);
            }}
            onPointerMove={(e) => {
              if (!minimapDraggingRef.current) return;
              e.stopPropagation();
              panFromMinimapEvent(e, true);
            }}
            onPointerUp={(e) => {
              minimapDraggingRef.current = false;
              e.currentTarget.releasePointerCapture?.(e.pointerId);
            }}
            onPointerCancel={() => {
              minimapDraggingRef.current = false;
            }}
            className="cursor-pointer block touch-none"
            aria-label="Tree minimap — click or drag to pan"
          >
            {layout.edges.map((edge) => (
              <line
                key={edge.id}
                x1={miniOffsetX + (edge.from.x + edge.from.width / 2) * miniScale}
                y1={miniOffsetY + (edge.from.y + edge.from.height / 2) * miniScale}
                x2={miniOffsetX + (edge.to.x + edge.to.width / 2) * miniScale}
                y2={miniOffsetY + (edge.to.y + edge.to.height / 2) * miniScale}
                stroke="var(--border-strong)"
                strokeWidth="1"
              />
            ))}
            {layout.nodes.map((p) => {
              const fill =
                p.node.state === 'approval'
                  ? '#f59e0b'
                  : p.node.state === 'working' || p.node.state === 'root'
                  ? 'var(--accent)'
                  : p.node.state === 'completed'
                  ? '#22c55e'
                  : 'var(--text-muted)';
              return (
                <rect
                  key={p.node.id}
                  x={miniOffsetX + p.x * miniScale}
                  y={miniOffsetY + p.y * miniScale}
                  width={Math.max(4, p.width * miniScale)}
                  height={Math.max(3, p.height * miniScale)}
                  rx="2"
                  fill={fill}
                  opacity={p.node.state === 'idle' ? 0.45 : 0.9}
                />
              );
            })}
            <rect
              x={miniOffsetX + (-camera.x / camera.zoom) * miniScale}
              y={miniOffsetY + (-camera.y / camera.zoom) * miniScale}
              width={(viewportSize.w / camera.zoom) * miniScale}
              height={(viewportSize.h / camera.zoom) * miniScale}
              fill="var(--accent)"
              fillOpacity="0.08"
              stroke="var(--accent)"
              strokeWidth="1"
              rx="2"
            />
          </svg>
        </div>
      )}
    </>
  );
};
