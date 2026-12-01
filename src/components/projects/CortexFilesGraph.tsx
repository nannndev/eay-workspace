import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronRight,
  Code2,
  Copy,
  ExternalLink,
  Eye,
  FileCode2,
  Filter,
  Flame,
  Folder,
  FolderOpen,
  GitFork,
  Layers,
  Maximize2,
  MessageSquarePlus,
  Network,
  Orbit,
  PinOff,
  Search,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  CortexCodeGraphEdge,
  CortexSearchHit,
  getProjectFiles,
  searchCortex,
} from '../../lib/gateway';
import { useGateway } from '../../hooks/gateway/useGatewayConnection';
import {
  useCortexFileSymbols,
  useCortexFilesGraph,
  useCortexStatus,
} from '../../hooks/projects/useProjectCortex';
import { useContextMenu } from '../ui/ContextMenuProvider';
import {
  FilesGraphLayoutMode,
  LAYER_BANDS,
  MAX_FILE_GRAPH_NODES,
  RADIAL_RINGS,
  SimGraphLink,
  SimGraphNode,
  buildTrimmedCurvedEdge,
  colorForLanguage,
  createFilesSimulation,
  radiusForInDegree,
} from '../../lib/projects/cortexFilesLayout';

export { MAX_FILE_GRAPH_NODES, colorForLanguage, radiusForInDegree };

interface CortexFilesGraphProps {
  projectId: string;
  hasRoot: boolean;
  onOpenProjectFile?: (path: string, options?: { split?: boolean }) => void;
  onAskAgentPrompt?: (prompt: string) => void;
}

