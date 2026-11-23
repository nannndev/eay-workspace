import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Wrench, X } from 'lucide-react';

interface RequestInspectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  requestPreview: {
    url: string;
    headers: Record<string, string>;
    body: unknown;
  };
}

export const RequestInspectorModal: React.FC<RequestInspectorModalProps> = ({
  isOpen,
  onClose,
  requestPreview,
}) => {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[3px] p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[82vh] flex flex-col rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Wrench className="w-4 h-4 text-[var(--text-secondary)]" />
                <span>Gateway Request Inspector</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs font-mono">
              <div>
                <div className="text-[var(--text-muted)] mb-1">Endpoint</div>
                <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--bg-code)] border border-[var(--border-subtle)]">
                  POST {requestPreview.url}
                </div>
              </div>
              <div>
                <div className="text-[var(--text-muted)] mb-1">Headers</div>
                <pre className="p-3 rounded-[var(--radius-sm)] bg-[var(--bg-code)] border border-[var(--border-subtle)] overflow-x-auto m-0">
                  {JSON.stringify(requestPreview.headers, null, 2)}
                </pre>
              </div>
              <div>
                <div className="text-[var(--text-muted)] mb-1">JSON Body</div>
                <pre className="p-3 rounded-[var(--radius-sm)] bg-[var(--bg-code)] border border-[var(--border-subtle)] overflow-x-auto m-0">
                  {JSON.stringify(requestPreview.body, null, 2)}
                </pre>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex justify-between items-center text-xs">
              <span className="text-[var(--text-muted)]">
                Exact request sent to your eay-gateway daemon
              </span>
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] font-medium"
              >
                Done
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
