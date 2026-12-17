import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  Bot,
  Brain,
  CheckCircle2,
  Clock,
  Cpu,
  Crosshair,
  MessageSquarePlus,
  PauseCircle,
  RefreshCw,
  ShieldAlert,
  Square,
  Terminal,
  Trash2,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import {
  GatewaySubagentRun,
  GatewayVirtualKey,
} from '../../types/gateway';
import { approvalRemainingSeconds, isApprovalActive } from '../../lib/agents/approvalTimer';
import { LatencyHeartbeat } from '../gateway/LatencyHeartbeat';
import { CustomSelect } from '../ui/CustomSelect';
import {
  NodeState,
  TreeViewMode,
  UnifiedTreeNode,
} from '../../lib/agentTree/layout';
import type { LatencySignal, NodeEventRow } from '../../lib/agentTree/signals';
import type { ComputedAgentMetrics } from '../gateway/GatewayAgentStats';




function NodeGlyph({ state, phase }: { state: NodeState; phase: string }) {
  if (state === 'root') return <Cpu className="w-4 h-4 text-[var(--accent)] shrink-0" />;
  if (state === 'approval') return <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />;
  if (state === 'completed') return <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />;
  if (state === 'failed' || state === 'cancelled')
    return <XCircle className="w-4 h-4 text-red-400 shrink-0" />;
  if (state === 'working') {
    if (phase === 'thinking') return <Brain className="w-4 h-4 text-[var(--accent)] shrink-0" />;
    if (phase === 'calling_tool')
      return <Wrench className="w-4 h-4 text-[var(--accent)] shrink-0" />;
    return <Bot className="w-4 h-4 text-[var(--accent)] shrink-0" />;
  }
  return <PauseCircle className="w-4 h-4 text-[var(--text-muted)] shrink-0" />;
}

interface NodeInspectorProps {
  open: boolean;
  onClose: () => void;
  selectedNode: UnifiedTreeNode | null;
  selectedNodeMetrics: ComputedAgentMetrics | null;
  selectedNodeEvents: NodeEventRow[];
  getNodeLatencySignal: (node: UnifiedTreeNode) => LatencySignal;
  inspectorTab: 'overview' | 'trace';
  setInspectorTab: (tab: 'overview' | 'trace') => void;
  viewMode: TreeViewMode;
  isConnected: boolean;
  fetchedDetail: GatewaySubagentRun | null;
  loadingDetail: boolean;
  spawnPrompt: string;
  setSpawnPrompt: (v: string) => void;
  spawnParentId?: string;
  setSpawnParentId?: (v: string) => void;
  spawnApiKey?: string;
  setSpawnApiKey?: (v: string) => void;
  virtualKeys?: GatewayVirtualKey[];
  subagentTree?: GatewaySubagentRun[];
  spawning: boolean;
  spawnNotice: string;
  focusNode: (id: string) => void;
  onPingGateway?: () => Promise<void> | void;
  onLaunchChat: (model: string, teamId?: string | null) => void;
  handleApprove: (node: UnifiedTreeNode, approve: boolean) => void;
  handleCancel: (node: UnifiedTreeNode) => void;
  handleFetchDetail: (node: UnifiedTreeNode) => void;
  handleDeleteRun: (node: UnifiedTreeNode) => void;
  handleSpawnSubagent: (e: React.FormEvent, customRole?: string, customModel?: string) => void;
}

