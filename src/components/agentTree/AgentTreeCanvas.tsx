import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import {
  GatewayAgent,
  GatewayAnalytics,
  GatewayApproval,
  GatewayConfig,
  GatewayEvent,
  GatewayHealth,
  GatewayLatencySample,
  GatewaySettings,
  GatewayStats,
  GatewaySubagentRun,
  GatewayTeam,
  GatewayUsageRow,
  GatewayVirtualKey,
} from '../../types/gateway';
import {
  buildDemoTree,
  computeTidyLayout,
  LayoutOrientation,
  TreeViewMode,
  UnifiedTreeNode,
} from '../../lib/agentTree/layout';
import {
  buildLiveTreeBranches,
  buildRootTreeNode,
  computeLineageIds,
  computeSearchMatchIds,
} from '../../lib/agentTree/buildLiveTree';
import { useAgentTreeCanvasCamera } from '../../hooks/agentTree/useAgentTreeCanvasCamera';
import { useAgentTreeCanvasDerived } from '../../hooks/agentTree/useAgentTreeCanvasDerived';
import { buildAgentTreeCanvasActions } from '../../hooks/agentTree/buildAgentTreeCanvasActions';
import { NodeInspector } from './NodeInspector';
import { AgentTreeToolbar } from './AgentTreeToolbar';
import { TreeEdgesLayer } from './TreeEdgesLayer';
import { TreeNodeCard } from './TreeNodeCard';
import { CanvasHudAndMinimap } from './CanvasHudAndMinimap';
import { TreeWaterfallTimeline } from './TreeWaterfallTimeline';
import { AgentTreeCanvasOverlays } from './AgentTreeCanvasOverlays';

interface AgentTreeCanvasProps {
  config: GatewayConfig;
  isConnected: boolean;
  gatewayHealth?: GatewayHealth;
  latencyHistory?: GatewayLatencySample[];
  lastHeartbeatTs?: number;
  onPingGateway?: () => Promise<void> | void;
  agents: GatewayAgent[];
  teams: GatewayTeam[];
  subagentTree: GatewaySubagentRun[];
  events: GatewayEvent[];
  approvals: GatewayApproval[];
  usageLogs?: GatewayUsageRow[];
  analytics?: GatewayAnalytics | null;
  stats?: GatewayStats | null;
  routingSettings?: GatewaySettings | null;
  virtualKeys?: GatewayVirtualKey[];
  onRefresh: () => Promise<void>;
  onLaunchChat: (model: string, teamId?: string | null) => void;
}

