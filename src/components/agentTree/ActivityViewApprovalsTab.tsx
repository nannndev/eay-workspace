import React from 'react';
import { Bot, Check, Clock, ShieldCheck, X } from 'lucide-react';
import { answerApproval } from '../../lib/gateway';
import { GatewayAgent, GatewayApproval, GatewayConfig, GatewayEvent } from '../../types/gateway';
import { approvalRemainingSeconds } from '../../lib/agents/approvalTimer';
import { phaseBadgeClass } from '../../lib/agentTree/activityViewPhaseBadgeClass';
import { formatApprovalArguments } from '../../lib/agents/approvalArguments';

interface ActivityViewApprovalsTabProps {
  config: GatewayConfig;
  approvals: GatewayApproval[];
  nowMs: number;
  recentDecisionEvents: GatewayEvent[];
  agents: GatewayAgent[];
  onRefresh: () => Promise<void>;
  handleApproveAll: () => Promise<void>;
}

/** Approvals tab: pending approval queue, recent gate decisions and per-agent guardrail posture. */
export const ActivityViewApprovalsTab: React.FC<ActivityViewApprovalsTabProps> = ({
  config,
  approvals,
  nowMs,
  recentDecisionEvents,
  agents,
  onRefresh,
  handleApproveAll,
}) => (
  <div className="flex-1 overflow-y-auto p-6">
    <section className="w-full max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.9fr)] gap-5 items-start">
      {/* Left: Pending Approvals Queue */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Pending Tool Approvals ({approvals.length})
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Intercepted write/execute tool calls waiting for operator authorization.
            </p>
          </div>
          {approvals.length > 1 && (
            <button
              type="button"
              onClick={() => void handleApproveAll()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-semibold bg-[var(--status-ok)] text-[#052e16] hover:opacity-90 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              Approve All ({approvals.length})
            </button>
          )}
        </div>

        {approvals.length === 0 ? (
          <div className="p-8 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col items-center text-center gap-2.5">
            <div className="w-10 h-10 rounded-full bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="text-sm font-medium text-[var(--text-primary)]">
              All Clear — Zero Blocked Tool Calls
            </div>
            <p className="text-xs text-[var(--text-muted)] max-w-md leading-relaxed">
              Set any agent or request execution mode to{' '}
              <code className="font-mono px-1 py-0.5 rounded bg-[var(--bg-elevated)]">
                manual_for_writes
              </code>{' '}
              or{' '}
              <code className="font-mono px-1 py-0.5 rounded bg-[var(--bg-elevated)]">
                manual
              </code>{' '}
              to require explicit approval before modifying files or running commands.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {approvals.map((app) => {
              const remSec = approvalRemainingSeconds(app, nowMs);
              return (
                <div
                  key={app.id}
                  className="p-4 rounded-[var(--radius-base)] border border-amber-500/40 bg-[var(--bg-surface)] space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <div className="text-sm font-semibold font-mono text-[var(--text-primary)]">
                          {app.tool}
                        </div>
                        {remSec !== null && (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-[10px] tabular-nums ${
                              remSec <= 15
                                ? 'bg-red-500/20 text-red-300 animate-pulse'
                                : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            <Clock className="w-2.5 h-2.5" />
                            <span>{remSec}s left</span>
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-mono text-[var(--text-muted)] mt-0.5">
                        id: {app.id}
                        {app.agent ? ` · agent: ${app.agent}` : ''}
                        {app.run_id ? ` · run: ${app.run_id}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await answerApproval(config, app.id, false);
                          await onRefresh();
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-red-400 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Deny</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await answerApproval(config, app.id, true);
                          await onRefresh();
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve</span>
                      </button>
                    </div>
                  </div>
                  <pre className="p-3 rounded-[var(--radius-sm)] bg-[var(--bg-code)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-secondary)] whitespace-pre-wrap break-words max-h-96 overflow-auto m-0">
                    {formatApprovalArguments(app.arguments)}
                  </pre>
                </div>
              );
            })}
          </div>
        )}

        {/* Recent Approval Audit Log */}
        <div className="p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2.5">
          <div className="text-xs font-semibold text-[var(--text-primary)]">
            Recent Gate Decisions ({recentDecisionEvents.length})
          </div>
          {recentDecisionEvents.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              No approval events recorded in the current session buffer yet.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] text-xs font-mono">
              {recentDecisionEvents.map((ev, idx) => (
                <div
                  key={`${ev.id}-${ev.ts}-${idx}`}
                  className="py-2 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[10px] ${phaseBadgeClass(
                        ev.phase
                      )}`}
                    >
                      {ev.phase}
                    </span>
                    <span className="truncate text-[var(--text-secondary)]">
                      {ev.message || ev.tool || ev.id}
                    </span>
                  </div>
                  <span className="text-[10.5px] text-[var(--text-muted)] shrink-0">
                    {ev.agent || 'root'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right: Saved Agent Tool Policies Posture */}
      <div className="p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xs font-semibold text-[var(--text-primary)]">
              Agent Guardrail Posture ({agents.length})
            </h3>
            <p className="text-[11px] text-[var(--text-muted)]">
              Configured tool &amp; approval policies per agent profile.
            </p>
          </div>
        </div>
        {agents.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">No saved agents configured yet.</p>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {agents.map((ag) => {
              const mode = ag.tool_policy?.mode || 'all';
              const approval = ag.tool_policy?.approval || 'auto';
              return (
                <div
                  key={ag.name}
                  className="py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Bot className="w-3.5 h-3.5 text-[var(--accent-secondary)] shrink-0" />
                    <div className="min-w-0">
                      <div className="font-mono font-medium text-[var(--text-primary)] truncate">
                        {ag.name}
                      </div>
                      <div className="text-[10.5px] font-mono text-[var(--text-muted)] break-all" title={ag.model}>
                        {ag.model}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10.5px]">
                    <span className="px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                      tools:{mode}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded border ${
                        approval === 'auto'
                          ? 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                          : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                      }`}
                    >
                      {approval}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  </div>
);
