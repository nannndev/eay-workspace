import { describe, expect, it } from 'vitest';
import {
  buildSessionActivityHistory,
  toLocalDateKey,
} from './sessionActivityHistory';
import { GatewaySessionSummary, WorkspaceSession } from '../../../types/gateway';

function makeSession(overrides: Partial<WorkspaceSession> & { id: string; title: string }): WorkspaceSession {
  return {
    mode: 'vibe',
    model: 'claude-sonnet',
    projectId: 'proj-a',
    teamId: null,
    skills: [],
    mcpServers: [],
    reasoningEffort: 'medium',
    redactSecrets: true,
    maxContextChars: 24000,
    temperature: 0.7,
    messages: [],
    artifacts: [],
    activeArtifactId: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    ...overrides,
  };
}

describe('sessionActivityHistory engine', () => {
  const anchorNow = new Date(2026, 10, 25, 15, 0, 0); // Wed, Nov 25, 2026
  const tsOn = (daysAgo: number, hour = 10) =>
    new Date(2026, 10, 25 - daysAgo, hour, 30, 0).getTime();

  it('aggregates multi-day session messages, tokens, artifacts, and computes streaks accurately', () => {
    const sessions: WorkspaceSession[] = [
      makeSession({
        id: 's1',
        title: 'Build Auth Flow',
        projectId: 'proj-a',
        createdAt: tsOn(2),
        updatedAt: tsOn(0),
        messages: [
          { id: 'm1', role: 'user', content: 'Implement PKCE login flow', createdAt: tsOn(2, 9) },
          {
            id: 'm2',
            role: 'assistant',
            content: 'Done',
            createdAt: tsOn(2, 9),
            usage: { total_tokens: 1200 },
          },
          { id: 'm3', role: 'user', content: 'Add refresh token rotation', createdAt: tsOn(1, 11) },
          {
            id: 'm4',
            role: 'assistant',
            content: 'Updated',
            createdAt: tsOn(1, 11),
            usage: { total_tokens: 2400 },
          },
          { id: 'm5', role: 'user', content: 'Write integration tests', createdAt: tsOn(0, 14) },
          { id: 'm6', role: 'assistant', content: 'Tests added', createdAt: tsOn(0, 14) },
          { id: 'm7', role: 'user', content: 'Check edge cases', createdAt: tsOn(0, 15) },
          { id: 'm8', role: 'assistant', content: 'Verified', createdAt: tsOn(0, 15) },
        ],
        artifacts: [
          {
            id: 'art-1',
            title: 'auth.ts',
            language: 'typescript',
            content: 'export {};',
            kind: 'code',
            updatedAt: tsOn(0, 14),
          },
        ],
      }),
    ];

    const result = buildSessionActivityHistory({
      sessions,
      activeSessionId: 's1',
      activeProjectId: 'proj-a',
      scope: 'project',
      rangeWeeks: 4,
      now: anchorNow,
    });

    expect(result.summary.activeDays).toBe(3);
    expect(result.summary.currentStreak).toBe(3);
    expect(result.summary.longestStreak).toBe(3);
    expect(result.summary.totalMessages).toBe(8);
    expect(result.summary.totalTokens).toBe(3600);
    expect(result.summary.totalArtifacts).toBe(1);
    expect(result.summary.peakDay?.dateKey).toBe(toLocalDateKey(tsOn(0)));

    // Today has the peak weight so it reaches intensity 4
    const todayCell = result.days.find((d) => d.dateKey === toLocalDateKey(tsOn(0)));
    expect(todayCell?.intensity).toBe(4);
    expect(todayCell?.messageCount).toBe(4);
    expect(todayCell?.artifactCount).toBe(1);

    // Timeline is reverse-chronological with Today first
    expect(result.timelineDays.map((g) => g.label)).toEqual([
      'Today',
      'Yesterday',
      'Mon, Nov 23',
    ]);
    expect(result.timelineDays[0].entries[0].previewText).toBe('Check edge cases');
  });

  it('scopes activity by project vs all workspace and dedupes gateway sessions', () => {
    const sessions: WorkspaceSession[] = [
      makeSession({
        id: 's-proj-a',
        title: 'Project A Feature',
        projectId: 'proj-a',
        messages: [{ id: 'a1', role: 'user', content: 'A task', createdAt: tsOn(1) }],
      }),
      makeSession({
        id: 's-proj-b',
        title: 'Project B Migration',
        projectId: 'proj-b',
        messages: [{ id: 'b1', role: 'user', content: 'B task', createdAt: tsOn(0) }],
      }),
    ];

    const gatewaySessions: GatewaySessionSummary[] = [
      // Duplicate of s-proj-a — should be ignored
      {
        id: 'gw-dup',
        session: 's-proj-a',
        owner: 'dev',
        project: 'proj-a',
        title: 'Project A Feature',
        message_count: 1,
        updated_at: Math.floor(tsOn(1) / 1000),
      },
      // Distinct remote session in proj-a
      {
        id: 'gw-remote',
        session: 'gw-remote',
        owner: 'dev',
        project: 'proj-a',
        title: 'Remote Cron Audit',
        message_count: 5,
        updated_at: Math.floor(tsOn(3) / 1000),
      },
    ];

    const projectOnly = buildSessionActivityHistory({
      sessions,
      gatewaySessions,
      activeSessionId: 's-proj-a',
      activeProjectId: 'proj-a',
      scope: 'project',
      rangeWeeks: 4,
      now: anchorNow,
    });

    expect(projectOnly.summary.totalSessions).toBe(2); // s-proj-a + gw-remote
    expect(projectOnly.summary.totalMessages).toBe(6);

    const allWorkspace = buildSessionActivityHistory({
      sessions,
      gatewaySessions,
      activeSessionId: 's-proj-a',
      activeProjectId: 'proj-a',
      scope: 'all',
      rangeWeeks: 4,
      now: anchorNow,
    });

    expect(allWorkspace.summary.totalSessions).toBe(3); // s-proj-a + s-proj-b + gw-remote
    expect(allWorkspace.summary.totalMessages).toBe(7);
  });

  it('preserves current streak when today is quiet but yesterday was active', () => {
    const sessions: WorkspaceSession[] = [
      makeSession({
        id: 's1',
        title: 'Steady Progress',
        messages: [
          { id: 'm1', role: 'user', content: 'Day 1', createdAt: tsOn(2) },
          { id: 'm2', role: 'user', content: 'Day 2', createdAt: tsOn(1) },
        ],
      }),
    ];

    const result = buildSessionActivityHistory({
      sessions,
      activeSessionId: 's1',
      activeProjectId: 'proj-a',
      scope: 'project',
      rangeWeeks: 4,
      now: anchorNow,
    });

    expect(result.summary.currentStreak).toBe(2);
    expect(result.summary.longestStreak).toBe(2);
  });
});