export const AgentTreeCanvas: React.FC<AgentTreeCanvasProps> = ({
  config,
  isConnected,
  gatewayHealth,
  latencyHistory = [],
  lastHeartbeatTs,
  onPingGateway,
  agents,
  teams,
  subagentTree,
  events,
  approvals,
  usageLogs = [],
  analytics = null,
  stats = null,
  routingSettings = null,
  virtualKeys = [],
  onRefresh,
  onLaunchChat,
}) => {
  const [filter, setFilter] = useState<'all' | 'working' | 'idle'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<TreeViewMode>('graph');
  const [orientation, setOrientation] = useState<LayoutOrientation>('vertical');
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<'overview' | 'trace'>('overview');

  // Pan & Zoom camera state
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState({ w: 1000, h: 640 });
  const [camera, setCamera] = useState({ x: 0, y: 0, zoom: 0.92 });
  const [isDragging, setIsDragging] = useState(false);
  const [isInteracting, setIsInteracting] = useState(false);
  const wheelIdleTimerRef = useRef<number | null>(null);
  const pointerInsideRef = useRef(false);
  const didDragRef = useRef(false);
  const dragOriginRef = useRef<{ x: number; y: number; camX: number; camY: number } | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStateRef = useRef<{
    dist: number;
    midX: number;
    midY: number;
    zoom: number;
    camX: number;
    camY: number;
  } | null>(null);
  const gestureStartZoomRef = useRef<number>(0.92);
  const cameraRef = useRef(camera);
  cameraRef.current = camera;

  // Simulation preview toggle + play/pause stepper
  const [simulationActive, setSimulationActive] = useState<boolean>(() => !isConnected);
  const [simPlaying, setSimPlaying] = useState(true);
  const [simStep, setSimStep] = useState(2);
  const [simApproved, setSimApproved] = useState<boolean | null>(null);

  // Quick Spawn Popover & Inspector state
  const [quickSpawnOpen, setQuickSpawnOpen] = useState(false);
  const [quickSpawnModel, setQuickSpawnModel] = useState('auto');
  const [quickSpawnRole, setQuickSpawnRole] = useState('');
  const [quickSpawnParentId, setQuickSpawnParentId] = useState('');
  const [quickSpawnApiKey, setQuickSpawnApiKey] = useState('');
  const [spawnPrompt, setSpawnPrompt] = useState('');
  const [spawning, setSpawning] = useState(false);
  const [spawnNotice, setSpawnNotice] = useState('');
  const [fetchedDetail, setFetchedDetail] = useState<GatewaySubagentRun | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Track viewport size for minimap rectangle & fit-to-view
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.round(entry.contentRect.width);
        const h = Math.round(entry.contentRect.height);
        if (w > 20 && h > 20) {
          setViewportSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [viewMode]);

  useEffect(() => {
    if (isConnected && (subagentTree.length > 0 || agents.length > 0 || events.length > 0)) {
      setSimulationActive(false);
    }
  }, [isConnected, subagentTree.length, agents.length, events.length]);

  useEffect(() => {
    if (!simulationActive || !simPlaying) return;
    if (simStep === 4 && simApproved === null) return;
    if (simStep >= 6) return;
    const timer = window.setTimeout(() => {
      setSimStep((s) => Math.min(6, s + 1));
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [simulationActive, simPlaying, simStep, simApproved]);

  const liveData = useMemo(
    () => buildLiveTreeBranches({ subagentTree, agents, teams, events, approvals }),
    [subagentTree, agents, teams, events, approvals]
  );

  const demoData = useMemo(() => buildDemoTree(simStep, simApproved), [simStep, simApproved]);
  const activeBranches = simulationActive ? demoData : liveData;

  const rootTree: UnifiedTreeNode = useMemo(
    () =>
      buildRootTreeNode({
        activeBranches,
        filter,
        simulationActive,
        isConnected,
        stats,
        routingSettings,
        gatewayVersion: gatewayHealth?.version,
      }),
    [
      activeBranches,
      filter,
      simulationActive,
      isConnected,
      stats,
      routingSettings,
      gatewayHealth?.version,
    ]
  );

  const layout = useMemo(
    () => computeTidyLayout(rootTree, collapsedIds, orientation),
    [rootTree, collapsedIds, orientation]
  );

  const lineageIds = useMemo(
    () => computeLineageIds(selectedNodeId, layout.nodes),
    [selectedNodeId, layout.nodes]
  );

  const searchMatchIds = useMemo(
    () => computeSearchMatchIds(searchQuery, layout.nodes),
    [searchQuery, layout.nodes]
  );

  const layoutBoundsRef = useRef({
    width: layout.bounds.width,
    height: layout.bounds.height,
    count: layout.nodes.length,
  });
  layoutBoundsRef.current = {
    width: layout.bounds.width,
    height: layout.bounds.height,
    count: layout.nodes.length,
  };

  const {
    fitToView,
    zoomByCenter,
    focusNode,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
  } = useAgentTreeCanvasCamera({
    viewportRef,
    layoutBoundsRef,
    viewportSize,
    camera,
    setCamera,
    isDragging,
    setIsDragging,
    setIsInteracting,
    wheelIdleTimerRef,
    pointerInsideRef,
    didDragRef,
    dragOriginRef,
    activePointersRef,
    pinchStateRef,
    gestureStartZoomRef,
    cameraRef,
    layout,
    viewMode,
    orientation,
    filter,
    simulationActive,
    inspectorOpen,
    setInspectorOpen,
    quickSpawnOpen,
    setQuickSpawnOpen,
    setSelectedNodeId,
  });

  const {
    counts,
    selectedNode,
    selectedNodeMetrics,
    gatewayPingSamples,
    liveGatewayLatencyMs,
    gatewayStatus,
    getNodeLatencySignal,
    selectedNodeEvents,
    timelineRows,
  } = useAgentTreeCanvasDerived({
    activeBranches,
    rootTree,
    layout,
    collapsedIds,
    searchMatchIds,
    selectedNodeId,
    isConnected,
    gatewayHealth,
    latencyHistory,
    lastHeartbeatTs,
    simStep,
    events,
    usageLogs,
    analytics,
    subagentTree,
  });

  const {
    toggleCollapse,
    handleToggleCollapseAll,
    handleSelectNode,
    handleApprove,
    handleCancel,
    handleFetchDetail,
    handleDeleteRun,
    handleSpawnSubagent,
  } = buildAgentTreeCanvasActions({
    config,
    isConnected,
    onRefresh,
    rootTree,
    selectedNode,
    collapsedIds,
    setCollapsedIds,
    setSelectedNodeId,
    setInspectorOpen,
    setSimApproved,
    setSimStep,
    setQuickSpawnOpen,
    quickSpawnParentId,
    setQuickSpawnParentId,
    quickSpawnApiKey,
    spawnPrompt,
    setSpawnPrompt,
    setSpawning,
    setSpawnNotice,
    setFetchedDetail,
    setLoadingDetail,
  });

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <AgentTreeToolbar
        config={config}
        isConnected={isConnected}
        agents={agents}
        subagentTree={subagentTree}
        counts={counts}
        filter={filter}
        onChangeFilter={setFilter}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        searchQuery={searchQuery}
        onChangeSearchQuery={setSearchQuery}
        simulationActive={simulationActive}
        simPlaying={simPlaying}
        simStep={simStep}
        onToggleSimulation={() => {
          setSimulationActive((v) => !v);
          setSimStep(1);
          setSimApproved(null);
          setSimPlaying(true);
        }}
        onToggleSimPlaying={() => setSimPlaying((p) => !p)}
        onStepSimulation={(delta) => {
          setSimPlaying(false);
          setSimStep((s) => Math.max(0, Math.min(6, s + delta)));
        }}
        onReplaySimulation={() => {
          setSimStep(1);
          setSimApproved(null);
          setSimPlaying(true);
        }}
        quickSpawnOpen={quickSpawnOpen}
        onToggleQuickSpawn={() => setQuickSpawnOpen((v) => !v)}
        onCloseQuickSpawn={() => setQuickSpawnOpen(false)}
        quickSpawnRole={quickSpawnRole}
        onChangeQuickSpawnRole={setQuickSpawnRole}
        quickSpawnModel={quickSpawnModel}
        onChangeQuickSpawnModel={setQuickSpawnModel}
        quickSpawnParentId={quickSpawnParentId}
        onChangeQuickSpawnParentId={setQuickSpawnParentId}
        quickSpawnApiKey={quickSpawnApiKey}
        onChangeQuickSpawnApiKey={setQuickSpawnApiKey}
        spawnPrompt={spawnPrompt}
        onChangeSpawnPrompt={setSpawnPrompt}
        spawning={spawning}
        onSubmitQuickSpawn={(e) =>
          handleSpawnSubagent(e, quickSpawnRole || 'worker', quickSpawnModel || 'auto')
        }
      />

      {simulationActive && simStep === 4 && simApproved === null && (
        <div className="px-5 py-2 border-b border-amber-500/40 bg-amber-500/10 text-xs text-amber-300 flex items-center justify-between gap-3 shrink-0">
          <span>
            Approval gate paused on <code className="font-mono">frontend-coder</code> — click{' '}
            <strong>Approve</strong> or <strong>Deny</strong> directly on the amber node to continue.
          </span>
        </div>
      )}

      <div className="relative flex-1 min-h-0 flex overflow-hidden">
        {viewMode === 'graph' ? (
          <div
            ref={viewportRef}
            onPointerEnter={() => {
              pointerInsideRef.current = true;
            }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={(e) => {
              pointerInsideRef.current = false;
              handlePointerUp(e);
            }}
            onDoubleClick={(e) => {
              if ((e.target as HTMLElement).closest('[data-node-card="true"]')) return;
              setIsInteracting(false);
              fitToView();
            }}
            onClick={() => {
              if (didDragRef.current) {
                didDragRef.current = false;
                return;
              }
              setSelectedNodeId(null);
              setInspectorOpen(false);
            }}
            className={`relative flex-1 h-full overflow-hidden select-none touch-none overscroll-none ${
              isDragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
            style={{
              backgroundColor: 'var(--bg-canvas)',
              backgroundImage:
                'radial-gradient(circle, var(--border-strong) 1px, transparent 1px)',
              backgroundSize: `${Math.max(10, Math.round(24 * camera.zoom))}px ${Math.max(10, Math.round(24 * camera.zoom))}px`,
              backgroundPosition: `${camera.x}px ${camera.y}px`,
            }}
          >
            <AgentTreeCanvasOverlays
              liveGatewayLatencyMs={liveGatewayLatencyMs}
              gatewayPingSamples={gatewayPingSamples}
              gatewayStatus={gatewayStatus}
              lastHeartbeatTs={lastHeartbeatTs}
              onPingGateway={onPingGateway}
              filter={filter}
              setFilter={setFilter}
              counts={counts}
              isConnected={isConnected}
              simulationActive={simulationActive}
              layoutNodeCount={layout.nodes.length}
              inspectorOpen={inspectorOpen}
              setQuickSpawnOpen={setQuickSpawnOpen}
              setSimulationActive={setSimulationActive}
              setSimStep={setSimStep}
              setSimApproved={setSimApproved}
              setSimPlaying={setSimPlaying}
            />

            {/* Transformed Graph Stage */}
            <div
              className="absolute top-0 left-0 origin-top-left will-change-transform"
              style={{
                width: layout.bounds.width,
                height: layout.bounds.height,
                transform: `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${camera.zoom})`,
                transition:
                  isDragging || isInteracting
                    ? 'none'
                    : 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              <TreeEdgesLayer
                width={layout.bounds.width}
                height={layout.bounds.height}
                edges={layout.edges}
                orientation={orientation}
                lineageIds={lineageIds}
              />

              <AnimatePresence>
                {layout.nodes.map((pos) => (
                  <TreeNodeCard
                    key={pos.node.id}
                    pos={pos}
                    orientation={orientation}
                    isSelected={selectedNodeId === pos.node.id}
                    isCollapsed={collapsedIds.has(pos.node.id)}
                    dimmedByLineage={Boolean(lineageIds && !lineageIds.has(pos.node.id))}
                    matchedBySearch={Boolean(searchMatchIds && searchMatchIds.has(pos.node.id))}
                    dimmedBySearch={Boolean(searchMatchIds && !searchMatchIds.has(pos.node.id))}
                    signal={getNodeLatencySignal(pos.node)}
                    onSelect={handleSelectNode}
                    onApprove={handleApprove}
                    onToggleCollapse={toggleCollapse}
                  />
                ))}
              </AnimatePresence>
            </div>

            <CanvasHudAndMinimap
              camera={camera}
              viewportSize={viewportSize}
              layout={layout}
              orientation={orientation}
              selectedNodeId={selectedNodeId}
              inspectorOpen={inspectorOpen}
              hasCollapsedBranches={collapsedIds.size > 0}
              onZoomDelta={(delta) =>
                zoomByCenter({ factor: delta > 0 ? 1.18 : 1 / 1.18 })
              }
              onResetZoom={() => zoomByCenter({ absolute: 1 })}
              onFitToView={() => {
                setIsInteracting(false);
                fitToView();
              }}
              onFocusSelected={focusNode}
              onToggleCollapseAll={handleToggleCollapseAll}
              onToggleOrientation={() =>
                setOrientation((o) => (o === 'vertical' ? 'horizontal' : 'vertical'))
              }
              onPanToWorldPoint={(worldX, worldY, draggingMinimap) => {
                setIsInteracting(Boolean(draggingMinimap));
                setCamera((prev) => ({
                  ...prev,
                  x: viewportSize.w / 2 - worldX * prev.zoom,
                  y: viewportSize.h / 2 - worldY * prev.zoom,
                }));
              }}
            />
          </div>
        ) : (
          <TreeWaterfallTimeline
            rows={timelineRows.rows}
            totalHorizon={timelineRows.totalHorizon}
            selectedNodeId={selectedNodeId}
            onSelectNode={handleSelectNode}
            onApprove={handleApprove}
          />
        )}

        <NodeInspector
          open={inspectorOpen}
          onClose={() => setInspectorOpen(false)}
          selectedNode={selectedNode}
          selectedNodeMetrics={selectedNodeMetrics}
          selectedNodeEvents={selectedNodeEvents}
          getNodeLatencySignal={getNodeLatencySignal}
          inspectorTab={inspectorTab}
          setInspectorTab={setInspectorTab}
          viewMode={viewMode}
          isConnected={isConnected}
          fetchedDetail={fetchedDetail}
          loadingDetail={loadingDetail}
          spawnPrompt={spawnPrompt}
          setSpawnPrompt={setSpawnPrompt}
          spawnParentId={quickSpawnParentId}
          setSpawnParentId={setQuickSpawnParentId}
          spawnApiKey={quickSpawnApiKey}
          setSpawnApiKey={setQuickSpawnApiKey}
          virtualKeys={virtualKeys}
          subagentTree={subagentTree}
          spawning={spawning}
          spawnNotice={spawnNotice}
          focusNode={focusNode}
          onPingGateway={onPingGateway}
          onLaunchChat={onLaunchChat}
          handleApprove={handleApprove}
          handleCancel={handleCancel}
          handleFetchDetail={handleFetchDetail}
          handleDeleteRun={handleDeleteRun}
          handleSpawnSubagent={handleSpawnSubagent}
        />
      </div>
    </div>
  );
};
