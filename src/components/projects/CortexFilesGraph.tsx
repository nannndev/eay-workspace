import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Code2,
  FileCode2,
  Folder,
  FolderOpen,
  Maximize2,
  Search,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  CortexCodeGraphEdge,
  CortexCodeGraphNode,
  CortexSearchHit,
  searchCortex,
} from '../../lib/gateway';
import { useGateway } from '../../hooks/gateway/useGatewayConnection';
import {
  useCortexFileSymbols,
  useCortexFilesGraph,
  useCortexStatus,
} from '../../hooks/projects/useProjectCortex';

export const MAX_FILE_GRAPH_NODES = 300;

const LANG_COLORS: Record<string, string> = {
  typescript: '#3b82f6',
  javascript: '#eab308',
  rust: '#f97316',
  python: '#38bdf8',
  go: '#06b6d4',
  java: '#d97706',
  kotlin: '#a855f7',
  csharp: '#22c55e',
  cpp: '#ec4899',
  c: '#f43f5e',
  php: '#6366f1',
  ruby: '#ef4444',
  swift: '#fb923c',
  dart: '#14b8a6',
  scala: '#dc2626',
  lua: '#60a5fa',
  elixir: '#c084fc',
  bash: '#84cc16',
  zig: '#f59e0b',
  haskell: '#8b5cf6',
  vue: '#10b981',
  svelte: '#ff5722',
  html: '#e34c26',
  css: '#818cf8',
  json: '#94a3b8',
  yaml: '#94a3b8',
  toml: '#94a3b8',
  markdown: '#64748b',
  sql: '#0ea5e9',
  solidity: '#6b7280',
  proto: '#2dd4bf',
};

export function colorForLanguage(lang?: string): string {
  if (!lang) return '#8b5cf6';
  return LANG_COLORS[lang.toLowerCase()] || '#8b5cf6';
}

export function radiusForInDegree(inDegree: number, isFolder: boolean): number {
  const base = isFolder ? 14 : 9;
  const max = isFolder ? 34 : 26;
  return Math.min(max, Math.round(base + Math.sqrt(Math.max(0, inDegree)) * 4.5));
}

interface PositionedNode extends CortexCodeGraphNode {
  x: number;
  y: number;
  r: number;
  color: string;
  label: string;
}

const CANVAS_W = 960;
const CANVAS_H = 600;

/**
 * Deterministic, synchronous phyllotaxis/hub layout:
 * high in-degree hubs sit near the center; dependents radiate outward without animation jank.
 */
function layoutNodes(
  rawNodes: CortexCodeGraphNode[],
  level: 'folder' | 'file',
  focus?: string
): PositionedNode[] {
  const nodes = level === 'file' ? rawNodes.slice(0, MAX_FILE_GRAPH_NODES) : rawNodes;
  if (nodes.length === 0) return [];

  const isFolder = level === 'folder';
  const cx = CANVAS_W / 2;
  const cy = CANVAS_H / 2;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  const sorted = [...nodes].sort((a, b) => {
    if (focus) {
      if (a.path === focus) return -1;
      if (b.path === focus) return 1;
    }
    return b.in_degree - a.in_degree || b.symbol_count - a.symbol_count || a.path.localeCompare(b.path);
  });

  const spread = sorted.length <= 24 ? 54 : sorted.length <= 100 ? 34 : 22;

  return sorted.map((node, index) => {
    const r = radiusForInDegree(node.in_degree, isFolder);
    let x = cx;
    let y = cy;
    if (index > 0) {
      const dist = spread * Math.sqrt(index + 0.5);
      const angle = index * goldenAngle;
      x = cx + Math.cos(angle) * dist * 1.25;
      y = cy + Math.sin(angle) * dist * 0.92;
    }
    const parts = node.path.split('/');
    const label = node.path === '.' ? '(root)' : parts[parts.length - 1] || node.path;
    return {
      ...node,
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      r,
      color: colorForLanguage(node.lang),
      label,
    };
  });
}

interface CortexFilesGraphProps {
  projectId: string;
  hasRoot: boolean;
}

