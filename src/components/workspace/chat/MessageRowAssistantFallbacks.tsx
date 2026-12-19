import React from 'react';
import { GatewayEvent, WorkspaceMessage } from '../../../types/gateway';
import type { MessageRowActions } from './MessageRow';

export interface MessageRowErrorCardProps {
  msg: WorkspaceMessage;
  isStreaming: boolean;
  sessionModel: string;
  hasRetryTurn: boolean;
  hasOpenGatewaySettings: boolean;
  actionsRef: React.RefObject<MessageRowActions>;
}

/** Error state with 1-click recovery actions. */
export function MessageRowErrorCard({
  msg,
  isStreaming,
  sessionModel,
  hasRetryTurn,
  hasOpenGatewaySettings,
  actionsRef,
}: MessageRowErrorCardProps) {
  return (
    <div className="p-3.5 rounded-[var(--radius-sm)] border border-red-500/30 bg-red-500/10 text-xs text-red-300 space-y-2.5">
      <div className="space-y-1">
        <div className="font-medium">Gateway request error</div>
        <div className="font-mono text-[11px] break-all leading-relaxed">{msg.error}</div>
      </div>
      {!isStreaming && (hasRetryTurn || hasOpenGatewaySettings) && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {hasRetryTurn && (
            <button
              type="button"
              onClick={() => actionsRef.current?.onRetryTurn?.(msg.id)}
              className="px-2.5 py-1 rounded-[var(--radius-sm)] border border-red-400/40 bg-red-500/15 text-red-200 hover:bg-red-500/25 font-medium transition-colors cursor-pointer"
            >
              Retry
            </button>
          )}
          {hasRetryTurn && sessionModel !== 'auto' && (
            <button
              type="button"
              onClick={() => actionsRef.current?.onRetryTurn?.(msg.id, 'auto')}
              className="px-2.5 py-1 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)] font-mono text-[11px] transition-colors cursor-pointer"
            >
              Switch to auto &amp; Retry
            </button>
          )}
          {hasOpenGatewaySettings && (
            <button
              type="button"
              onClick={() => actionsRef.current?.onOpenGatewaySettings?.()}
              className="px-2.5 py-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              Configure Providers &amp; Combos
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export interface MessageRowEmptyResponseProps {
  msg: WorkspaceMessage;
  sessionModel: string;
  runEvents: GatewayEvent[];
  hasRetryTurn: boolean;
  actionsRef: React.RefObject<MessageRowActions>;
}

export function MessageRowEmptyResponse({
  msg,
  sessionModel,
  runEvents,
  hasRetryTurn,
  actionsRef,
}: MessageRowEmptyResponseProps) {
  return (
    <div className="p-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/60 flex flex-wrap items-center justify-between gap-2 text-xs">
      <span className="font-mono text-[var(--text-muted)]">
        {runEvents.some((e) => e.phase === 'failover')
          ? 'Auto tried the next model and still got no final answer.'
          : msg.reasoning
          ? 'Model spent its output budget in reasoning trace above without writing a final answer.'
          : (msg.toolEvents?.some((e) => e.phase === 'calling_tool') ?? false)
            ? 'Tool loop finished before final summary text was generated.'
            : 'Model returned an empty response.'}
      </span>
      <div className="flex items-center gap-2">
        {hasRetryTurn && (
          <button
            type="button"
            onClick={() => actionsRef.current?.onRetryTurn?.(msg.id)}
            className="px-2.5 py-1 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent)] font-medium transition-colors cursor-pointer"
          >
            Retry
          </button>
        )}
        {hasRetryTurn && sessionModel !== 'auto' && (
          <button
            type="button"
            onClick={() => actionsRef.current?.onRetryTurn?.(msg.id, 'auto')}
            className="px-2.5 py-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-mono text-[11px] transition-colors cursor-pointer"
          >
            Switch to auto
          </button>
        )}
        {actionsRef.current?.onAskFinalSummary && (
          <button
            type="button"
            onClick={() => actionsRef.current?.onAskFinalSummary?.(msg)}
            className="px-2.5 py-1 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] font-medium hover:opacity-90 transition-opacity cursor-pointer"
          >
            Ask for Final Summary
          </button>
        )}
      </div>
    </div>
  );
}
