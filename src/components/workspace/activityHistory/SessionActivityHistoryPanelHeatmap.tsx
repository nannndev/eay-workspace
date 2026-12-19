import React from 'react';
import { BarChart3, Cpu } from 'lucide-react';
import { WorkspaceMode } from '../../../types/gateway';
import {
  ActivityDayCell,
  ActivityIntensity,
  ActivityRangeWeeks,
  ActivitySummaryMetrics,
  SessionActivityHistoryData,
  formatCompactNumber,
  formatShortDate,
} from '../../../lib/workspace/activityHistory/sessionActivityHistory';
import { WEEKDAY_AXIS, cellStyleForIntensity } from '../../../lib/workspace/activityHistory/sessionActivityHistoryPanelOptions';

export interface SessionActivityHistoryPanelBreakdown {
  modeRows: Array<{ mode: WorkspaceMode; label: string; weight: number; pct: number }>;
  topModels: Array<{ model: string; count: number; tokens: number }>;
  recent14Days: ActivityDayCell[];
  maxRecentMsgs: number;
}

export interface SessionActivityHistoryPanelHeatmapProps {
  fullscreen: boolean;
  rangeWeeks: ActivityRangeWeeks;
  selectedDateKey: string | null;
  setSelectedDateKey: React.Dispatch<React.SetStateAction<string | null>>;
  data: SessionActivityHistoryData;
  colWidthClass: string;
  cellSizeClass: string;
  handleDayCellClick: (cell: ActivityDayCell) => void;
  setHoveredCell: React.Dispatch<React.SetStateAction<ActivityDayCell | null>>;
  activeCell: ActivityDayCell | null;
  summary: ActivitySummaryMetrics;
  breakdown: SessionActivityHistoryPanelBreakdown;
}

