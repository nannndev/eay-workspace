import React, { useCallback, useMemo } from 'react';
import { Link2, Maximize2, X, ZoomIn, ZoomOut } from 'lucide-react';
import {
  CORTEX_KIND_META,
  CortexGraphData,
  CortexGraphNode,
  CortexLayoutMode,
  CortexNodeKind,
} from '../../../lib/projects/cortexModel';
import {
  buildCurvedEdgePath,
  nodeRadius,
} from '../../../lib/projects/projectCortexCanvasLayout';
import { useProjectCortexCanvasLayout } from '../../../hooks/projects/useProjectCortexCanvasLayout';
import { ProjectCortexCanvasBackdrop } from './ProjectCortexCanvasBackdrop';

interface ProjectCortexCanvasProps {
  graph: CortexGraphData;
  layoutMode: CortexLayoutMode;
  selectedNodeId: string | null;
  searchQuery: string;
  activeKinds: Set<CortexNodeKind> | null;
  minStrength: number;
  linkSourceId: string | null;
  onSelectNode: (nodeId: string | null) => void;
  onCompleteLink: (sourceId: string, targetId: string) => void;
  onCancelLink: () => void;
}

export const ProjectCortexCanvas: React.FC<ProjectCortexCanvasProps> = ({
  graph,
  layoutMode,
  selectedNodeId,
  searchQuery,
  activeKinds,
  minStrength,
  linkSourceId,
  onSelectNode,
  onCompleteLink,
  onCancelLink,
}) => {
  const {
    containerRef,
    svgRef,
    viewportRef,
    hoveredId,
    setHoveredId,
    zoomScale,
    positions,
    fitToView,
    zoomBy,
    handleNodePointerDown,
  } = useProjectCortexCanvasLayout(graph, layoutMode);


  // Neighbor map for synaptic hover/selection tracing
  const focusId = hoveredId || selectedNodeId;
  const connectedIds = useMemo(() => {
    if (!focusId) return null;
    const set = new Set<string>([focusId]);
    for (const e of graph.edges) {
      if (e.source === focusId) set.add(e.target);
      if (e.target === focusId) set.add(e.source);
    }
    return set;
  }, [focusId, graph.edges]);

  const query = searchQuery.trim().toLowerCase();

  const matchesFilter = useCallback(
    (node: CortexGraphNode) => {
      if (node.kind === 'nucleus') return true;
      if (node.strength < minStrength) return false;
      if (activeKinds && activeKinds.size > 0 && !activeKinds.has(node.kind)) return false;
      if (query) {
        const hay = `${node.title} ${node.subtitle || ''} ${node.content} ${node.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    },
    [activeKinds, minStrength, query]
  );

  const linkSourceNode = linkSourceId
    ? graph.nodes.find((n) => n.id === linkSourceId) || null
    : null;

  return (
    <div
      ref={containerRef}
      className="relative flex-1 min-h-0 overflow-hidden bg-[var(--bg-canvas)] select-none"
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 48%, color-mix(in srgb, var(--accent-secondary) 8%, transparent) 0%, transparent 62%), radial-gradient(circle, var(--border-subtle) 1px, transparent 1px)',
        backgroundSize: '100% 100%, 24px 24px',
      }}
    >
      {/* Ambient orbital, nucleus pulse, and synaptic flow keyframes */}
      <style>{`
        @keyframes cortex-ring-drift {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes cortex-ring-drift-rev {
          from { transform: rotate(360deg); }
          to { transform: rotate(0deg); }
        }
        @keyframes cortex-nucleus-breathe {
          0%, 100% { transform: scale(1); opacity: 0.22; }
          50% { transform: scale(1.16); opacity: 0.36; }
        }
        @keyframes cortex-synapse-dash {
          to { stroke-dashoffset: -20; }
        }
        .cortex-orbit-cw { animation: cortex-ring-drift 110s linear infinite; }
        .cortex-orbit-ccw { animation: cortex-ring-drift-rev 150s linear infinite; }
        .cortex-nucleus-halo { animation: cortex-nucleus-breathe 3.8s ease-in-out infinite; }
        .cortex-synapse-active {
          stroke-dasharray: 6 4;
          animation: cortex-synapse-dash 0.8s linear infinite;
        }
      `}</style>

      {/* Interactive D3 SVG Canvas */}
      <svg
        ref={svgRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        role="img"
        aria-label="Project Cortex memory constellation"
        onClick={() => {
          if (linkSourceId) {
            onCancelLink();
          } else {
            onSelectNode(null);
          }
        }}
      >
        <defs>
          <filter id="cortex-glow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <radialGradient id="cortex-core-grad" cx="35%" cy="35%" r="70%">
            <stop offset="0%" stopColor="var(--accent-secondary)" stopOpacity="0.95" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.88" />
          </radialGradient>
        </defs>

        <g ref={viewportRef}>
          {/* Subtle Orbital Backdrop Rings (Constellation & Orbit modes) */}
          <ProjectCortexCanvasBackdrop layoutMode={layoutMode} />

          {/* Synaptic Curved Edges */}
          <g className="cortex-edges">
            {graph.edges.map((edge) => {
              const sPos = positions.get(edge.source);
              const tPos = positions.get(edge.target);
              if (!sPos || !tPos) return null;

              const isFocusEdge =
                Boolean(focusId) && (edge.source === focusId || edge.target === focusId);

              const srcNode = graph.nodes.find((n) => n.id === edge.source);
              const dstNode = graph.nodes.find((n) => n.id === edge.target);
              const bothVisible =
                (!srcNode || matchesFilter(srcNode)) && (!dstNode || matchesFilter(dstNode));

              const curve =
                edge.kind === 'core' ? 0.06 : edge.kind === 'manual' ? -0.18 : 0.16;
              const d = buildCurvedEdgePath(sPos.x, sPos.y, tPos.x, tPos.y, curve);

              const stroke =
                edge.kind === 'manual'
                  ? '#38bdf8'
                  : edge.kind === 'dependency'
                    ? 'var(--status-warn)'
                    : edge.kind === 'semantic'
                      ? 'var(--accent-secondary)'
                      : 'var(--border-strong)';

              const baseOpacity =
                edge.kind === 'core' ? 0.24 : edge.kind === 'semantic' ? 0.45 : 0.65;
              const opacity = !bothVisible
                ? 0.05
                : focusId
                  ? isFocusEdge
                    ? 0.92
                    : 0.08
                  : baseOpacity;

              const midX = (sPos.x + tPos.x) / 2;
              const midY = (sPos.y + tPos.y) / 2;

              return (
                <g key={edge.id} className="pointer-events-none">
                  <path
                    d={d}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={isFocusEdge ? 2.2 : edge.kind === 'core' ? 1.1 : 1.45}
                    strokeDasharray={
                      isFocusEdge ? undefined : edge.kind === 'dependency' ? '4 3' : undefined
                    }
                    strokeOpacity={opacity}
                    className={`transition-opacity duration-200 ${isFocusEdge ? 'cortex-synapse-active' : ''}`}
                  />
                  {isFocusEdge && edge.label && (
                    <text
                      x={midX}
                      y={midY - 6}
                      textAnchor="middle"
                      fill="var(--text-secondary)"
                      fontSize={9.5}
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    >
                      {edge.label}
                    </text>
                  )}
                </g>
              );
            })}
          </g>

          {/* Neural Nodes */}
          <g className="cortex-nodes">
            {graph.nodes.map((node) => {
              const pt = positions.get(node.id);
              if (!pt) return null;

              const meta = CORTEX_KIND_META[node.kind];
              const r = nodeRadius(node);
              const isCore = node.kind === 'nucleus';
              const isSelected = selectedNodeId === node.id;
              const isHovered = hoveredId === node.id;
              const isLinkSource = linkSourceId === node.id;
              const isMatch = matchesFilter(node);
              const isNeighbor = !connectedIds || connectedIds.has(node.id);

              const opacity =
                isLinkSource || isSelected
                  ? 1
                  : !isMatch
                    ? 0.14
                    : !isNeighbor
                      ? 0.22
                      : Math.max(0.55, node.strength);

              const displayTitle =
                node.title.length > 26 ? `${node.title.slice(0, 25)}…` : node.title;

              return (
                <g
                  key={node.id}
                  data-cortex-node="true"
                  data-node-id={node.id}
                  data-node-kind={node.kind}
                  data-pinned={node.pinned ? 'true' : 'false'}
                  transform={`translate(${pt.x}, ${pt.y})`}
                  style={{ opacity }}
                  className="cursor-pointer transition-opacity duration-150"
                  onPointerDown={(ev) => handleNodePointerDown(ev, node)}
                  onMouseEnter={() => setHoveredId(node.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    if (linkSourceId) {
                      if (linkSourceId !== node.id) {
                        onCompleteLink(linkSourceId, node.id);
                      } else {
                        onCancelLink();
                      }
                      return;
                    }
                    onSelectNode(node.id);
                  }}
                >
                  {/* Luminous Outer Halo for Core / Selected / Pinned */}
                  {(isCore || isSelected || isLinkSource || isHovered) && (
                    <circle
                      cx={0}
                      cy={0}
                      r={r + (isCore ? 14 : 9)}
                      fill={isLinkSource ? '#38bdf8' : meta.color}
                      fillOpacity={isSelected || isLinkSource ? 0.24 : 0.14}
                      filter={isCore || isSelected ? 'url(#cortex-glow)' : undefined}
                      className={isCore ? 'cortex-nucleus-halo' : undefined}
                    />
                  )}

                  {/* Pinned Orbit Ring */}
                  {!isCore && node.pinned && (
                    <circle
                      cx={0}
                      cy={0}
                      r={r + 4.5}
                      fill="none"
                      stroke={meta.color}
                      strokeWidth={1.3}
                      strokeOpacity={0.7}
                      strokeDasharray="3 2"
                    />
                  )}

                  {/* Main Node Body */}
                  <circle
                    cx={0}
                    cy={0}
                    r={r}
                    fill={isCore ? 'url(#cortex-core-grad)' : 'var(--bg-elevated)'}
                    stroke={
                      isLinkSource
                        ? '#38bdf8'
                        : isSelected
                          ? 'var(--text-primary)'
                          : meta.color
                    }
                    strokeWidth={isCore ? 2.2 : isSelected ? 2.2 : 1.7}
                  />

                  {/* Inner Core Dot / Token Ring */}
                  {isCore ? (
                    <>
                      <circle
                        cx={0}
                        cy={0}
                        r={r - 7}
                        fill="none"
                        stroke="var(--accent-fg)"
                        strokeOpacity={0.35}
                        strokeWidth={1}
                      />
                      <text
                        x={0}
                        y={4}
                        textAnchor="middle"
                        fill="var(--accent-fg)"
                        fontSize={13}
                        fontWeight={700}
                        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                      >
                        {node.title.slice(0, 2).toUpperCase()}
                      </text>
                    </>
                  ) : (
                    <circle
                      cx={0}
                      cy={0}
                      r={Math.max(4, r * 0.36)}
                      fill={meta.color}
                      fillOpacity={node.pinned ? 0.95 : 0.78}
                    />
                  )}

                  {/* Crisp Label Underneath Node */}
                  <text
                    x={0}
                    y={r + 16}
                    textAnchor="middle"
                    fill="var(--text-primary)"
                    fontSize={isCore ? 12.5 : 11}
                    fontWeight={isCore || isSelected || node.pinned ? 600 : 500}
                  >
                    {displayTitle}
                  </text>

                  {/* Unboxed Sub-Metadata Line */}
                  <text
                    x={0}
                    y={r + 29}
                    textAnchor="middle"
                    fill="var(--text-muted)"
                    fontSize={9.5}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    {isCore
                      ? `${graph.nodes.length - 1} nodes · ${graph.activeTokens.toLocaleString()} tok`
                      : `${meta.shortLabel} · ${node.tokens}t`}
                  </text>
                </g>
              );
            })}
          </g>
        </g>
      </svg>

      {/* Link Mode Prompt */}
      {linkSourceNode && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 px-3.5 py-2 rounded-[10px] bg-[var(--bg-elevated)] border border-[#38bdf8]/60 shadow-xl text-[12px]">
          <Link2 className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
          <span className="text-[var(--text-primary)]">
            Click another node to link with{' '}
            <span className="font-semibold">{linkSourceNode.title}</span>
          </span>
          <button
            type="button"
            onClick={onCancelLink}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <X className="w-3 h-3" />
            Cancel
          </button>
        </div>
      )}

      {/* Bottom-Right Zoom & Fit Controls */}
      <div className="absolute bottom-3.5 right-4 z-20 inline-flex items-center gap-1 px-2 py-1 rounded-[9px] bg-[var(--bg-elevated)]/92 border border-[var(--border-subtle)] backdrop-blur-md shadow-sm text-[11px]">
        <button
          type="button"
          onClick={() => zoomBy(0.8)}
          className="p-1 rounded-[5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          aria-label="Zoom out"
          title="Zoom out"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <span className="w-10 text-center font-mono tabular-nums text-[var(--text-muted)]">
          {Math.round(zoomScale * 100)}%
        </span>
        <button
          type="button"
          onClick={() => zoomBy(1.25)}
          className="p-1 rounded-[5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          aria-label="Zoom in"
          title="Zoom in"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <div className="h-3.5 w-px bg-[var(--border-subtle)] mx-0.5" />
        <button
          type="button"
          onClick={() => fitToView(true)}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          aria-label="Fit constellation to view"
          title="Fit all nodes"
        >
          <Maximize2 className="w-3 h-3" />
          <span>Fit</span>
        </button>
      </div>

      {/* Bottom-Left Subtle Legend / Interaction Hint */}
      <div className="pointer-events-none absolute bottom-4 left-4 z-10 text-[10.5px] font-mono text-[var(--text-muted)] opacity-80">
        Drag nodes · Scroll to zoom · Click any node to inspect or pin to context
      </div>
    </div>
  );
};
