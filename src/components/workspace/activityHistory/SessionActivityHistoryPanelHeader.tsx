import React from 'react';
import { CalendarRange, Download, Maximize2, Minimize2, X } from 'lucide-react';
import {
  ActivityRangeWeeks,
  ActivityScope,
  ActivitySummaryMetrics,
  formatCompactNumber,
} from '../../../lib/workspace/activityHistory/sessionActivityHistory';
import { NAME_PRIVACY_CLASS } from '../../../lib/ui/privacy';
import { ActivityViewMode, RANGE_OPTIONS, VIEW_OPTIONS } from '../../../lib/workspace/activityHistory/sessionActivityHistoryPanelOptions';

export interface SessionActivityHistoryPanelHeaderProps {
  fullscreen: boolean;
  scopeTitle: string;
  summary: ActivitySummaryMetrics;
  hasProjectScope: boolean;
  effectiveScope: ActivityScope;
  setScope: React.Dispatch<React.SetStateAction<ActivityScope>>;
  setSelectedDateKey: React.Dispatch<React.SetStateAction<string | null>>;
  rangeWeeks: ActivityRangeWeeks;
  setRangeWeeks: React.Dispatch<React.SetStateAction<ActivityRangeWeeks>>;
  viewMode: ActivityViewMode;
  setViewMode: React.Dispatch<React.SetStateAction<ActivityViewMode>>;
  handleExportJson: () => void;
  onToggleExpanded?: () => void;
  onClose: () => void;
}

/** Heading, inline summary metrics and the scope / range / view / expand / close controls. */
export const SessionActivityHistoryPanelHeader: React.FC<SessionActivityHistoryPanelHeaderProps> = ({
  fullscreen,
  scopeTitle,
  summary,
  hasProjectScope,
  effectiveScope,
  setScope,
  setSelectedDateKey,
  rangeWeeks,
  setRangeWeeks,
  viewMode,
  setViewMode,
  handleExportJson,
  onToggleExpanded,
  onClose,
}) => {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 space-y-0.5">
        <div className="flex items-center gap-2 min-w-0">
          <CalendarRange className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <h2 className={`${fullscreen ? 'text-sm' : 'text-xs'} font-semibold text-[var(--text-primary)] truncate`}>
            Session Activity History
          </h2>
          <span className="text-[var(--text-muted)]" aria-hidden="true">
            ·
          </span>
          <span className={`text-[11px] text-[var(--text-secondary)] truncate ${NAME_PRIVACY_CLASS}`}>
            {scopeTitle}
          </span>
        </div>

        {!fullscreen && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
            <span>
              <strong className="font-semibold text-[var(--text-primary)]">
                {summary.activeDays}
              </strong>{' '}
              active {summary.activeDays === 1 ? 'day' : 'days'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="font-semibold text-[var(--text-primary)]">
                {summary.currentStreak}d
              </strong>{' '}
              streak
              {summary.longestStreak > summary.currentStreak
                ? ` (best ${summary.longestStreak}d)`
                : ''}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="font-semibold text-[var(--text-primary)]">
                {summary.totalSessions}
              </strong>{' '}
              {summary.totalSessions === 1 ? 'session' : 'sessions'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="font-semibold text-[var(--text-primary)]">
                {summary.totalMessages}
              </strong>{' '}
              {summary.totalMessages === 1 ? 'message' : 'messages'}
            </span>
            {summary.totalTokens > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="font-semibold text-[var(--text-primary)]">
                    {formatCompactNumber(summary.totalTokens)}
                  </strong>{' '}
                  tokens
                </span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Interactive Controls */}
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {hasProjectScope && (
          <div
            role="group"
            aria-label="Activity scope"
            className="flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
          >
            <button
              type="button"
              onClick={() => {
                setScope('project');
                setSelectedDateKey(null);
              }}
              aria-pressed={effectiveScope === 'project'}
              className={`px-2 py-0.5 text-[11px] rounded-[var(--radius-sm)] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                effectiveScope === 'project'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              This Project
            </button>
            <button
              type="button"
              onClick={() => {
                setScope('all');
                setSelectedDateKey(null);
              }}
              aria-pressed={effectiveScope === 'all'}
              className={`px-2 py-0.5 text-[11px] rounded-[var(--radius-sm)] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                effectiveScope === 'all'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              All Workspace
            </button>
          </div>
        )}

        <div
          role="group"
          aria-label="Time window"
          className="flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-mono"
        >
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                setRangeWeeks(opt.value);
                setSelectedDateKey(null);
              }}
              aria-pressed={rangeWeeks === opt.value}
              className={`px-2 py-0.5 text-[10.5px] rounded-[var(--radius-sm)] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                rangeWeeks === opt.value
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div
          role="group"
          aria-label="Visualization mode"
          className="flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
        >
          {VIEW_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setViewMode(opt.value)}
              aria-pressed={viewMode === opt.value}
              className={`px-2 py-0.5 text-[11px] rounded-[var(--radius-sm)] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === opt.value
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {fullscreen && (
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            title="Export activity report as JSON"
          >
            <Download className="w-3 h-3" />
            <span>Export</span>
          </button>
        )}

        {onToggleExpanded && (
          <button
            type="button"
            onClick={onToggleExpanded}
            aria-label={fullscreen ? 'Exit full screen' : 'Open activity history full screen'}
            title={fullscreen ? 'Exit full screen (Esc)' : 'Full screen'}
            className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            {fullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close session activity history"
          title="Close activity history"
          className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
