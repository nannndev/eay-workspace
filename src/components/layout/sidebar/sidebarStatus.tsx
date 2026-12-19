import React from 'react';
import {
  GatewayApproval,
  GatewayEvent,
  GatewaySubagentRun,
  WorkspaceSession,
} from '../../../types/gateway';

export type SessionStatusKind = 'approval' | 'running' | 'error' | 'done' | 'idle';

export interface SessionStatusInfo {
  kind: SessionStatusKind;
  label?: string;
}

export interface LiveAgentActivity {
  approvalAgents: Set<string>;
  approvalRunIds: Set<string>;
  activeRunPhaseByAgent: Map<string, string>;
  activeRunPhaseById: Map<string, string>;
  errorRunIds: Set<string>;
  errorAgents: Set<string>;
}

export const PROJECT_ORDER_KEY = 'eay_project_order_v1';
export const HIDDEN_PROJECTS_KEY = 'eay_hidden_projects_v1';

export const TERMINAL_PHASES = new Set([
  'done',
  'completed',
  'complete',
  'error',
  'failed',
  'cancelled',
  'canceled',
  'timeout',
]);

const ERROR_PHASES = new Set(['error', 'failed', 'tool_error', 'timeout']);

export function loadStringArray(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function flattenRuns(runs: GatewaySubagentRun[]): GatewaySubagentRun[] {
  const out: GatewaySubagentRun[] = [];
  const walk = (list: GatewaySubagentRun[]) => {
    for (const r of list) {
      out.push(r);
      if (r.children && r.children.length > 0) walk(r.children);
    }
  };
  walk(runs);
  return out;
}

export function shortPhaseLabel(phase?: string): string {
  const p = (phase || '').toLowerCase();
  if (p.includes('approval')) return 'approval';
  if (p.includes('tool')) return 'tool';
  if (p.includes('think') || p.includes('reason')) return 'thinking';
  if (p.includes('delegat')) return 'delegating';
  if (p.includes('stream')) return 'streaming';
  if (p.includes('rout')) return 'routing';
  return 'running';
}

export function computeLiveAgentActivity(
  approvals: GatewayApproval[],
  subagentTree: GatewaySubagentRun[],
  liveEvents: GatewayEvent[]
): LiveAgentActivity {
  const approvalAgents = new Set<string>();
  const approvalRunIds = new Set<string>();
  for (const ap of approvals) {
    if (ap.agent) approvalAgents.add(ap.agent);
    if (ap.run_id) approvalRunIds.add(ap.run_id);
  }

  const activeRunPhaseByAgent = new Map<string, string>();
  const activeRunPhaseById = new Map<string, string>();
  const errorRunIds = new Set<string>();
  const errorAgents = new Set<string>();

  const allRuns = flattenRuns(subagentTree);
  for (const r of allRuns) {
    const st = (r.status || r.phase || '').toLowerCase();
    const ag = r.agent || r.role || '';
    if (Boolean(r.error) || ERROR_PHASES.has(st)) {
      if (r.id) errorRunIds.add(r.id);
      if (ag) errorAgents.add(ag);
      continue;
    }
    if (!st || TERMINAL_PHASES.has(st)) continue;
    const phase = shortPhaseLabel(r.phase || r.status);
    if (ag) activeRunPhaseByAgent.set(ag, phase);
    if (r.id) activeRunPhaseById.set(r.id, phase);
  }

  // Also inspect latest SSE event per run_id (liveEvents is newest-first)
  const now = Date.now();
  const latestEventByRun = new Map<string, GatewayEvent>();
  for (const ev of liveEvents) {
    const rid = ev.run_id || ev.id;
    if (!rid || latestEventByRun.has(rid)) continue;
    latestEventByRun.set(rid, ev);
  }
  for (const [rid, ev] of latestEventByRun.entries()) {
    const phase = (ev.phase || '').toLowerCase();
    if (!phase) continue;
    const evTs = ev.ts ? (ev.ts < 1e12 ? ev.ts * 1000 : ev.ts) : now;

    if (ERROR_PHASES.has(phase)) {
      if (now - evTs <= 120_000) {
        errorRunIds.add(rid);
        if (ev.agent) errorAgents.add(ev.agent);
      }
      continue;
    }

    if (TERMINAL_PHASES.has(phase)) continue;
    if (now - evTs > 25_000) continue;
    const label = shortPhaseLabel(phase);
    activeRunPhaseById.set(rid, label);
    if (ev.agent) {
      activeRunPhaseByAgent.set(ev.agent, label);
    }
  }

  return {
    approvalAgents,
    approvalRunIds,
    activeRunPhaseByAgent,
    activeRunPhaseById,
    errorRunIds,
    errorAgents,
  };
}

export function computeSessionStatusMap(
  sessions: WorkspaceSession[],
  activeSessionId: string,
  liveAgentActivity: LiveAgentActivity,
  approvalsCount: number,
  activeRunsBySession: Record<string, string>
): Map<string, SessionStatusInfo> {
  const map = new Map<string, SessionStatusInfo>();
  const now = Date.now();
  for (const sess of sessions) {
    const agentName = sess.model.startsWith('agent/') ? sess.model.slice(6) : null;
    const lastMsg = sess.messages[sess.messages.length - 1];
    const localActiveRunId = activeRunsBySession[sess.id];
    const activeRunId = localActiveRunId || lastMsg?.runId;
    const isLocallyStreaming = Boolean(localActiveRunId);
    const lastToolEvent = lastMsg?.toolEvents?.[lastMsg.toolEvents.length - 1];
    const hasToolError = Boolean(
      lastToolEvent && ERROR_PHASES.has((lastToolEvent.phase || '').toLowerCase())
    );
    const isLocallyFinished =
      !isLocallyStreaming &&
      lastMsg?.role === 'assistant' &&
      (lastMsg.durationMs !== undefined || Boolean(lastMsg.error));
    const isInFlightAssistant =
      isLocallyStreaming ||
      (lastMsg?.role === 'assistant' &&
        lastMsg.durationMs === undefined &&
        !lastMsg.error &&
        now - lastMsg.createdAt < 120_000);

    const hasUnscopedApproval =
      approvalsCount > 0 &&
      liveAgentActivity.approvalRunIds.size === 0 &&
      liveAgentActivity.approvalAgents.size === 0;

    if (
      (!isLocallyFinished && activeRunId && liveAgentActivity.approvalRunIds.has(activeRunId)) ||
      (!isLocallyFinished && agentName && liveAgentActivity.approvalAgents.has(agentName)) ||
      (isInFlightAssistant && hasUnscopedApproval)
    ) {
      map.set(sess.id, { kind: 'approval', label: 'approval' });
      continue;
    }

    if (!isLocallyFinished && activeRunId && liveAgentActivity.activeRunPhaseById.has(activeRunId)) {
      map.set(sess.id, {
        kind: 'running',
        label: liveAgentActivity.activeRunPhaseById.get(activeRunId),
      });
      continue;
    }

    if (isInFlightAssistant) {
      const phase = lastToolEvent ? shortPhaseLabel(lastToolEvent.phase) : 'streaming';
      map.set(sess.id, { kind: 'running', label: phase });
      continue;
    }

    if (
      !isLocallyFinished &&
      agentName &&
      liveAgentActivity.activeRunPhaseByAgent.has(agentName) &&
      (sess.id === activeSessionId || now - sess.updatedAt < 60_000)
    ) {
      map.set(sess.id, {
        kind: 'running',
        label: liveAgentActivity.activeRunPhaseByAgent.get(agentName),
      });
      continue;
    }

    if (
      (lastMsg?.role === 'assistant' && (Boolean(lastMsg.error) || hasToolError)) ||
      (activeRunId && liveAgentActivity.errorRunIds.has(activeRunId))
    ) {
      map.set(sess.id, {
        kind: 'error',
        label: lastMsg?.error ? 'run error' : hasToolError ? 'tool error' : 'error',
      });
      continue;
    }

    if (lastMsg?.role === 'assistant' && now - sess.updatedAt < 120_000) {
      map.set(sess.id, { kind: 'done', label: 'healthy' });
      continue;
    }

    map.set(sess.id, { kind: 'idle', label: 'idle' });
  }
  return map;
}

const HEALTH_META: Record<
  SessionStatusKind,
  {
    dotClass: string;
    pulseClass?: string;
    ringClass?: string;
    defaultTitle: string;
  }
> = {
  running: {
    dotClass: 'bg-sky-500 dark:bg-sky-400',
    pulseClass: 'bg-sky-400/75',
    defaultTitle: 'Active session',
  },
  approval: {
    dotClass: 'bg-amber-500 dark:bg-amber-400',
    pulseClass: 'bg-amber-400/75',
    defaultTitle: 'Waiting for tool approval',
  },
  error: {
    dotClass: 'bg-red-500 dark:bg-red-400',
    ringClass: 'ring-2 ring-red-500/25',
    defaultTitle: 'Last run ended with an error',
  },
  done: {
    dotClass: 'bg-emerald-500 dark:bg-emerald-400',
    defaultTitle: 'Healthy · Recently completed',
  },
  idle: {
    dotClass: 'bg-[var(--text-muted)]/35',
    defaultTitle: 'Idle · Ready',
  },
};

export const StatusIndicator: React.FC<{
  status: SessionStatusInfo;
  compact?: boolean;
  showIdle?: boolean;
}> = ({ status, compact = false, showIdle = false }) => {
  if (status.kind === 'idle' && !showIdle) return null;

  const meta = HEALTH_META[status.kind];
  const label =
    status.kind === 'running'
      ? `Active: ${status.label || 'running'}`
      : status.kind === 'error'
      ? `Error: ${status.label || 'Last run failed'}`
      : status.kind === 'approval'
      ? 'Waiting for tool approval'
      : status.kind === 'done'
      ? 'Healthy · Recently completed'
      : status.label && status.label !== 'idle'
      ? status.label
      : meta.defaultTitle;

  const sizeClass = compact ? 'h-1.5 w-1.5' : 'h-2 w-2';
  const boxClass = compact ? 'h-2.5 w-2.5' : 'h-3 w-3';

  return (
    <span
      role="status"
      aria-label={label}
      title={label}
      data-session-health={status.kind}
      className={`relative inline-flex items-center justify-center shrink-0 ${boxClass}`}
    >
      {meta.pulseClass && (
        <span
          aria-hidden="true"
          data-health-pulse="true"
          className={`absolute rounded-full ${sizeClass} ${meta.pulseClass} animate-session-health-pulse`}
        />
      )}
      <span
        aria-hidden="true"
        className={`relative inline-flex rounded-full transition-colors duration-200 ${sizeClass} ${meta.dotClass} ${
          meta.ringClass || ''
        }`}
      />
    </span>
  );
};
