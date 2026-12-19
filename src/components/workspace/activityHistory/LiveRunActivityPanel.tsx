import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Loader2,
  MinusCircle,
  RefreshCw,
  Users,
  XCircle,
} from 'lucide-react';
import {
  GatewayApproval,
  GatewayEvent,
  GatewaySubagentRun,
  GatewayTeam,
} from '../../../types/gateway';
import { isApprovalActive } from '../../../lib/agents/approvalTimer';
import { extractLatestPlanSteps } from '../../../lib/workspace/turnFileChanges';
import {
  LOW_SIGNAL_PHASES,
  flattenSubagents,
  humanizeToolName,
  phaseLabel,
  summarizeMessage,
} from '../../../lib/workspace/activityHistory/liveRunActivityPanelText';
import { ProviderIcon } from '../../gateway/ProviderIcon';
import { EayLogo, EayLogoState } from '../../ui/EayLogo';
import { LiveRunActivityPanelApprovals } from './LiveRunActivityPanelApprovals';
import { LiveRunActivityPanelRoster } from './LiveRunActivityPanelRoster';
import { LiveRunActivityPanelTimeline } from './LiveRunActivityPanelTimeline';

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
  const [showRawLog, setShowRawLog] = useState(false);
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

  // Filter out repetitive transport noise so the timeline stays readable
  const visibleEvents = useMemo(() => {
    const nonPlan = events.filter((ev) => ev.phase !== 'plan_steps');
    const meaningful = nonPlan.filter(
      (ev) => !LOW_SIGNAL_PHASES.has(ev.phase) || Boolean(ev.meta?.diff || ev.meta?.command)
    );
    const list = meaningful.length > 0 ? meaningful : nonPlan.slice(-4);
    return list.slice(-14);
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
  const isAwaitingAnswer = latestEvent?.phase === 'awaiting_answer' && !hasPendingApproval;

  // Auto-open while streaming before content arrives, EXCEPT collapse calmly when paused awaiting user answer
  const isOpen =
    userToggled !== null
      ? userToggled
      : isAwaitingAnswer
        ? false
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

  const donePlanCount = planSteps.filter((s) => s.status === 'done').length;

  const headline = hasPendingApproval
    ? `Approval needed: ${humanizeToolName(liveApprovals[0]?.tool || latestEvent?.tool || 'tool')}`
    : isAwaitingAnswer
      ? 'Waiting for your answer below…'
      : isStreaming
        ? planSteps.length > 0
          ? planSteps.find((s) => s.status === 'in_progress')?.title ||
            `${donePlanCount}/${planSteps.length} steps completed`
          : latestEvent
            ? summarizeMessage(latestEvent)
            : isTeamMode
              ? `Coordinating ${team?.name}…`
              : isAgentMode
                ? `Running ${model}…`
                : `Connecting to ${model}…`
        : `${stats.tools > 0 ? `${stats.tools} tool${stats.tools === 1 ? '' : 's'}` : `${events.length} step${events.length === 1 ? '' : 's'}`}${
            stats.failovers > 0 ? ` · ${stats.failovers} failover` : ''
          }${flatWorkers.length > 0 ? ` · ${flatWorkers.length} worker${flatWorkers.length === 1 ? '' : 's'}` : ''}`;

  const showTimelineInline = planSteps.length === 0 || showRawLog;

  return (
    <div
      className={`rounded-[var(--radius-sm)] border overflow-hidden transition-colors ${
        hasPendingApproval
          ? 'border-amber-500/45 bg-amber-500/5'
          : isAwaitingAnswer
            ? 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/60'
            : isStreaming
              ? 'border-[var(--border-strong)] bg-[var(--bg-surface)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/50'
      }`}
    >
      {/* Subtle Top Progress Line (paused when waiting for approval or user answer) */}
      {isStreaming && !hasPendingApproval && !isAwaitingAnswer && (
        <div className="h-[2px] w-full bg-[var(--border-subtle)]/60 overflow-hidden">
          <div className="h-full w-2/5 bg-[var(--accent)] animate-working-sweep" />
        </div>
      )}

      {/* Clean Single-Line Header — unboxed typographic metadata */}
      <button
        type="button"
        onClick={() => setUserToggled(!isOpen)}
        className="w-full px-3 py-2 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-hover)]/40 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          {(() => {
            const logoState: EayLogoState =
              hasPendingApproval || isAwaitingAnswer
                ? 'waiting'
                : currentPhase === 'failed' || currentPhase === 'failover'
                  ? 'error'
                  : isStreaming
                    ? currentPhase === 'calling_tool'
                      ? 'working'
                      : 'thinking'
                    : currentPhase === 'completed'
                      ? 'success'
                      : 'idle';
            return (
              <EayLogo
                size={18}
                state={logoState}
                animated={isStreaming || currentPhase === 'completed' || currentPhase === 'failed'}
                interactive={false}
              />
            );
          })()}
          <span
            className={`text-xs font-medium shrink-0 ${
              hasPendingApproval
                ? 'text-amber-300'
                : currentPhase === 'failover'
                  ? 'text-amber-400'
                  : isAwaitingAnswer
                    ? 'text-[var(--text-primary)]'
                    : isStreaming
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)]'
            }`}
          >
            {phaseLabel(currentPhase)}
          </span>
          <span className="text-[var(--text-muted)] shrink-0" aria-hidden="true">
            ·
          </span>
          <span className="text-xs text-[var(--text-secondary)] truncate">{headline}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
          {planSteps.length > 0 && (
            <span className="hidden sm:inline text-[10.5px]">
              {donePlanCount}/{planSteps.length}
            </span>
          )}
          {isTeamMode && (
            <span className="hidden sm:inline-flex items-center gap-1 text-[10.5px] text-[var(--text-secondary)]">
              <Users className="w-3 h-3 text-[var(--text-muted)]" />
              {team?.name}
            </span>
          )}
          {!isTeamMode && isAgentMode && (
            <span className="hidden sm:inline-flex items-center gap-1 text-[10.5px] text-[var(--text-secondary)]">
              <Bot className="w-3 h-3 text-[var(--text-muted)]" />
              agent
            </span>
          )}
          {activeTarget && (
            <span
              className="hidden md:inline-flex items-start gap-1.5 min-w-0 max-w-[min(40vw,420px)] text-[10.5px] text-[var(--text-muted)]"
              title={activeTarget}
            >
              <ProviderIcon value={activeTarget} size={12} />
              <span className="break-all">{activeTarget}</span>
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
        <LiveRunActivityPanelApprovals
          liveApprovals={liveApprovals}
          now={now}
          answeringId={answeringId}
          setAnsweringId={setAnsweringId}
          onAnswerApproval={onAnswerApproval}
        />
      )}

      {/* Expandable Body: Flat Single-Elevation Layout (No Nested Boxes) */}
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/45"
          >
            <div className="px-3.5 py-2.5 space-y-2.5">
              <LiveRunActivityPanelRoster
                team={team}
                isStreaming={isStreaming}
                activeAgentNames={activeAgentNames}
                flatWorkers={flatWorkers}
              />

              {/* Flat Plan Checklist (no card-inside-card border clutter) */}
              {planSteps.length > 0 && (
                <div className="space-y-1.5">
                  {planSteps.map((step, sIdx) => {
                    const isDone = step.status === 'done';
                    const isActive = step.status === 'in_progress';
                    const isFailed = step.status === 'failed';
                    const isSkipped = step.status === 'skipped';
                    return (
                      <div
                        key={`${step.title}-${sIdx}`}
                        className="flex items-center gap-2 text-[12.5px] leading-snug"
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
                          <Circle className="w-3.5 h-3.5 text-[var(--text-muted)]/50 shrink-0" />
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

                  {/* Fold raw activity log behind a clean 1-line disclosure when checklist is visible */}
                  {visibleEvents.length > 0 && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setShowRawLog((v) => !v)}
                        className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                      >
                        {showRawLog ? (
                          <ChevronDown className="w-3 h-3" />
                        ) : (
                          <ChevronRight className="w-3 h-3" />
                        )}
                        <span>
                          {showRawLog ? 'Hide activity details' : `Activity details (${visibleEvents.length})`}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Step-by-Step Filtered Activity Timeline */}
              {showTimelineInline &&
                (events.length === 0 ? (
                  <div className="flex items-center gap-2 text-[11px] font-mono text-[var(--text-muted)]">
                    <RefreshCw className="w-3 h-3 animate-spin" />
                    <span>Connecting to {model}…</span>
                  </div>
                ) : (
                  <LiveRunActivityPanelTimeline
                    visibleEvents={visibleEvents}
                    hasPlanSteps={planSteps.length > 0}
                    isStreaming={isStreaming}
                    isAwaitingAnswer={isAwaitingAnswer}
                    expandedEventKey={expandedEventKey}
                    setExpandedEventKey={setExpandedEventKey}
                    onOpenFile={onOpenFile}
                  />
                ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
