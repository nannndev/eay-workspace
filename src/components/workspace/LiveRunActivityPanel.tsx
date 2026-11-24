import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Bot,
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Crown,
  ExternalLink,
  GitBranch,
  Globe,
  Loader2,
  MinusCircle,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Users,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import {
  GatewayApproval,
  GatewayEvent,
  GatewaySubagentRun,
  GatewayTeam,
} from '../../types/gateway';
import { approvalRemainingSeconds, isApprovalActive } from '../../lib/agents/approvalTimer';
import { extractLatestPlanSteps } from '../../lib/workspace/turnFileChanges';
import { ProviderIcon } from '../gateway/ProviderIcon';

interface LiveRunActivityPanelProps {
  model: string;
  isStreaming: boolean;
  hasContent: boolean;
  startedAtMs?: number;
  durationMs?: number;
  events: GatewayEvent[];
  subagents: GatewaySubagentRun[];
  approvals: GatewayApproval[];
  team?: GatewayTeam | null;
  onAnswerApproval?: (approvalId: string, approve: boolean) => Promise<void> | void;
  onOpenFile?: (path: string, preferDiff?: boolean) => void;
}

function summarizeMessage(ev: GatewayEvent): string {
  const toolName = ev.meta?.tool || ev.tool;
  if (ev.phase === 'failover' && ev.message) {
    const firstLine = ev.message.split('\n')[0].trim();
    return firstLine.length > 96 ? `${firstLine.slice(0, 96)}…` : firstLine;
  }
  if (ev.meta?.action && ev.meta?.file) {
    return `${ev.meta.action} ${ev.meta.file}`;
  }
  if (ev.meta?.command) {
    return `${toolName || 'exec'}: ${ev.meta.command}`;
  }
  if (ev.message) {
    const clean = ev.message.split('\n')[0].trim();
    return clean.length > 100 ? `${clean.slice(0, 100)}…` : clean;
  }
  if (toolName) {
    return ev.meta?.file ? `${toolName} · ${ev.meta.file}` : `Calling ${toolName}`;
  }
  if (ev.model || ev.target) {
    return `${ev.phase.replace(/_/g, ' ')} · ${ev.model || ev.target}`;
  }
  return ev.phase.replace(/_/g, ' ');
}

function phaseLabel(phase: string): string {
  switch (phase) {
    case 'queued':
      return 'Queued';
    case 'preparing':
      return 'Preparing';
    case 'routing':
      return 'Routing';
    case 'waiting_upstream':
      return 'Waiting for model';
    case 'thinking':
      return 'Thinking';
    case 'calling_tool':
      return 'Running tool';
    case 'awaiting_approval':
      return 'Awaiting approval';
    case 'approved':
      return 'Approved';
    case 'denied':
      return 'Denied';
    case 'generating':
      return 'Generating';
    case 'failover':
      return 'Failover';
    case 'completed':
      return 'Completed';
    case 'failed':
      return 'Failed';
    case 'cancelled':
      return 'Cancelled';
    default:
      return phase.replace(/_/g, ' ');
  }
}

function PhaseIcon({ phase, spinning }: { phase: string; spinning?: boolean }) {
  if (phase === 'awaiting_approval') {
    return <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
  }
  if (phase === 'failover') {
    return <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
  }
  if (phase === 'thinking') {
    return <Brain className={`w-3.5 h-3.5 text-[var(--accent)] shrink-0 ${spinning ? 'animate-pulse' : ''}`} />;
  }
  if (phase === 'calling_tool') {
    return <Wrench className={`w-3.5 h-3.5 text-[var(--accent)] shrink-0 ${spinning ? 'animate-pulse' : ''}`} />;
  }
  if (phase === 'completed' || phase === 'approved') {
    return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
  }
  if (phase === 'failed' || phase === 'cancelled' || phase === 'denied') {
    return <XCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />;
  }
  if (spinning) {
    return <Loader2 className="w-3.5 h-3.5 text-[var(--accent)] shrink-0 animate-spin" />;
  }
  return <Sparkles className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />;
}

function flattenSubagents(
  runs: GatewaySubagentRun[],
  depth = 0
): Array<{ run: GatewaySubagentRun; depth: number }> {
  const out: Array<{ run: GatewaySubagentRun; depth: number }> = [];
  for (const r of runs) {
    out.push({ run: r, depth });
    if (r.children && r.children.length > 0) {
      out.push(...flattenSubagents(r.children, depth + 1));
    }
  }
  return out;
}

