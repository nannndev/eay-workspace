import React, { useEffect, useMemo, useState } from 'react';
import {
  GatewaySessionSummary,
  WorkspaceMode,
  WorkspaceSession,
} from '../../../types/gateway';
import {
  ActivityDayCell,
  ActivityRangeWeeks,
  ActivityScope,
  ActivitySessionDayEntry,
  buildSessionActivityHistory,
} from '../../../lib/workspace/activityHistory/sessionActivityHistory';
import { ActivityViewMode, MODE_LABELS } from '../../../lib/workspace/activityHistory/sessionActivityHistoryPanelOptions';
import { SessionActivityHistoryPanelHeader } from './SessionActivityHistoryPanelHeader';
import { SessionActivityHistoryPanelKpiStrip } from './SessionActivityHistoryPanelKpiStrip';
import { SessionActivityHistoryPanelFilterBar } from './SessionActivityHistoryPanelFilterBar';
import { SessionActivityHistoryPanelHeatmap } from './SessionActivityHistoryPanelHeatmap';
import { SessionActivityHistoryPanelTimeline } from './SessionActivityHistoryPanelTimeline';
import { SessionActivityHistoryPanelInspector } from './SessionActivityHistoryPanelInspector';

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
        <SessionActivityHistoryPanelHeader
          fullscreen={fullscreen}
          scopeTitle={scopeTitle}
          summary={summary}
          hasProjectScope={hasProjectScope}
          effectiveScope={effectiveScope}
          setScope={setScope}
          setSelectedDateKey={setSelectedDateKey}
          rangeWeeks={rangeWeeks}
          setRangeWeeks={setRangeWeeks}
          viewMode={viewMode}
          setViewMode={setViewMode}
          handleExportJson={handleExportJson}
          onToggleExpanded={onToggleExpanded}
          onClose={onClose}
        />

        {/* Fullscreen KPI Telemetry Strip */}
        {fullscreen && (
          <SessionActivityHistoryPanelKpiStrip
            summary={summary}
            consistencyPct={consistencyPct}
          />
        )}

        {/* Search & Mode Filter Bar (always shown in fullscreen, compact in timeline) */}
        {fullscreen && (
          <SessionActivityHistoryPanelFilterBar
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            modeFilter={modeFilter}
            setModeFilter={setModeFilter}
          />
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
            <SessionActivityHistoryPanelHeatmap
              fullscreen={fullscreen}
              rangeWeeks={rangeWeeks}
              selectedDateKey={selectedDateKey}
              setSelectedDateKey={setSelectedDateKey}
              data={data}
              colWidthClass={colWidthClass}
              cellSizeClass={cellSizeClass}
              handleDayCellClick={handleDayCellClick}
              setHoveredCell={setHoveredCell}
              activeCell={activeCell}
              summary={summary}
              breakdown={breakdown}
            />
          )}

          {/* Center Column: Chronological Progress Timeline */}
          {(viewMode === 'split' || viewMode === 'timeline') && (
            <SessionActivityHistoryPanelTimeline
              fullscreen={fullscreen}
              selectedDateKey={selectedDateKey}
              setSelectedDateKey={setSelectedDateKey}
              data={data}
              visibleTimelineDays={visibleTimelineDays}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              modeFilter={modeFilter}
              setModeFilter={setModeFilter}
              rangeWeeks={rangeWeeks}
              setRangeWeeks={setRangeWeeks}
              scopeTitle={scopeTitle}
              effectiveScope={effectiveScope}
              setScope={setScope}
              onSelectSession={onSelectSession}
              onOpenGatewaySession={onOpenGatewaySession}
              inspectedSession={inspectedSession}
              handleOpenEntry={handleOpenEntry}
              setInspectedSessionId={setInspectedSessionId}
            />
          )}

          {/* Right Column in Fullscreen: Live Session Preview Inspector */}
          {fullscreen && inspectedSession && (
            <SessionActivityHistoryPanelInspector
              inspectedSession={inspectedSession}
              onSelectSession={onSelectSession}
              onToggleExpanded={onToggleExpanded}
            />
          )}
        </div>
      </div>
    </section>
  );
};
