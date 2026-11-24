import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { Play, Plus } from 'lucide-react';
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
  answerApproval,
  cancelSubagent,
  deleteSubagent,
  getSubagentDetail,
  spawnSubagent,
} from '../../lib/gateway';
import { computeAgentMetrics } from '../gateway/GatewayAgentStats';
import { LatencyHeartbeat } from '../gateway/LatencyHeartbeat';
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
  computeTreeStatusCounts,
} from '../../lib/agentTree/buildLiveTree';
import { nodeEventRows, nodeLatencySignal } from '../../lib/agentTree/signals';
import { NodeInspector } from './NodeInspector';
import { AgentTreeToolbar } from './AgentTreeToolbar';
import { TreeEdgesLayer } from './TreeEdgesLayer';
import { TreeNodeCard } from './TreeNodeCard';
import { CanvasHudAndMinimap } from './CanvasHudAndMinimap';
import { TreeWaterfallTimeline } from './TreeWaterfallTimeline';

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
  const MIN_ZOOM = 0.25;
  const MAX_ZOOM = 2.2;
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

  const fitToView = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const vw = el.clientWidth;
    const vh = el.clientHeight;
    if (vw <= 20 || vh <= 20) return;

    const { width: bw, height: bh, count } = layoutBoundsRef.current;
    const safeW = Number.isFinite(bw) && bw > 0 ? bw : 400;
    const safeH = Number.isFinite(bh) && bh > 0 ? bh : 240;
    const isSingleRoot = count <= 1;
    const scaleX = (vw - 48) / safeW;
    const scaleY = (vh - 48) / safeH;
    const maxZoom = isSingleRoot ? 1.0 : 1.04;
    const minZoom = count <= 5 ? 0.75 : 0.52;
    const zoom = Math.max(minZoom, Math.min(maxZoom, Math.min(scaleX, scaleY)));
    const x = (vw - safeW * zoom) / 2;
    const y = isSingleRoot
      ? Math.max(48, (vh - safeH * zoom) / 2 - 56)
      : Math.max(24, (vh - safeH * zoom) / 2);
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(zoom)) {
      setCamera({ x, y, zoom });
    }
  }, []);

  const zoomAroundPoint = useCallback(
    (nextZoomRaw: number, clientOffsetX: number, clientOffsetY: number) => {
      setCamera((prev) => {
        const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(nextZoomRaw.toFixed(4))));
        const ratio = nextZoom / prev.zoom;
        return {
          zoom: nextZoom,
          x: clientOffsetX - (clientOffsetX - prev.x) * ratio,
          y: clientOffsetY - (clientOffsetY - prev.y) * ratio,
        };
      });
    },
    []
  );

  const zoomByCenter = useCallback(
    (factorOrAbsolute: { factor?: number; absolute?: number }) => {
      const el = viewportRef.current;
      const vw = el?.clientWidth || viewportSize.w;
      const vh = el?.clientHeight || viewportSize.h;
      const cx = (vw - (inspectorOpen ? 160 : 0)) / 2;
      const cy = vh / 2;
      setIsInteracting(false);
      setCamera((prev) => {
        const target =
          factorOrAbsolute.absolute !== undefined
            ? factorOrAbsolute.absolute
            : prev.zoom * (factorOrAbsolute.factor ?? 1);
        const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(target.toFixed(4))));
        const ratio = nextZoom / prev.zoom;
        return {
          zoom: nextZoom,
          x: cx - (cx - prev.x) * ratio,
          y: cy - (cy - prev.y) * ratio,
        };
      });
    },
    [inspectorOpen, viewportSize.h, viewportSize.w]
  );

  // Non-passive native wheel & Safari gesture interception so pinch/Ctrl+scroll
  // zooms ONLY the Agent Tree canvas and never zooms the whole browser UI.
  useEffect(() => {
    if (viewMode !== 'graph') return;
    const el = viewportRef.current;
    if (!el) return;

    const markLiveInteraction = () => {
      setIsInteracting(true);
      if (wheelIdleTimerRef.current !== null) {
        window.clearTimeout(wheelIdleTimerRef.current);
      }
      wheelIdleTimerRef.current = window.setTimeout(() => {
        setIsInteracting(false);
        wheelIdleTimerRef.current = null;
      }, 140);
    };

    const onNativeWheel = (e: WheelEvent) => {
      // Allow scrollable overlays inside the viewport if any exist in the future,
      // otherwise always capture wheel/pinch events for the canvas.
      e.preventDefault();
      e.stopPropagation();
      markLiveInteraction();

      const unitMultiplier =
        e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const dx = e.deltaX * unitMultiplier;
      const dy = e.deltaY * unitMultiplier;

      const rect = el.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;

      // Trackpad pinch (browsers set ctrlKey=true) or explicit Ctrl/Cmd + wheel -> smooth zoom
      if (e.ctrlKey || e.metaKey) {
        const clamped = Math.max(-120, Math.min(120, dy));
        const factor = Math.exp(-clamped * 0.01);
        zoomAroundPoint(cameraRef.current.zoom * factor, cursorX, cursorY);
        return;
      }

      // Trackpad 2-finger pan (horizontal/diagonal movement) -> pan smoothly
      if (Math.abs(dx) > 0) {
        setCamera((prev) => ({
          ...prev,
          x: prev.x - dx,
          y: prev.y - dy,
        }));
        return;
      }

      // Pure vertical mouse wheel / scroll -> smooth cursor-anchored zoom
      const clamped = Math.max(-180, Math.min(180, dy));
      const factor = Math.exp(-clamped * 0.0022);
      zoomAroundPoint(cameraRef.current.zoom * factor, cursorX, cursorY);
    };

    type SafariGestureEvent = Event & {
      scale?: number;
      clientX?: number;
      clientY?: number;
    };

    const onGestureStart = (ev: Event) => {
      const e = ev as SafariGestureEvent;
      e.preventDefault();
      gestureStartZoomRef.current = cameraRef.current.zoom;
      markLiveInteraction();
    };

    const onGestureChange = (ev: Event) => {
      const e = ev as SafariGestureEvent;
      e.preventDefault();
      markLiveInteraction();
      const scale = typeof e.scale === 'number' && Number.isFinite(e.scale) ? e.scale : 1;
      const rect = el.getBoundingClientRect();
      const cursorX =
        typeof e.clientX === 'number' ? e.clientX - rect.left : rect.width / 2;
      const cursorY =
        typeof e.clientY === 'number' ? e.clientY - rect.top : rect.height / 2;
      zoomAroundPoint(gestureStartZoomRef.current * scale, cursorX, cursorY);
    };

    const onGestureEnd = (ev: Event) => {
      ev.preventDefault();
    };

    el.addEventListener('wheel', onNativeWheel, { passive: false });
    el.addEventListener('gesturestart', onGestureStart, { passive: false });
    el.addEventListener('gesturechange', onGestureChange, { passive: false });
    el.addEventListener('gestureend', onGestureEnd, { passive: false });

    return () => {
      el.removeEventListener('wheel', onNativeWheel);
      el.removeEventListener('gesturestart', onGestureStart);
      el.removeEventListener('gesturechange', onGestureChange);
      el.removeEventListener('gestureend', onGestureEnd);
      if (wheelIdleTimerRef.current !== null) {
        window.clearTimeout(wheelIdleTimerRef.current);
        wheelIdleTimerRef.current = null;
      }
    };
  }, [viewMode, zoomAroundPoint]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (quickSpawnOpen) setQuickSpawnOpen(false);
        else if (inspectorOpen) {
          setInspectorOpen(false);
          setSelectedNodeId(null);
        }
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isTyping || viewMode !== 'graph') return;

      // Capture Cmd/Ctrl + (+/-/0) while pointer is over canvas so browser zoom doesn't hijack it,
      // and support single-key +, -, 0, F shortcuts.
      const isMod = e.ctrlKey || e.metaKey;
      if (isMod && !pointerInsideRef.current) return;

      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        zoomByCenter({ factor: 1.18 });
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        zoomByCenter({ factor: 1 / 1.18 });
      } else if (e.key === '0') {
        e.preventDefault();
        zoomByCenter({ absolute: 1 });
      } else if (!isMod && (e.key === 'f' || e.key === 'F')) {
        e.preventDefault();
        setIsInteracting(false);
        fitToView();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quickSpawnOpen, inspectorOpen, viewMode, zoomByCenter, fitToView]);

  const focusNode = useCallback(
    (nodeId: string) => {
      const el = viewportRef.current;
      const pos = layout.nodes.find((p) => p.node.id === nodeId);
      if (!el || !pos) return;
      const vw = el.clientWidth;
      const vh = el.clientHeight;
      if (vw <= 20 || vh <= 20) return;
      const targetZoom = Math.max(0.85, Math.min(1.1, camera.zoom));
      const cx = pos.x + pos.width / 2;
      const cy = pos.y + pos.height / 2;
      const rightOffset = inspectorOpen ? 160 : 0;
      const x = (vw - rightOffset) / 2 - cx * targetZoom;
      const y = vh / 2 - cy * targetZoom;
      if (Number.isFinite(x) && Number.isFinite(y)) {
        setCamera({ zoom: targetZoom, x, y });
      }
    },
    [layout.nodes, camera.zoom, inspectorOpen]
  );

  useEffect(() => {
    if (viewMode !== 'graph') return;
    const id = window.requestAnimationFrame(fitToView);
    return () => window.cancelAnimationFrame(id);
  }, [fitToView, orientation, filter, simulationActive, viewMode, layout.nodes.length]);

  useEffect(() => {
    if (viewMode !== 'graph') return;
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        window.requestAnimationFrame(fitToView);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [fitToView, viewMode]);

  const counts = useMemo(() => computeTreeStatusCounts(activeBranches), [activeBranches]);

  const selectedNode = useMemo(() => {
    if (!selectedNodeId) return null;
    return layout.nodes.find((p) => p.node.id === selectedNodeId)?.node || null;
  }, [layout.nodes, selectedNodeId]);

  const selectedNodeMetrics = useMemo(() => {
    if (!selectedNode || selectedNode.state === 'root' || selectedNode.isSimulated) return null;
    const metrics = computeAgentMetrics(
      selectedNode.agentConfig?.name || selectedNode.name,
      usageLogs,
      analytics,
      subagentTree
    );
    return metrics.requests > 0 || metrics.totalTokens > 0 ? metrics : null;
  }, [selectedNode, usageLogs, analytics, subagentTree]);

  const gatewayPingSamples = useMemo(
    () =>
      latencyHistory
        .filter((s) => s.source === 'health' && typeof s.latencyMs === 'number' && s.latencyMs >= 0)
        .map((s) => s.latencyMs as number),
    [latencyHistory]
  );

  const liveGatewayLatencyMs =
    typeof gatewayHealth?.latencyMs === 'number'
      ? gatewayHealth.latencyMs
      : gatewayPingSamples.length > 0
      ? gatewayPingSamples[gatewayPingSamples.length - 1]
      : null;

  const gatewayStatus = gatewayHealth?.status || (isConnected ? 'ok' : 'offline');

  const getNodeLatencySignal = useCallback(
    (node: UnifiedTreeNode) =>
      nodeLatencySignal(node, {
        liveGatewayLatencyMs,
        gatewayPingSamples,
        lastHeartbeatTs: lastHeartbeatTs || 0,
        gatewayStatus,
        simStep,
        events,
        usageLogs,
      }),
    [liveGatewayLatencyMs, gatewayPingSamples, lastHeartbeatTs, gatewayStatus, simStep, events, usageLogs]
  );

  const selectedNodeEvents = useMemo(
    () => (selectedNode ? nodeEventRows(selectedNode, events) : []),
    [selectedNode, events]
  );

  const timelineRows = useMemo(() => {
    const rows: Array<{ node: UnifiedTreeNode; depth: number }> = [];
    const walk = (n: UnifiedTreeNode, depth: number) => {
      if (n.state !== 'root') {
        if (!searchMatchIds || searchMatchIds.has(n.id)) {
          rows.push({ node: n, depth });
        }
      }
      if (!collapsedIds.has(n.id)) {
        n.children.forEach((c) => walk(c, depth + 1));
      }
    };
    walk(rootTree, 0);
    const totalHorizon = Math.max(
      1000,
      ...rows.map((r) => (r.node.startOffsetMs || 0) + (r.node.durationMs || 800))
    );
    return { rows, totalHorizon };
  }, [rootTree, collapsedIds, searchMatchIds]);

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleCollapseAll = () => {
    if (collapsedIds.size > 0) {
      setCollapsedIds(new Set());
      return;
    }
    const collapsible = new Set<string>();
    const walk = (n: UnifiedTreeNode) => {
      if (n.state !== 'root' && n.children.length > 0) collapsible.add(n.id);
      n.children.forEach(walk);
    };
    walk(rootTree);
    setCollapsedIds(collapsible);
  };

  const handleSelectNode = (nodeId: string) => {
    setSelectedNodeId(nodeId);
    setFetchedDetail(null);
    setInspectorOpen(true);
  };

  const handleApprove = async (node: UnifiedTreeNode, approve: boolean) => {
    if (node.isSimulated) {
      setSimApproved(approve);
      setSimStep(5);
      return;
    }
    if (!node.approval) return;
    await answerApproval(config, node.approval.id, approve);
    await onRefresh();
  };

  const handleCancel = async (node: UnifiedTreeNode) => {
    if (node.isSimulated || !node.runId) return;
    await cancelSubagent(config, node.runId);
    await onRefresh();
  };

  const handleFetchDetail = async (node: UnifiedTreeNode) => {
    if (node.isSimulated || !node.runId || !isConnected) return;
    setLoadingDetail(true);
    try {
      const detail = await getSubagentDetail(config, node.runId);
      setFetchedDetail(detail);
    } catch (err) {
      setSpawnNotice(err instanceof Error ? err.message : 'Failed to fetch run detail.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleDeleteRun = async (node: UnifiedTreeNode) => {
    if (node.isSimulated || !node.runId || !isConnected) return;
    try {
      await deleteSubagent(config, node.runId);
      setFetchedDetail(null);
      setInspectorOpen(false);
      setSelectedNodeId(null);
      await onRefresh();
    } catch (err) {
      setSpawnNotice(err instanceof Error ? err.message : 'Failed to delete run.');
    }
  };

  const handleSpawnSubagent = async (
    e: React.FormEvent,
    customRole?: string,
    customModel?: string
  ) => {
    e.preventDefault();
    if (!spawnPrompt.trim() || !isConnected) return;
    setSpawning(true);
    setSpawnNotice('');
    try {
      const targetModel =
        customModel ||
        (selectedNode?.agentConfig
          ? `agent/${selectedNode.agentConfig.name}`
          : selectedNode && selectedNode.state !== 'root'
          ? selectedNode.model
          : 'auto');
      const targetRole =
        customRole || selectedNode?.agentConfig?.name || selectedNode?.name || 'Worker';
      const parentRunId =
        quickSpawnParentId ||
        (!selectedNode?.isSimulated && selectedNode?.runId ? selectedNode.runId : undefined);
      const effectiveApiKey = quickSpawnApiKey.trim() || config.virtualKey.trim() || undefined;
      await spawnSubagent(config, {
        role: targetRole,
        model: targetModel,
        prompt: spawnPrompt.trim(),
        mcp: selectedNode?.agentConfig?.mcp,
        skills: selectedNode?.agentConfig?.skills,
        ...(parentRunId ? { parent_id: parentRunId } : {}),
        ...(effectiveApiKey ? { api_key: effectiveApiKey } : {}),
      });
      setSpawnPrompt('');
      setQuickSpawnParentId('');
      setQuickSpawnOpen(false);
      setSpawnNotice(`Dispatched ${targetRole}.`);
      await onRefresh();
    } catch (err) {
      setSpawnNotice(err instanceof Error ? err.message : 'Spawn failed.');
    } finally {
      setSpawning(false);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-node-card="true"]')) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Start 2-finger touch pinch if two pointers are down
    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      const rect = viewportRef.current?.getBoundingClientRect();
      const midX = (pts[0].x + pts[1].x) / 2 - (rect?.left ?? 0);
      const midY = (pts[0].y + pts[1].y) / 2 - (rect?.top ?? 0);
      pinchStateRef.current = {
        dist,
        midX,
        midY,
        zoom: cameraRef.current.zoom,
        camX: cameraRef.current.x,
        camY: cameraRef.current.y,
      };
      dragOriginRef.current = null;
      setIsDragging(true);
      setIsInteracting(true);
      didDragRef.current = true;
      return;
    }

    didDragRef.current = false;
    setIsDragging(true);
    setIsInteracting(true);
    dragOriginRef.current = {
      x: e.clientX,
      y: e.clientY,
      camX: cameraRef.current.x,
      camY: cameraRef.current.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Handle 2-finger touch pinch zoom + pan
    if (activePointersRef.current.size === 2 && pinchStateRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const nextDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      const rect = viewportRef.current?.getBoundingClientRect();
      const nextMidX = (pts[0].x + pts[1].x) / 2 - (rect?.left ?? 0);
      const nextMidY = (pts[0].y + pts[1].y) / 2 - (rect?.top ?? 0);
      const start = pinchStateRef.current;
      const nextZoom = Math.max(
        MIN_ZOOM,
        Math.min(MAX_ZOOM, Number((start.zoom * (nextDist / start.dist)).toFixed(4)))
      );
      const ratio = nextZoom / start.zoom;
      const nextX = nextMidX - (start.midX - start.camX) * ratio;
      const nextY = nextMidY - (start.midY - start.camY) * ratio;
      if (Number.isFinite(nextX) && Number.isFinite(nextY)) {
        setCamera({ zoom: nextZoom, x: nextX, y: nextY });
      }
      return;
    }

    const origin = dragOriginRef.current;
    if (!isDragging || !origin || typeof origin.camX !== 'number') return;
    const dx = e.clientX - origin.x;
    const dy = e.clientY - origin.y;
    if (Math.hypot(dx, dy) > 4) {
      didDragRef.current = true;
    }
    const nextX = origin.camX + dx;
    const nextY = origin.camY + dy;
    if (!Number.isFinite(nextX) || !Number.isFinite(nextY)) return;
    setCamera((prev) => ({ ...prev, x: nextX, y: nextY }));
  };

  const handlePointerUp = (e?: React.PointerEvent<HTMLDivElement>) => {
    if (e) {
      activePointersRef.current.delete(e.pointerId);
    } else {
      activePointersRef.current.clear();
    }
    if (activePointersRef.current.size < 2) {
      pinchStateRef.current = null;
    }
    if (activePointersRef.current.size === 0) {
      setIsDragging(false);
      setIsInteracting(false);
      dragOriginRef.current = null;
    }
  };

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
            {/* Floating Top-Left Live Counters & Gateway Latency Heartbeat */}
            <div
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="absolute top-3 left-4 z-20 flex flex-wrap items-center gap-2.5 px-3 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/92 backdrop-blur-sm text-[11px] font-mono tabular-nums text-[var(--text-secondary)] shadow-sm"
            >
              <LatencyHeartbeat
                variant="inline"
                scale="gateway"
                label="Gateway"
                latencyMs={liveGatewayLatencyMs}
                samples={gatewayPingSamples}
                status={gatewayStatus}
                pulseTimestamp={lastHeartbeatTs}
                onPing={onPingGateway}
              />
              <span className="h-3.5 w-px bg-[var(--border-subtle)]" aria-hidden="true" />
              <button
                type="button"
                onClick={() => setFilter((f) => (f === 'working' ? 'all' : 'working'))}
                title="Filter active workers"
                className={`inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded transition-colors cursor-pointer ${
                  filter === 'working'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'hover:text-[var(--text-primary)]'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full bg-[var(--accent)] ${
                    counts.working > 0 ? 'animate-pulse' : ''
                  }`}
                />
                <span>{counts.working} active</span>
              </button>
              {counts.approval > 0 && (
                <button
                  type="button"
                  onClick={() => setFilter('working')}
                  className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 cursor-pointer"
                >
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                  <span>{counts.approval} approval</span>
                </button>
              )}
              <span className="inline-flex items-center gap-1.5 text-emerald-400 px-1">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span>{counts.completed} done</span>
              </span>
              <button
                type="button"
                onClick={() => setFilter((f) => (f === 'idle' ? 'all' : 'idle'))}
                title="Filter standby agents"
                className={`inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded transition-colors cursor-pointer ${
                  filter === 'idle'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-[var(--border-strong)]" />
                <span>{counts.idle} standby</span>
              </button>
            </div>

            {/* Empty-State Guidance Card */}
            {isConnected && !simulationActive && layout.nodes.length === 1 && !inspectorOpen && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="absolute left-1/2 -translate-x-1/2 bottom-20 z-20 w-[380px] max-w-[calc(100%-32px)] p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/92 backdrop-blur-md shadow-xl text-center space-y-3"
              >
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    Ready for multi-agent delegation
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)] m-0 leading-relaxed">
                    No active subagent runs or saved agents yet. Dispatch a background worker or preview a live delegation tree.
                  </p>
                </div>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQuickSpawnOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Spawn Worker</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSimulationActive(true);
                      setSimStep(2);
                      setSimApproved(null);
                      setSimPlaying(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    <Play className="w-3 h-3" />
                    <span>Preview Flow</span>
                  </button>
                </div>
              </div>
            )}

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
