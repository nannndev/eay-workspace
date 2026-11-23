import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { useGateway } from '../../hooks/gateway/useGatewayConnection';
import {
  useAgents,
  useTeams,
  useSubagentTree,
  useApprovals,
  useUsageLogs,
  useAnalytics,
  useStats,
  useRoutingSettings,
  useVirtualKeys,
} from '../../hooks/gateway/gatewayQueries';
import { motion } from 'motion/react';
import {
  Activity,
  Check,
  Clock,
  GitBranch,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { answerApproval } from '../../lib/gateway';
import { approvalRemainingSeconds, isApprovalActive } from '../../lib/agents/approvalTimer';

const AgentTreeCanvas = lazy(() =>
  import('./AgentTreeCanvas').then((m) => ({ default: m.AgentTreeCanvas }))
);

class AgentTreeErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  state = { hasError: false, message: '' };
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Canvas render error' };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-center bg-[var(--bg-canvas)]">
          <div className="text-xs font-mono text-[var(--text-secondary)]">
            Agent Tree Canvas recovered from a render issue ({this.state.message}).
          </div>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
          >
            Reload Canvas
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

interface ActivityViewProps {
  onLaunchChat: (model: string, teamId?: string | null) => void;
}

export const ActivityView: React.FC<ActivityViewProps> = ({
  onLaunchChat,
}) => {
  const {
    config,
    isConnected,
    health: gatewayHealth,
    latencyHistory,
    liveEvents: events,
    lastHeartbeatTs,
    ping: onPingGateway,
    refresh: onRefresh,
  } = useGateway();
  const { data: agents = [] } = useAgents();
  const { data: teams = [] } = useTeams();
  const { data: subagentTree = [] } = useSubagentTree();
  const { data: rawApprovals = [], refetch: refetchApprovals } = useApprovals();
  const { data: usageLogs = [] } = useUsageLogs();
  const { data: analytics = null } = useAnalytics();
  const { data: stats = null } = useStats();
  const { data: routingSettings = null } = useRoutingSettings();
  const { data: virtualKeys = [] } = useVirtualKeys();
  const [tab, setTab] = useState<'tree' | 'events' | 'approvals'>('tree');
  const [phaseFilter, setPhaseFilter] = useState<string>('all');
  const [refreshing, setRefreshing] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (rawApprovals.length === 0) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      if (rawApprovals.some((a) => !isApprovalActive(a, t))) {
        void refetchApprovals();
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [rawApprovals, refetchApprovals]);

  const approvals = useMemo(
    () => rawApprovals.filter((a) => isApprovalActive(a, nowMs)),
    [rawApprovals, nowMs]
  );

  const handleManualRefresh = async () => {
    setRefreshing(true);
    await onRefresh().finally(() => setRefreshing(false));
  };

  const filteredEvents =
    phaseFilter === 'all' ? events : events.filter((e) => e.phase === phaseFilter);

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[var(--bg-canvas)]">
      {/* Compact Workspace Header Bar */}
      <header className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-5 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
            {(
              [
                { id: 'tree', label: 'Agent Tree', count: null, icon: GitBranch },
                { id: 'events', label: 'Live Events', count: events.length, icon: Activity },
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
                      className={`relative z-10 px-1.5 py-0.2 rounded-full font-mono text-[10px] tabular-nums ${
                        hasPendingApprovals
                          ? 'bg-amber-500/20 text-amber-400 font-semibold'
                          : 'bg-[var(--bg-surface)] text-[var(--text-muted)]'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-mono text-[var(--text-muted)]">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isConnected ? 'bg-emerald-400' : 'bg-[var(--border-strong)]'
              }`}
            />
            {isConnected ? 'SSE Connected' : 'Offline'}
          </span>
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={!isConnected || refreshing}
            title="Sync gateway state"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 whitespace-nowrap transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
        </div>
      </header>

      {/* AGENT TREE WORKSPACE TAB — Full-Viewport Edge-to-Edge */}
      {tab === 'tree' && (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <AgentTreeErrorBoundary>
          <Suspense
            fallback={
              <div className="flex-1 flex items-center justify-center text-xs font-mono text-[var(--text-muted)]">
                Loading Agent Tree Canvas…
              </div>
            }
          >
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
              stats={stats}
              routingSettings={routingSettings}
              virtualKeys={virtualKeys}
              onRefresh={onRefresh}
              onLaunchChat={onLaunchChat}
            />
          </Suspense>
          </AgentTreeErrorBoundary>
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
                {approvals.map((app) => {
                  const remSec = approvalRemainingSeconds(app, nowMs);
                  return (
                  <div
                    key={app.id}
                    className="p-4 rounded-[var(--radius-base)] border border-amber-500/40 bg-[var(--bg-surface)] space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <div className="text-sm font-semibold font-mono text-[var(--text-primary)]">
                            {app.tool}
                          </div>
                          {remSec !== null && (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-[10px] tabular-nums ${
                                remSec <= 15
                                  ? 'bg-red-500/20 text-red-300 animate-pulse'
                                  : 'bg-amber-500/15 text-amber-300'
                              }`}
                            >
                              <Clock className="w-2.5 h-2.5" />
                              <span>{remSec}s left</span>
                            </span>
                          )}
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
                  );
                })}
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
