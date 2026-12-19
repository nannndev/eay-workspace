import React from 'react';
import { CortexCodeGraphEdge } from '../../../lib/gateway';
import {
  FilesGraphLayoutMode,
  LAYER_BANDS,
  RADIAL_RINGS,
  SimGraphNode,
  buildTrimmedCurvedEdge,
} from '../../../lib/projects/cortexFilesLayout';

interface CortexFilesGraphCanvasProps {
  svgRef: React.MutableRefObject<SVGSVGElement | null>;
  viewportRef: React.MutableRefObject<SVGGElement | null>;
  level: 'folder' | 'file';
  layoutMode: FilesGraphLayoutMode;
  visibleEdges: CortexCodeGraphEdge[];
  nodeMap: Map<string, SimGraphNode>;
  simNodes: SimGraphNode[];
  activeHighlight: string | null;
  connectedToHighlight: Set<string> | null;
  selectedFile: string | null;
  focus: string | undefined;
  hoveredPath: string | null;
  setHoveredPath: React.Dispatch<React.SetStateAction<string | null>>;
  zoomScale: number;
  handleNodePointerDown: (e: React.PointerEvent<SVGGElement>, node: SimGraphNode) => void;
  handleNodePointerMove: (e: React.PointerEvent<SVGGElement>) => void;
  handleNodePointerUp: (e: React.PointerEvent<SVGGElement>) => void;
  wasDraggedRef: React.MutableRefObject<boolean>;
  handleNodeClick: (node: SimGraphNode) => void;
  unpinNode: (id: string) => void;
  focusFile: (filePath: string) => void;
  handleNodeContextMenu: (e: React.MouseEvent, node: SimGraphNode) => void;
}