export const CortexFilesGraph: React.FC<CortexFilesGraphProps> = ({ projectId, hasRoot }) => {
  const { config, isConnected } = useGateway();
  const statusQuery = useCortexStatus(projectId, hasRoot);

  const [level, setLevel] = useState<'folder' | 'file'>('folder');
  const [focus, setFocus] = useState<string | undefined>(undefined);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [hoveredPath, setHoveredPath] = useState<string | null>(null);

  // Search box state
  const [searchText, setSearchText] = useState('');
  const [searchResults, setSearchResults] = useState<CortexSearchHit[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);

  // Pan & zoom state
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ startX: number; startY: number; panX: number; panY: number } | null>(null);

  // Reset navigation when switching projects
  useEffect(() => {
    setLevel('folder');
    setFocus(undefined);
    setSelectedFile(null);
    setSearchText('');
    setSearchResults([]);
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [projectId]);

  const status = statusQuery.data;
  const cortexDisabled = status ? !status.enabled : false;
  const minFiles = status?.settings.min_files ?? 0;
  const indexedFiles = status?.map?.files ?? null;
  const belowMinFiles = Boolean(
    status?.enabled && minFiles > 0 && indexedFiles !== null && indexedFiles < minFiles
  );
  const canQueryGraph = hasRoot && !cortexDisabled && !belowMinFiles && !statusQuery.isLoading;

  const graphQuery = useCortexFilesGraph(projectId, canQueryGraph, level, focus);
  const fileSymbolsQuery = useCortexFileSymbols(projectId, selectedFile, canQueryGraph);

  const positionedNodes = useMemo(
    () => layoutNodes(graphQuery.data?.nodes || [], level, focus),
    [graphQuery.data?.nodes, level, focus]
  );

  const nodeMap = useMemo(() => {
    const map = new Map<string, PositionedNode>();
    for (const n of positionedNodes) map.set(n.path, n);
    return map;
  }, [positionedNodes]);

  const visibleEdges = useMemo<CortexCodeGraphEdge[]>(() => {
    const raw = graphQuery.data?.edges || [];
    return raw.filter((e) => nodeMap.has(e.from) && nodeMap.has(e.to));
  }, [graphQuery.data?.edges, nodeMap]);

  const languagesPresent = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of positionedNodes) {
      if (n.lang) counts.set(n.lang, (counts.get(n.lang) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([lang]) => lang);
  }, [positionedNodes]);

  // Debounced file search
  useEffect(() => {
    const q = searchText.trim();
    if (!q || !isConnected || !canQueryGraph) {
      setSearchResults([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      searchCortex(config, projectId, q, 20)
        .then((hits) => {
          if (cancelled) return;
          const seen = new Set<string>();
          const fileHits = hits.filter((h) => {
            if (h.kind !== 'file' && h.kind !== 'symbol') return false;
            if (seen.has(h.path)) return false;
            seen.add(h.path);
            return true;
          });
          setSearchResults(fileHits.slice(0, 10));
        })
        .catch(() => {
          if (!cancelled) setSearchResults([]);
        });
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchText, isConnected, canQueryGraph, config, projectId]);

  const focusFile = useCallback((filePath: string) => {
    setLevel('file');
    setFocus(filePath);
    setSelectedFile(filePath);
    setSearchOpen(false);
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const expandFolder = useCallback((folderPath: string) => {
    setLevel('file');
    setFocus(folderPath === '.' ? undefined : folderPath);
    setSelectedFile(null);
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const backToFolders = useCallback(() => {
    setLevel('folder');
    setFocus(undefined);
    setSelectedFile(null);
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const handleNodeClick = (node: PositionedNode) => {
    if (level === 'folder') {
      expandFolder(node.path);
    } else {
      focusFile(node.path);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchText.trim();
    if (!q) return;
    if (searchResults.length > 0) {
      focusFile(searchResults[0].path);
      return;
    }
    // Check if query directly matches a visible node
    const direct = positionedNodes.find(
      (n) => n.path === q || n.path.toLowerCase().includes(q.toLowerCase())
    );
    if (direct) {
      if (level === 'folder') expandFolder(direct.path);
      else focusFile(direct.path);
      return;
    }
    focusFile(q);
  };

  const selectedFileNode = selectedFile ? nodeMap.get(selectedFile) || null : null;

  const selectedImports = useMemo(() => {
    if (!selectedFile) return [];
    return visibleEdges
      .filter((e) => e.from === selectedFile)
      .map((e) => e.to)
      .sort();
  }, [selectedFile, visibleEdges]);

  const selectedImporters = useMemo(() => {
    if (!selectedFile) return [];
    return visibleEdges
      .filter((e) => e.to === selectedFile)
      .map((e) => e.from)
      .sort();
  }, [selectedFile, visibleEdges]);

  const activeHighlight = hoveredPath || selectedFile;

  // Empty states
  if (!hasRoot) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-[var(--text-muted)]">
        <Folder className="w-8 h-8 mb-2 opacity-50" />
        <p className="text-[13px] font-medium text-[var(--text-primary)]">No project folder attached</p>
        <p className="text-[12px] mt-1 max-w-sm">
          Attach a local project folder to inspect its file dependency graph.
        </p>
      </div>
    );
  }

  if (cortexDisabled) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-[var(--text-muted)]">
        <Code2 className="w-8 h-8 mb-2 opacity-50" />
        <p className="text-[13px] font-medium text-[var(--text-primary)]">Project Cortex is disabled</p>
        <p className="text-[12px] mt-1 max-w-sm">
          Enable Project Cortex above to build the symbol and import dependency graph.
        </p>
      </div>
    );
  }

  if (belowMinFiles) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-[var(--text-muted)]">
        <FolderOpen className="w-8 h-8 mb-2 opacity-50" />
        <p className="text-[13px] font-medium text-[var(--text-primary)]">
          Project is below the minimum file threshold
        </p>
        <p className="text-[12px] mt-1 max-w-md">
          This project has <span className="font-mono text-[var(--text-secondary)]">{indexedFiles}</span> indexed
          files, which is below <span className="font-mono text-[var(--text-secondary)]">min_files</span> ({minFiles}
          ). Lower <span className="font-mono">min_files</span> in Cortex settings or add more files to enable the file
          graph.
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[var(--bg-canvas)]">
      {/* Toolbar: Breadcrumb + Search + Zoom controls */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/80">
        <div className="flex items-center gap-2 min-w-0">
          {level === 'file' ? (
            <button
              type="button"
              onClick={backToFolders}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[12px] font-medium border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Folders
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-primary)]">
              <Folder className="w-3.5 h-3.5 text-[var(--accent)]" />
              Folder overview
            </span>
          )}
          {focus && (
            <span className="text-[12px] font-mono text-[var(--text-secondary)] truncate max-w-[260px]" title={focus}>
              / {focus}
            </span>
          )}
          {graphQuery.data && (
            <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
              {positionedNodes.length}
              {graphQuery.data.truncated ? ` / ${graphQuery.data.total_nodes}` : ''}{' '}
              {level === 'folder' ? 'folders' : 'files'} · {visibleEdges.length} edges
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* File search box */}
          <form onSubmit={handleSearchSubmit} className="relative w-60">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={searchText}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchText(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Focus a file…"
              aria-label="Focus a file"
              className="w-full pl-8 pr-7 py-1 text-[12px] rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
            />
            {searchText && (
              <button
                type="button"
                onClick={() => {
                  setSearchText('');
                  setSearchResults([]);
                }}
                aria-label="Clear file search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
            {searchOpen && searchResults.length > 0 && (
              <div
                role="listbox"
                aria-label="File search results"
                className="absolute z-30 left-0 right-0 mt-1 max-h-56 overflow-auto rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-lg py-1"
              >
                {searchResults.map((hit) => (
                  <button
                    key={hit.path}
                    type="button"
                    role="option"
                    aria-selected={selectedFile === hit.path}
                    onClick={() => focusFile(hit.path)}
                    className="w-full text-left px-2.5 py-1.5 text-[11.5px] font-mono text-[var(--text-primary)] hover:bg-[var(--bg-hover)] truncate block cursor-pointer"
                  >
                    {hit.path}
                  </button>
                ))}
              </div>
            )}
          </form>

          {/* Zoom buttons */}
          <div className="inline-flex items-center rounded-[7px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))}
              aria-label="Zoom in"
              className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.25).toFixed(2)))}
              aria-label="Zoom out"
              className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              aria-label="Reset zoom"
              className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Split: Graph Canvas + File Detail Side Panel */}
      <div className="relative flex-1 flex min-h-0 overflow-hidden">
        <div
          className="relative flex-1 min-w-0 overflow-hidden select-none"
          onWheel={(e) => {
            e.preventDefault();
            const delta = e.deltaY < 0 ? 0.12 : -0.12;
            setZoom((z) => Math.max(0.35, Math.min(3.5, +(z + delta).toFixed(2))));
          }}
          onMouseDown={(e) => {
            if ((e.target as HTMLElement).closest('g[data-node]')) return;
            dragRef.current = { startX: e.clientX, startY: e.clientY, panX: pan.x, panY: pan.y };
          }}
          onMouseMove={(e) => {
            if (!dragRef.current) return;
            setPan({
              x: dragRef.current.panX + (e.clientX - dragRef.current.startX),
              y: dragRef.current.panY + (e.clientY - dragRef.current.startY),
            });
          }}
          onMouseUp={() => {
            dragRef.current = null;
          }}
          onMouseLeave={() => {
            dragRef.current = null;
          }}
        >
          {graphQuery.isLoading ? (
            <div className="h-full flex items-center justify-center text-[12px] text-[var(--text-muted)]">
              Loading code graph…
            </div>
          ) : graphQuery.isError ? (
            <div className="h-full flex items-center justify-center text-[12px] text-[var(--status-err)]">
              Failed to load code graph.
            </div>
          ) : positionedNodes.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-[var(--text-muted)]">
              <FileCode2 className="w-7 h-7 mb-2 opacity-50" />
              <p className="text-[13px] font-medium text-[var(--text-primary)]">No indexed files found</p>
              <p className="text-[12px] mt-1">Rebuild Cortex to index files and imports.</p>
            </div>
          ) : (
            <svg
              role="img"
              aria-label={level === 'folder' ? 'Folder dependency graph' : 'File dependency graph'}
              viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
              className="w-full h-full cursor-grab active:cursor-grabbing"
            >
              <defs>
                <marker
                  id="cortex-edge-arrow"
                  viewBox="0 0 8 8"
                  refX="7"
                  refY="4"
                  markerWidth="5"
                  markerHeight="5"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 7 4 L 0 7 z" fill="var(--text-muted)" opacity="0.55" />
                </marker>
              </defs>

              <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
                {/* Directed edges */}
                {visibleEdges.map((edge) => {
                  const src = nodeMap.get(edge.from);
                  const dst = nodeMap.get(edge.to);
                  if (!src || !dst) return null;
                  const connected =
                    activeHighlight && (edge.from === activeHighlight || edge.to === activeHighlight);
                  const dimmed = Boolean(activeHighlight && !connected);
                  return (
                    <line
                      key={`${edge.from}->${edge.to}`}
                      x1={src.x}
                      y1={src.y}
                      x2={dst.x}
                      y2={dst.y}
                      stroke={connected ? 'var(--accent)' : 'var(--border-strong)'}
                      strokeWidth={Math.min(4, 1 + Math.log2(Math.max(1, edge.weight)))}
                      strokeOpacity={dimmed ? 0.12 : connected ? 0.85 : 0.4}
                      markerEnd="url(#cortex-edge-arrow)"
                    />
                  );
                })}

                {/* Nodes */}
                {positionedNodes.map((node) => {
                  const isSelected = selectedFile === node.path || focus === node.path;
                  const showLabel =
                    positionedNodes.length <= 60 || isSelected || hoveredPath === node.path || node.in_degree >= 3;
                  return (
                    <g
                      key={node.path}
                      data-node={node.path}
                      transform={`translate(${node.x}, ${node.y})`}
                      onClick={() => handleNodeClick(node)}
                      onMouseEnter={() => setHoveredPath(node.path)}
                      onMouseLeave={() => setHoveredPath((curr) => (curr === node.path ? null : curr))}
                      role="button"
                      tabIndex={0}
                      aria-label={`${level === 'folder' ? 'Folder' : 'File'} ${node.path} (imported by ${node.in_degree})`}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleNodeClick(node);
                        }
                      }}
                      className="cursor-pointer outline-none"
                    >
                      <circle
                        r={node.r}
                        fill={node.color}
                        fillOpacity={isSelected ? 0.95 : 0.82}
                        stroke={isSelected ? 'var(--text-primary)' : 'var(--bg-canvas)'}
                        strokeWidth={isSelected ? 2.5 : 1.5}
                      />
                      <title>
                        {`${node.path}\nLanguage: ${node.lang || 'unknown'}\nSymbols: ${node.symbol_count}\nImported by: ${node.in_degree}`}
                      </title>
                      {showLabel && (
                        <text
                          y={node.r + 12}
                          textAnchor="middle"
                          fontSize={10.5}
                          fill="var(--text-secondary)"
                          className="pointer-events-none select-none font-mono"
                        >
                          {node.label.length > 22 ? `${node.label.slice(0, 20)}…` : node.label}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            </svg>
          )}

          {/* Language color legend */}
          {languagesPresent.length > 0 && (
            <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-2 px-2.5 py-1.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 backdrop-blur-xs text-[10.5px] text-[var(--text-secondary)]">
              {languagesPresent.map((lang) => (
                <span key={lang} className="inline-flex items-center gap-1">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ background: colorForLanguage(lang) }}
                  />
                  {lang}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* File detail side panel */}
        {selectedFile && (
          <aside
            aria-label="File dependency details"
            className="w-80 shrink-0 border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col min-h-0 overflow-hidden"
          >
            <div className="shrink-0 flex items-start justify-between gap-2 px-4 py-3 border-b border-[var(--border-subtle)]">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ background: colorForLanguage(selectedFileNode?.lang) }}
                  />
                  <span className="text-[12.5px] font-mono font-semibold text-[var(--text-primary)] break-all">
                    {selectedFile}
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-1 text-[11px] text-[var(--text-muted)]">
                  {selectedFileNode?.lang && <span>{selectedFileNode.lang}</span>}
                  <span>· {selectedFileNode?.symbol_count ?? fileSymbolsQuery.data?.length ?? 0} symbols</span>
                  <span>· {selectedFileNode?.in_degree ?? selectedImporters.length} importers</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFile(null)}
                aria-label="Close file details"
                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex-1 overflow-auto p-4 space-y-4 text-[12px]">
              {/* Symbols */}
              <section>
                <h4 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-1.5">
                  <Code2 className="w-3.5 h-3.5" />
                  Symbols ({fileSymbolsQuery.data?.length ?? 0})
                </h4>
                {fileSymbolsQuery.isLoading ? (
                  <p className="text-[11.5px] text-[var(--text-muted)]">Loading symbols…</p>
                ) : (fileSymbolsQuery.data?.length ?? 0) === 0 ? (
                  <p className="text-[11.5px] text-[var(--text-muted)]">No top-level symbols.</p>
                ) : (
                  <ul className="space-y-1">
                    {fileSymbolsQuery.data?.map((hit) => (
                      <li
                        key={`${hit.symbol}-${hit.line}`}
                        className="flex items-center justify-between gap-2 px-2 py-1 rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]/60 font-mono text-[11.5px]"
                      >
                        <span className="text-[var(--text-primary)] truncate">{hit.symbol || hit.excerpt}</span>
                        {hit.line != null && (
                          <span className="text-[10.5px] text-[var(--text-muted)] shrink-0">:{hit.line}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Imports */}
              <section>
                <h4 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-1.5">
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  Imports ({selectedImports.length})
                </h4>
                {selectedImports.length === 0 ? (
                  <p className="text-[11.5px] text-[var(--text-muted)]">No local imports.</p>
                ) : (
                  <ul className="space-y-1">
                    {selectedImports.map((imp) => (
                      <li key={imp}>
                        <button
                          type="button"
                          onClick={() => focusFile(imp)}
                          className="w-full text-left px-2 py-1 rounded-[6px] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)]/60 font-mono text-[11.5px] text-[var(--text-primary)] truncate cursor-pointer"
                        >
                          {imp}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Imported by */}
              <section>
                <h4 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-1.5">
                  <ArrowDownLeft className="w-3.5 h-3.5" />
                  Imported by ({selectedImporters.length})
                </h4>
                {selectedImporters.length === 0 ? (
                  <p className="text-[11.5px] text-[var(--text-muted)]">Not imported by any indexed file.</p>
                ) : (
                  <ul className="space-y-1">
                    {selectedImporters.map((importer) => (
                      <li key={importer}>
                        <button
                          type="button"
                          onClick={() => focusFile(importer)}
                          className="w-full text-left px-2 py-1 rounded-[6px] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)]/60 font-mono text-[11.5px] text-[var(--text-primary)] truncate cursor-pointer"
                        >
                          {importer}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
