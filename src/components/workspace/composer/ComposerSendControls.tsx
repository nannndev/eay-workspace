import React from 'react';
import { ArrowUp, Columns2, ListOrdered, Square, Zap } from 'lucide-react';
import { MessageAttachment } from '../../../types/gateway';
import { BusySendMode } from '../../../lib/workspace/workspaceStore';
import { PaneWidthTier } from '../../../hooks/ui/useContainerWidth';

interface ComposerSendControlsProps {
  isStreaming: boolean;
  busySendMode: BusySendMode;
  onToggleBusySendMode?: () => void;
  queuedCount: number;
  input: string;
  attachments: MessageAttachment[];
  onSend: () => void;
  handleStop: () => void;
  broadcastTargetCount: number;
  broadcastOn: boolean;
  onToggleBroadcast?: () => void;
  isCompactPane: boolean;
  paneTier: PaneWidthTier;
}

/** Composer send / queue / interrupt / broadcast / stop buttons. */
export const ComposerSendControls: React.FC<ComposerSendControlsProps> = ({
  isStreaming,
  busySendMode,
  onToggleBusySendMode,
  queuedCount,
  input,
  attachments,
  onSend,
  handleStop,
  broadcastTargetCount,
  broadcastOn,
  onToggleBroadcast,
  isCompactPane,
  paneTier,
}) => (
  <div className="shrink-0 flex items-center gap-1.5">
    {isStreaming && onToggleBusySendMode && (
      <button
        type="button"
        data-whip-target="queue-btn"
        onClick={onToggleBusySendMode}
        title={
          busySendMode === 'queue'
            ? 'While running: Queue messages (click to switch to Interrupt & Override)'
            : 'While running: Interrupt & Override immediately (click to switch to Queue)'
        }
        className={`inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-mono rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
          busySendMode === 'interrupt'
            ? 'bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25'
            : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
        }`}
      >
        {busySendMode === 'interrupt' ? (
          <Zap className="w-3 h-3" />
        ) : (
          <ListOrdered className="w-3 h-3" />
        )}
        {!isCompactPane && (
          <span>
            {busySendMode === 'interrupt'
              ? 'Override'
              : queuedCount > 0
              ? `Queue (${queuedCount})`
              : 'Queue'}
          </span>
        )}
      </button>
    )}

    {isStreaming && (input.trim() || attachments.length > 0) && (
      <button
        type="button"
        onClick={onSend}
        title={
          busySendMode === 'interrupt'
            ? 'Stop current run and send immediately (Enter)'
            : 'Add message to queue (Enter)'
        }
        aria-label={
          busySendMode === 'interrupt'
            ? 'Interrupt and send message'
            : 'Queue message'
        }
        className={`inline-flex items-center justify-center ${
          isCompactPane ? 'w-7 h-7' : 'w-8 h-8'
        } rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity cursor-pointer`}
      >
        <ArrowUp className="w-4 h-4" />
      </button>
    )}

    {broadcastTargetCount > 0 && onToggleBroadcast && (
      <button
        type="button"
        onClick={onToggleBroadcast}
        aria-pressed={broadcastOn}
        title={
          broadcastOn
            ? `Sending to this chat + ${broadcastTargetCount} other pane(s) — click to send here only`
            : `Send to all ${broadcastTargetCount + 1} chat panes at once`
        }
        className={`inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-mono rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
          broadcastOn
            ? 'bg-[var(--accent-soft)] border-[var(--accent)]/60 text-[var(--text-primary)]'
            : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
        }`}
      >
        <Columns2 className="w-3 h-3" />
        {paneTier === 'wide' && <span>×{broadcastTargetCount + 1}</span>}
      </button>
    )}

    {isStreaming ? (
      <button
        type="button"
        data-whip-target="stop-btn"
        onClick={handleStop}
        className={`inline-flex items-center gap-1.5 ${
          isCompactPane ? 'px-2 py-1.5' : 'px-3 py-1.5'
        } text-xs font-medium rounded-[var(--radius-sm)] bg-red-500/20 border border-red-500/40 text-red-300 hover:bg-red-500/30 transition-colors cursor-pointer`}
      >
        <Square className="w-3 h-3 fill-current" />
        {!isCompactPane && <span>Stop</span>}
      </button>
    ) : (
      <button
        type="button"
        onClick={onSend}
        disabled={!input.trim() && attachments.length === 0}
        aria-label="Send message"
        className={`inline-flex items-center justify-center ${
          isCompactPane ? 'w-7 h-7' : 'w-8 h-8'
        } rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-35 transition-opacity cursor-pointer`}
      >
        <ArrowUp className="w-4 h-4" />
      </button>
    )}
  </div>
);
