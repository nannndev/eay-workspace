import { AnimatePresence, motion } from 'motion/react';
import { Check, ShieldAlert, Volume2, VolumeX, X } from 'lucide-react';
import { GatewayApproval } from '../../types/gateway';
import { approvalRemainingSeconds } from '../../lib/agents/approvalTimer';
import { AgentCharacterAvatar } from '../agents/AgentCharacterAvatar';
import { formatApprovalArguments } from '../../lib/agents/approvalArguments';

interface FloatingApprovalToastProps {
  visible: boolean;
  approvals: GatewayApproval[];
  nowMs: number;
  approvalSoundOn: boolean;
  onToggleSound: () => void;
  onInspect: () => void;
  onAnswer: (approvalId: string, approved: boolean) => Promise<void> | void;
}

/**
 * Floating approval prompt rendered when pending tool-call approvals arrive
 * while the user is viewing a section outside Workspace or Activity.
 */
export function FloatingApprovalToast({
  visible,
  approvals,
  nowMs,
  approvalSoundOn,
  onToggleSound,
  onInspect,
  onAnswer,
}: FloatingApprovalToastProps) {
  const current = approvals[0];
  const remaining = current ? approvalRemainingSeconds(current, nowMs) : null;

  return (
    <AnimatePresence>
      {visible && current && (
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.96 }}
          className="fixed bottom-4 right-4 z-50 w-88 max-w-[calc(100vw-32px)] p-3.5 rounded-[var(--radius-base)] border border-amber-500/50 bg-[var(--bg-surface)]/95 backdrop-blur-md shadow-2xl space-y-2.5 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold text-amber-400">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>
                {approvals.length} Tool Call{approvals.length > 1 ? 's' : ''} Awaiting Approval
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {remaining !== null && (
                <span
                  className={`px-1.5 py-0.5 rounded font-mono text-[10px] tabular-nums ${
                    remaining <= 15
                      ? 'bg-red-500/20 text-red-300 animate-pulse'
                      : 'bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {remaining}s
                </span>
              )}
              <button
                type="button"
                onClick={onToggleSound}
                title={approvalSoundOn ? 'Mute approval chime' : 'Unmute approval chime'}
                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {approvalSoundOn ? (
                  <Volume2 className="w-3.5 h-3.5" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={onInspect}
                className="text-[11px] font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline cursor-pointer"
              >
                Inspect
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px] text-[var(--text-primary)] min-w-0">
            <AgentCharacterAvatar
              agentName={current.agent || 'eay'}
              mood="approval"
              variant="compact"
            />
            <span className="truncate">
              {current.tool}
              {current.agent ? ` · ${current.agent}` : ''}
            </span>
          </div>
          {formatApprovalArguments(current.arguments) && (
            <pre className="p-2 rounded-[var(--radius-sm)] bg-[var(--bg-code)] border border-[var(--border-subtle)] text-[11px] font-mono text-[var(--text-secondary)] whitespace-pre-wrap break-words max-h-40 overflow-auto">
              {formatApprovalArguments(current.arguments)}
            </pre>
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void onAnswer(current.id, false)}
              className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-red-400 font-medium cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Deny</span>
            </button>
            <button
              type="button"
              onClick={() => void onAnswer(current.id, true)}
              className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold hover:opacity-90 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Approve</span>
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
