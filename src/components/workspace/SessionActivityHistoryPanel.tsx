import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarRange,
  Cloud,
  GitBranch,
  Maximize2,
  Minimize2,
  X,
} from 'lucide-react';
import {
  GatewaySessionSummary,
  WorkspaceMode,
  WorkspaceSession,
} from '../../types/gateway';
import {
  ActivityDayCell,
  ActivityIntensity,
  ActivityRangeWeeks,
  ActivityScope,
  ActivitySessionDayEntry,
  buildSessionActivityHistory,
  formatCompactNumber,
  formatShortDate,
  formatTimeOfDay,
} from '../../lib/workspace/sessionActivityHistory';
import { NAME_PRIVACY_CLASS } from '../../lib/ui/privacy';

type ActivityViewMode = 'split' | 'heatmap' | 'timeline';

export interface SessionActivityHistoryPanelProps {
  session: WorkspaceSession;
  allSessions: WorkspaceSession[];
  gatewaySessions?: GatewaySessionSummary[];
  projectName?: string | null;
  onSelectSession?: (sessionId: string) => void;
  onOpenGatewaySession?: (summary: GatewaySessionSummary) => void;
  onClose: () => void;
  /** Expanded: fills the workspace column (layout stays, chat is hidden). Controlled by the parent. */
  expanded?: boolean;
  onToggleExpanded?: () => void;
}

const RANGE_OPTIONS: Array<{ value: ActivityRangeWeeks; label: string }> = [
  { value: 4, label: '4W' },
  { value: 12, label: '12W' },
  { value: 24, label: '24W' },
];

const VIEW_OPTIONS: Array<{ value: ActivityViewMode; label: string }> = [
  { value: 'split', label: 'Overview' },
  { value: 'heatmap', label: 'Heatmap' },
  { value: 'timeline', label: 'Timeline' },
];

const MODE_LABELS: Record<WorkspaceMode, string> = {
  vibe: 'Code',
  research: 'Research',
  writing: 'Writing',
  general: 'Chat',
};

const WEEKDAY_AXIS = ['Mon', '', 'Wed', '', 'Fri', '', ''];

function cellStyleForIntensity(intensity: ActivityIntensity, inRange: boolean): React.CSSProperties {
  if (!inRange) {
    return { backgroundColor: 'transparent', borderColor: 'transparent' };
  }
  switch (intensity) {
    case 0:
      return {
        backgroundColor: 'var(--bg-canvas)',
        borderColor: 'var(--border-subtle)',
      };
    case 1:
      return {
        backgroundColor: 'color-mix(in srgb, var(--accent) 22%, var(--bg-canvas))',
        borderColor: 'color-mix(in srgb, var(--accent) 32%, var(--border-subtle))',
      };
    case 2:
      return {
        backgroundColor: 'color-mix(in srgb, var(--accent) 45%, var(--bg-canvas))',
        borderColor: 'color-mix(in srgb, var(--accent) 55%, var(--border-subtle))',
      };
    case 3:
      return {
        backgroundColor: 'color-mix(in srgb, var(--accent) 72%, var(--bg-canvas))',
        borderColor: 'color-mix(in srgb, var(--accent) 82%, var(--border-subtle))',
      };
    case 4:
      return {
        backgroundColor: 'var(--accent)',
        borderColor: 'var(--accent)',
      };
  }
}

