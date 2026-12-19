import React from 'react';
import { Play, Plus } from 'lucide-react';
import { GatewayHealth } from '../../types/gateway';
import { TreeStatusCounts } from '../../lib/agentTree/buildLiveTree';
import { LatencyHeartbeat } from '../gateway/LatencyHeartbeat';

interface AgentTreeCanvasOverlaysProps {
  liveGatewayLatencyMs: number | null;
  gatewayPingSamples: number[];
  gatewayStatus: GatewayHealth['status'];
  lastHeartbeatTs?: number;
  onPingGateway?: () => Promise<void> | void;
  filter: 'all' | 'working' | 'idle';
  setFilter: React.Dispatch<React.SetStateAction<'all' | 'working' | 'idle'>>;
  counts: TreeStatusCounts;
  isConnected: boolean;
  simulationActive: boolean;
  layoutNodeCount: number;
  inspectorOpen: boolean;
  setQuickSpawnOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSimulationActive: React.Dispatch<React.SetStateAction<boolean>>;
  setSimStep: React.Dispatch<React.SetStateAction<number>>;
  setSimApproved: React.Dispatch<React.SetStateAction<boolean | null>>;
  setSimPlaying: React.Dispatch<React.SetStateAction<boolean>>;
}

/** Floating live counters + latency heartbeat and the empty-state guidance card over the graph viewport. */
export const AgentTreeCanvasOverlays: React.FC<AgentTreeCanvasOverlaysProps> = ({
  liveGatewayLatencyMs,
  gatewayPingSamples,
  gatewayStatus,
  lastHeartbeatTs,
  onPingGateway,
  filter,
  setFilter,
  counts,
  isConnected,
  simulationActive,
  layoutNodeCount,
  inspectorOpen,
  setQuickSpawnOpen,
  setSimulationActive,
  setSimStep,
  setSimApproved,
  setSimPlaying,
}) => {
  return (
    <>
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
            {isConnected && !simulationActive && layoutNodeCount === 1 && !inspectorOpen && (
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
    </>
  );
};
