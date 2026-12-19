import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as d3 from 'd3';
import { Code2, FileCode2, Folder, FolderOpen } from 'lucide-react';
import { CortexSearchHit } from '../../../lib/gateway';
import { useGateway } from '../../../hooks/gateway/useGatewayConnection';
import {
  useCortexFileSymbols,
  useCortexFilesGraph,
  useCortexStatus,
} from '../../../hooks/projects/useProjectCortex';
import { useCortexFilesGraphLayout } from '../../../hooks/projects/useCortexFilesGraphLayout';
import { useCortexFilesGraphCamera } from '../../../hooks/projects/useCortexFilesGraphCamera';
import { useCortexFilesGraphSearchPeek } from '../../../hooks/projects/useCortexFilesGraphSearchPeek';
import { useCortexFilesGraphSelection } from '../../../hooks/projects/useCortexFilesGraphSelection';
import { useContextMenu } from '../../ui/ContextMenuProvider';
import {
  FilesGraphLayoutMode,
  MAX_FILE_GRAPH_NODES,
  SimGraphLink,
  SimGraphNode,
  colorForLanguage,
  radiusForInDegree,
} from '../../../lib/projects/cortexFilesLayout';
import { buildCortexFilesGraphNodeMenu } from './buildCortexFilesGraphNodeMenu';
import { CortexFilesGraphToolbar } from './CortexFilesGraphToolbar';
import { CortexFilesGraphCanvas } from './CortexFilesGraphCanvas';
import { CortexFilesGraphOverlays } from './CortexFilesGraphOverlays';
import { CortexFilesGraphInspector } from './CortexFilesGraphInspector';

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

  const { nodeMap, visibleEdges, languagesPresent, hotspots } = useCortexFilesGraphLayout({
    graphQuery,
    level,
    focus,
    layoutMode,
    hideOrphans,
    activeLang,
    selectedFile,
    simRef,
    prevPosRef,
    morphRafRef,
    simNodes,
    setSimNodes,
  });

  const {
    fitToView,
    panToNode,
    handleNodePointerDown,
    handleNodePointerMove,
    handleNodePointerUp,
    wasDraggedRef,
    unpinNode,
  } = useCortexFilesGraphCamera({
    containerRef,
    svgRef,
    viewportRef,
    zoomBehaviorRef,
    simRef,
    prevPosRef,
    simNodes,
    setSimNodes,
    nodeMap,
    zoomScale,
    setZoomScale,
    level,
    focus,
    layoutMode,
  });

  useCortexFilesGraphSearchPeek({
    config,
    isConnected,
    projectId,
    canQueryGraph,
    searchText,
    setSearchResults,
    selectedFile,
    inspectorTab,
    peekContent,
    setPeekContent,
    setPeekLoading,
    peekLine,
    peekLineRef,
  });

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
    openContextMenu(
      e,
      buildCortexFilesGraphNodeMenu(node, {
        level,
        visibleEdges,
        expandFolder,
        panToNode,
        unpinNode,
        askImpactForPath,
        copyText,
        setSelectedFile,
        setInspectorTab,
        focusFile,
        onOpenProjectFile,
      })
    );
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

  const {
    selectedFileNode,
    selectedImports,
    selectedImporters,
    activeHighlight,
    connectedToHighlight,
    hoveredNode,
    hoveredStats,
    focusSegments,
  } = useCortexFilesGraphSelection({
    selectedFile,
    hoveredPath,
    focus,
    nodeMap,
    visibleEdges,
  });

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
      <CortexFilesGraphToolbar
        level={level}
        backToFolders={backToFolders}
        focusSegments={focusSegments}
        expandFolder={expandFolder}
        graphQuery={graphQuery}
        simNodes={simNodes}
        visibleEdges={visibleEdges}
        layoutMode={layoutMode}
        setLayoutMode={setLayoutMode}
        hideOrphans={hideOrphans}
        setHideOrphans={setHideOrphans}
        hotspotsOpen={hotspotsOpen}
        setHotspotsOpen={setHotspotsOpen}
        hotspots={hotspots}
        panToNode={panToNode}
        setSelectedFile={setSelectedFile}
        setHoveredPath={setHoveredPath}
        handleSearchSubmit={handleSearchSubmit}
        searchText={searchText}
        setSearchText={setSearchText}
        searchResults={searchResults}
        setSearchResults={setSearchResults}
        searchOpen={searchOpen}
        setSearchOpen={setSearchOpen}
        selectedFile={selectedFile}
        focusFile={focusFile}
        zoomBy={zoomBy}
        fitToView={fitToView}
      />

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
            <CortexFilesGraphCanvas
              svgRef={svgRef}
              viewportRef={viewportRef}
              level={level}
              layoutMode={layoutMode}
              visibleEdges={visibleEdges}
              nodeMap={nodeMap}
              simNodes={simNodes}
              activeHighlight={activeHighlight}
              connectedToHighlight={connectedToHighlight}
              selectedFile={selectedFile}
              focus={focus}
              hoveredPath={hoveredPath}
              setHoveredPath={setHoveredPath}
              zoomScale={zoomScale}
              handleNodePointerDown={handleNodePointerDown}
              handleNodePointerMove={handleNodePointerMove}
              handleNodePointerUp={handleNodePointerUp}
              wasDraggedRef={wasDraggedRef}
              handleNodeClick={handleNodeClick}
              unpinNode={unpinNode}
              focusFile={focusFile}
              handleNodeContextMenu={handleNodeContextMenu}
            />
          )}

          <CortexFilesGraphOverlays
            level={level}
            languagesPresent={languagesPresent}
            activeLang={activeLang}
            setActiveLang={setActiveLang}
            hoveredNode={hoveredNode}
            hoveredStats={hoveredStats}
          />
        </div>

        {/* Actionable File Detail Side Panel */}
        {selectedFile && (
          <CortexFilesGraphInspector
            selectedFile={selectedFile}
            selectedFileNode={selectedFileNode}
            setSelectedFile={setSelectedFile}
            fileSymbolsQuery={fileSymbolsQuery}
            selectedImports={selectedImports}
            selectedImporters={selectedImporters}
            onOpenProjectFile={onOpenProjectFile}
            askImpactForPath={askImpactForPath}
            focusFile={focusFile}
            copyText={copyText}
            copiedPath={copiedPath}
            inspectorTab={inspectorTab}
            setInspectorTab={setInspectorTab}
            peekLoading={peekLoading}
            peekContent={peekContent}
            peekLine={peekLine}
            setPeekLine={setPeekLine}
            peekLineRef={peekLineRef}
          />
        )}
      </div>
    </div>
  );
};