/** Slide-over drawer for the selected node: overview, latency, metrics, trace, and run actions. */
export const NodeInspector: React.FC<NodeInspectorProps> = ({
  open: inspectorOpen,
  onClose,
  selectedNode,
  selectedNodeMetrics,
  selectedNodeEvents,
  getNodeLatencySignal,
  inspectorTab,
  setInspectorTab,
  viewMode,
  isConnected,
  fetchedDetail,
  loadingDetail,
  spawnPrompt,
  setSpawnPrompt,
  spawnParentId = '',
  setSpawnParentId,
  spawnApiKey = '',
  setSpawnApiKey,
  virtualKeys = [],
  subagentTree = [],
  spawning,
  spawnNotice,
  focusNode,
  onPingGateway,
  onLaunchChat,
  handleApprove,
  handleCancel,
  handleFetchDetail,
  handleDeleteRun,
  handleSpawnSubagent,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!selectedNode?.approval) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [selectedNode?.approval]);
  return (
    <AnimatePresence>
      {inspectorOpen && selectedNode && (
        <motion.aside
          initial={{ x: 360, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 360, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 32 }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="absolute top-3 right-3 bottom-3 w-[360px] max-w-[calc(100%-24px)] z-30 rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)]/96 backdrop-blur-md flex flex-col overflow-hidden shadow-2xl"
        >
          {/* Inspector Header */}
          <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <NodeGlyph state={selectedNode.state} phase={selectedNode.phase} />
              <div className="min-w-0">
                <div className="text-sm font-semibold font-mono text-[var(--text-primary)] truncate">
                  {selectedNode.name}
                </div>
                <div className="text-[11px] font-mono text-[var(--text-muted)] break-all" title={selectedNode.model}>
                  {selectedNode.phase} · {selectedNode.model}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {viewMode === 'graph' && (
                <button
                  type="button"
                  onClick={() => focusNode(selectedNode.id)}
                  title="Center on node"
                  className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close inspector"
                className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Inspector Tabs: Overview vs Live Trace */}
          <div className="px-4 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-center gap-1">
            {(
              [
                { id: 'overview', label: 'Overview' },
                { id: 'trace', label: `Trace (${selectedNodeEvents.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setInspectorTab(t.id)}
                className={`flex-1 py-1 text-xs font-medium rounded-[var(--radius-sm)] transition-colors ${
                  inspectorTab === t.id
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Inspector Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
            {inspectorTab === 'trace' ? (
              <div className="space-y-2">
                {selectedNodeEvents.length === 0 ? (
                  <div className="py-6 text-center text-[var(--text-muted)]">
                    No trace events recorded for this node yet.
                  </div>
                ) : (
                  selectedNodeEvents.map((ev, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] space-y-1 font-mono"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)] font-medium">
                          <Activity className="w-3 h-3 text-[var(--accent)]" />
                          <span>{ev.phase}</span>
                        </span>
                        {ev.ms > 0 && (
                          <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
                            {ev.ms}ms
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] break-words">
                        {ev.detail}
                      </div>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <>
                {/* Live Node Latency Heartbeat Oscilloscope */}
                {(() => {
                  const sig = getNodeLatencySignal(selectedNode);
                  return (
                    <LatencyHeartbeat
                      variant="panel"
                      scale={sig.scale}
                      label={
                        selectedNode.state === 'root'
                          ? 'Gateway Heartbeat'
                          : 'Node Latency Heartbeat'
                      }
                      latencyMs={sig.latestMs}
                      samples={sig.samples}
                      status={sig.status}
                      pulseTimestamp={sig.latestTs}
                      onPing={selectedNode.state === 'root' ? onPingGateway : undefined}
                    />
                  );
                })()}

                {/* Elapsed + Historical Agent Metrics */}
                {selectedNode.durationMs !== undefined && selectedNode.state !== 'idle' && (
                  <div className="flex items-center justify-between text-[var(--text-muted)] font-mono tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      <span>Run Elapsed</span>
                    </span>
                    <span className="text-[var(--text-primary)]">
                      {(selectedNode.durationMs / 1000).toFixed(2)}s
                    </span>
                  </div>
                )}

                {selectedNodeMetrics && (
                  <div className="grid grid-cols-3 gap-2 p-2.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono tabular-nums">
                    <div>
                      <div className="text-[10px] text-[var(--text-muted)]">Success</div>
                      <div className="text-xs font-semibold text-emerald-400">
                        {selectedNodeMetrics.successRate !== null
                          ? `${selectedNodeMetrics.successRate.toFixed(0)}%`
                          : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[var(--text-muted)]">Avg Lat</div>
                      <div className="text-xs font-semibold text-[var(--text-primary)]">
                        {selectedNodeMetrics.avgLatencyMs
                          ? selectedNodeMetrics.avgLatencyMs >= 1000
                            ? `${(selectedNodeMetrics.avgLatencyMs / 1000).toFixed(1)}s`
                            : `${Math.round(selectedNodeMetrics.avgLatencyMs)}ms`
                          : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[var(--text-muted)]">Tokens</div>
                      <div className="text-xs font-semibold text-[var(--text-primary)]">
                        {selectedNodeMetrics.totalTokens >= 1000
                          ? `${(selectedNodeMetrics.totalTokens / 1000).toFixed(1)}K`
                          : selectedNodeMetrics.totalTokens}
                      </div>
                    </div>
                  </div>
                )}

                {/* Pending Tool Approval Box */}
                {selectedNode.approval && isApprovalActive(selectedNode.approval, nowMs) && (
                  <div className="p-3 rounded-[var(--radius-sm)] border border-amber-500/45 bg-[var(--bg-canvas)] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-semibold text-amber-400">
                        Tool Call Awaiting Approval
                      </div>
                      {(() => {
                        const rem = approvalRemainingSeconds(selectedNode.approval, nowMs);
                        return rem !== null ? (
                          <span
                            className={`px-1.5 py-0.5 rounded font-mono text-[10px] tabular-nums ${
                              rem <= 15
                                ? 'bg-red-500/20 text-red-300 animate-pulse'
                                : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {rem}s left
                          </span>
                        ) : null;
                      })()}
                    </div>
                    <div className="font-mono text-[var(--text-primary)]">
                      {selectedNode.approval.tool}
                    </div>
                    <pre className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--bg-code)] border border-[var(--border-subtle)] text-[11px] font-mono text-[var(--text-secondary)] overflow-x-auto m-0">
                      {typeof selectedNode.approval.arguments === 'string'
                        ? selectedNode.approval.arguments
                        : JSON.stringify(selectedNode.approval.arguments, null, 2)}
                    </pre>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleApprove(selectedNode, true)}
                        className="flex-1 py-1.5 font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)]"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApprove(selectedNode, false)}
                        className="flex-1 py-1.5 font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-red-400"
                      >
                        Deny
                      </button>
                    </div>
                  </div>
                )}

                {(fetchedDetail?.id === selectedNode.runId
                  ? fetchedDetail?.prompt || selectedNode.prompt
                  : selectedNode.prompt) && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-medium text-[var(--text-muted)]">
                      Prompt
                    </div>
                    <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-secondary)] leading-relaxed">
                      {fetchedDetail?.id === selectedNode.runId
                        ? fetchedDetail?.prompt || selectedNode.prompt
                        : selectedNode.prompt}
                    </div>
                  </div>
                )}

                {(fetchedDetail?.id === selectedNode.runId
                  ? fetchedDetail?.output || selectedNode.output
                  : selectedNode.output) && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-medium text-[var(--text-muted)]">
                      Output
                    </div>
                    <pre className="p-3 rounded-[var(--radius-sm)] bg-[var(--bg-code)] border border-[var(--border-subtle)] font-mono text-[11px] text-[var(--text-primary)] whitespace-pre-wrap max-h-44 overflow-y-auto m-0">
                      {fetchedDetail?.id === selectedNode.runId
                        ? fetchedDetail?.output || selectedNode.output
                        : selectedNode.output}
                    </pre>
                  </div>
                )}

                {(fetchedDetail?.id === selectedNode.runId
                  ? fetchedDetail?.error || selectedNode.error
                  : selectedNode.error) && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-medium text-red-400">Error</div>
                    <pre className="p-3 rounded-[var(--radius-sm)] bg-red-500/10 border border-red-500/30 font-mono text-[11px] text-red-300 whitespace-pre-wrap m-0">
                      {fetchedDetail?.id === selectedNode.runId
                        ? fetchedDetail?.error || selectedNode.error
                        : selectedNode.error}
                    </pre>
                  </div>
                )}

                {selectedNode.agentConfig && (
                  <div className="space-y-2">
                    {selectedNode.agentConfig.description && (
                      <p className="text-[var(--text-secondary)] m-0 leading-relaxed">
                        {selectedNode.agentConfig.description}
                      </p>
                    )}
                    <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] font-mono text-[11px] text-[var(--text-muted)] space-y-1">
                      <div>
                        policy: {selectedNode.agentConfig.tool_policy?.mode || 'all'} ·{' '}
                        {selectedNode.agentConfig.tool_policy?.approval || 'auto'}
                      </div>
                      <div>
                        max_subagents: {selectedNode.agentConfig.tool_policy?.max_subagents ?? 0}
                      </div>
                      {selectedNode.agentConfig.skills?.length ? (
                        <div>skills: {selectedNode.agentConfig.skills.join(', ')}</div>
                      ) : null}
                      {selectedNode.agentConfig.mcp?.length ? (
                        <div>mcp: {selectedNode.agentConfig.mcp.join(', ')}</div>
                      ) : null}
                    </div>
                  </div>
                )}

                {/* Live run controls */}
                {!selectedNode.isSimulated && selectedNode.runId && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={!isConnected || loadingDetail}
                        onClick={() => handleFetchDetail(selectedNode)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${loadingDetail ? 'animate-spin' : ''}`}
                        />
                        <span>{loadingDetail ? 'Fetching...' : 'Fetch Full Detail'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={!isConnected}
                        onClick={() => handleDeleteRun(selectedNode)}
                        title="Delete run from gateway history"
                        className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-red-400 hover:border-red-500/40 disabled:opacity-40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                    {selectedNode.state === 'working' && (
                      <button
                        type="button"
                        onClick={() => handleCancel(selectedNode)}
                        className="w-full inline-flex items-center justify-center gap-1.5 py-2 font-medium rounded-[var(--radius-sm)] border border-red-500/40 text-red-300 hover:bg-red-500/15"
                      >
                        <Square className="w-3 h-3 fill-current" />
                        <span>Cancel Run &amp; Workers</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Dispatch new background task */}
                <form
                  onSubmit={(e) => handleSpawnSubagent(e)}
                  className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5"
                >
                  <div className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                    <Terminal className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                    <span>Dispatch Task to {selectedNode.name}</span>
                  </div>
                  {(setSpawnParentId || setSpawnApiKey) && (
                    <div className="space-y-1.5">
                      {setSpawnParentId && subagentTree.length > 0 && (
                        <CustomSelect
                          mono
                          size="sm"
                          value={spawnParentId || (!selectedNode.isSimulated && selectedNode.runId ? selectedNode.runId : '')}
                          onChange={setSpawnParentId}
                          options={[
                            { value: '', label: 'Parent: root (top-level run)' },
                            ...subagentTree.map((r) => ({
                              value: r.id,
                              label: `Parent: ${r.agent || r.role || r.id} (${r.id.slice(0, 10)})`,
                            })),
                          ]}
                        />
                      )}
                      {setSpawnApiKey && (
                        <input
                          type="text"
                          value={spawnApiKey}
                          onChange={(e) => setSpawnApiKey(e.target.value)}
                          list="inspector-vkeys-list"
                          placeholder="Optional api_key (gw-sk-… budget key)"
                          className="w-full px-2.5 py-1 text-[11px] font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
                        />
                      )}
                      {virtualKeys.length > 0 && (
                        <datalist id="inspector-vkeys-list">
                          {virtualKeys
                            .filter((k) => k.enabled && k.key)
                            .map((k) => (
                              <option key={k.id} value={k.key}>
                                {k.name}
                              </option>
                            ))}
                        </datalist>
                      )}
                    </div>
                  )}
                  <textarea
                    value={spawnPrompt}
                    onChange={(e) => setSpawnPrompt(e.target.value)}
                    rows={2}
                    placeholder={
                      isConnected
                        ? `Assign a background task to ${selectedNode.name}...`
                        : 'Connect eay-gateway to spawn live subagents...'
                    }
                    className="w-full px-3 py-2 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
                  />
                  {spawnNotice && (
                    <div className="text-[11px] font-mono text-[var(--text-secondary)]">
                      {spawnNotice}
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={!isConnected || !spawnPrompt.trim() || spawning}
                      className="flex-1 py-1.5 font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40"
                    >
                      {spawning ? 'Dispatching...' : 'Spawn Worker'}
                    </button>
                    {selectedNode.state !== 'root' && (
                      <button
                        type="button"
                        onClick={() =>
                          onLaunchChat(
                            selectedNode.agentConfig
                              ? `agent/${selectedNode.agentConfig.name}`
                              : selectedNode.model,
                            selectedNode.teamId
                          )
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        <MessageSquarePlus className="w-3.5 h-3.5" />
                        <span>Chat</span>
                      </button>
                    )}
                  </div>
                </form>
              </>
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
};
