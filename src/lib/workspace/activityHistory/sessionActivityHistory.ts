import {
  GatewaySessionSummary,
  WorkspaceMode,
  WorkspaceSession,
} from '../../../types/gateway';

export type ActivityRangeWeeks = 4 | 12 | 24 | 52;
export type ActivityScope = 'project' | 'all';
export type ActivityIntensity = 0 | 1 | 2 | 3 | 4;

export interface ActivitySessionDayEntry {
  id: string;
  sessionId: string;
  isGatewayOnly: boolean;
  gatewaySession?: GatewaySessionSummary;
  title: string;
  projectId: string | null;
  mode: WorkspaceMode;
  branchLabel?: string;
  isActiveSession: boolean;
  messageCount: number;
  userTurns: number;
  toolRuns: number;
  artifactCount: number;
  tokenCount: number;
  lastTimestamp: number;
  previewText?: string;
}

export interface ActivityDayCell {
  dateKey: string;
  date: Date;
  dayOfWeek: number; // 0 = Mon ... 6 = Sun
  weekIndex: number;
  inRange: boolean;
  messageCount: number;
  userTurns: number;
  toolRuns: number;
  artifactCount: number;
  tokenCount: number;
  sessionCount: number;
  intensity: ActivityIntensity;
  sessions: ActivitySessionDayEntry[];
}

export interface ActivityWeekColumn {
  weekIndex: number;
  monthLabel?: string;
  days: ActivityDayCell[];
}

export interface ActivityTimelineDayGroup {
  dateKey: string;
  label: string;
  shortDate: string;
  totalMessages: number;
  totalTokens: number;
  totalTools: number;
  entries: ActivitySessionDayEntry[];
}

export interface ActivitySummaryMetrics {
  activeDays: number;
  totalDays: number;
  currentStreak: number;
  longestStreak: number;
  totalSessions: number;
  totalMessages: number;
  totalTokens: number;
  totalToolRuns: number;
  totalArtifacts: number;
  peakDay: { dateKey: string; label: string; messages: number } | null;
}

export interface SessionActivityHistoryData {
  weeks: ActivityWeekColumn[];
  days: ActivityDayCell[];
  timelineDays: ActivityTimelineDayGroup[];
  summary: ActivitySummaryMetrics;
  maxDailyMessages: number;
}

