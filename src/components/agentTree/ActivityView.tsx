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
  AlertTriangle,
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  GitBranch,
  Pause,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { answerApproval } from '../../lib/gateway';
import { GatewayEvent } from '../../types/gateway';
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

function phaseBadgeClass(phase: string): string {
  switch (phase) {
    case 'completed':
    case 'approved':
      return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
    case 'failed':
    case 'denied':
      return 'bg-red-500/15 text-red-400 border-red-500/30';
    case 'failover':
    case 'awaiting_approval':
    case 'awaiting_answer':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    case 'calling_tool':
      return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
    default:
      return 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]';
  }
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
  const [eventSearch, setEventSearch] = useState('');
  const [pausedEvents, setPausedEvents] = useState<GatewayEvent[] | null>(null);
  const [selectedEventKey, setSelectedEventKey] = useState<string | null>(null);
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

  const activeFeed = pausedEvents ?? events;

  const eventMetrics = useMemo(() => {
    let toolCalls = 0;
    let failovers = 0;
    let latencySum = 0;
    let latencyCount = 0;
    for (const e of activeFeed) {
      if (e.phase === 'calling_tool') toolCalls += 1;
      if (e.phase === 'failover' || e.phase === 'failed') failovers += 1;
      if (typeof e.meta?.duration_ms === 'number' && e.meta.duration_ms > 0) {
        latencySum += e.meta.duration_ms;
        latencyCount += 1;
      }
    }
    return {
      total: activeFeed.length,
      toolCalls,
      failovers,
      avgLatencyMs: latencyCount > 0 ? Math.round(latencySum / latencyCount) : null,
    };
  }, [activeFeed]);

  const filteredEvents = useMemo(() => {
    const q = eventSearch.trim().toLowerCase();
    return activeFeed.filter((e) => {
      if (phaseFilter !== 'all' && e.phase !== phaseFilter) return false;
      if (!q) return true;
      const hay = [
        e.phase,
        e.agent,
        e.id,
        e.run_id,
        e.tool,
        e.meta?.tool,
        e.meta?.path,
        e.meta?.file,
        e.meta?.command,
        e.message,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [activeFeed, phaseFilter, eventSearch]);

  const recentDecisionEvents = useMemo(
    () =>
      events
        .filter(
          (e) =>
            e.phase === 'awaiting_approval' ||
            e.phase === 'approved' ||
            e.phase === 'denied'
        )
        .slice(0, 15),
    [events]
  );

  const handleExportEvents = () => {
    const blob = new Blob([JSON.stringify(filteredEvents, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `eay-live-events-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleApproveAll = async () => {
    await Promise.all(approvals.map((a) => answerApproval(config, a.id, true).catch(() => {})));
    await onRefresh();
  };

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

      {/* APPROVALS TAB — Fullscreen 2-Column Security & Policy Dashboard */}
      {tab === 'approvals' && (
        <div className="flex-1 overflow-y-auto p-6">
          <section className="w-full max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.9fr)] gap-5 items-start">
            {/* Left: Pending Approvals Queue */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    Pending Tool Approvals ({approvals.length})
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Intercepted write/execute tool calls waiting for operator authorization.
                  </p>
                </div>
                {approvals.length > 1 && (
                  <button
                    type="button"
                    onClick={() => void handleApproveAll()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-semibold bg-[var(--status-ok)] text-[#052e16] hover:opacity-90 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Approve All ({approvals.length})
                  </button>
                )}
              </div>

              {approvals.length === 0 ? (
                <div className="p-8 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col items-center text-center gap-2.5">
                  <div className="w-10 h-10 rounded-full bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div className="text-sm font-medium text-[var(--text-primary)]">
                    All Clear — Zero Blocked Tool Calls
                  </div>
                  <p className="text-xs text-[var(--text-muted)] max-w-md leading-relaxed">
                    Set any agent or request execution mode to{' '}
                    <code className="font-mono px-1 py-0.5 rounded bg-[var(--bg-elevated)]">
                      manual_for_writes
                    </code>{' '}
                    or{' '}
                    <code className="font-mono px-1 py-0.5 rounded bg-[var(--bg-elevated)]">
                      manual
                    </code>{' '}
                    to require explicit approval before modifying files or running commands.
                  </p>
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

              {/* Recent Approval Audit Log */}
              <div className="p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2.5">
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Recent Gate Decisions ({recentDecisionEvents.length})
                </div>
                {recentDecisionEvents.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    No approval events recorded in the current session buffer yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)] text-xs font-mono">
                    {recentDecisionEvents.map((ev, idx) => (
                      <div
                        key={`${ev.id}-${ev.ts}-${idx}`}
                        className="py-2 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`px-1.5 py-0.5 rounded border text-[10px] ${phaseBadgeClass(
                              ev.phase
                            )}`}
                          >
                            {ev.phase}
                          </span>
                          <span className="truncate text-[var(--text-secondary)]">
                            {ev.message || ev.tool || ev.id}
                          </span>
                        </div>
                        <span className="text-[10.5px] text-[var(--text-muted)] shrink-0">
                          {ev.agent || 'root'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right: Saved Agent Tool Policies Posture */}
            <div className="p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                    Agent Guardrail Posture ({agents.length})
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Configured tool &amp; approval policies per agent profile.
                  </p>
                </div>
              </div>
              {agents.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No saved agents configured yet.</p>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {agents.map((ag) => {
                    const mode = ag.tool_policy?.mode || 'all';
                    const approval = ag.tool_policy?.approval || 'auto';
                    return (
                      <div
                        key={ag.name}
                        className="py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Bot className="w-3.5 h-3.5 text-[var(--accent-secondary)] shrink-0" />
                          <div className="min-w-0">
                            <div className="font-mono font-medium text-[var(--text-primary)] truncate">
                              {ag.name}
                            </div>
                            <div className="text-[10.5px] font-mono text-[var(--text-muted)] break-all" title={ag.model}>
                              {ag.model}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10.5px]">
                          <span className="px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                            tools:{mode}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded border ${
                              approval === 'auto'
                                ? 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                                : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                            }`}
                          >
                            {approval}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* LIVE EVENTS TAB — Fullscreen Telemetry + Search + Pause + Expandable Row Inspector */}
      {tab === 'events' && (
        <div className="flex-1 overflow-y-auto p-6">
          <section className="w-full max-w-[1480px] mx-auto space-y-4">
            {/* KPI Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-[var(--radius-base)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1">
                <div className="flex items-center justify-between text-[10.5px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                  <span>Buffered Events</span>
                  <Activity className="w-3.5 h-3.5 text-[var(--accent)]" />
                </div>
                <div className="text-lg font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                  {eventMetrics.total}
                </div>
                <div className="text-[10.5px] font-mono text-[var(--text-muted)]">
                  {pausedEvents ? 'Stream paused (snapshot)' : 'Streaming live via SSE'}
                </div>
              </div>

              <div className="p-3.5 rounded-[var(--radius-base)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1">
                <div className="flex items-center justify-between text-[10.5px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                  <span>Tool Executions</span>
                  <Wrench className="w-3.5 h-3.5 text-sky-400" />
                </div>
                <div className="text-lg font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                  {eventMetrics.toolCalls}
                </div>
                <div className="text-[10.5px] font-mono text-[var(--text-muted)]">
                  MCP &amp; built-in workspace tools
                </div>
              </div>

              <div className="p-3.5 rounded-[var(--radius-base)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1">
                <div className="flex items-center justify-between text-[10.5px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                  <span>Failovers &amp; Errors</span>
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                </div>
                <div className="text-lg font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                  {eventMetrics.failovers}
                </div>
                <div className="text-[10.5px] font-mono text-[var(--text-muted)]">
                  Auto-rerouted upstream retries
                </div>
              </div>

              <div className="p-3.5 rounded-[var(--radius-base)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1">
                <div className="flex items-center justify-between text-[10.5px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                  <span>Avg Step Latency</span>
                  <Zap className="w-3.5 h-3.5 text-emerald-400" />
                </div>
                <div className="text-lg font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                  {eventMetrics.avgLatencyMs !== null ? `${eventMetrics.avgLatencyMs}ms` : '—'}
                </div>
                <div className="text-[10.5px] font-mono text-[var(--text-muted)]">
                  Across timed tool &amp; model turns
                </div>
              </div>
            </div>

            {/* Search + Controls + Phase Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-2.5 rounded-[var(--radius-base)] bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
              <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 ml-1" />
                <input
                  value={eventSearch}
                  onChange={(e) => setEventSearch(e.target.value)}
                  placeholder="Search agent, tool, file path, command, or message…"
                  className="flex-1 bg-transparent text-xs font-mono text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                />
                {eventSearch && (
                  <button
                    type="button"
                    onClick={() => setEventSearch('')}
                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] overflow-x-auto">
                  {[
                    'all',
                    'routing',
                    'thinking',
                    'calling_tool',
                    'awaiting_approval',
                    'failover',
                    'completed',
                    'failed',
                  ].map((ph) => (
                    <button
                      key={ph}
                      type="button"
                      onClick={() => setPhaseFilter(ph)}
                      className={`px-2 py-1 text-[11px] font-mono rounded-[var(--radius-sm)] transition-colors whitespace-nowrap cursor-pointer ${
                        phaseFilter === ph
                          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {ph}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setPausedEvents((prev) => (prev ? null : [...events]))}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-sm)] text-[11px] font-mono border transition-colors cursor-pointer ${
                    pausedEvents
                      ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                      : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                  title={pausedEvents ? 'Resume live SSE stream' : 'Freeze table to inspect events'}
                >
                  {pausedEvents ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                  <span>{pausedEvents ? 'Resume' : 'Pause'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportEvents}
                  disabled={filteredEvents.length === 0}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-sm)] text-[11px] font-mono border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
                  title="Export filtered events as JSON"
                >
                  <Download className="w-3 h-3" />
                  <span>Export</span>
                </button>
              </div>
            </div>

            {/* Expandable Events Table */}
            <div className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
              {filteredEvents.length === 0 ? (
                <div className="p-10 text-center text-xs text-[var(--text-muted)]">
                  {eventSearch || phaseFilter !== 'all'
                    ? 'No events match your current search or phase filter.'
                    : 'Waiting for gateway activity events...'}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs font-mono">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 text-[var(--text-muted)]">
                        <th className="w-7 px-2 py-2.5" />
                        <th className="px-3 py-2.5 font-medium">Time</th>
                        <th className="px-3 py-2.5 font-medium">Phase</th>
                        <th className="px-3 py-2.5 font-medium">Run / Agent</th>
                        <th className="px-3 py-2.5 font-medium">Details</th>
                        <th className="px-4 py-2.5 font-medium text-right">Duration</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredEvents.slice(0, 120).map((ev, idx) => {
                        const rowKey = `${ev.id || idx}-${ev.ts || idx}`;
                        const isOpen = selectedEventKey === rowKey;
                        const tsMs = ev.ts ? (ev.ts > 1e12 ? ev.ts : ev.ts * 1000) : null;
                        const timeLabel = tsMs
                          ? new Date(tsMs).toLocaleTimeString([], {
                              hour12: false,
                              hour: '2-digit',
                              minute: '2-digit',
                              second: '2-digit',
                            })
                          : '—';
                        return (
                          <React.Fragment key={rowKey}>
                            <tr
                              onClick={() => setSelectedEventKey(isOpen ? null : rowKey)}
                              className="border-b last:border-b-0 border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]/50 cursor-pointer"
                            >
                              <td className="px-2 py-2.5 text-[var(--text-muted)]">
                                {isOpen ? (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5" />
                                )}
                              </td>
                              <td className="px-3 py-2.5 text-[var(--text-muted)] tabular-nums whitespace-nowrap">
                                {timeLabel}
                              </td>
                              <td className="px-3 py-2.5 whitespace-nowrap">
                                <span
                                  className={`px-1.5 py-0.5 rounded border text-[10.5px] ${phaseBadgeClass(
                                    ev.phase
                                  )}`}
                                >
                                  {ev.phase}
                                </span>
                              </td>
                              <td className="px-3 py-2.5 text-[var(--text-secondary)] whitespace-nowrap">
                                {ev.agent || ev.id || ev.run_id || '—'}
                              </td>
                              <td className="px-3 py-2.5 text-[var(--text-secondary)] max-w-xl truncate">
                                {[
                                  ev.tool || ev.meta?.tool,
                                  ev.meta?.path || ev.meta?.file,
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
                            {isOpen && (
                              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80">
                                <td colSpan={6} className="px-5 py-3 space-y-2">
                                  <div className="flex flex-wrap gap-3 text-[11px] text-[var(--text-muted)]">
                                    <span>run_id: {ev.id || ev.run_id || '—'}</span>
                                    {ev.parent_id && <span>parent_id: {ev.parent_id}</span>}
                                    {(ev.tool || ev.meta?.tool) && (
                                      <span>tool: {ev.tool || ev.meta?.tool}</span>
                                    )}
                                    {ev.meta?.path && <span>path: {ev.meta.path}</span>}
                                    {ev.meta?.command && <span>cmd: {ev.meta.command}</span>}
                                  </div>
                                  {ev.message && (
                                    <div className="text-xs text-[var(--text-primary)] whitespace-pre-wrap break-words">
                                      {ev.message}
                                    </div>
                                  )}
                                  {ev.meta?.diff && (
                                    <pre className="p-2.5 rounded bg-[var(--bg-code)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)] overflow-x-auto max-h-48">
                                      {ev.meta.diff}
                                    </pre>
                                  )}
                                  {ev.meta?.output_preview && (
                                    <pre className="p-2.5 rounded bg-[var(--bg-code)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)] overflow-x-auto max-h-48">
                                      {ev.meta.output_preview}
                                    </pre>
                                  )}
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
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
