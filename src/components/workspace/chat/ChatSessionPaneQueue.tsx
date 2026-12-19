import React from 'react';
import { CornerDownRight, ListOrdered, X, Zap } from 'lucide-react';
import { WorkspaceSession } from '../../../types/gateway';
import { useChatSessionPaneState } from '../../../hooks/workspace/useChatSessionPaneState';

type ChatSessionPaneState = ReturnType<typeof useChatSessionPaneState>;

interface ChatSessionPaneQueueProps {
  currentQueue: ChatSessionPaneState['currentQueue'];
  setQueuedBySession: ChatSessionPaneState['setQueuedBySession'];
  session: WorkspaceSession;
  effectiveContainerWidthClass: string;
  handleSendQueuedNow: (itemId: string) => void;
  handleRemoveQueued: (itemId: string) => void;
}

export const ChatSessionPaneQueue: React.FC<ChatSessionPaneQueueProps> = ({
  currentQueue,
  setQueuedBySession,
  session,
  effectiveContainerWidthClass,
  handleSendQueuedNow,
  handleRemoveQueued,
}) => (
  <>
    {/* Queued follow-up messages waiting for current run to finish */}
    {currentQueue.length > 0 && (
      <div className={`w-full px-4 pb-1.5 ${effectiveContainerWidthClass}`}>
        <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80 overflow-hidden">
          <div className="flex items-center justify-between px-3 py-1 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 text-[10.5px] font-mono text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <ListOrdered className="w-3 h-3 text-[var(--accent-secondary)]" />
              Queued ({currentQueue.length}) — sends automatically when current run finishes
            </span>
            <button
              type="button"
              onClick={() => setQueuedBySession((prev) => ({ ...prev, [session.id]: [] }))}
              className="hover:text-[var(--text-primary)] cursor-pointer"
            >
              Clear
            </button>
          </div>
          <div className="divide-y divide-[var(--border-subtle)]/60 max-h-32 overflow-y-auto">
            {currentQueue.map((item, idx) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 px-3 py-1.5 text-[12px]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <CornerDownRight className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
                  <span className="text-[10px] font-mono text-[var(--text-muted)] shrink-0">
                    #{idx + 1}
                  </span>
                  <span className="text-[var(--text-primary)] truncate">
                    {item.text || `(${item.attachments.length} attachment)`}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleSendQueuedNow(item.id)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[5px] text-[10.5px] font-medium border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    title="Stop current run and send this message now"
                  >
                    <Zap className="w-2.5 h-2.5 text-amber-400" />
                    Send now
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveQueued(item.id)}
                    className="p-0.5 text-[var(--text-muted)] hover:text-[var(--status-err)] cursor-pointer"
                    aria-label="Remove queued message"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    )}
  </>
);
