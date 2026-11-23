import React from 'react';
import { Loader2, ShieldAlert } from 'lucide-react';
import {
  GatewayApproval,
  GatewayEvent,
  GatewaySubagentRun,
  WorkspaceSession,
} from '../../types/gateway';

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
  const activeRuns = flattenRuns(subagentTree).filter((r) => {
    const st = (r.status || r.phase || '').toLowerCase();
    return st && !TERMINAL_PHASES.has(st);
  });
  for (const r of activeRuns) {
    const phase = shortPhaseLabel(r.phase || r.status);
    const ag = r.agent || r.role || '';
    if (ag) activeRunPhaseByAgent.set(ag, phase);
    if (r.id) activeRunPhaseById.set(r.id, phase);
  }

  // Also inspect latest SSE event per run_id (within last 25s)
  const now = Date.now();
  const latestEventByRun = new Map<string, GatewayEvent>();
  for (const ev of liveEvents) {
    const rid = ev.run_id || ev.id;
    if (!rid) continue;
    latestEventByRun.set(rid, ev);
  }
  for (const [rid, ev] of latestEventByRun.entries()) {
    const phase = (ev.phase || '').toLowerCase();
    if (!phase || TERMINAL_PHASES.has(phase)) continue;
    const evTs = ev.ts ? (ev.ts < 1e12 ? ev.ts * 1000 : ev.ts) : now;
    if (now - evTs > 25_000) continue;
    const label = shortPhaseLabel(phase);
    activeRunPhaseById.set(rid, label);
    if (ev.agent) {
      activeRunPhaseByAgent.set(ev.agent, label);
    }
  }

  return { approvalAgents, approvalRunIds, activeRunPhaseByAgent, activeRunPhaseById };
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

    if (
      (!isLocallyFinished && activeRunId && liveAgentActivity.approvalRunIds.has(activeRunId)) ||
      (!isLocallyFinished && agentName && liveAgentActivity.approvalAgents.has(agentName)) ||
      (isInFlightAssistant && approvalsCount > 0)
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
      const lastTool = lastMsg?.toolEvents?.[lastMsg.toolEvents.length - 1];
      const phase = lastTool ? shortPhaseLabel(lastTool.phase) : 'streaming';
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

    if (lastMsg?.role === 'assistant' && lastMsg.error) {
      map.set(sess.id, { kind: 'error', label: 'err' });
      continue;
    }

    if (lastMsg?.role === 'assistant' && now - sess.updatedAt < 120_000) {
      map.set(sess.id, { kind: 'done' });
      continue;
    }

    map.set(sess.id, { kind: 'idle' });
  }
  return map;
}

export const StatusIndicator: React.FC<{ status: SessionStatusInfo; compact?: boolean }> = ({
  status,
  compact = false,
}) => {
  if (status.kind === 'idle') return null;

  if (status.kind === 'approval') {
    return (
      <span
        className="inline-flex items-center justify-center shrink-0 text-amber-400"
        title="Waiting for tool approval"
      >
        <ShieldAlert className={compact ? 'w-3 h-3 animate-pulse' : 'w-3.5 h-3.5 animate-pulse'} />
      </span>
    );
  }

  if (status.kind === 'running') {
    return (
      <span
        className="inline-flex items-center justify-center shrink-0 text-sky-400"
        title={`Active: ${status.label || 'running'}`}
      >
        <Loader2 className={compact ? 'w-3 h-3 animate-spin' : 'w-3.5 h-3.5 animate-spin'} />
      </span>
    );
  }

  if (status.kind === 'error') {
    return (
      <span
        className="inline-flex items-center shrink-0"
        title="Last run ended with an error"
      >
        <span className="inline-flex rounded-full h-1.5 w-1.5 bg-red-500 dark:bg-red-400" />
      </span>
    );
  }

  if (status.kind === 'done') {
    return (
      <span
        className="inline-flex rounded-full h-1.5 w-1.5 bg-emerald-400/85 shrink-0"
        title="Recently completed"
      />
    );
  }

  return null;
};