export const LiveRunActivityPanel: React.FC<LiveRunActivityPanelProps> = ({
  model,
  isStreaming,
  hasContent,
  startedAtMs,
  durationMs,
  events,
  subagents,
  approvals,
  team,
  onAnswerApproval,
  onOpenFile,
}) => {
  const [userToggled, setUserToggled] = useState<boolean | null>(null);
  const [expandedEventKey, setExpandedEventKey] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [answeringId, setAnsweringId] = useState<string | null>(null);

  const planSteps = useMemo(() => extractLatestPlanSteps(events), [events]);

  // Live ticking elapsed & approval countdown timer
  useEffect(() => {
    if (!isStreaming && approvals.length === 0) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), isStreaming ? 200 : 1000);
    return () => window.clearInterval(id);
  }, [isStreaming, approvals.length]);

  const liveApprovals = useMemo(
    () => approvals.filter((a) => isApprovalActive(a, now)),
    [approvals, now]
  );

  const flatWorkers = useMemo(() => flattenSubagents(subagents), [subagents]);
  const latestEvent = events.length > 0 ? events[events.length - 1] : null;
  const activeTarget = useMemo(() => {
    for (let i = events.length - 1; i >= 0; i--) {
      const t = events[i].model || events[i].target || events[i].provider;
      if (t) return t;
    }
    return null;
  }, [events]);

  const stats = useMemo(() => {
    let tools = 0;
    let failovers = 0;
    for (const ev of events) {
      if (ev.phase === 'calling_tool') tools++;
      if (ev.phase === 'failover') failovers++;
    }
    return { tools, failovers };
  }, [events]);

  const activeAgentNames = useMemo(() => {
    const set = new Set<string>();
    for (const { run } of flatWorkers) {
      const ph = (run.phase || run.status || '').toLowerCase();
      if (ph !== 'completed' && ph !== 'failed' && ph !== 'cancelled') {
        if (run.agent) set.add(run.agent);
        if (run.role) set.add(run.role);
      }
    }
    if (latestEvent?.agent) set.add(latestEvent.agent);
    return set;
  }, [flatWorkers, latestEvent]);

  const isAgentMode = model.startsWith('agent/');
  const isTeamMode = Boolean(team);
  const hasPendingApproval = liveApprovals.length > 0 || latestEvent?.phase === 'awaiting_approval';

  // Auto-open while streaming before final content arrives (or on pending approval), auto-collapse once done
  const isOpen =
    userToggled !== null
      ? userToggled
      : isStreaming
        ? !hasContent || hasPendingApproval || flatWorkers.length > 0
        : hasPendingApproval;

  // Hide completely when finished and there's nothing recorded at all
  if (!isStreaming && events.length === 0 && flatWorkers.length === 0 && liveApprovals.length === 0) {
    return null;
  }

  const elapsedSec = isStreaming
    ? Math.max(0, (now - (startedAtMs || now)) / 1000).toFixed(1)
    : durationMs
      ? (durationMs / 1000).toFixed(2)
      : null;

  const currentPhase = hasPendingApproval
    ? 'awaiting_approval'
    : latestEvent?.phase || (isStreaming ? 'routing' : 'completed');

  const headline = hasPendingApproval
    ? `Waiting for your approval on ${liveApprovals[0]?.tool || latestEvent?.tool || 'tool call'}`
    : isStreaming
      ? latestEvent
        ? summarizeMessage(latestEvent)
        : isTeamMode
          ? `Coordinating team/${team?.name}…`
          : isAgentMode
            ? `Running ${model}…`
            : `Connecting to ${model}…`
      : `${events.length} step${events.length === 1 ? '' : 's'}${stats.tools > 0 ? ` · ${stats.tools} tool${stats.tools === 1 ? '' : 's'}` : ''
      }${stats.failovers > 0 ? ` · ${stats.failovers} failover` : ''}${flatWorkers.length > 0 ? ` · ${flatWorkers.length} worker${flatWorkers.length === 1 ? '' : 's'}` : ''
      }`;

  return (
    <div
      className={`rounded-[var(--radius-sm)] border overflow-hidden transition-colors ${hasPendingApproval
        ? 'border-amber-500/50 bg-amber-500/5'
        : isStreaming
          ? 'border-[var(--border-strong)] bg-[var(--bg-surface)]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/70'
        }`}
    >
      {/* Top Progress / Header Bar */}
      {isStreaming && !hasPendingApproval && (
        <div className="h-[2px] w-full bg-[var(--border-subtle)] overflow-hidden">
          <div className="h-full w-2/5 bg-[var(--accent)] animate-working-sweep" />
        </div>
      )}

      <button
        type="button"
        onClick={() => setUserToggled(!isOpen)}
        className="w-full px-3 py-2 flex items-center justify-between gap-2.5 text-left hover:bg-[var(--bg-hover)]/40 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <PhaseIcon phase={currentPhase} spinning={isStreaming} />
          <span
            className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-medium shrink-0 ${hasPendingApproval
              ? 'bg-amber-500/20 text-amber-300'
              : currentPhase === 'failover'
                ? 'bg-amber-500/15 text-amber-400'
                : isStreaming
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'bg-[var(--bg-canvas)] text-[var(--text-muted)]'
              }`}
          >
            {phaseLabel(currentPhase)}
          </span>
          <span className="text-xs font-mono text-[var(--text-primary)] truncate">
            {headline}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
          {isTeamMode && (
            <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[10px] text-[var(--text-secondary)]">
              <Users className="w-2.5 h-2.5 text-[var(--accent)]" />
              {team?.name}
            </span>
          )}
          {!isTeamMode && isAgentMode && (
            <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[10px] text-[var(--text-secondary)]">
              <Bot className="w-2.5 h-2.5 text-[var(--accent)]" />
              agent
            </span>
          )}
          {activeTarget && (
            <span className="hidden md:inline-flex items-center gap-1.5 truncate max-w-[175px] text-[10px] text-[var(--text-secondary)]">
              <ProviderIcon value={activeTarget} size={12} />
              <span className="truncate">{activeTarget}</span>
            </span>
          )}
          {elapsedSec !== null && <span>{elapsedSec}s</span>}
          {isOpen ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5" />
          )}
        </div>
      </button>

      {/* Inline Approval Prompt right inside the active chat message */}
      {liveApprovals.length > 0 && (
        <div className="px-3 py-2.5 border-t border-amber-500/30 bg-[var(--bg-canvas)] space-y-2">
          {liveApprovals.map((app) => {
            const remSec = approvalRemainingSeconds(app, now);
            return (
              <div key={app.id} className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 min-w-0 font-mono">
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="font-semibold text-amber-300">Tool approval needed:</span>
                    <code className="text-[var(--text-primary)] truncate">{app.tool}</code>
                    {app.agent && <span className="text-[var(--text-muted)]">({app.agent})</span>}
                    {remSec !== null && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] tabular-nums shrink-0 ${remSec <= 15
                          ? 'bg-red-500/20 text-red-300 animate-pulse'
                          : 'bg-amber-500/15 text-amber-300'
                          }`}
                      >
                        {remSec}s left
                      </span>
                    )}
                  </div>
                  {onAnswerApproval && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={answeringId === app.id}
                        onClick={async () => {
                          setAnsweringId(app.id);
                          try {
                            await onAnswerApproval(app.id, false);
                          } finally {
                            setAnsweringId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-red-400 disabled:opacity-40 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                        <span>Deny</span>
                      </button>
                      <button
                        type="button"
                        disabled={answeringId === app.id}
                        onClick={async () => {
                          setAnsweringId(app.id);
                          try {
                            await onAnswerApproval(app.id, true);
                          } finally {
                            setAnsweringId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        <span>Approve</span>
                      </button>
                    </div>
                  )}
                </div>
                {app.arguments && (
                  <pre className="p-2 rounded-[var(--radius-sm)] bg-[var(--bg-code)] border border-[var(--border-subtle)] text-[11px] font-mono text-[var(--text-secondary)] max-h-28 overflow-auto m-0">
                    {typeof app.arguments === 'string'
                      ? app.arguments
                      : JSON.stringify(app.arguments, null, 2)}
                  </pre>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Expandable Body: Team Roster + Delegated Workers + Step Timeline */}
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="overflow-hidden border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70"
          >
            <div className="px-3 py-2.5 space-y-2.5">
              {/* Team Roster Strip */}
              {team && (
                <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-[var(--border-subtle)]/70">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] mr-1">
                    Roster:
                  </span>
                  {team.members.map((member) => {
                    const isLead = member === team.lead;
                    const isActive =
                      activeAgentNames.has(member) ||
                      (isStreaming && isLead && activeAgentNames.size === 0);
                    return (
                      <span
                        key={member}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono border transition-colors ${isActive
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
                          }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-[var(--accent)] animate-pulse' : 'bg-[var(--border-strong)]'
                            }`}
                        />
                        {isLead && <Crown className="w-2.5 h-2.5 text-[var(--accent)]" />}
                        <span>{member}</span>
                      </span>
                    );
                  })}
                </div>
              )}

              {/* Delegated Subagent Workers */}
              {flatWorkers.length > 0 && (
                <div className="space-y-1.5 pb-2 border-b border-[var(--border-subtle)]/70">
                  <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                    <GitBranch className="w-3 h-3" />
                    <span>Delegated Workers ({flatWorkers.length})</span>
                  </div>
                  <div className="space-y-1">
                    {flatWorkers.map(({ run, depth }) => {
                      const ph = run.phase || run.status || 'running';
                      const isDone = ph === 'completed';
                      const isErr = ph === 'failed' || ph === 'cancelled';
                      return (
                        <div
                          key={run.id}
                          style={{ marginLeft: `${depth * 12}px` }}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] font-mono"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <PhaseIcon phase={ph} spinning={!isDone && !isErr} />
                            <span className="font-medium text-[var(--text-primary)] truncate">
                              {run.agent || run.role || 'worker'}
                            </span>
                            {run.model && (
                              <span className="text-[10px] text-[var(--text-muted)] truncate">
                                {run.model}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0 text-[10px] text-[var(--text-muted)] tabular-nums">
                            <span>{phaseLabel(ph)}</span>
                            {run.duration_ms ? (
                              <span>{(run.duration_ms / 1000).toFixed(1)}s</span>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Live Plan Checklist (Antigravity-style step progress card) */}
              {planSteps.length > 0 && (
                <div className="mb-2.5 p-2.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 space-y-1.5">
                  <div className="space-y-1">
                    {planSteps.map((step, sIdx) => {
                      const isDone = step.status === 'done';
                      const isActive = step.status === 'in_progress';
                      const isFailed = step.status === 'failed';
                      const isSkipped = step.status === 'skipped';
                      return (
                        <div
                          key={`${step.title}-${sIdx}`}
                          className="flex items-center gap-2 text-xs leading-snug"
                        >
                          {isDone ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          ) : isActive ? (
                            <Loader2 className="w-3.5 h-3.5 text-[var(--accent)] animate-spin shrink-0" />
                          ) : isFailed ? (
                            <XCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                          ) : isSkipped ? (
                            <MinusCircle className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                          ) : (
                            <Circle className="w-3.5 h-3.5 text-[var(--text-muted)]/60 shrink-0" />
                          )}
                          <span
                            className={`truncate ${
                              isActive
                                ? 'text-[var(--text-primary)] font-medium'
                                : isDone || isSkipped
                                  ? 'text-[var(--text-muted)]'
                                  : isFailed
                                    ? 'text-red-400'
                                    : 'text-[var(--text-secondary)]'
                            }`}
                          >
                            {step.title}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  {isStreaming && (
                    <div className="pt-1 text-[11px] font-medium text-[var(--text-muted)] animate-pulse">
                      Working…
                    </div>
                  )}
                </div>
              )}

              {/* Step-by-Step Gateway Execution Timeline */}
              {events.length === 0 ? (
                <div className="flex items-center gap-2 text-[11px] font-mono text-[var(--text-muted)]">
                  <RefreshCw className="w-3 h-3 animate-spin" />
                  <span>Waiting for gateway events from {model}…</span>
                </div>
              ) : (
                <div className="space-y-1 max-h-60 overflow-y-auto pr-1">
                  {events
                    .filter((ev) => ev.phase !== 'plan_steps')
                    .slice(-18)
                    .map((ev, idx, arr) => {
                      const isFailover = ev.phase === 'failover';
                      const isTool = ev.phase === 'calling_tool';
                      const rowKey = `${ev.id || 'ev'}-${ev.ts || idx}-${idx}`;
                      const hasDetails = Boolean(
                        ev.meta?.diff || ev.meta?.output_preview || ev.meta?.command
                      );
                      const isExpanded = expandedEventKey === rowKey;
                      const filePath = ev.meta?.path || ev.meta?.file;
                      const actionLower = (ev.meta?.action || '').toLowerCase();
                      const canOpenFile = Boolean(
                        onOpenFile && filePath && actionLower !== 'deleted'
                      );
                      const preferDiff = actionLower === 'edited' || actionLower === 'modified';

                      return (
                        <div key={rowKey} className="space-y-1">
                          <div className="flex items-start justify-between gap-2 text-[11px] font-mono leading-snug">
                            <div className="flex items-start gap-1.5 min-w-0">
                              {hasDetails ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedEventKey(isExpanded ? null : rowKey)
                                  }
                                  className="mt-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                                  title="Toggle tool details"
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="w-3 h-3" />
                                  ) : (
                                    <ChevronRight className="w-3 h-3" />
                                  )}
                                </button>
                              ) : ev.meta?.action === 'Searched Web' ||
                                ev.meta?.action === 'Fetched' ? (
                                <span className="mt-0.5">
                                  <Globe
                                    className={`w-3.5 h-3.5 text-sky-400 shrink-0 ${
                                      isStreaming && idx === arr.length - 1 ? 'animate-pulse' : ''
                                    }`}
                                  />
                                </span>
                              ) : (
                                <span className="mt-0.5">
                                  <PhaseIcon
                                    phase={ev.phase}
                                    spinning={isStreaming && idx === arr.length - 1}
                                  />
                                </span>
                              )}
                              <div className="min-w-0">
                                <span
                                  onClick={() =>
                                    hasDetails
                                      ? setExpandedEventKey(isExpanded ? null : rowKey)
                                      : undefined
                                  }
                                  className={`${hasDetails ? 'cursor-pointer hover:underline' : ''} ${
                                    isFailover
                                      ? 'text-amber-300/90 break-words'
                                      : isTool
                                        ? 'text-[var(--text-primary)] break-words'
                                        : 'text-[var(--text-secondary)] break-words'
                                  }`}
                                >
                                  {ev.agent && (
                                    <span className="text-[var(--accent)] mr-1.5">
                                      [{ev.agent}]
                                    </span>
                                  )}
                                  {summarizeMessage(ev)}
                                </span>
                                {(ev.meta?.added !== undefined ||
                                  ev.meta?.removed !== undefined) && (
                                  <span className="ml-1.5 text-[10px] tabular-nums">
                                    {ev.meta.added ? (
                                      <span className="text-emerald-400">
                                        +{ev.meta.added}
                                      </span>
                                    ) : null}{' '}
                                    {ev.meta.removed ? (
                                      <span className="text-red-400">
                                        -{ev.meta.removed}
                                      </span>
                                    ) : null}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {canOpenFile && filePath && (
                                <button
                                  type="button"
                                  onClick={() => onOpenFile?.(filePath, preferDiff)}
                                  className="inline-flex items-center gap-0.5 text-[10px] text-[var(--text-muted)] hover:text-[var(--accent)] cursor-pointer"
                                  title={preferDiff ? `View diff for ${filePath}` : `Open ${filePath}`}
                                >
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </button>
                              )}
                              {ev.meta?.duration_ms ? (
                                <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
                                  {ev.meta.duration_ms}ms
                                </span>
                              ) : null}
                            </div>
                          </div>

                          {isExpanded && hasDetails && (
                            <div className="ml-5 p-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[10.5px] font-mono space-y-1.5 overflow-x-auto max-h-44 overflow-y-auto">
                              {ev.meta?.command && (
                                <div className="text-[var(--text-secondary)]">
                                  $ {ev.meta.command}
                                </div>
                              )}
                              {ev.meta?.diff && (
                                <pre className="m-0 leading-relaxed">
                                  {ev.meta.diff.split('\n').map((line, li) => (
                                    <div
                                      key={li}
                                      className={
                                        line.startsWith('+ ')
                                          ? 'text-emerald-400 bg-emerald-500/10 px-1'
                                          : line.startsWith('- ')
                                            ? 'text-red-400 bg-red-500/10 px-1'
                                            : 'text-[var(--text-muted)] px-1'
                                      }
                                    >
                                      {line}
                                    </div>
                                  ))}
                                </pre>
                              )}
                              {ev.meta?.output_preview && !ev.meta?.diff && (
                                <pre className="m-0 text-[var(--text-secondary)] whitespace-pre-wrap break-words leading-relaxed">
                                  {ev.meta.output_preview}
                                </pre>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
