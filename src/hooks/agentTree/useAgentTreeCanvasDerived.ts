import { useCallback, useMemo } from 'react';
import {
  GatewayAnalytics,
  GatewayEvent,
  GatewayHealth,
  GatewayLatencySample,
  GatewaySubagentRun,
  GatewayUsageRow,
} from '../../types/gateway';
import { computeAgentMetrics } from '../../components/gateway/GatewayAgentStats';
import { computeTidyLayout, UnifiedTreeNode } from '../../lib/agentTree/layout';
import { computeTreeStatusCounts, LiveTreeBranches } from '../../lib/agentTree/buildLiveTree';
import { nodeEventRows, nodeLatencySignal } from '../../lib/agentTree/signals';

/** Derived view data for AgentTreeCanvas: status counts, selection, latency signals and timeline rows. */
export function useAgentTreeCanvasDerived({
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
}: {
  activeBranches: LiveTreeBranches;
  rootTree: UnifiedTreeNode;
  layout: ReturnType<typeof computeTidyLayout>;
  collapsedIds: Set<string>;
  searchMatchIds: Set<string> | null;
  selectedNodeId: string | null;
  isConnected: boolean;
  gatewayHealth?: GatewayHealth;
  latencyHistory: GatewayLatencySample[];
  lastHeartbeatTs?: number;
  simStep: number;
  events: GatewayEvent[];
  usageLogs: GatewayUsageRow[];
  analytics: GatewayAnalytics | null;
  subagentTree: GatewaySubagentRun[];
}) {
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

  return {
    counts,
    selectedNode,
    selectedNodeMetrics,
    gatewayPingSamples,
    liveGatewayLatencyMs,
    gatewayStatus,
    getNodeLatencySignal,
    selectedNodeEvents,
    timelineRows,
  };
}
