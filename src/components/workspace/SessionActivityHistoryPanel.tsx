import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BarChart3,
  CalendarRange,
  Cloud,
  Cpu,
  Download,
  Eye,
  Flame,
  GitBranch,
  Layers,
  Maximize2,
  MessageSquare,
  Minimize2,
  Search,
  Sparkles,
  Wrench,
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
  { value: 52, label: '1Y' },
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
  const [searchQuery, setSearchQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | WorkspaceMode>('all');
  const [inspectedSessionId, setInspectedSessionId] = useState<string | null>(session.id);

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

  const scopedSessions = useMemo(() => {
    if (effectiveScope === 'project' && session.projectId) {
      return mergedSessions.filter((s) => s.projectId === session.projectId);
    }
    return mergedSessions;
  }, [mergedSessions, effectiveScope, session.projectId]);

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

  // Model & Mode breakdown analytics for fullscreen dashboard
  const breakdown = useMemo(() => {
    const byMode: Record<WorkspaceMode, number> = {
      vibe: 0,
      research: 0,
      writing: 0,
      general: 0,
    };
    const byModel = new Map<string, { count: number; tokens: number }>();

    for (const s of scopedSessions) {
      byMode[s.mode || 'vibe'] = (byMode[s.mode || 'vibe'] || 0) + Math.max(1, s.messages.length);
      const primaryModel = s.model || 'auto';
      const cur = byModel.get(primaryModel) || { count: 0, tokens: 0 };
      cur.count += 1;
      for (const m of s.messages) {
        if (m.usage?.total_tokens) cur.tokens += m.usage.total_tokens;
      }
      byModel.set(primaryModel, cur);
    }

    const totalModeWeight =
      Object.values(byMode).reduce((acc, v) => acc + v, 0) || 1;
    const modeRows = (['vibe', 'research', 'writing', 'general'] as WorkspaceMode[]).map((m) => ({
      mode: m,
      label: MODE_LABELS[m],
      weight: byMode[m],
      pct: Math.round((byMode[m] / totalModeWeight) * 100),
    }));

    const topModels = Array.from(byModel.entries())
      .map(([model, stats]) => ({ model, ...stats }))
      .sort((a, b) => b.count - a.count || b.tokens - a.tokens)
      .slice(0, 5);

    const recent14Days = data.days.filter((d) => d.inRange).slice(-14);
    const maxRecentMsgs = Math.max(1, ...recent14Days.map((d) => d.messageCount));

    return { modeRows, topModels, recent14Days, maxRecentMsgs };
  }, [scopedSessions, data.days]);

  const activeCell = useMemo(() => {
    if (hoveredCell) return hoveredCell;
    if (selectedDateKey) {
      return data.days.find((d) => d.dateKey === selectedDateKey) || null;
    }
    return null;
  }, [hoveredCell, selectedDateKey, data.days]);

  const visibleTimelineDays = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = selectedDateKey
      ? data.timelineDays.filter((g) => g.dateKey === selectedDateKey)
      : data.timelineDays.slice(0, fullscreen ? 40 : 14);

    if (!q && modeFilter === 'all') return base;

    return base
      .map((group) => {
        const entries = group.entries.filter((e) => {
          if (modeFilter !== 'all' && e.mode !== modeFilter) return false;
          if (!q) return true;
          return (
            e.title.toLowerCase().includes(q) ||
            (e.previewText || '').toLowerCase().includes(q) ||
            MODE_LABELS[e.mode].toLowerCase().includes(q)
          );
        });
        return { ...group, entries };
      })
      .filter((g) => g.entries.length > 0);
  }, [data.timelineDays, selectedDateKey, searchQuery, modeFilter, fullscreen]);

  const inspectedSession = useMemo(() => {
    if (!inspectedSessionId) return scopedSessions[0] || session;
    return (
      mergedSessions.find((s) => s.id === inspectedSessionId) ||
      scopedSessions[0] ||
      session
    );
  }, [inspectedSessionId, mergedSessions, scopedSessions, session]);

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

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      scope: effectiveScope,
      project: projectName || null,
      rangeWeeks,
      summary: data.summary,
      days: data.days
        .filter((d) => d.inRange && d.sessionCount > 0)
        .map((d) => ({
          date: d.dateKey,
          sessions: d.sessionCount,
          messages: d.messageCount,
          tokens: d.tokenCount,
          tools: d.toolRuns,
        })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `eay-activity-${effectiveScope}-${rangeWeeks}w.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const { summary } = data;
  const scopeTitle =
    effectiveScope === 'project' && projectName ? projectName : 'All Workspace';
  const cellSizeClass = fullscreen ? 'w-[15px] h-[15px]' : 'w-[13px] h-[13px]';
  const colWidthClass = fullscreen ? 'w-[15px]' : 'w-[13px]';
  const consistencyPct =
    summary.totalDays > 0 ? Math.round((summary.activeDays / summary.totalDays) * 100) : 0;

  return (
    <section
      aria-label="Session Activity History"
      className={
        fullscreen
          ? 'flex-1 min-h-0 flex flex-col overflow-y-auto bg-[var(--bg-canvas)] px-6 py-5 text-xs'
          : 'shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3.5 text-xs'
      }
    >
      <div className={`${fullscreen ? 'w-full max-w-[1480px] flex-1 flex flex-col' : 'max-w-5xl'} mx-auto space-y-3.5`}>
        {/* Top Row: Heading + Inline Summary Metrics + Segmented Controls */}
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

        {/* Fullscreen KPI Telemetry Strip */}
        {fullscreen && (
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
        )}

        {/* Search & Mode Filter Bar (always shown in fullscreen, compact in timeline) */}
        {fullscreen && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 p-2.5 rounded-[var(--radius-base)] bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
            <div className="flex items-center gap-2 flex-1 min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 ml-1" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter sessions by title, prompt snippet, or mode…"
                className="flex-1 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1">
              {(['all', 'vibe', 'research', 'writing', 'general'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setModeFilter(m)}
                  className={`px-2.5 py-1 rounded-[var(--radius-sm)] text-[11px] font-medium transition-colors cursor-pointer ${
                    modeFilter === m
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {m === 'all' ? 'All Modes' : MODE_LABELS[m]}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Main Content Grid */}
        <div
          className={
            fullscreen
              ? viewMode === 'split'
                ? 'flex-1 grid grid-cols-1 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1.15fr)_340px] gap-4 items-start'
                : 'flex-1 grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-4 items-start'
              : viewMode === 'split'
              ? 'grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-5 pt-1 border-t border-[var(--border-subtle)]/70'
              : 'pt-1 border-t border-[var(--border-subtle)]/70'
          }
        >
          {/* Left Column: Heatmap + Breakdown Analytics */}
          {(viewMode === 'split' || viewMode === 'heatmap') && (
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
          )}

          {/* Center Column: Chronological Progress Timeline */}
          {(viewMode === 'split' || viewMode === 'timeline') && (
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
          )}

          {/* Right Column in Fullscreen: Live Session Preview Inspector */}
          {fullscreen && inspectedSession && (
            <aside className="p-4 rounded-[var(--radius-base)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3 sticky top-0">
              <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[var(--border-subtle)]">
                <div className="min-w-0">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                    Session Inspector
                  </div>
                  <h3 className={`text-xs font-semibold text-[var(--text-primary)] truncate mt-0.5 ${NAME_PRIVACY_CLASS}`}>
                    {inspectedSession.title}
                  </h3>
                  <div
                    className="text-[10.5px] font-mono text-[var(--text-muted)] mt-0.5 break-all"
                    title={inspectedSession.model}
                  >
                    {MODE_LABELS[inspectedSession.mode]} · {inspectedSession.model} ·{' '}
                    {inspectedSession.messages.length} msgs
                  </div>
                </div>
                {onSelectSession && (
                  <button
                    type="button"
                    onClick={() => {
                      onToggleExpanded?.();
                      onSelectSession(inspectedSession.id);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-sm)] text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 shrink-0 cursor-pointer"
                  >
                    <span>Open</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                )}
              </div>

              {inspectedSession.skills && inspectedSession.skills.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {inspectedSession.skills.slice(0, 6).map((sk) => (
                    <span
                      key={sk}
                      className="px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] font-mono text-[10px] text-[var(--text-secondary)]"
                    >
                      {sk === '*' ? 'Auto skills' : `@${sk}`}
                    </span>
                  ))}
                </div>
              )}

              <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                {inspectedSession.messages.length === 0 ? (
                  <p className="text-[11px] text-[var(--text-muted)] py-6 text-center">
                    No messages in this session yet.
                  </p>
                ) : (
                  inspectedSession.messages.slice(-6).map((m) => (
                    <div
                      key={m.id}
                      className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-1"
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono text-[var(--text-muted)]">
                        <span className="uppercase font-semibold text-[var(--text-secondary)] inline-flex items-center gap-1">
                          <MessageSquare className="w-2.5 h-2.5" />
                          {m.role}
                        </span>
                        {m.model && (
                          <span className="break-all text-right" title={m.model}>
                            {m.model}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] line-clamp-4 whitespace-pre-wrap break-words">
                        {m.content || (m.error ? `Error: ${m.error}` : '(tool / empty turn)')}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </aside>
          )}
        </div>
      </div>
    </section>
  );
};
