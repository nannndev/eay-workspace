import React from 'react';
import {
  Activity,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Download,
  Pause,
  Play,
  Search,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { GatewayEvent } from '../../types/gateway';
import { phaseBadgeClass } from '../../lib/agentTree/activityViewPhaseBadgeClass';

interface ActivityViewEventsTabProps {
  events: GatewayEvent[];
  eventMetrics: {
    total: number;
    toolCalls: number;
    failovers: number;
    avgLatencyMs: number | null;
  };
  pausedEvents: GatewayEvent[] | null;
  setPausedEvents: React.Dispatch<React.SetStateAction<GatewayEvent[] | null>>;
  eventSearch: string;
  setEventSearch: React.Dispatch<React.SetStateAction<string>>;
  phaseFilter: string;
  setPhaseFilter: React.Dispatch<React.SetStateAction<string>>;
  filteredEvents: GatewayEvent[];
  selectedEventKey: string | null;
  setSelectedEventKey: React.Dispatch<React.SetStateAction<string | null>>;
  handleExportEvents: () => void;
}

/** Live events tab: KPI cards, search/phase/pause/export bar and the expandable events table. */
export const ActivityViewEventsTab: React.FC<ActivityViewEventsTabProps> = ({
  events,
  eventMetrics,
  pausedEvents,
  setPausedEvents,
  eventSearch,
  setEventSearch,
  phaseFilter,
  setPhaseFilter,
  filteredEvents,
  selectedEventKey,
  setSelectedEventKey,
  handleExportEvents,
}) => (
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
);
