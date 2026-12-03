import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Check, Copy, Loader2, ShieldAlert, X } from 'lucide-react';
import type { GatewayApproval } from '../../types/gateway';

interface AssistantApprovalCardProps {
  approval: GatewayApproval;
  reducedMotion?: boolean;
  onDecision: (id: string, approve: boolean) => Promise<void>;
}

export const AssistantApprovalCard: React.FC<AssistantApprovalCardProps> = ({
  approval,
  reducedMotion = false,
  onDecision,
}) => {
  const [submitting, setSubmitting] = useState<'allow' | 'deny' | null>(null);
  const [copied, setCopied] = useState(false);

  const toolName = approval.tool.replace(/^mcp__eay_control__/, '');
  const formattedArgs =
    typeof approval.arguments === 'string'
      ? approval.arguments
      : JSON.stringify(approval.arguments, null, 2);

  const handleCopyArgs = () => {
    void navigator.clipboard?.writeText(formattedArgs).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  const handleClick = async (approve: boolean) => {
    if (submitting) return;
    setSubmitting(approve ? 'allow' : 'deny');
    try {
      await onDecision(approval.id, approve);
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 8, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -6, scale: 0.985 }}
      transition={{ duration: reducedMotion ? 0.01 : 0.16, ease: [0.16, 1, 0.3, 1] }}
      role="alert"
      className="rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] overflow-hidden"
    >
      <div className="px-3 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldAlert className="w-3.5 h-3.5 text-[var(--status-warn)] shrink-0" />
          <span className="text-[11.5px] font-semibold text-[var(--text-primary)] truncate">
            Approval required
          </span>
        </div>
        <button
          type="button"
          onClick={handleCopyArgs}
          aria-label="Copy tool arguments"
          title="Copy arguments"
          className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
        >
          {copied ? <Check className="w-3 h-3 text-[var(--accent)]" /> : <Copy className="w-3 h-3" />}
        </button>
      </div>

      <div className="p-3 space-y-2.5">
        <p className="text-xs text-[var(--text-secondary)] m-0 leading-relaxed">
          Allow{' '}
          <code className="font-mono text-[11.5px] font-semibold text-[var(--text-primary)]">
            {toolName}
          </code>
          ?
        </p>

        {formattedArgs && formattedArgs !== '{}' && (
          <pre className="p-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[11px] font-mono text-[var(--text-muted)] whitespace-pre-wrap break-words m-0 max-h-36 overflow-auto">
            {formattedArgs}
          </pre>
        )}

        <div className="flex items-center gap-2 pt-0.5">
          <button
            type="button"
            disabled={submitting !== null}
            onClick={() => void handleClick(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50 transition-opacity whitespace-nowrap cursor-pointer"
          >
            {submitting === 'allow' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Check className="w-3.5 h-3.5" />
            )}
            <span>Allow</span>
          </button>
          <button
            type="button"
            disabled={submitting !== null}
            onClick={() => void handleClick(false)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-sm)] text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            {submitting === 'deny' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <X className="w-3.5 h-3.5" />
            )}
            <span>Deny</span>
          </button>
        </div>
      </div>
    </motion.div>
  );
};
