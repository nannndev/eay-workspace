import React from 'react';
import { Cloud, Eye, GitBranch } from 'lucide-react';
import { GatewaySessionSummary, WorkspaceMode, WorkspaceSession } from '../../../types/gateway';
import {
  ActivityRangeWeeks,
  ActivityScope,
  ActivitySessionDayEntry,
  ActivityTimelineDayGroup,
  SessionActivityHistoryData,
  formatCompactNumber,
  formatShortDate,
  formatTimeOfDay,
} from '../../../lib/workspace/activityHistory/sessionActivityHistory';
import { NAME_PRIVACY_CLASS } from '../../../lib/ui/privacy';
import { MODE_LABELS } from '../../../lib/workspace/activityHistory/sessionActivityHistoryPanelOptions';

export interface SessionActivityHistoryPanelTimelineProps {
  fullscreen: boolean;
  selectedDateKey: string | null;
  setSelectedDateKey: React.Dispatch<React.SetStateAction<string | null>>;
  data: SessionActivityHistoryData;
  visibleTimelineDays: ActivityTimelineDayGroup[];
  searchQuery: string;
  setSearchQuery: React.Dispatch<React.SetStateAction<string>>;
  modeFilter: 'all' | WorkspaceMode;
  setModeFilter: React.Dispatch<React.SetStateAction<'all' | WorkspaceMode>>;
  rangeWeeks: ActivityRangeWeeks;
  setRangeWeeks: React.Dispatch<React.SetStateAction<ActivityRangeWeeks>>;
  scopeTitle: string;
  effectiveScope: ActivityScope;
  setScope: React.Dispatch<React.SetStateAction<ActivityScope>>;
  onSelectSession?: (sessionId: string) => void;
  onOpenGatewaySession?: (summary: GatewaySessionSummary) => void;
  inspectedSession: WorkspaceSession;
  handleOpenEntry: (entry: ActivitySessionDayEntry) => void;
  setInspectedSessionId: React.Dispatch<React.SetStateAction<string | null>>;
}

