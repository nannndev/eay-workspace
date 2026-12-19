import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Brain, ChevronDown, ChevronRight } from 'lucide-react';

export const ReasoningAccordion = React.memo(function ReasoningAccordion({
  reasoning,
  isStreaming,
  defaultOpen,
}: {
  reasoning: string;
  isStreaming?: boolean;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(Boolean(isStreaming || defaultOpen));
  // Auto-collapse once the answer starts; the user can still reopen it.
  const wasStreamingRef = useRef(isStreaming);
  useEffect(() => {
    if (wasStreamingRef.current && !isStreaming) setOpen(false);
    wasStreamingRef.current = isStreaming;
  }, [isStreaming]);

  return (
    <div className="mb-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]/50 transition-colors"
      >
        <span className="inline-flex items-center gap-2 font-medium">
          <Brain className="w-3.5 h-3.5 text-[var(--text-muted)]" />
          <span>{isStreaming ? 'Reasoning in progress' : 'Reasoning trace'}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
          <span>{reasoning.length} chars</span>
          {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div className="px-3.5 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs leading-relaxed font-mono text-[var(--text-secondary)] whitespace-pre-wrap break-words max-h-64 overflow-y-auto">
              {reasoning}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});