export const SessionActivityHistoryPanel: React.FC<SessionActivityHistoryPanelProps> = ({
  session,
  allSessions,
  gatewaySessions = [],
  projectName,
  onSelectSession,
  onOpenGatewaySession,
  onClose,
  expanded: fullscreen = false,
  onToggleExpanded,
}) => {
  const hasProjectScope = Boolean(session.projectId);
  const [scope, setScope] = useState<ActivityScope>(hasProjectScope ? 'project' : 'all');
  const [rangeWeeks, setRangeWeeks] = useState<ActivityRangeWeeks>(12);
  const [viewMode, setViewMode] = useState<ActivityViewMode>('split');
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [hoveredCell, setHoveredCell] = useState<ActivityDayCell | null>(null);

  // Esc collapses the expanded view back to the inline panel.
  useEffect(() => {
    if (!fullscreen || !onToggleExpanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onToggleExpanded();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [fullscreen, onToggleExpanded]);

  const effectiveScope: ActivityScope = hasProjectScope ? scope : 'all';

  // Ensure the active session is always represented even if allSessions wasn't passed
  const mergedSessions = useMemo(() => {
    if (allSessions.some((s) => s.id === session.id)) return allSessions;
    return [session, ...allSessions];
  }, [allSessions, session]);

  const data = useMemo(
    () =>
      buildSessionActivityHistory({
        sessions: mergedSessions,
        gatewaySessions,
        activeSessionId: session.id,
        activeProjectId: session.projectId,
        scope: effectiveScope,
        rangeWeeks,
      }),
    [mergedSessions, gatewaySessions, session.id, session.projectId, effectiveScope, rangeWeeks]
  );

  const activeCell = useMemo(() => {
    if (hoveredCell) return hoveredCell;
    if (selectedDateKey) {
      return data.days.find((d) => d.dateKey === selectedDateKey) || null;
    }
    return null;
  }, [hoveredCell, selectedDateKey, data.days]);

  const visibleTimelineDays = useMemo(() => {
    if (!selectedDateKey) return data.timelineDays.slice(0, 14);
    return data.timelineDays.filter((g) => g.dateKey === selectedDateKey);
  }, [data.timelineDays, selectedDateKey]);

  const handleOpenEntry = (entry: ActivitySessionDayEntry) => {
    if (fullscreen) onToggleExpanded?.();
    if (entry.isGatewayOnly && entry.gatewaySession) {
      onOpenGatewaySession?.(entry.gatewaySession);
      return;
    }
    onSelectSession?.(entry.sessionId);
  };

  const handleDayCellClick = (cell: ActivityDayCell) => {
    if (!cell.inRange) return;
    setSelectedDateKey((prev) => (prev === cell.dateKey ? null : cell.dateKey));
  };

  const { summary } = data;
  const scopeTitle =
    effectiveScope === 'project' && projectName ? projectName : 'All Workspace';

  return (
    <section
      aria-label="Session Activity History"
      className={
        fullscreen
          ? 'flex-1 min-h-0 overflow-y-auto bg-[var(--bg-surface)] px-6 py-5 text-xs'
          : 'shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3.5 text-xs'
      }
    >
      <div className={`${fullscreen ? 'max-w-7xl' : 'max-w-5xl'} mx-auto space-y-3`}>
        {/* Top Row: Heading + Inline Summary Metrics + Segmented Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2 min-w-0">
              <CalendarRange className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              <h2 className="text-xs font-semibold text-[var(--text-primary)] truncate">
                Session Activity History
              </h2>
              <span className="text-[var(--text-muted)]" aria-hidden="true">
                ·
              </span>
              <span className={`text-[11px] text-[var(--text-secondary)] truncate ${NAME_PRIVACY_CLASS}`}>
                {scopeTitle}
              </span>
            </div>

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
          </div>

          {/* Interactive Controls */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {hasProjectScope && (
              <div
                role="group"
                aria-label="Activity scope"
                className="flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]"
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
              className="flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] font-mono"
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
              className="flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]"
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

            {onToggleExpanded && (
            <button
              type="button"
              onClick={onToggleExpanded}
              aria-label={fullscreen ? 'Exit full screen' : 'Open activity history full screen'}
              title={fullscreen ? 'Exit full screen (Esc)' : 'Full screen'}
              className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
            >
              {fullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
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

        {/* Body: Heatmap + Timeline */}
        <div
          className={
            viewMode === 'split'
              ? 'grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-5 pt-1 border-t border-[var(--border-subtle)]/70'
              : 'pt-1 border-t border-[var(--border-subtle)]/70'
          }
        >
          {/* Heatmap Section */}
          {(viewMode === 'split' || viewMode === 'heatmap') && (
            <div className="min-w-0 flex flex-col justify-between gap-2.5 pt-2">
              <div className="overflow-x-auto pb-1">
                <div className="inline-flex flex-col gap-1 min-w-max">
                  {/* Month Labels */}
                  <div className="flex items-center gap-[3px] pl-7 h-3.5">
                    {data.weeks.map((week) => (
                      <div
                        key={week.weekIndex}
                        className="w-[13px] text-[9.5px] font-mono text-[var(--text-muted)] leading-none select-none overflow-visible whitespace-nowrap"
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
                          className="h-[13px] leading-[13px] text-[9.5px] font-mono text-[var(--text-muted)] select-none"
                        >
                          {label}
                        </span>
                      ))}
                    </div>

                    <div className="flex items-start gap-[3px]" role="grid" aria-label="Activity heatmap">
                      {data.weeks.map((week) => (
                        <div key={week.weekIndex} className="flex flex-col gap-[3px]" role="row">
                          {week.days.map((cell) => {
                            const isSelected = selectedDateKey === cell.dateKey;
                            const label = cell.inRange
                              ? `${formatShortDate(cell.date)}: ${cell.messageCount} message${cell.messageCount === 1 ? '' : 's'}, ${cell.sessionCount} session${cell.sessionCount === 1 ? '' : 's'}`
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
                                className={`w-[13px] h-[13px] rounded-[2.5px] border transition-transform duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--text-primary)] ${
                                  cell.inRange ? 'cursor-pointer hover:scale-110' : 'cursor-default opacity-0 pointer-events-none'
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
                        : `${activeCell.messageCount} msg${activeCell.messageCount === 1 ? '' : 's'} · ${activeCell.sessionCount} session${activeCell.sessionCount === 1 ? '' : 's'}${activeCell.tokenCount > 0 ? ` · ${formatCompactNumber(activeCell.tokenCount)} tok` : ''}`}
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
          )}

          {/* Chronological Progress Timeline */}
          {(viewMode === 'split' || viewMode === 'timeline') && (
            <div className="min-w-0 flex flex-col gap-2 pt-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-[var(--text-secondary)]">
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
                <div className="py-5 px-3 border border-dashed border-[var(--border-subtle)] rounded-[var(--radius-sm)] text-center space-y-2">
                  <div className="text-xs text-[var(--text-secondary)]">
                    {selectedDateKey
                      ? 'No session activity recorded on this date.'
                      : `No activity recorded in the last ${rangeWeeks} weeks for ${scopeTitle}.`}
                  </div>
                  <div className="flex items-center justify-center gap-3 text-[11px]">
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
                <div className={`${fullscreen ? 'max-h-none' : 'max-h-44'} overflow-y-auto pr-1 space-y-3`}>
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

                          return (
                            <button
                              key={entry.id}
                              type="button"
                              disabled={!clickable}
                              onClick={() => handleOpenEntry(entry)}
                              className={`relative w-full text-left px-2 py-1.5 rounded-[var(--radius-sm)] transition-colors ${
                                clickable
                                  ? 'hover:bg-[var(--bg-hover)] cursor-pointer'
                                  : 'cursor-default'
                              } ${
                                entry.isActiveSession
                                  ? 'bg-[var(--bg-elevated)]'
                                  : ''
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
                                  <span className={`text-xs font-medium text-[var(--text-primary)] truncate ${NAME_PRIVACY_CLASS}`}>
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
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
