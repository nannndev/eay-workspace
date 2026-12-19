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
import { Activity, GitBranch, RefreshCw, ShieldAlert } from 'lucide-react';
import { answerApproval } from '../../lib/gateway';
import { GatewayEvent } from '../../types/gateway';
import { isApprovalActive } from '../../lib/agents/approvalTimer';
import { ActivityViewApprovalsTab } from './ActivityViewApprovalsTab';
import { ActivityViewEventsTab } from './ActivityViewEventsTab';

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
        <ActivityViewApprovalsTab
          config={config}
          approvals={approvals}
          nowMs={nowMs}
          recentDecisionEvents={recentDecisionEvents}
          agents={agents}
          onRefresh={onRefresh}
          handleApproveAll={handleApproveAll}
        />
      )}

      {/* LIVE EVENTS TAB — Fullscreen Telemetry + Search + Pause + Expandable Row Inspector */}
      {tab === 'events' && (
        <ActivityViewEventsTab
          events={events}
          eventMetrics={eventMetrics}
          pausedEvents={pausedEvents}
          setPausedEvents={setPausedEvents}
          eventSearch={eventSearch}
          setEventSearch={setEventSearch}
          phaseFilter={phaseFilter}
          setPhaseFilter={setPhaseFilter}
          filteredEvents={filteredEvents}
          selectedEventKey={selectedEventKey}
          setSelectedEventKey={setSelectedEventKey}
          handleExportEvents={handleExportEvents}
        />
      )}
    </div>
  );
};
