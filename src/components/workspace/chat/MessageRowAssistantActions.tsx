import React from 'react';
import { BookmarkPlus, Check, Copy, GitBranch, Pin, RotateCcw, Volume2 } from 'lucide-react';
import { WorkspaceMessage } from '../../../types/gateway';
import type { MessageRowActions } from './MessageRow';

export interface MessageRowAssistantActionsProps {
  msg: WorkspaceMessage;
  isStreaming: boolean;
  isCopied: boolean;
  hasBranchFromMessage: boolean;
  hasRetryTurn: boolean;
  hasSaveToMemory: boolean;
  actionsRef: React.RefObject<MessageRowActions>;
}

export function MessageRowAssistantActions({
  msg,
  isStreaming,
  isCopied,
  hasBranchFromMessage,
  hasRetryTurn,
  hasSaveToMemory,
  actionsRef,
}: MessageRowAssistantActionsProps) {
  return (
    <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150">
      {!isStreaming && hasBranchFromMessage && (
        <button
          type="button"
          onClick={() => actionsRef.current?.onBranchFromMessage?.(msg.id)}
          title="Fork a new conversation branch from this response"
          className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] text-[11px] font-sans text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
        >
          <GitBranch className="w-3 h-3" />
          <span>Branch</span>
        </button>
      )}
      {!isStreaming && hasRetryTurn && (
        <button
          type="button"
          onClick={() => actionsRef.current?.onRetryTurn?.(msg.id)}
          title="Regenerate this response"
          className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] text-[11px] font-sans text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Regenerate</span>
        </button>
      )}
      <button
        type="button"
        onClick={() => actionsRef.current?.onReadAloud(msg.content.slice(0, 4000))}
        title="Read aloud via /v1/audio/speech"
        className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] text-[11px] font-sans text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
      >
        <Volume2 className="w-3 h-3" />
        <span>Speak</span>
      </button>
      <button
        type="button"
        onClick={() => actionsRef.current?.onPinMessage(msg)}
        title="Pin response to Canvas"
        className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] text-[11px] font-sans text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
      >
        <Pin className="w-3 h-3" />
        <span>Pin</span>
      </button>
      {hasSaveToMemory && (
        <button
          type="button"
          onClick={() => actionsRef.current?.onSaveToMemory?.(msg)}
          title="Save excerpt to persistent Project Memory (.eay/memory.md)"
          className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] text-[11px] font-sans text-[var(--text-muted)] hover:text-[var(--accent-secondary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
        >
          <BookmarkPlus className="w-3 h-3" />
          <span>Memory</span>
        </button>
      )}
      <button
        type="button"
        onClick={() => actionsRef.current?.onCopyMessage(msg.id, msg.content)}
        title="Copy response"
        className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] text-[11px] font-sans text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
      >
        {isCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
        <span>{isCopied ? 'Copied' : 'Copy'}</span>
      </button>
    </div>
  );
}
