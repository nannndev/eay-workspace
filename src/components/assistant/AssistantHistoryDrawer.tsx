import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Clock, MessageSquare, Plus, Trash2, X } from 'lucide-react';
import type { AssistantThread } from '../../lib/workspace/assistantThread';

interface AssistantHistoryDrawerProps {
  open: boolean;
  threads: AssistantThread[];
  activeThreadId: string;
  reducedMotion?: boolean;
  onSelectThread: (thread: AssistantThread) => void;
  onNewThread: () => void;
  onDeleteThread: (threadId: string) => void;
  onClose: () => void;
}

function formatRelativeTime(ts: number): string {
  if (!ts) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const AssistantHistoryDrawer: React.FC<AssistantHistoryDrawerProps> = ({
  open,
  threads,
  activeThreadId,
  reducedMotion = false,
  onSelectThread,
  onNewThread,
  onDeleteThread,
  onClose,
}) => {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="assistant-history-overlay"
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: reducedMotion ? 0.01 : 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="absolute inset-x-0 top-[52px] bottom-0 z-30 flex flex-col bg-[var(--bg-surface)] border-t border-[var(--border-subtle)]"
          role="region"
          aria-label="Assistant thread history"
        >
          <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 bg-[var(--bg-canvas)]/60">
            <div className="flex items-center gap-2 min-w-0">
              <Clock className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                Recent Conversations
              </span>
              <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                ({threads.length})
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onNewThread();
                  onClose();
                }}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3 h-3 text-[var(--accent)]" />
                <span>New</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close history"
                className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {threads.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-1.5">
                <p className="text-xs font-medium text-[var(--text-secondary)] m-0">
                  No saved conversations yet
                </p>
                <p className="text-[11px] text-[var(--text-muted)] m-0">
                  Your assistant threads are saved automatically in the local gateway.
                </p>
              </div>
            ) : (
              threads.map((item) => {
                const isActive = item.id === activeThreadId;
                const firstUserMsg = item.messages.find((m) => m.role === 'user')?.content;
                const displayTitle =
                  item.title && item.title !== 'Workspace Assistant'
                    ? item.title
                    : firstUserMsg
                    ? firstUserMsg.slice(0, 52)
                    : 'Untitled conversation';
                return (
                  <div
                    key={item.id}
                    className={`group relative flex items-center gap-2 px-2.5 py-2 rounded-[var(--radius-sm)] border transition-colors ${
                      isActive
                        ? 'bg-[var(--bg-elevated)] border-[var(--border-strong)] text-[var(--text-primary)]'
                        : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectThread(item);
                        onClose();
                      }}
                      className="flex-1 min-w-0 text-left flex items-start gap-2.5 cursor-pointer"
                    >
                      <MessageSquare
                        className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                          isActive ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium truncate leading-snug">
                          {displayTitle}
                        </div>
                        <div className="text-[10.5px] font-mono tabular-nums text-[var(--text-muted)] mt-0.5 flex items-center gap-1.5">
                          <span>
                            {item.messages.length} msg{item.messages.length === 1 ? '' : 's'}
                          </span>
                          {item.updatedAt > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{formatRelativeTime(item.updatedAt)}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteThread(item.id)}
                      aria-label={`Delete conversation ${displayTitle}`}
                      title="Delete conversation"
                      className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-[var(--status-err)] hover:bg-[var(--bg-canvas)] transition-all shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