/** Left column: contribution heatmap, readout/legend and fullscreen breakdown analytics. */
export const SessionActivityHistoryPanelHeatmap: React.FC<SessionActivityHistoryPanelHeatmapProps> = ({
  fullscreen,
  rangeWeeks,
  selectedDateKey,
  setSelectedDateKey,
  data,
  colWidthClass,
  cellSizeClass,
  handleDayCellClick,
  setHoveredCell,
  activeCell,
  summary,
  breakdown,
}) => {
  return (
    <div
      className={
        fullscreen
          ? 'min-w-0 space-y-4'
          : 'min-w-0 flex flex-col justify-between gap-2.5 pt-2'
      }
    >
      <div
        className={
          fullscreen
            ? 'p-4 rounded-[var(--radius-base)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3'
            : 'space-y-2.5'
        }
      >
        {fullscreen && (
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              Contribution Heatmap ({rangeWeeks}W)
            </span>
            {selectedDateKey && (
              <button
                type="button"
                onClick={() => setSelectedDateKey(null)}
                className="text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
              >
                Clear date filter
              </button>
            )}
          </div>
        )}

        <div className="overflow-x-auto pb-1">
          <div className="inline-flex flex-col gap-1 min-w-max">
            {/* Month Labels */}
            <div className="flex items-center gap-[3px] pl-7 h-3.5">
              {data.weeks.map((week) => (
                <div
                  key={week.weekIndex}
                  className={`${colWidthClass} text-[9.5px] font-mono text-[var(--text-muted)] leading-none select-none overflow-visible whitespace-nowrap`}
                >
                  {week.monthLabel || ''}
                </div>
              ))}
            </div>

            {/* Weekday Axis + Week Columns */}
            <div className="flex items-start gap-1.5">
              <div className="flex flex-col gap-[3px] w-5.5 pt-[1px] shrink-0">
                {WEEKDAY_AXIS.map((label, idx) => (
                  <span
                    key={idx}
                    className={`${
                      fullscreen ? 'h-[15px] leading-[15px]' : 'h-[13px] leading-[13px]'
                    } text-[9.5px] font-mono text-[var(--text-muted)] select-none`}
                  >
                    {label}
                  </span>
                ))}
              </div>

              <div
                className="flex items-start gap-[3px]"
                role="grid"
                aria-label="Activity heatmap"
              >
                {data.weeks.map((week) => (
                  <div key={week.weekIndex} className="flex flex-col gap-[3px]" role="row">
                    {week.days.map((cell) => {
                      const isSelected = selectedDateKey === cell.dateKey;
                      const label = cell.inRange
                        ? `${formatShortDate(cell.date)}: ${cell.messageCount} message${
                            cell.messageCount === 1 ? '' : 's'
                          }, ${cell.sessionCount} session${
                            cell.sessionCount === 1 ? '' : 's'
                          }`
                        : '';
                      return (
                        <button
                          key={cell.dateKey}
                          type="button"
                          disabled={!cell.inRange}
                          aria-label={label || undefined}
                          aria-pressed={cell.inRange ? isSelected : undefined}
                          title={label || undefined}
                          onClick={() => handleDayCellClick(cell)}
                          onMouseEnter={() => {
                            if (cell.inRange) setHoveredCell(cell);
                          }}
                          onMouseLeave={() => setHoveredCell(null)}
                          onFocus={() => {
                            if (cell.inRange) setHoveredCell(cell);
                          }}
                          onBlur={() => setHoveredCell(null)}
                          style={cellStyleForIntensity(cell.intensity, cell.inRange)}
                          className={`${cellSizeClass} rounded-[2.5px] border transition-transform duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--text-primary)] ${
                            cell.inRange
                              ? 'cursor-pointer hover:scale-110'
                              : 'cursor-default opacity-0 pointer-events-none'
                          } ${
                            isSelected
                              ? 'ring-1 ring-[var(--text-primary)] ring-offset-1 ring-offset-[var(--bg-surface)]'
                              : ''
                          }`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Heatmap Readout + Intensity Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono text-[var(--text-muted)]">
          <div className="truncate min-w-0 tabular-nums">
            {activeCell ? (
              <span>
                <span className="text-[var(--text-primary)] font-medium">
                  {formatShortDate(activeCell.date)}
                </span>
                {' · '}
                {activeCell.sessionCount === 0
                  ? 'No recorded activity'
                  : `${activeCell.messageCount} msg${
                      activeCell.messageCount === 1 ? '' : 's'
                    } · ${activeCell.sessionCount} session${
                      activeCell.sessionCount === 1 ? '' : 's'
                    }${
                      activeCell.tokenCount > 0
                        ? ` · ${formatCompactNumber(activeCell.tokenCount)} tok`
                        : ''
                    }`}
              </span>
            ) : (
              <span>
                {summary.peakDay
                  ? `Peak day: ${summary.peakDay.label} (${summary.peakDay.messages} msgs) · Click any day to filter`
                  : 'Click any day to inspect session history'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0 select-none" aria-hidden="true">
            <span>Less</span>
            {([0, 1, 2, 3, 4] as ActivityIntensity[]).map((lvl) => (
              <span
                key={lvl}
                style={cellStyleForIntensity(lvl, true)}
                className="w-[10px] h-[10px] rounded-[2px] border inline-block"
              />
            ))}
            <span>More</span>
          </div>
        </div>
      </div>

      {/* Extra Fullscreen Analytics: 14-Day Velocity Bar Chart + Mode & Model Breakdown */}
      {fullscreen && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* 14-Day Daily Message Velocity */}
          <div className="p-4 rounded-[var(--radius-base)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                <BarChart3 className="w-3.5 h-3.5 text-[var(--accent)]" />
                14-Day Velocity
              </span>
              <span className="text-[10.5px] font-mono text-[var(--text-muted)]">
                msgs / day
              </span>
            </div>
            <div className="h-24 flex items-end gap-1.5 pt-2">
              {breakdown.recent14Days.map((d) => {
                const hPct =
                  d.messageCount > 0
                    ? Math.max(10, Math.round((d.messageCount / breakdown.maxRecentMsgs) * 100))
                    : 4;
                const active = selectedDateKey === d.dateKey;
                return (
                  <button
                    key={d.dateKey}
                    type="button"
                    onClick={() => handleDayCellClick(d)}
                    title={`${formatShortDate(d.date)}: ${d.messageCount} messages`}
                    className="flex-1 h-full flex flex-col justify-end items-center group cursor-pointer"
                  >
                    <div
                      style={{ height: `${hPct}%` }}
                      className={`w-full rounded-t-[3px] transition-all ${
                        active
                          ? 'bg-[var(--accent)]'
                          : d.messageCount > 0
                          ? 'bg-[var(--accent)]/65 group-hover:bg-[var(--accent)]'
                          : 'bg-[var(--border-subtle)]/50'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono text-[var(--text-muted)]">
              <span>14d ago</span>
              <span>Today</span>
            </div>
          </div>

          {/* Mode & Top Models Distribution */}
          <div className="p-4 rounded-[var(--radius-base)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />
                Modes &amp; Top Models
              </span>
            </div>
            <div className="space-y-1.5">
              {breakdown.modeRows
                .filter((r) => r.weight > 0)
                .map((r) => (
                  <div key={r.mode} className="space-y-0.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[var(--text-secondary)]">{r.label}</span>
                      <span className="font-mono text-[10.5px] text-[var(--text-muted)] tabular-nums">
                        {r.pct}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--bg-canvas)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--accent)]"
                        style={{ width: `${Math.max(4, r.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
            </div>
            {breakdown.topModels.length > 0 && (
              <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                  Most Used Models
                </div>
                {breakdown.topModels.slice(0, 3).map((m) => (
                  <div
                    key={m.model}
                    className="flex items-center justify-between text-[11px] font-mono"
                  >
                    <span className="break-all text-[var(--text-primary)]" title={m.model}>
                      {m.model}
                    </span>
                    <span className="text-[var(--text-muted)] tabular-nums shrink-0">
                      {m.count} sess
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
