import { GatewayEvent, GatewayHealth, GatewayUsageRow } from '../../types/gateway';
import { UnifiedTreeNode } from './layout';

export type LatencySignal = {
  latestMs: number | null;
  samples: number[];
  latestTs: number;
  scale: 'gateway' | 'agent';
  status: GatewayHealth['status'] | 'standby';
};

export interface LatencyInputs {
  liveGatewayLatencyMs: number | null;
  gatewayPingSamples: number[];
  lastHeartbeatTs: number;
  gatewayStatus: GatewayHealth['status'];
  simStep: number;
  events: GatewayEvent[];
  usageLogs: GatewayUsageRow[];
}

/** Latency for one node: gateway pings for the root, else SSE durations → node duration → usage log. */
export function nodeLatencySignal(
  node: UnifiedTreeNode,
  { liveGatewayLatencyMs, gatewayPingSamples, lastHeartbeatTs, gatewayStatus, simStep, events, usageLogs }: LatencyInputs
): LatencySignal {
    if (node.state === 'root') {
      return {
        latestMs: liveGatewayLatencyMs,
        samples: gatewayPingSamples,
        latestTs: lastHeartbeatTs || 0,
        scale: 'gateway' as const,
        status: gatewayStatus,
      };
    }

    if (node.isSimulated) {
      const ms = node.durationMs ?? (node.state === 'working' ? 1150 : null);
      return {
        latestMs: ms,
        samples: ms ? [Math.round(ms * 0.78), Math.round(ms * 0.92), ms] : [],
        latestTs: simStep,
        scale: 'agent' as const,
        status:
          node.state === 'failed'
            ? ('offline' as const)
            : ms !== null
            ? ('ok' as const)
            : ('standby' as const),
      };
    }

    const nameKey = (node.agentConfig?.name || node.name)
      .trim()
      .replace(/^agent[/:]/i, '')
      .toLowerCase();

    const matchedEvDurations = events
      .filter(
        (ev) =>
          typeof ev.meta?.duration_ms === 'number' &&
          ev.meta.duration_ms > 0 &&
          ((node.runId && ev.run_id === node.runId) ||
            (ev.agent && ev.agent.replace(/^agent[/:]/i, '').toLowerCase() === nameKey))
      )
      .slice(0, 10)
      .reverse();

    const evMs = matchedEvDurations.map((ev) => ev.meta!.duration_ms as number);
    const usageMs = usageLogs
      .filter(
        (u) =>
          u.agent &&
          u.agent.replace(/^agent[/:]/i, '').toLowerCase() === nameKey &&
          typeof u.duration_ms === 'number' &&
          u.duration_ms > 0
      )
      .slice(-10)
      .map((u) => u.duration_ms);

    const samples = [...usageMs, ...evMs];
    if (typeof node.durationMs === 'number' && node.durationMs > 0) {
      samples.push(node.durationMs);
    }

    const latestMs =
      evMs.length > 0
        ? evMs[evMs.length - 1]
        : typeof node.durationMs === 'number' && node.durationMs > 0
        ? node.durationMs
        : usageMs.length > 0
        ? usageMs[usageMs.length - 1]
        : null;

    const latestTs =
      matchedEvDurations.length > 0
        ? matchedEvDurations[matchedEvDurations.length - 1].ts || lastHeartbeatTs || 0
        : lastHeartbeatTs || 0;

    return {
      latestMs,
      samples: samples.slice(-12),
      latestTs,
      scale: 'agent' as const,
      status:
        node.state === 'failed'
          ? ('offline' as const)
          : latestMs !== null
          ? ('ok' as const)
          : ('standby' as const),
    };
}

export type NodeEventRow = { phase: string; detail: string; ms: number };

/** Trace rows for the inspector: a synthetic trace for demo nodes, else this run's gateway events. */
export function nodeEventRows(selectedNode: UnifiedTreeNode, events: GatewayEvent[]): NodeEventRow[] {
    if (selectedNode.isSimulated) {
    const steps: Array<{ phase: string; detail: string; ms: number }> = [
      { phase: 'queued', detail: `Scheduled under ${selectedNode.model}`, ms: 40 },
      { phase: 'routing', detail: `Resolved upstream route · ${selectedNode.model}`, ms: 120 },
    ];
    if (selectedNode.phase !== 'idle' && selectedNode.phase !== 'queued') {
      steps.push({
        phase: selectedNode.phase,
        detail: selectedNode.detail || 'Executing task',
        ms: selectedNode.durationMs || 840,
      });
    }
    return steps;
  }

  const cleanNodeName = selectedNode.name.replace(/^agent[/:]/i, '').toLowerCase();
  return events
    .filter((ev) => {
      const rid = ev.run_id || ev.id;
      return (
        (selectedNode.runId && rid === selectedNode.runId) ||
        (ev.agent && ev.agent.replace(/^agent[/:]/i, '').toLowerCase() === cleanNodeName)
      );
    })
    .slice(0, 24)
    .map((ev) => ({
      phase: ev.phase,
      detail:
        [ev.provider, ev.model || ev.target, ev.meta?.tool || ev.tool, ev.meta?.file, ev.message]
          .filter(Boolean)
          .join(' · ') || 'Event recorded',
      ms: ev.meta?.duration_ms || 0,
    }));
}