export const CortexFilesGraph: React.FC<CortexFilesGraphProps> = ({
  projectId,
  hasRoot,
  onOpenProjectFile,
  onAskAgentPrompt,
}) => {
  const { config, isConnected } = useGateway();
  const { openContextMenu } = useContextMenu();
  const statusQuery = useCortexStatus(projectId, hasRoot);

  const [level, setLevel] = useState<'folder' | 'file'>('folder');
  const [focus, setFocus] = useState<string | undefined>(undefined);
  const [layoutMode, setLayoutMode] = useState<FilesGraphLayoutMode>('force');
  const [hideOrphans, setHideOrphans] = useState(false);
  const [activeLang, setActiveLang] = useState<string | null>(null);
  const [hotspotsOpen, setHotspotsOpen] = useState(false);

  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [hoveredPath, setHoveredPath] = useState<string | null>(null);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  // Side panel tab & inline code peek state
  const [inspectorTab, setInspectorTab] = useState<'deps' | 'code'>('deps');
  const [peekContent, setPeekContent] = useState<string | null>(null);
  const [peekLoading, setPeekLoading] = useState(false);
  const [peekLine, setPeekLine] = useState<number | null>(null);
  const peekLineRef = useRef<HTMLDivElement | null>(null);

  // Search box state
  const [searchText, setSearchText] = useState('');
  const [searchResults, setSearchResults] = useState<CortexSearchHit[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);

  // D3 simulation & viewport state
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const viewportRef = useRef<SVGGElement | null>(null);
  const zoomBehaviorRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const simRef = useRef<d3.Simulation<SimGraphNode, SimGraphLink> | null>(null);
  const prevPosRef = useRef<
    Map<string, { x: number; y: number; fx?: number | null; fy?: number | null }>
  >(new Map());
  const morphRafRef = useRef<number | null>(null);

  const [simNodes, setSimNodes] = useState<SimGraphNode[]>([]);
  const [zoomScale, setZoomScale] = useState(1);

  // Reset navigation when switching projects
  useEffect(() => {
    setLevel('folder');
    setFocus(undefined);
    setSelectedFile(null);
    setActiveLang(null);
    setHideOrphans(false);
    setHotspotsOpen(false);
    setSearchText('');
    setSearchResults([]);
    prevPosRef.current.clear();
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

  // Filter raw nodes by Hide Orphans + Active Language before simulation
  const filteredGraph = useMemo(() => {
    const rawNodes = graphQuery.data?.nodes || [];
    const rawEdges = graphQuery.data?.edges || [];
    const capped = level === 'file' ? rawNodes.slice(0, MAX_FILE_GRAPH_NODES) : rawNodes;

    const connectedPaths = new Set<string>();
    for (const e of rawEdges) {
      connectedPaths.add(e.from);
      connectedPaths.add(e.to);
    }

    const nodes = capped.filter((n) => {
      const isOrphan = n.in_degree === 0 && !connectedPaths.has(n.path);
      if (hideOrphans && isOrphan && n.path !== focus && n.path !== selectedFile) {
        return false;
      }
      if (activeLang && (n.lang || '').toLowerCase() !== activeLang.toLowerCase()) {
        if (n.path !== focus && n.path !== selectedFile) return false;
      }
      return true;
    });

    const visibleSet = new Set(nodes.map((n) => n.path));
    const edges = rawEdges.filter((e) => visibleSet.has(e.from) && visibleSet.has(e.to));
    return { nodes, edges };
  }, [graphQuery.data?.nodes, graphQuery.data?.edges, level, hideOrphans, activeLang, focus, selectedFile]);

  // Build & run D3 force/layered/radial simulation with smooth morphing between modes
  useEffect(() => {
    if (morphRafRef.current != null) {
      window.cancelAnimationFrame(morphRafRef.current);
      morphRafRef.current = null;
    }

    if (filteredGraph.nodes.length === 0) {
      setSimNodes([]);
      return;
    }

    const startSnapshot = new Map(prevPosRef.current);

    // Compute fresh target positions for the selected layout mode
    const { simulation, nodes } = createFilesSimulation({
      rawNodes: filteredGraph.nodes,
      rawEdges: filteredGraph.edges,
      level,
      layoutMode,
      focus,
    });

    const targetCoords = new Map<string, { x: number; y: number }>();
    for (const n of nodes) {
      const pinned = startSnapshot.get(n.id);
      if (pinned?.fx != null && pinned?.fy != null) {
        n.fx = pinned.fx;
        n.fy = pinned.fy;
        n.x = pinned.fx;
        n.y = pinned.fy;
      }
      targetCoords.set(n.id, { x: n.x, y: n.y });
    }

    const syncLive = () => {
      const next = nodes.map((n) => ({ ...n }));
      for (const n of nodes) {
        prevPosRef.current.set(n.id, { x: n.x, y: n.y, fx: n.fx, fy: n.fy });
      }
      setSimNodes(next);
    };

    const canMorph =
      startSnapshot.size > 0 &&
      nodes.some((n) => {
        const s = startSnapshot.get(n.id);
        return s != null && Math.hypot(n.x - s.x, n.y - s.y) > 3;
      });

    if (!canMorph) {
      syncLive();
    } else {
      const duration = 380;
      const t0 = performance.now();
      const easeOutQuart = (t: number) => 1 - Math.pow(1 - t, 4);

      const step = (now: number) => {
        const progress = Math.min(1, (now - t0) / duration);
        const eased = easeOutQuart(progress);
        for (const n of nodes) {
          const endPt = targetCoords.get(n.id)!;
          const s = startSnapshot.get(n.id) || endPt;
          n.x = s.x + (endPt.x - s.x) * eased;
          n.y = s.y + (endPt.y - s.y) * eased;
        }
        syncLive();
        if (progress < 1) {
          morphRafRef.current = window.requestAnimationFrame(step);
        } else {
          morphRafRef.current = null;
        }
      };

      morphRafRef.current = window.requestAnimationFrame(step);
    }

    simulation.on('tick', syncLive);
    simRef.current = simulation;

    return () => {
      if (morphRafRef.current != null) {
        window.cancelAnimationFrame(morphRafRef.current);
        morphRafRef.current = null;
      }
      simulation.stop();
      simRef.current = null;
    };
  }, [filteredGraph.nodes, filteredGraph.edges, level, layoutMode, focus]);

  const nodeMap = useMemo(() => {
    const map = new Map<string, SimGraphNode>();
    for (const n of simNodes) map.set(n.id, n);
    return map;
  }, [simNodes]);

  const visibleEdges = useMemo<CortexCodeGraphEdge[]>(() => {
    return filteredGraph.edges.filter((e) => nodeMap.has(e.from) && nodeMap.has(e.to));
  }, [filteredGraph.edges, nodeMap]);

  // Languages across all unfiltered nodes so legend pills stay stable when filtering
  const languagesPresent = useMemo(() => {
    const counts = new Map<string, number>();
    const baseNodes =
      level === 'file'
        ? (graphQuery.data?.nodes || []).slice(0, MAX_FILE_GRAPH_NODES)
        : graphQuery.data?.nodes || [];
    for (const n of baseNodes) {
      if (n.lang) counts.set(n.lang, (counts.get(n.lang) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 9);
  }, [graphQuery.data?.nodes, level]);

  const hotspots = useMemo(() => {
    return [...simNodes]
      .sort((a, b) => b.data.in_degree - a.data.in_degree || b.data.symbol_count - a.data.symbol_count)
      .slice(0, 8);
  }, [simNodes]);

  // Fit bounding box of all simulated nodes nicely inside container
  const fitToView = useCallback(
    (animate = true) => {
      const svgEl = svgRef.current;
      const containerEl = containerRef.current;
      const zoom = zoomBehaviorRef.current;
      if (!svgEl || !containerEl || !zoom || simNodes.length === 0) return;

      const cw = containerEl.clientWidth || 920;
      const ch = containerEl.clientHeight || 560;

      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const n of simNodes) {
        minX = Math.min(minX, n.x - n.r - 56);
        maxX = Math.max(maxX, n.x + n.r + 56);
        minY = Math.min(minY, n.y - n.r - 44);
        maxY = Math.max(maxY, n.y + n.r + 52);
      }

      const contentW = Math.max(220, maxX - minX);
      const contentH = Math.max(220, maxY - minY);
      const scale = Math.max(
        0.38,
        Math.min(1.25, Math.min((cw - 72) / contentW, (ch - 96) / contentH))
      );
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const tx = cw / 2 - cx * scale;
      const ty = ch / 2 - cy * scale;

      const transform = d3.zoomIdentity.translate(tx, ty).scale(scale);
      const sel = d3.select(svgEl);
      if (animate) {
        sel.transition().duration(260).call(zoom.transform, transform);
      } else {
        sel.call(zoom.transform, transform);
      }
    },
    [simNodes]
  );

  // Pan & center smoothly onto a specific node
  const panToNode = useCallback((path: string) => {
    const target = nodeMap.get(path);
    const svgEl = svgRef.current;
    const containerEl = containerRef.current;
    const zoom = zoomBehaviorRef.current;
    if (!target || !svgEl || !containerEl || !zoom) return;

    const cw = containerEl.clientWidth || 920;
    const ch = containerEl.clientHeight || 560;
    const scale = Math.max(zoomScale, 1.05);
    const tx = cw / 2 - target.x * scale;
    const ty = ch / 2 - target.y * scale;
    d3.select(svgEl)
      .transition()
      .duration(280)
      .call(zoom.transform, d3.zoomIdentity.translate(tx, ty).scale(scale));
  }, [nodeMap, zoomScale]);

  // Attach D3 zoom/pan behavior to SVG
  useEffect(() => {
    const svgEl = svgRef.current;
    const vpEl = viewportRef.current;
    if (!svgEl || !vpEl) return;

    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .extent(() => [
        [0, 0],
        [
          containerRef.current?.clientWidth || 920,
          containerRef.current?.clientHeight || 560,
        ],
      ])
      .scaleExtent([0.28, 3.2])
      .filter((event: Event) => {
        if (event.type === 'wheel') return true;
        const target = event.target as HTMLElement | null;
        if (target?.closest('g[data-node]')) return false;
        return !(event as MouseEvent).button;
      })
      .on('zoom', (event: d3.D3ZoomEvent<SVGSVGElement, unknown>) => {
        d3.select(vpEl).attr('transform', event.transform.toString());
        setZoomScale(event.transform.k);
      });

    zoomBehaviorRef.current = zoom;
    d3.select(svgEl).call(zoom).on('dblclick.zoom', null);

    return () => {
      d3.select(svgEl).on('.zoom', null);
      zoomBehaviorRef.current = null;
    };
  }, [simNodes.length > 0]);

  // Auto-fit whenever level, focus, layout mode, or container height (Full View) changes
  useEffect(() => {
    if (simNodes.length > 0) {
      fitToView(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, focus, layoutMode, simNodes.length > 0]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let lastH = el.clientHeight;
    let lastW = el.clientWidth;
    const ro = new ResizeObserver(() => {
      const nextH = el.clientHeight;
      const nextW = el.clientWidth;
      if (Math.abs(nextH - lastH) > 24 || Math.abs(nextW - lastW) > 24) {
        lastH = nextH;
        lastW = nextW;
        fitToView(true);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fitToView]);

  // Pointer drag for individual nodes (pins fx/fy smoothly)
  const dragStateRef = useRef<{
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const handleNodePointerDown = (e: React.PointerEvent<SVGGElement>, node: SimGraphNode) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    (e.currentTarget as SVGGElement).setPointerCapture?.(e.pointerId);
    dragStateRef.current = {
      id: node.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: node.x,
      origY: node.y,
      moved: false,
    };
  };

  const handleNodePointerMove = (e: React.PointerEvent<SVGGElement>) => {
    const st = dragStateRef.current;
    if (!st) return;
    const dx = (e.clientX - st.startClientX) / Math.max(0.25, zoomScale);
    const dy = (e.clientY - st.startClientY) / Math.max(0.25, zoomScale);
    if (!st.moved && Math.hypot(dx, dy) < 4) return;
    st.moved = true;

    const nextX = st.origX + dx;
    const nextY = st.origY + dy;
    prevPosRef.current.set(st.id, { x: nextX, y: nextY, fx: nextX, fy: nextY });

    const sim = simRef.current;
    if (sim) {
      const target = sim.nodes().find((n) => n.id === st.id);
      if (target) {
        target.fx = nextX;
        target.fy = nextY;
        target.x = nextX;
        target.y = nextY;
      }
      sim.alpha(0.22).restart();
    } else {
      setSimNodes((curr) =>
        curr.map((n) => (n.id === st.id ? { ...n, x: nextX, y: nextY, fx: nextX, fy: nextY } : n))
      );
    }
  };

  const wasDraggedRef = useRef(false);

  const handleNodePointerUp = (e: React.PointerEvent<SVGGElement>) => {
    const st = dragStateRef.current;
    dragStateRef.current = null;
    (e.currentTarget as SVGGElement).releasePointerCapture?.(e.pointerId);
    if (st && st.moved) {
      wasDraggedRef.current = true;
      simRef.current?.alphaTarget(0);
    }
  };

  const unpinNode = useCallback((id: string) => {
    const prev = prevPosRef.current.get(id);
    if (prev) prevPosRef.current.set(id, { x: prev.x, y: prev.y, fx: null, fy: null });
    const sim = simRef.current;
    if (sim) {
      const target = sim.nodes().find((n) => n.id === id);
      if (target) {
        target.fx = null;
        target.fy = null;
      }
      sim.alpha(0.25).restart();
    } else {
      setSimNodes((curr) => curr.map((n) => (n.id === id ? { ...n, fx: null, fy: null } : n)));
    }
  }, []);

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

  // Load file source when `Source Peek` tab is active
  useEffect(() => {
    if (!selectedFile || inspectorTab !== 'code' || !isConnected) {
      return;
    }
    let cancelled = false;
    setPeekLoading(true);
    getProjectFiles(config, projectId, selectedFile)
      .then((res) => {
        if (!cancelled) setPeekContent(typeof res.content === 'string' ? res.content : '');
      })
      .catch(() => {
        if (!cancelled) setPeekContent(null);
      })
      .finally(() => {
        if (!cancelled) setPeekLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedFile, inspectorTab, isConnected, config, projectId]);

  useEffect(() => {
    if (inspectorTab === 'code' && peekLine && peekLineRef.current) {
      peekLineRef.current.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    }
  }, [inspectorTab, peekLine, peekContent]);

  const copyText = useCallback(async (text: string) => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedPath(text);
      window.setTimeout(() => setCopiedPath((c) => (c === text ? null : c)), 1500);
    } catch {
      // ignore
    }
  }, []);

  const focusFile = useCallback((filePath: string) => {
    prevPosRef.current.clear();
    setLevel('file');
    setFocus(filePath);
    setSelectedFile(filePath);
    setInspectorTab('deps');
    setPeekContent(null);
    setPeekLine(null);
    setSearchOpen(false);
    setHotspotsOpen(false);
  }, []);

  const expandFolder = useCallback((folderPath: string) => {
    prevPosRef.current.clear();
    setLevel('file');
    setFocus(folderPath === '.' ? undefined : folderPath);
    setSelectedFile(null);
    setHotspotsOpen(false);
  }, []);

  const backToFolders = useCallback(() => {
    prevPosRef.current.clear();
    setLevel('folder');
    setFocus(undefined);
    setSelectedFile(null);
    setHotspotsOpen(false);
  }, []);

  const handleNodeClick = (node: SimGraphNode) => {
    if (level === 'folder') {
      expandFolder(node.id);
    } else {
      setSelectedFile(node.id);
      setInspectorTab('deps');
      setPeekLine(null);
    }
  };

  const askImpactForPath = useCallback(
    (path: string, importers: string[]) => {
      const importerNote =
        importers.length > 0
          ? `It is directly imported by ${importers.length} file(s): ${importers.slice(0, 8).join(', ')}${importers.length > 8 ? '…' : ''}.`
          : 'Check its callers and dependents across the project.';
      const prompt = `Analyze the architectural role of \`${path}\` and the blast radius of changing its public API. ${importerNote}`;
      if (onAskAgentPrompt) {
        onAskAgentPrompt(prompt);
      } else {
        void copyText(prompt);
      }
    },
    [onAskAgentPrompt, copyText]
  );

  const handleNodeContextMenu = (e: React.MouseEvent, node: SimGraphNode) => {
    const isFolder = level === 'folder';
    const importers = visibleEdges.filter((edge) => edge.to === node.id).map((edge) => edge.from);
    const isPinned = node.fx != null || node.fy != null;

    openContextMenu(e, {
      title: node.label,
      subtitle: `${node.id} · ${node.data.in_degree} importers`,
      items: isFolder
        ? [
            {
              id: 'expand-folder',
              label: 'Expand folder into files',
              icon: <FolderOpen className="w-3.5 h-3.5" />,
              onSelect: () => expandFolder(node.id),
            },
            {
              id: 'center-folder',
              label: 'Center camera here',
              icon: <Maximize2 className="w-3.5 h-3.5" />,
              onSelect: () => panToNode(node.id),
            },
            ...(isPinned
              ? [
                  {
                    id: 'unpin-node',
                    label: 'Unpin dragged position',
                    icon: <PinOff className="w-3.5 h-3.5" />,
                    onSelect: () => unpinNode(node.id),
                  },
                ]
              : []),
            { type: 'separator', id: 'sep-1' },
            {
              id: 'ask-folder',
              label: 'Ask Agent about this folder',
              icon: <MessageSquarePlus className="w-3.5 h-3.5" />,
              onSelect: () => askImpactForPath(node.id, importers),
            },
            {
              id: 'copy-folder',
              label: 'Copy folder path',
              icon: <Copy className="w-3.5 h-3.5" />,
              onSelect: () => copyText(node.id),
            },
          ]
        : [
            {
              id: 'inspect-file',
              label: 'Inspect symbols & dependencies',
              icon: <GitFork className="w-3.5 h-3.5" />,
              onSelect: () => {
                setSelectedFile(node.id);
                setInspectorTab('deps');
              },
            },
            {
              id: 'peek-file',
              label: 'Peek source code',
              icon: <Eye className="w-3.5 h-3.5" />,
              onSelect: () => {
                setSelectedFile(node.id);
                setInspectorTab('code');
              },
            },
            {
              id: 'focus-neighborhood',
              label: 'Focus neighborhood around file',
              icon: <Sparkles className="w-3.5 h-3.5" />,
              onSelect: () => focusFile(node.id),
            },
            ...(onOpenProjectFile
              ? [
                  {
                    id: 'open-editor',
                    label: 'Open in Workspace Editor',
                    icon: <ExternalLink className="w-3.5 h-3.5" />,
                    onSelect: () => onOpenProjectFile(node.id),
                  },
                  {
                    id: 'open-split',
                    label: 'Open in Split Pane',
                    icon: <Layers className="w-3.5 h-3.5" />,
                    onSelect: () => onOpenProjectFile(node.id, { split: true }),
                  },
                ]
              : []),
            ...(isPinned
              ? [
                  {
                    id: 'unpin-node',
                    label: 'Unpin dragged position',
                    icon: <PinOff className="w-3.5 h-3.5" />,
                    onSelect: () => unpinNode(node.id),
                  },
                ]
              : []),
            { type: 'separator', id: 'sep-2' },
            {
              id: 'ask-impact',
              label: `Ask Agent impact (${importers.length} importers)`,
              icon: <MessageSquarePlus className="w-3.5 h-3.5" />,
              onSelect: () => askImpactForPath(node.id, importers),
            },
            {
              id: 'copy-path',
              label: 'Copy file path',
              icon: <Copy className="w-3.5 h-3.5" />,
              onSelect: () => copyText(node.id),
            },
          ],
    });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchText.trim();
    if (!q) return;
    if (searchResults.length > 0) {
      focusFile(searchResults[0].path);
      return;
    }
    const direct = simNodes.find(
      (n) => n.id === q || n.id.toLowerCase().includes(q.toLowerCase())
    );
    if (direct) {
      if (level === 'folder') expandFolder(direct.id);
      else focusFile(direct.id);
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

  // Neighborhood lookup for highlight dimming
  const connectedToHighlight = useMemo(() => {
    if (!activeHighlight) return null;
    const set = new Set<string>([activeHighlight]);
    for (const e of visibleEdges) {
      if (e.from === activeHighlight) set.add(e.to);
      if (e.to === activeHighlight) set.add(e.from);
    }
    return set;
  }, [activeHighlight, visibleEdges]);

  const hoveredNode = hoveredPath ? nodeMap.get(hoveredPath) || null : null;
  const hoveredStats = useMemo(() => {
    if (!hoveredPath) return { out: 0, inc: 0 };
    let out = 0;
    let inc = 0;
    for (const e of visibleEdges) {
      if (e.from === hoveredPath) out += e.weight;
      if (e.to === hoveredPath) inc += e.weight;
    }
    return { out, inc };
  }, [hoveredPath, visibleEdges]);

  // Interactive breadcrumb segments
  const focusSegments = useMemo(() => {
    if (!focus) return [];
    const parts = focus.split('/').filter(Boolean);
    return parts.map((seg, idx) => ({
      label: seg,
      fullPath: parts.slice(0, idx + 1).join('/'),
    }));
  }, [focus]);

  const zoomBy = (factor: number) => {
    const svgEl = svgRef.current;
    const zoom = zoomBehaviorRef.current;
    if (!svgEl || !zoom) return;
    d3.select(svgEl).transition().duration(160).call(zoom.scaleBy, factor);
  };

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
      {/* Flow animation keyframes */}
      <style>{`
        @keyframes cortex-flow-dash {
          to { stroke-dashoffset: -18; }
        }
        .cortex-edge-flow {
          stroke-dasharray: 5 4;
          animation: cortex-flow-dash 0.75s linear infinite;
        }
      `}</style>

      {/* Top Toolbar: Breadcrumbs · Layout Mode · Connected Filter · Hotspots · Search · Zoom */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 backdrop-blur-xs z-20">
        {/* Left: Breadcrumbs + Stats */}
        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
          {level === 'file' ? (
            <button
              type="button"
              onClick={backToFolders}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11.5px] font-medium border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Folders
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[6px] bg-[var(--bg-elevated)]/70 border border-[var(--border-subtle)] text-[11.5px] font-medium text-[var(--text-primary)]">
              <Folder className="w-3.5 h-3.5 text-[var(--accent)]" />
              All Folders
            </span>
          )}

          {focusSegments.map((seg, i) => {
            const isLast = i === focusSegments.length - 1;
            return (
              <React.Fragment key={seg.fullPath}>
                <ChevronRight className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
                <button
                  type="button"
                  onClick={() => expandFolder(seg.fullPath)}
                  className={`px-1.5 py-0.5 rounded text-[11.5px] font-mono truncate max-w-[160px] transition-colors cursor-pointer ${
                    isLast
                      ? 'text-[var(--text-primary)] font-semibold bg-[var(--bg-elevated)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                  title={seg.fullPath}
                >
                  {seg.label}
                </button>
              </React.Fragment>
            );
          })}

          {graphQuery.data && (
            <span className="ml-1 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
              {simNodes.length}
              {graphQuery.data.truncated ? `/${graphQuery.data.total_nodes}` : ''}{' '}
              {level === 'folder' ? 'folders' : 'files'} · {visibleEdges.length} edges
            </span>
          )}
        </div>

        {/* Right: Layout Switcher · Connected Toggle · Hotspots · Search · Zoom */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Layout switcher: Force / Layered / Radial */}
          <div
            role="group"
            aria-label="Graph layout mode"
            className="inline-flex items-center p-0.5 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]"
          >
            {(
              [
                { id: 'force', label: 'Force', icon: Network },
                { id: 'layered', label: 'Layered', icon: Layers },
                { id: 'radial', label: 'Hubs', icon: Orbit },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setLayoutMode(id)}
                aria-pressed={layoutMode === id}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11px] font-medium transition-colors cursor-pointer ${
                  layoutMode === id
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-2xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </div>

          {/* Hide isolated / orphan nodes */}
          <button
            type="button"
            onClick={() => setHideOrphans((v) => !v)}
            aria-pressed={hideOrphans}
            title="Hide standalone folders/files with zero import edges"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-[7px] text-[11px] font-medium border transition-colors cursor-pointer ${
              hideOrphans
                ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--text-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
            }`}
          >
            <Filter className="w-3 h-3" />
            <span className="hidden md:inline">Connected</span>
          </button>

          {/* Hotspots leaderboard popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setHotspotsOpen((v) => !v)}
              aria-expanded={hotspotsOpen}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-[7px] text-[11px] font-medium border transition-colors cursor-pointer ${
                hotspotsOpen
                  ? 'border-amber-500/60 bg-amber-500/12 text-amber-300'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Flame className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden md:inline">Hotspots</span>
            </button>

            {hotspotsOpen && hotspots.length > 0 && (
              <div
                role="dialog"
                aria-label="Most imported hotspots"
                className="absolute right-0 mt-1.5 w-72 rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-2xl p-2 z-40"
              >
                <div className="flex items-center justify-between px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <span>Top Imported Hubs</span>
                  <button
                    type="button"
                    onClick={() => setHotspotsOpen(false)}
                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
                <div className="mt-1 space-y-0.5 max-h-64 overflow-auto">
                  {hotspots.map((h, i) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => {
                        setHotspotsOpen(false);
                        panToNode(h.id);
                        if (level === 'file') setSelectedFile(h.id);
                        else setHoveredPath(h.id);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-[7px] hover:bg-[var(--bg-hover)] text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[10px] font-mono text-[var(--text-muted)] w-3">{i + 1}</span>
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ background: h.color }}
                        />
                        <span className="text-[11.5px] font-mono text-[var(--text-primary)] truncate">
                          {h.label}
                        </span>
                      </div>
                      <span className="shrink-0 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 font-mono text-[10.5px]">
                        ← {h.data.in_degree}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Search box */}
          <form onSubmit={handleSearchSubmit} className="relative w-52">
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
                className="absolute z-40 left-0 right-0 mt-1 max-h-56 overflow-auto rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-xl py-1"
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

          {/* Camera zoom controls */}
          <div className="inline-flex items-center rounded-[7px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
            <button
              type="button"
              onClick={() => zoomBy(1.25)}
              aria-label="Zoom in"
              title="Zoom in"
              className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => zoomBy(0.8)}
              aria-label="Zoom out"
              title="Zoom out"
              className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => fitToView(true)}
              aria-label="Reset zoom"
              title="Fit graph to view"
              className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Split: Interactive Canvas + Contextual File Side Panel */}
      <div className="relative flex-1 flex min-h-0 overflow-hidden">
        <div
          ref={containerRef}
          className="relative flex-1 min-w-0 overflow-hidden select-none"
          onClick={() => {
            setSearchOpen(false);
            setHotspotsOpen(false);
          }}
        >
          {/* Ambient radial glow backdrop */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 48%, rgba(139, 92, 246, 0.08) 0%, rgba(56, 189, 248, 0.03) 34%, transparent 72%)',
            }}
          />

          {graphQuery.isLoading ? (
            <div className="h-full flex items-center justify-center text-[12px] text-[var(--text-muted)]">
              Loading code graph…
            </div>
          ) : graphQuery.isError ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-center p-6">
              <p className="text-[12.5px] font-medium text-[var(--status-err)]">Failed to load code graph.</p>
              <button
                type="button"
                onClick={() => void graphQuery.refetch()}
                className="px-2.5 py-1 rounded-[6px] text-[11.5px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : simNodes.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-[var(--text-muted)]">
              <FileCode2 className="w-7 h-7 mb-2 opacity-50" />
              <p className="text-[13px] font-medium text-[var(--text-primary)]">No matching modules</p>
              <p className="text-[12px] mt-1">
                {hideOrphans || activeLang
                  ? 'Try clearing active language or connected-only filters.'
                  : 'Rebuild Cortex to index files and imports.'}
              </p>
            </div>
          ) : (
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
          )}

          {/* Interactive Bottom Language Filter & Flow Key */}
          {languagesPresent.length > 0 && (
            <div className="absolute bottom-3 left-3 z-20 flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-[9px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/92 backdrop-blur-sm shadow-lg text-[10.5px]">
              {languagesPresent.map(([lang, count]) => {
                const isActive = activeLang === lang;
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setActiveLang((curr) => (curr === lang ? null : lang))}
                    aria-pressed={isActive}
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold ring-1 ring-[var(--border-strong)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]/60'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ background: colorForLanguage(lang) }}
                    />
                    <span>{lang}</span>
                    <span className="font-mono text-[9.5px] text-[var(--text-muted)]">{count}</span>
                  </button>
                );
              })}
              {activeLang && (
                <button
                  type="button"
                  onClick={() => setActiveLang(null)}
                  className="px-1.5 py-0.5 text-[10.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Clear
                </button>
              )}
              <span className="hidden xl:inline-flex items-center gap-2 ml-1 pl-2 border-l border-[var(--border-subtle)] text-[10px] text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-0.5 bg-sky-400 inline-block" /> imports
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-0.5 bg-amber-400 inline-block" /> imported by
                </span>
              </span>
            </div>
          )}

          {/* Floating Glass Hover Card */}
          {hoveredNode && (
            <div className="pointer-events-none absolute bottom-3 right-3 z-20 max-w-xs rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-elevated)]/95 backdrop-blur-md shadow-2xl px-3.5 py-2.5 text-[11.5px]">
              <div className="flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ background: hoveredNode.color }}
                />
                <span className="font-mono font-semibold text-[var(--text-primary)] break-all">
                  {hoveredNode.id}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-[10.5px] font-mono text-[var(--text-secondary)]">
                {hoveredNode.data.lang && <span>{hoveredNode.data.lang}</span>}
                {hoveredNode.data.file_count != null && <span>{hoveredNode.data.file_count} files</span>}
                <span>{hoveredNode.data.symbol_count} symbols</span>
                <span className="text-sky-400">→ {hoveredStats.out} out</span>
                <span className="text-amber-400">← {hoveredNode.data.in_degree} in</span>
              </div>
              <p className="mt-1 text-[10px] text-[var(--text-muted)]">
                {level === 'folder'
                  ? 'Click to expand files · Drag to pin · Right-click for actions'
                  : 'Click to inspect · Double-click to center · Right-click for actions'}
              </p>
            </div>
          )}
        </div>

        {/* Actionable File Detail Side Panel */}
        {selectedFile && (
          <aside
            aria-label="File dependency details"
            className="w-88 sm:w-96 shrink-0 border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col min-h-0 overflow-hidden z-20 shadow-xl"
          >
            {/* Header */}
            <div className="shrink-0 px-4 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ background: colorForLanguage(selectedFileNode?.data.lang) }}
                    />
                    <span className="text-[12.5px] font-mono font-semibold text-[var(--text-primary)] break-all">
                      {selectedFile}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-[var(--text-muted)] font-mono">
                    {selectedFileNode?.data.lang && <span>{selectedFileNode.data.lang}</span>}
                    <span>
                      · {selectedFileNode?.data.symbol_count ?? fileSymbolsQuery.data?.length ?? 0} symbols
                    </span>
                    <span className="text-amber-400/90">
                      · {selectedFileNode?.data.in_degree ?? selectedImporters.length} importers
                    </span>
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

              {/* Quick Actions Bar */}
              <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                {onOpenProjectFile && (
                  <button
                    type="button"
                    onClick={() => onOpenProjectFile(selectedFile)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11px] font-medium bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Open File
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => askImpactForPath(selectedFile, selectedImporters)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11px] font-medium border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  title="Ask Agent about the impact of modifying this file"
                >
                  <MessageSquarePlus className="w-3 h-3" />
                  Ask Impact
                </button>
                <button
                  type="button"
                  onClick={() => focusFile(selectedFile)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11px] font-medium border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  title="Re-center file graph around this file"
                >
                  <Sparkles className="w-3 h-3" />
                  Focus
                </button>
                <button
                  type="button"
                  onClick={() => void copyText(selectedFile)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[11px] font-medium border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  aria-label="Copy file path"
                >
                  {copiedPath === selectedFile ? (
                    <Check className="w-3 h-3 text-[var(--status-ok)]" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                </button>
              </div>

              {/* Inspector Sub-Tabs: Dependencies vs Source Peek */}
              <div className="flex items-center gap-1 mt-2.5 p-0.5 rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => setInspectorTab('deps')}
                  className={`flex-1 py-1 rounded-[5px] text-[11px] font-medium transition-colors cursor-pointer ${
                    inspectorTab === 'deps'
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                  }`}
                >
                  Graph & Symbols
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab('code')}
                  className={`flex-1 py-1 rounded-[5px] text-[11px] font-medium transition-colors cursor-pointer ${
                    inspectorTab === 'code'
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                  }`}
                >
                  Source Peek
                </button>
              </div>
            </div>

            {inspectorTab === 'code' ? (
              <div className="flex-1 overflow-auto bg-[var(--bg-canvas)] font-mono text-[11px] leading-relaxed">
                {peekLoading ? (
                  <p className="p-4 text-[var(--text-muted)]">Loading source…</p>
                ) : peekContent == null ? (
                  <p className="p-4 text-[var(--text-muted)]">Source preview unavailable.</p>
                ) : (
                  <div className="py-2">
                    {peekContent.split('\n').map((lineText, idx) => {
                      const lineNo = idx + 1;
                      const isTarget = peekLine === lineNo;
                      return (
                        <div
                          key={lineNo}
                          ref={isTarget ? peekLineRef : undefined}
                          className={`flex px-3 py-0.5 ${
                            isTarget ? 'bg-[var(--accent)]/20 text-[var(--text-primary)]' : ''
                          }`}
                        >
                          <span className="w-9 shrink-0 select-none text-right pr-3 text-[var(--text-muted)]">
                            {lineNo}
                          </span>
                          <span className="whitespace-pre overflow-x-auto text-[var(--text-secondary)]">
                            {lineText || ' '}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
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
                        <li key={`${hit.symbol}-${hit.line}`}>
                          <button
                            type="button"
                            onClick={() => {
                              setPeekLine(hit.line ?? null);
                              setInspectorTab('code');
                            }}
                            title="Click to jump to line in Source Peek"
                            className="w-full flex items-center justify-between gap-2 px-2 py-1 rounded-[6px] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)]/60 font-mono text-[11.5px] text-left cursor-pointer"
                          >
                            <span className="text-[var(--text-primary)] truncate">
                              {hit.symbol || hit.excerpt}
                            </span>
                            {hit.line != null && (
                              <span className="text-[10.5px] text-[var(--text-muted)] shrink-0">
                                :{hit.line}
                              </span>
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {/* Imports */}
                <section>
                  <h4 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-sky-400/90 mb-1.5">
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
                  <h4 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-amber-400/90 mb-1.5">
                    <ArrowDownLeft className="w-3.5 h-3.5" />
                    Imported by ({selectedImporters.length})
                  </h4>
                  {selectedImporters.length === 0 ? (
                    <p className="text-[11.5px] text-[var(--text-muted)]">
                      Not imported by any indexed file.
                    </p>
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
            )}
          </aside>
        )}
      </div>
    </div>
  );
};
