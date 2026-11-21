import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  Check,
  GitBranch,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  GatewayAgent,
  GatewayAnalytics,
  GatewayApproval,
  GatewayConfig,
  GatewayEvent,
  GatewayHealth,
  GatewayLatencySample,
  GatewaySubagentRun,
  GatewayTeam,
  GatewayUsageRow,
} from '../types/gateway';
import { answerApproval } from '../lib/gatewayClient';
import { AgentTreeCanvas } from './AgentTreeCanvas';

interface ActivityViewProps {
  config: GatewayConfig;
  isConnected: boolean;
  gatewayHealth?: GatewayHealth;
  latencyHistory?: GatewayLatencySample[];
  lastHeartbeatTs?: number;
  onPingGateway?: () => Promise<void> | void;
  agents: GatewayAgent[];
  teams: GatewayTeam[];
  events: GatewayEvent[];
  subagentTree: GatewaySubagentRun[];
  approvals: GatewayApproval[];
  usageLogs?: GatewayUsageRow[];
  analytics?: GatewayAnalytics | null;
  onRefresh: () => Promise<void>;
  onLaunchChat: (model: string, teamId?: string | null) => void;
}

export const ActivityView: React.FC<ActivityViewProps> = ({
  config,
  isConnected,
  gatewayHealth,
  latencyHistory = [],
  lastHeartbeatTs,
  onPingGateway,
  agents,
  teams,
  events,
  subagentTree,
  approvals,
  usageLogs = [],
  analytics = null,
  onRefresh,
  onLaunchChat,
}) => {
  const [tab, setTab] = useState<'tree' | 'events' | 'approvals'>('tree');
  const [phaseFilter, setPhaseFilter] = useState<string>('all');
  const [refreshing, setRefreshing] = useState(false);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    await onRefresh().finally(() => setRefreshing(false));
  };

  const filteredEvents =
    phaseFilter === 'all' ? events : events.filter((e) => e.phase === phaseFilter);

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[var(--bg-canvas)]">
      {/* Compact Workspace Header Bar */}
      <header className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-5 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="text-sm font-semibold tracking-tight text-[var(--text-primary)] m-0 whitespace-nowrap">
            Agent Tree &amp; Live Activity
          </h1>
          <span className="hidden lg:inline-block h-3.5 w-px bg-[var(--border-subtle)]" />
          <p className="hidden lg:block text-xs text-[var(--text-muted)] m-0 truncate">
            Spatial delegation graph, execution waterfall, live SSE traces, and tool approval gate
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="relative flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
            {(
              [
                { id: 'tree', label: 'Agent Tree', count: null, icon: GitBranch },
                { id: 'events', label: 'Events', count: events.length, icon: Activity },
                { id: 'approvals', label: 'Approvals', count: approvals.length, icon: ShieldAlert },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const isActive = tab === item.id;
              const hasPendingApprovals = item.id === 'approvals' && approvals.length > 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`relative inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-[calc(var(--radius-sm)-2px)] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="activity-subtab-indicator"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      className="absolute inset-0 rounded-[calc(var(--radius-sm)-2px)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
                    />
                  )}
                  <Icon
                    className={`relative z-10 w-3.5 h-3.5 ${
                      hasPendingApprovals ? 'text-amber-500' : ''
                    }`}
                  />
                  <span className="relative z-10">{item.label}</span>
                  {item.count !== null && (
                    <span
                      className={`relative z-10 font-mono text-[10px] tabular-nums ${
                        hasPendingApprovals
                          ? 'text-amber-500 font-semibold'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={!isConnected || refreshing}
            title="Sync gateway state"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 whitespace-nowrap transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
        </div>
      </header>

      {/* AGENT TREE WORKSPACE TAB — Full-Viewport Edge-to-Edge */}
      {tab === 'tree' && (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <AgentTreeCanvas
            config={config}
            isConnected={isConnected}
            gatewayHealth={gatewayHealth}
            latencyHistory={latencyHistory}
            lastHeartbeatTs={lastHeartbeatTs}
            onPingGateway={onPingGateway}
            agents={agents}
            teams={teams}
            subagentTree={subagentTree}
            events={events}
            approvals={approvals}
            usageLogs={usageLogs}
            analytics={analytics}
            onRefresh={onRefresh}
            onLaunchChat={onLaunchChat}
          />
        </div>
      )}

      {/* APPROVALS TAB */}
      {tab === 'approvals' && (
        <div className="flex-1 overflow-y-auto p-6">
          <section className="max-w-5xl mx-auto space-y-3">
            {approvals.length === 0 ? (
              <div className="p-6 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-muted)]">
                No tool calls are waiting for approval. Set an agent policy to{' '}
                <code className="font-mono">manual</code> or{' '}
                <code className="font-mono">manual_for_writes</code> to review MCP writes here.
              </div>
            ) : (
              <div className="space-y-2.5">
                {approvals.map((app) => (
                  <div
                    key={app.id}
                    className="p-4 rounded-[var(--radius-base)] border border-amber-500/40 bg-[var(--bg-surface)] space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold font-mono text-[var(--text-primary)]">
                          {app.tool}
                        </div>
                        <div className="text-xs font-mono text-[var(--text-muted)] mt-0.5">
                          id: {app.id}
                          {app.agent ? ` · agent: ${app.agent}` : ''}
                          {app.run_id ? ` · run: ${app.run_id}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await answerApproval(config, app.id, false);
                            await onRefresh();
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-red-400 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Deny</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await answerApproval(config, app.id, true);
                            await onRefresh();
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </button>
                      </div>
                    </div>
                    <pre className="p-3 rounded-[var(--radius-sm)] bg-[var(--bg-code)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-secondary)] overflow-x-auto m-0">
                      {typeof app.arguments === 'string'
                        ? app.arguments
                        : JSON.stringify(app.arguments, null, 2)}
                    </pre>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* EVENTS TAB */}
      {tab === 'events' && (
        <div className="flex-1 overflow-y-auto p-6">
          <section className="max-w-6xl mx-auto space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs font-mono text-[var(--text-muted)] tabular-nums">
                GET /gateway/events (SSE) · showing {filteredEvents.length} events
              </div>
              <div className="flex items-center gap-1 p-1 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                {['all', 'routing', 'thinking', 'calling_tool', 'failover', 'completed', 'failed'].map(
                  (ph) => (
                    <button
                      key={ph}
                      type="button"
                      onClick={() => setPhaseFilter(ph)}
                      className={`px-2.5 py-1 text-[11px] font-mono rounded-[var(--radius-sm)] transition-colors whitespace-nowrap cursor-pointer ${
                        phaseFilter === ph
                          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {ph}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
              {filteredEvents.length === 0 ? (
                <div className="p-6 text-xs text-[var(--text-muted)]">
                  Waiting for gateway activity events...
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs font-mono">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                        <th className="px-4 py-2.5 font-medium">Phase</th>
                        <th className="px-4 py-2.5 font-medium">Run / Agent</th>
                        <th className="px-4 py-2.5 font-medium">Details</th>
                        <th className="px-4 py-2.5 font-medium text-right">Duration</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredEvents.slice(0, 80).map((ev, idx) => (
                        <tr
                          key={`${ev.id || idx}-${ev.ts || idx}`}
                          className="border-b last:border-b-0 border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]/40"
                        >
                          <td className="px-4 py-2.5 text-[var(--text-primary)] whitespace-nowrap">
                            {ev.phase}
                          </td>
                          <td className="px-4 py-2.5 text-[var(--text-secondary)] whitespace-nowrap">
                            {ev.agent || ev.run_id || '—'}
                          </td>
                          <td className="px-4 py-2.5 text-[var(--text-muted)] max-w-md truncate">
                            {[
                              ev.provider,
                              ev.model,
                              ev.meta?.tool,
                              ev.meta?.file,
                              ev.meta?.command,
                              ev.message,
                            ]
                              .filter(Boolean)
                              .join(' · ') || '—'}
                          </td>
                          <td className="px-4 py-2.5 text-right text-[var(--text-muted)] tabular-nums whitespace-nowrap">
                            {ev.meta?.duration_ms ? `${ev.meta.duration_ms}ms` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