/** Center column: chronological session timeline grouped by day. */
export const SessionActivityHistoryPanelTimeline: React.FC<SessionActivityHistoryPanelTimelineProps> = ({
  fullscreen,
  selectedDateKey,
  setSelectedDateKey,
  data,
  visibleTimelineDays,
  searchQuery,
  setSearchQuery,
  modeFilter,
  setModeFilter,
  rangeWeeks,
  setRangeWeeks,
  scopeTitle,
  effectiveScope,
  setScope,
  onSelectSession,
  onOpenGatewaySession,
  inspectedSession,
  handleOpenEntry,
  setInspectedSessionId,
}) => {
  return (
    <div
      className={
        fullscreen
          ? 'min-w-0 p-4 rounded-[var(--radius-base)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex flex-col gap-3'
          : 'min-w-0 flex flex-col gap-2 pt-2'
      }
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--text-primary)]">
          {selectedDateKey
            ? `Sessions on ${formatShortDate(
                data.days.find((d) => d.dateKey === selectedDateKey)?.date || new Date()
              )}`
            : 'Recent Session Timeline'}
        </span>
        {selectedDateKey && (
          <button
            type="button"
            onClick={() => setSelectedDateKey(null)}
            className="text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
          >
            Show all days
          </button>
        )}
      </div>

      {visibleTimelineDays.length === 0 ? (
        <div className="py-8 px-3 border border-dashed border-[var(--border-subtle)] rounded-[var(--radius-sm)] text-center space-y-2">
          <div className="text-xs text-[var(--text-secondary)]">
            {selectedDateKey
              ? 'No session activity recorded on this date.'
              : searchQuery || modeFilter !== 'all'
              ? 'No sessions match the current search or mode filter.'
              : `No activity recorded in the last ${rangeWeeks} weeks for ${scopeTitle}.`}
          </div>
          <div className="flex items-center justify-center gap-3 text-[11px]">
            {(searchQuery || modeFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setModeFilter('all');
                }}
                className="text-[var(--accent)] hover:underline cursor-pointer"
              >
                Reset filters
              </button>
            )}
            {selectedDateKey && (
              <button
                type="button"
                onClick={() => setSelectedDateKey(null)}
                className="text-[var(--accent)] hover:underline cursor-pointer"
              >
                Clear date filter
              </button>
            )}
            {!selectedDateKey && effectiveScope === 'project' && (
              <button
                type="button"
                onClick={() => setScope('all')}
                className="text-[var(--accent)] hover:underline cursor-pointer"
              >
                View All Workspace
              </button>
            )}
            {!selectedDateKey && rangeWeeks < 24 && (
              <button
                type="button"
                onClick={() => setRangeWeeks(24)}
                className="text-[var(--accent)] hover:underline cursor-pointer"
              >
                Expand to 24W
              </button>
            )}
          </div>
        </div>
      ) : (
        <div
          className={`${
            fullscreen ? 'max-h-[560px]' : 'max-h-44'
          } overflow-y-auto pr-1 space-y-3`}
        >
          {visibleTimelineDays.map((dayGroup) => (
            <div key={dayGroup.dateKey} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono tabular-nums text-[var(--text-muted)]">
                <span className="font-medium text-[var(--text-secondary)]">
                  {dayGroup.label}
                </span>
                <span>
                  {dayGroup.totalMessages} msg{dayGroup.totalMessages === 1 ? '' : 's'}
                  {dayGroup.totalTokens > 0
                    ? ` · ${formatCompactNumber(dayGroup.totalTokens)} tok`
                    : ''}
                </span>
              </div>

              <div className="relative pl-3.5 ml-1 border-l border-[var(--border-subtle)] space-y-1">
                {dayGroup.entries.map((entry) => {
                  const clickable =
                    (entry.isGatewayOnly && Boolean(onOpenGatewaySession)) ||
                    (!entry.isGatewayOnly && Boolean(onSelectSession));
                  const isInspected = fullscreen && inspectedSession?.id === entry.sessionId;

                  return (
                    <div
                      key={entry.id}
                      className={`group relative flex items-start gap-1 rounded-[var(--radius-sm)] transition-colors ${
                        isInspected
                          ? 'bg-[var(--bg-elevated)] ring-1 ring-[var(--border-strong)]'
                          : entry.isActiveSession
                          ? 'bg-[var(--bg-elevated)]/70'
                          : 'hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={!clickable}
                        onClick={() => handleOpenEntry(entry)}
                        className={`relative flex-1 min-w-0 text-left px-2.5 py-1.5 ${
                          clickable ? 'cursor-pointer' : 'cursor-default'
                        }`}
                      >
                        {/* Timeline Node */}
                        <span
                          aria-hidden="true"
                          className={`absolute -left-[18px] top-2.5 w-2 h-2 rounded-full border ${
                            entry.isActiveSession
                              ? 'bg-[var(--accent)] border-[var(--accent)]'
                              : 'bg-[var(--bg-surface)] border-[var(--border-strong)]'
                          }`}
                        />

                        <div className="flex items-baseline justify-between gap-2 min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {entry.isGatewayOnly && (
                              <Cloud className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
                            )}
                            {entry.branchLabel && (
                              <GitBranch className="w-3 h-3 text-[var(--accent)] shrink-0" />
                            )}
                            <span
                              className={`text-xs font-medium text-[var(--text-primary)] truncate ${NAME_PRIVACY_CLASS}`}
                            >
                              {entry.title}
                            </span>
                            {entry.isActiveSession && (
                              <span className="text-[10px] font-mono text-[var(--accent)] shrink-0">
                                active
                              </span>
                            )}
                          </div>

                          <span className="text-[10px] font-mono tabular-nums text-[var(--text-muted)] shrink-0">
                            {formatTimeOfDay(entry.lastTimestamp)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-1.5 text-[10.5px] font-mono tabular-nums text-[var(--text-muted)] mt-0.5">
                          <span>{MODE_LABELS[entry.mode]}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {entry.messageCount} msg{entry.messageCount === 1 ? '' : 's'}
                          </span>
                          {entry.toolRuns > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>
                                {entry.toolRuns} tool{entry.toolRuns === 1 ? '' : 's'}
                              </span>
                            </>
                          )}
                          {entry.artifactCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>
                                {entry.artifactCount} artifact
                                {entry.artifactCount === 1 ? '' : 's'}
                              </span>
                            </>
                          )}
                          {entry.tokenCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{formatCompactNumber(entry.tokenCount)} tok</span>
                            </>
                          )}
                        </div>

                        {entry.previewText && (
                          <p className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                            {entry.previewText}
                          </p>
                        )}
                      </button>

                      {fullscreen && !entry.isGatewayOnly && (
                        <button
                          type="button"
                          onClick={() => setInspectedSessionId(entry.sessionId)}
                          title="Preview conversation in inspector"
                          aria-label={`Preview ${entry.title}`}
                          className={`mt-1.5 mr-1.5 p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] shrink-0 cursor-pointer ${
                            isInspected ? 'text-[var(--accent)]' : 'opacity-0 group-hover:opacity-100'
                          }`}
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
