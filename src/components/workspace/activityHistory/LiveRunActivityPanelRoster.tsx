import React from 'react';
import { Crown, GitBranch } from 'lucide-react';
import { GatewaySubagentRun, GatewayTeam } from '../../../types/gateway';
import { phaseLabel } from '../../../lib/workspace/activityHistory/liveRunActivityPanelText';
import { PhaseIcon } from './LiveRunActivityPanelPhaseIcon';

export interface LiveRunActivityPanelRosterProps {
  team?: GatewayTeam | null;
  isStreaming: boolean;
  activeAgentNames: Set<string>;
  flatWorkers: Array<{ run: GatewaySubagentRun; depth: number }>;
}

/** Team roster and delegated subagent workers at the top of the expanded body. */
export function LiveRunActivityPanelRoster({
  team,
  isStreaming,
  activeAgentNames,
  flatWorkers,
}: LiveRunActivityPanelRosterProps) {
  return (
    <>
      {/* Quiet Unboxed Team Roster */}
      {team && (
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pb-2 border-b border-[var(--border-subtle)]/60 text-[11px] font-mono">
          <span className="text-[var(--text-muted)]">Team</span>
          {team.members.map((member, mIdx) => {
            const isLead = member === team.lead;
            const isActive =
              activeAgentNames.has(member) ||
              (isStreaming && isLead && activeAgentNames.size === 0);
            return (
              <React.Fragment key={member}>
                {mIdx > 0 && (
                  <span className="text-[var(--border-strong)]" aria-hidden="true">
                    ·
                  </span>
                )}
                <span
                  className={`inline-flex items-center gap-1 transition-colors ${
                    isActive
                      ? 'text-[var(--text-primary)] font-medium'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {isLead && <Crown className="w-2.5 h-2.5 text-[var(--accent)]" />}
                  <span>{member}</span>
                </span>
              </React.Fragment>
            );
          })}
        </div>
      )}

      {/* Delegated Subagent Workers */}
      {flatWorkers.length > 0 && (
        <div className="space-y-1 pb-2 border-b border-[var(--border-subtle)]/60">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
            <GitBranch className="w-3 h-3" />
            <span>Delegated workers ({flatWorkers.length})</span>
          </div>
          <div className="space-y-1 pt-0.5">
            {flatWorkers.map(({ run, depth }) => {
              const ph = run.phase || run.status || 'running';
              const isDone = ph === 'completed';
              const isErr = ph === 'failed' || ph === 'cancelled';
              return (
                <div
                  key={run.id}
                  style={{ paddingLeft: `${depth * 12}px` }}
                  className="flex items-center justify-between gap-2 py-1 text-[11px] font-mono"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <PhaseIcon phase={ph} spinning={!isDone && !isErr} />
                    <span className="font-medium text-[var(--text-primary)] truncate">
                      {run.agent || run.role || 'worker'}
                    </span>
                    {run.model && (
                      <span className="text-[10.5px] text-[var(--text-muted)] break-all" title={run.model}>
                        {run.model}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-[10.5px] text-[var(--text-muted)] tabular-nums">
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
    </>
  );
}