/** The SVG dependency graph: dot grid, layout guides, curved directed edges and halo nodes. */
export const CortexFilesGraphCanvas: React.FC<CortexFilesGraphCanvasProps> = ({
  svgRef,
  viewportRef,
  level,
  layoutMode,
  visibleEdges,
  nodeMap,
  simNodes,
  activeHighlight,
  connectedToHighlight,
  selectedFile,
  focus,
  hoveredPath,
  setHoveredPath,
  zoomScale,
  handleNodePointerDown,
  handleNodePointerMove,
  handleNodePointerUp,
  wasDraggedRef,
  handleNodeClick,
  unpinNode,
  focusFile,
  handleNodeContextMenu,
}) => {
  return (
    <svg
      ref={svgRef}
      role="img"
      aria-label={level === 'folder' ? 'Folder dependency graph' : 'File dependency graph'}
      className="w-full h-full cursor-grab active:cursor-grabbing relative z-10"
    >
      <defs>
        {/* Subtle Constellation dot grid */}
        <pattern
          id="cortex-files-dot-grid"
          width="26"
          height="26"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="13" cy="13" r="1" fill="var(--border-strong)" opacity="0.32" />
        </pattern>

        <marker
          id="arrow-neutral"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="5.5"
          markerHeight="5.5"
          orient="auto"
        >
          <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--text-muted)" opacity="0.55" />
        </marker>
        <marker
          id="arrow-outgoing"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto"
        >
          <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#38bdf8" />
        </marker>
        <marker
          id="arrow-incoming"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto"
        >
          <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#f59e0b" />
        </marker>
      </defs>

      {/* Background grid rect */}
      <rect width="100%" height="100%" fill="url(#cortex-files-dot-grid)" />

      <g ref={viewportRef}>
        {/* Structural Guides for Layered or Radial modes */}
        {layoutMode === 'layered' && (
          <g className="pointer-events-none">
            {LAYER_BANDS.map((band) => (
              <g key={band.layer} transform={`translate(0, ${band.y})`}>
                <line
                  x1={-680}
                  y1={0}
                  x2={680}
                  y2={0}
                  stroke="var(--border-strong)"
                  strokeDasharray="4 6"
                  strokeOpacity={0.25}
                />
                <text
                  x={-660}
                  y={-10}
                  fill="var(--text-muted)"
                  fontSize={9.5}
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  letterSpacing="0.08em"
                  opacity={0.7}
                >
                  {band.label}
                </text>
              </g>
            ))}
          </g>
        )}

        {layoutMode === 'radial' && (
          <g className="pointer-events-none">
            {RADIAL_RINGS.map((ring) => (
              <g key={ring.r}>
                <circle
                  cx={0}
                  cy={0}
                  r={ring.r}
                  fill="none"
                  stroke="var(--border-strong)"
                  strokeDasharray="3 6"
                  strokeOpacity={0.28}
                />
                <text
                  x={0}
                  y={-ring.r - 8}
                  textAnchor="middle"
                  fill="var(--text-muted)"
                  fontSize={9.5}
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  letterSpacing="0.08em"
                  opacity={0.68}
                >
                  {ring.label}
                </text>
              </g>
            ))}
          </g>
        )}

        {/* Curved Directed Edges */}
        <g>
          {visibleEdges.map((edge) => {
            const src = nodeMap.get(edge.from);
            const dst = nodeMap.get(edge.to);
            if (!src || !dst) return null;

            const isOutgoing = activeHighlight === edge.from;
            const isIncoming = activeHighlight === edge.to;
            const isHighlighted = isOutgoing || isIncoming;
            const dimmed = Boolean(activeHighlight && !isHighlighted);

            const { d, midX, midY } = buildTrimmedCurvedEdge(
              src.x,
              src.y,
              src.r,
              dst.x,
              dst.y,
              dst.r,
              0.15
            );

            const strokeColor = isOutgoing
              ? '#38bdf8'
              : isIncoming
                ? '#f59e0b'
                : 'var(--border-strong)';
            const marker = isOutgoing
              ? 'url(#arrow-outgoing)'
              : isIncoming
                ? 'url(#arrow-incoming)'
                : 'url(#arrow-neutral)';
            const width = isHighlighted
              ? Math.min(3.4, 1.6 + Math.log2(Math.max(1, edge.weight)) * 0.55)
              : Math.min(2.6, 1.05 + Math.log2(Math.max(1, edge.weight)) * 0.4);

            return (
              <g key={`${edge.from}->${edge.to}`} className="pointer-events-none">
                <path
                  d={d}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={width}
                  strokeOpacity={dimmed ? 0.08 : isHighlighted ? 0.92 : 0.36}
                  markerEnd={marker}
                  className={isHighlighted ? 'cortex-edge-flow' : undefined}
                />
                {isHighlighted && edge.weight > 1 && (
                  <g transform={`translate(${midX}, ${midY})`}>
                    <rect
                      x={-12}
                      y={-8}
                      width={24}
                      height={15}
                      rx={5}
                      fill="var(--bg-elevated)"
                      stroke={strokeColor}
                      strokeOpacity={0.7}
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={9.5}
                      fill="var(--text-primary)"
                      className="font-mono"
                    >
                      {edge.weight}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </g>

        {/* Dual-Ring Halo Nodes */}
        <g>
          {simNodes.map((node) => {
            const isSelected = selectedFile === node.id || focus === node.id;
            const isHovered = hoveredPath === node.id;
            const inCone = connectedToHighlight ? connectedToHighlight.has(node.id) : true;
            const isPinned = node.fx != null || node.fy != null;
            const showLabel =
              simNodes.length <= 75 ||
              isSelected ||
              isHovered ||
              inCone && Boolean(activeHighlight) ||
              node.data.in_degree >= 3 ||
              zoomScale >= 1.35;

            const badgeValue =
              level === 'folder' ? node.data.file_count : node.data.in_degree > 0 ? node.data.in_degree : null;

            return (
              <g
                key={node.id}
                data-node={node.id}
                transform={`translate(${node.x}, ${node.y})`}
                opacity={inCone ? 1 : 0.22}
                onPointerDown={(e) => handleNodePointerDown(e, node)}
                onPointerMove={handleNodePointerMove}
                onPointerUp={handleNodePointerUp}
                onClick={(e) => {
                  e.stopPropagation();
                  if (wasDraggedRef.current) {
                    wasDraggedRef.current = false;
                    return;
                  }
                  handleNodeClick(node);
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  if (isPinned) unpinNode(node.id);
                  else if (level === 'file') focusFile(node.id);
                }}
                onContextMenu={(e) => handleNodeContextMenu(e, node)}
                onMouseEnter={() => setHoveredPath(node.id)}
                onMouseLeave={() => setHoveredPath((curr) => (curr === node.id ? null : curr))}
                role="button"
                tabIndex={0}
                aria-label={`${level === 'folder' ? 'Folder' : 'File'} ${node.id} (imported by ${node.data.in_degree})`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleNodeClick(node);
                  }
                }}
                className="cursor-pointer outline-none transition-opacity duration-150"
              >
                {/* Outer ambient halo */}
                <circle
                  r={node.r + (isSelected || isHovered ? 6 : 3)}
                  fill={node.color}
                  fillOpacity={isSelected ? 0.26 : isHovered ? 0.2 : 0.1}
                  stroke={node.color}
                  strokeOpacity={isSelected ? 0.85 : isHovered ? 0.65 : 0.28}
                  strokeWidth={isSelected ? 1.8 : 1}
                />

                {/* Crisp dark surface core with language-colored ring */}
                <circle
                  r={node.r}
                  fill="var(--bg-elevated)"
                  stroke={isSelected ? 'var(--text-primary)' : node.color}
                  strokeWidth={isSelected ? 2.4 : 2}
                />

                {/* Inner colored accent core */}
                <circle
                  r={Math.max(4, node.r * 0.44)}
                  fill={node.color}
                  fillOpacity={0.88}
                />

                {/* Top-right metric pill (file count for folders, in-degree for imported files) */}
                {badgeValue != null && badgeValue > 0 && (
                  <g transform={`translate(${node.r * 0.72}, ${-node.r * 0.72})`}>
                    <rect
                      x={-9}
                      y={-7}
                      width={18}
                      height={14}
                      rx={7}
                      fill="var(--bg-surface)"
                      stroke={node.color}
                      strokeWidth={1.1}
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={8.5}
                      fontWeight={600}
                      fill="var(--text-primary)"
                      className="font-mono pointer-events-none"
                    >
                      {badgeValue > 99 ? '99+' : badgeValue}
                    </text>
                  </g>
                )}

                {/* Smart disambiguated label pill */}
                {showLabel && (
                  <g transform={`translate(0, ${node.r + 14})`} className="pointer-events-none">
                    <rect
                      x={-Math.min(130, node.label.length * 3.4 + 8)}
                      y={-8}
                      width={Math.min(260, node.label.length * 6.8 + 16)}
                      height={16}
                      rx={5}
                      fill="var(--bg-canvas)"
                      fillOpacity={0.82}
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={10.5}
                      fontWeight={isSelected || isHovered ? 600 : 400}
                      fill={isSelected || isHovered ? 'var(--text-primary)' : 'var(--text-secondary)'}
                      className="select-none font-mono"
                    >
                      {node.label.length > 30 ? `…${node.label.slice(-28)}` : node.label}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </g>
      </g>
    </svg>
  );
};
