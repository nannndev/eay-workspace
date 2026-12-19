import React from 'react';
import { CalendarRange, Flame, Layers, Sparkles, Wrench } from 'lucide-react';
import { ActivitySummaryMetrics, formatCompactNumber } from '../../../lib/workspace/activityHistory/sessionActivityHistory';

export interface SessionActivityHistoryPanelKpiStripProps {
  summary: ActivitySummaryMetrics;
  consistencyPct: number;
}

/** Fullscreen KPI telemetry strip. */
export const SessionActivityHistoryPanelKpiStrip: React.FC<SessionActivityHistoryPanelKpiStripProps> = ({
  summary,
  consistencyPct,
}) => {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
      <div className="p-3.5 rounded-[var(--radius-base)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1">
        <div className="flex items-center justify-between text-[10.5px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
          <span>Active Days</span>
          <CalendarRange className="w-3.5 h-3.5 text-[var(--accent)]" />
        </div>
        <div className="text-lg font-semibold font-mono tabular-nums text-[var(--text-primary)]">
          {summary.activeDays}
          <span className="text-xs font-normal text-[var(--text-muted)]">
            {' '}
            / {summary.totalDays}d
          </span>
        </div>
        <div className="text-[10.5px] font-mono text-[var(--text-muted)]">
          {consistencyPct}% consistency
        </div>
      </div>

      <div className="p-3.5 rounded-[var(--radius-base)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1">
        <div className="flex items-center justify-between text-[10.5px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
          <span>Coding Streak</span>
          <Flame className="w-3.5 h-3.5 text-amber-400" />
        </div>
        <div className="text-lg font-semibold font-mono tabular-nums text-[var(--text-primary)]">
          {summary.currentStreak}d
        </div>
        <div className="text-[10.5px] font-mono text-[var(--text-muted)]">
          Best streak: {summary.longestStreak}d
        </div>
      </div>

      <div className="p-3.5 rounded-[var(--radius-base)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1">
        <div className="flex items-center justify-between text-[10.5px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
          <span>Sessions</span>
          <Layers className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />
        </div>
        <div className="text-lg font-semibold font-mono tabular-nums text-[var(--text-primary)]">
          {summary.totalSessions}
        </div>
        <div className="text-[10.5px] font-mono text-[var(--text-muted)] truncate">
          {summary.peakDay ? `Peak: ${summary.peakDay.label}` : 'Across active scope'}
        </div>
      </div>

      <div className="p-3.5 rounded-[var(--radius-base)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1">
        <div className="flex items-center justify-between text-[10.5px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
          <span>Messages &amp; Tools</span>
          <Wrench className="w-3.5 h-3.5 text-emerald-400" />
        </div>
        <div className="text-lg font-semibold font-mono tabular-nums text-[var(--text-primary)]">
          {formatCompactNumber(summary.totalMessages)}
        </div>
        <div className="text-[10.5px] font-mono text-[var(--text-muted)]">
          {summary.totalToolRuns} tool calls executed
        </div>
      </div>

      <div className="p-3.5 rounded-[var(--radius-base)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-1 col-span-2 sm:col-span-1">
        <div className="flex items-center justify-between text-[10.5px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
          <span>Token Volume</span>
          <Sparkles className="w-3.5 h-3.5 text-sky-400" />
        </div>
        <div className="text-lg font-semibold font-mono tabular-nums text-[var(--text-primary)]">
          {formatCompactNumber(summary.totalTokens)}
        </div>
        <div className="text-[10.5px] font-mono text-[var(--text-muted)]">
          {summary.totalArtifacts} canvas artifacts
        </div>
      </div>
    </div>
  );
};