/** Local calendar key `YYYY-MM-DD`. */
export function toLocalDateKey(input: Date | number): string {
  const d = typeof input === 'number' ? new Date(input) : input;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Monday = 0, Tuesday = 1, ..., Sunday = 6 */
function mondayDayIndex(d: Date): number {
  return (d.getDay() + 6) % 7;
}

function addDays(d: Date, delta: number): Date {
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + delta);
  return next;
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function formatDayHeading(date: Date, today: Date): string {
  const todayKey = toLocalDateKey(today);
  const yesterdayKey = toLocalDateKey(addDays(today, -1));
  const key = toLocalDateKey(date);
  if (key === todayKey) return 'Today';
  if (key === yesterdayKey) return 'Yesterday';
  return `${WEEKDAY_SHORT[date.getDay()]}, ${MONTH_SHORT[date.getMonth()]} ${date.getDate()}`;
}

export function formatShortDate(date: Date): string {
  return `${MONTH_SHORT[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

export function formatTimeOfDay(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatCompactNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function computeIntensity(count: number, maxCount: number): ActivityIntensity {
  if (count <= 0) return 0;
  if (maxCount <= 1) return 4;
  const ratio = count / maxCount;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
}

export interface BuildSessionActivityInput {
  sessions: WorkspaceSession[];
  gatewaySessions?: GatewaySessionSummary[];
  activeSessionId: string;
  activeProjectId: string | null;
  scope: ActivityScope;
  rangeWeeks: ActivityRangeWeeks;
  now?: Date;
}

/**
 * Aggregates session activity across messages, tool runs, artifacts, and remote gateway sessions
 * into a Monday-aligned calendar heatmap grid and reverse-chronological progress timeline.
 */
export function buildSessionActivityHistory(
  input: BuildSessionActivityInput
): SessionActivityHistoryData {
  const {
    sessions,
    gatewaySessions = [],
    activeSessionId,
    activeProjectId,
    scope,
    rangeWeeks,
    now = new Date(),
  } = input;

  const today = startOfLocalDay(now);
  const totalWindowDays = rangeWeeks * 7;
  const windowStart = addDays(today, -(totalWindowDays - 1));

  // Align grid start to the Monday on or before windowStart, and grid end to the Sunday on or after today
  const gridStart = addDays(windowStart, -mondayDayIndex(windowStart));
  const gridEnd = addDays(today, 6 - mondayDayIndex(today));

  const windowStartMs = windowStart.getTime();
  const windowEndMs = addDays(today, 1).getTime() - 1;

  // Filter sessions by scope
  const scopedLocal =
    scope === 'project' && activeProjectId
      ? sessions.filter((s) => s.projectId === activeProjectId)
      : sessions;

  const localIds = new Set(sessions.map((s) => s.id));
  const scopedGateway = gatewaySessions.filter((gs) => {
    if (localIds.has(gs.id) || localIds.has(gs.session)) return false;
    if (scope === 'project' && activeProjectId) {
      return gs.project === activeProjectId;
    }
    return true;
  });

  // Accumulate per-day, per-session buckets
  interface MutableSessionBucket {
    entry: ActivitySessionDayEntry;
  }
  const dayBuckets = new Map<string, Map<string, MutableSessionBucket>>();

  const ensureBucket = (
    dateKey: string,
    sessionKey: string,
    factory: () => ActivitySessionDayEntry
  ): ActivitySessionDayEntry => {
    let bySession = dayBuckets.get(dateKey);
    if (!bySession) {
      bySession = new Map();
      dayBuckets.set(dateKey, bySession);
    }
    let existing = bySession.get(sessionKey);
    if (!existing) {
      existing = { entry: factory() };
      bySession.set(sessionKey, existing);
    }
    return existing.entry;
  };

  for (const s of scopedLocal) {
    if (s.messages.length > 0) {
      for (const msg of s.messages) {
        const ts = Number.isFinite(msg.createdAt) ? msg.createdAt : s.updatedAt || s.createdAt;
        if (ts < windowStartMs || ts > windowEndMs) continue;
        const dateKey = toLocalDateKey(ts);
        const bucket = ensureBucket(dateKey, `local:${s.id}`, () => ({
          id: `${dateKey}:local:${s.id}`,
          sessionId: s.id,
          isGatewayOnly: false,
          title: s.title || 'Untitled session',
          projectId: s.projectId,
          mode: s.mode,
          branchLabel: s.branchLabel,
          isActiveSession: s.id === activeSessionId,
          messageCount: 0,
          userTurns: 0,
          toolRuns: 0,
          artifactCount: 0,
          tokenCount: 0,
          lastTimestamp: ts,
          previewText: undefined,
        }));

        bucket.messageCount += 1;
        if (msg.role === 'user') {
          bucket.userTurns += 1;
          const clean = msg.content.replace(/\s+/g, ' ').trim();
          if (clean && (!bucket.previewText || ts >= bucket.lastTimestamp)) {
            bucket.previewText = clean.slice(0, 120);
          }
        }
        if (msg.toolEvents?.length) {
          bucket.toolRuns += msg.toolEvents.length;
        }
        if (msg.usage) {
          const total =
            msg.usage.total_tokens ||
            (msg.usage.prompt_tokens || 0) + (msg.usage.completion_tokens || 0);
          bucket.tokenCount += total;
        }
        if (ts > bucket.lastTimestamp) {
          bucket.lastTimestamp = ts;
        }
      }
    } else {
      // Newly created empty session still counts as a session touched on its updatedAt day
      const ts = s.updatedAt || s.createdAt;
      if (ts >= windowStartMs && ts <= windowEndMs) {
        const dateKey = toLocalDateKey(ts);
        ensureBucket(dateKey, `local:${s.id}`, () => ({
          id: `${dateKey}:local:${s.id}`,
          sessionId: s.id,
          isGatewayOnly: false,
          title: s.title || 'Untitled session',
          projectId: s.projectId,
          mode: s.mode,
          branchLabel: s.branchLabel,
          isActiveSession: s.id === activeSessionId,
          messageCount: 0,
          userTurns: 0,
          toolRuns: 0,
          artifactCount: 0,
          tokenCount: 0,
          lastTimestamp: ts,
          previewText: undefined,
        }));
      }
    }

    // Attribute artifacts created/updated within the window
    for (const art of s.artifacts) {
      const ts = art.updatedAt || s.updatedAt || s.createdAt;
      if (ts < windowStartMs || ts > windowEndMs) continue;
      const dateKey = toLocalDateKey(ts);
      const bucket = ensureBucket(dateKey, `local:${s.id}`, () => ({
        id: `${dateKey}:local:${s.id}`,
        sessionId: s.id,
        isGatewayOnly: false,
        title: s.title || 'Untitled session',
        projectId: s.projectId,
        mode: s.mode,
        branchLabel: s.branchLabel,
        isActiveSession: s.id === activeSessionId,
        messageCount: 0,
        userTurns: 0,
        toolRuns: 0,
        artifactCount: 0,
        tokenCount: 0,
        lastTimestamp: ts,
        previewText: undefined,
      }));
      bucket.artifactCount += 1;
      if (ts > bucket.lastTimestamp) bucket.lastTimestamp = ts;
    }
  }

  for (const gs of scopedGateway) {
    const rawTs = gs.updated_at ? (gs.updated_at > 1e12 ? gs.updated_at : gs.updated_at * 1000) : 0;
    if (!rawTs || rawTs < windowStartMs || rawTs > windowEndMs) continue;
    const dateKey = toLocalDateKey(rawTs);
    const msgCount = gs.message_count ?? gs.messages_count ?? gs.messages ?? 1;
    const bucket = ensureBucket(dateKey, `gw:${gs.id}`, () => ({
      id: `${dateKey}:gw:${gs.id}`,
      sessionId: gs.id,
      isGatewayOnly: true,
      gatewaySession: gs,
      title: gs.title || gs.session || gs.id,
      projectId: gs.project ?? null,
      mode: 'general',
      isActiveSession: false,
      messageCount: 0,
      userTurns: 0,
      toolRuns: 0,
      artifactCount: 0,
      tokenCount: 0,
      lastTimestamp: rawTs,
      previewText: gs.team ? `Team: ${gs.team}` : `Remote session (${gs.owner})`,
    }));
    bucket.messageCount += msgCount;
  }

  // First pass: build raw cells across gridStart..gridEnd and find max daily weight
  const rawCells: Array<Omit<ActivityDayCell, 'intensity'> & { weight: number }> = [];
  let maxDailyMessages = 0;
  let maxWeight = 0;

  let cursor = new Date(gridStart.getTime());
  let idx = 0;
  while (cursor.getTime() <= gridEnd.getTime()) {
    const dateKey = toLocalDateKey(cursor);
    const inRange = cursor.getTime() >= windowStartMs && cursor.getTime() <= windowEndMs;
    const sessionMap = inRange ? dayBuckets.get(dateKey) : undefined;
    const entries = sessionMap
      ? Array.from(sessionMap.values())
          .map((b) => b.entry)
          .sort((a, b) => b.lastTimestamp - a.lastTimestamp)
      : [];

    let messageCount = 0;
    let userTurns = 0;
    let toolRuns = 0;
    let artifactCount = 0;
    let tokenCount = 0;

    for (const e of entries) {
      messageCount += e.messageCount;
      userTurns += e.userTurns;
      toolRuns += e.toolRuns;
      artifactCount += e.artifactCount;
      tokenCount += e.tokenCount;
    }

    // Weight ensures days with an empty/new session or artifact still light up level 1
    const weight = messageCount + artifactCount + (entries.length > 0 && messageCount === 0 ? 1 : 0);
    if (inRange) {
      if (messageCount > maxDailyMessages) maxDailyMessages = messageCount;
      if (weight > maxWeight) maxWeight = weight;
    }

    rawCells.push({
      dateKey,
      date: new Date(cursor.getTime()),
      dayOfWeek: idx % 7,
      weekIndex: Math.floor(idx / 7),
      inRange,
      messageCount,
      userTurns,
      toolRuns,
      artifactCount,
      tokenCount,
      sessionCount: entries.length,
      sessions: entries,
      weight,
    });

    cursor = addDays(cursor, 1);
    idx += 1;
  }

  // Second pass: assign intensity levels and assemble week columns
  const days: ActivityDayCell[] = rawCells.map(({ weight, ...rest }) => ({
    ...rest,
    intensity: rest.inRange ? computeIntensity(weight, maxWeight) : 0,
  }));

  const weekMap = new Map<number, ActivityDayCell[]>();
  for (const cell of days) {
    const col = weekMap.get(cell.weekIndex) || [];
    col.push(cell);
    weekMap.set(cell.weekIndex, col);
  }

  const weeks: ActivityWeekColumn[] = [];
  let prevMonth = -1;
  const sortedWeekIndices = Array.from(weekMap.keys()).sort((a, b) => a - b);
  for (const weekIndex of sortedWeekIndices) {
    const colDays = weekMap.get(weekIndex) || [];
    const firstInRange = colDays.find((d) => d.inRange) || colDays[0];
    const month = firstInRange ? firstInRange.date.getMonth() : -1;
    let monthLabel: string | undefined;
    if (month !== -1 && month !== prevMonth) {
      monthLabel = MONTH_SHORT[month];
      prevMonth = month;
    }
    weeks.push({ weekIndex, monthLabel, days: colDays });
  }

  // Compute summary metrics & streaks strictly across inRange days
  const inRangeDays = days.filter((d) => d.inRange);
  let activeDays = 0;
  let totalMessages = 0;
  let totalTokens = 0;
  let totalToolRuns = 0;
  let totalArtifacts = 0;
  const uniqueSessionIds = new Set<string>();
  let peakDay: ActivitySummaryMetrics['peakDay'] = null;

  let longestStreak = 0;
  let runningStreak = 0;

  for (const d of inRangeDays) {
    const hasActivity = d.sessionCount > 0;
    if (hasActivity) {
      activeDays += 1;
      runningStreak += 1;
      if (runningStreak > longestStreak) longestStreak = runningStreak;
      totalMessages += d.messageCount;
      totalTokens += d.tokenCount;
      totalToolRuns += d.toolRuns;
      totalArtifacts += d.artifactCount;
      d.sessions.forEach((e) => uniqueSessionIds.add(`${e.isGatewayOnly ? 'gw' : 'local'}:${e.sessionId}`));
      if (!peakDay || d.messageCount > peakDay.messages) {
        peakDay = {
          dateKey: d.dateKey,
          label: formatDayHeading(d.date, today),
          messages: d.messageCount,
        };
      }
    } else {
      runningStreak = 0;
    }
  }

  // Current streak: count backwards from today (allowing today to be quiet if yesterday was active)
  let currentStreak = 0;
  if (inRangeDays.length > 0) {
    let endIdx = inRangeDays.length - 1;
    if (inRangeDays[endIdx].sessionCount === 0 && endIdx > 0 && inRangeDays[endIdx - 1].sessionCount > 0) {
      endIdx -= 1;
    }
    for (let i = endIdx; i >= 0; i -= 1) {
      if (inRangeDays[i].sessionCount > 0) {
        currentStreak += 1;
      } else {
        break;
      }
    }
  }

  // Reverse-chronological timeline groups (only days with activity)
  const timelineDays: ActivityTimelineDayGroup[] = [...inRangeDays]
    .reverse()
    .filter((d) => d.sessions.length > 0)
    .map((d) => ({
      dateKey: d.dateKey,
      label: formatDayHeading(d.date, today),
      shortDate: formatShortDate(d.date),
      totalMessages: d.messageCount,
      totalTokens: d.tokenCount,
      totalTools: d.toolRuns,
      entries: d.sessions,
    }));

  return {
    weeks,
    days,
    timelineDays,
    maxDailyMessages,
    summary: {
      activeDays,
      totalDays: inRangeDays.length,
      currentStreak,
      longestStreak,
      totalSessions: uniqueSessionIds.size,
      totalMessages,
      totalTokens,
      totalToolRuns,
      totalArtifacts,
      peakDay,
    },
  };
}
