import { Check, ShieldAlert, X } from 'lucide-react';
import { GatewayApproval } from '../../../types/gateway';
import { approvalRemainingSeconds } from '../../../lib/agents/approvalTimer';
import { formatApprovalArguments } from '../../../lib/agents/approvalArguments';

export interface LiveRunActivityPanelApprovalsProps {
  liveApprovals: GatewayApproval[];
  now: number;
  answeringId: string | null;
  setAnsweringId: (id: string | null) => void;
  onAnswerApproval?: (approvalId: string, approve: boolean) => Promise<void> | void;
}

/** Inline approval prompt right inside the active chat message. */
export function LiveRunActivityPanelApprovals({
  liveApprovals,
  now,
  answeringId,
  setAnsweringId,
  onAnswerApproval,
}: LiveRunActivityPanelApprovalsProps) {
  return (
    <div className="px-3.5 py-2.5 border-t border-amber-500/30 bg-[var(--bg-canvas)] space-y-2">
      {liveApprovals.map((app) => {
        const remSec = approvalRemainingSeconds(app, now);
        return (
          <div key={app.id} className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 min-w-0 font-mono">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="font-medium text-amber-300">Tool approval:</span>
                <code className="text-[var(--text-primary)] truncate">{app.tool}</code>
                {app.agent && <span className="text-[var(--text-muted)]">({app.agent})</span>}
                {remSec !== null && (
                  <span
                    className={`text-[10.5px] tabular-nums shrink-0 ${
                      remSec <= 15 ? 'text-red-400 font-semibold' : 'text-amber-300/90'
                    }`}
                  >
                    · {remSec}s left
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
            {formatApprovalArguments(app.arguments) && (
              <pre className="p-2 rounded-[var(--radius-sm)] bg-[var(--bg-code)] border border-[var(--border-subtle)] text-[11px] font-mono text-[var(--text-secondary)] whitespace-pre-wrap break-words max-h-60 overflow-auto m-0">
                {formatApprovalArguments(app.arguments)}
              </pre>
            )}
          </div>
        );
      })}
    </div>
  );
}
