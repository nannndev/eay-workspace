import React from 'react';
import { motion } from 'motion/react';
import { Check, Copy, FileCode2, GitBranch, GitCompare, Pencil } from 'lucide-react';
import { buildBattlePromptUrl } from '../../../lib/workspace/battleLink';
import { WorkspaceMessage, WorkspaceSession } from '../../../types/gateway';
import type { MessageRowActions } from './MessageRow';

export interface MessageRowUserTurnProps {
  msg: WorkspaceMessage;
  index: number;
  isLast: boolean;
  isStreaming: boolean;
  isTerminal: boolean;
  reducedMotion: boolean;
  animateEntry: boolean;
  sessionModel: string;
  sessionSkills: string[];
  sessionTemperature: number;
  battleUrl?: string;
  gatewayUrl?: string;
  isCopied: boolean;
  isEditing: boolean;
  editingDraft: string;
  msgBranches: WorkspaceSession[];
  hasEditUserMessage: boolean;
  hasBranchFromMessage: boolean;
  hasSelectBranch: boolean;
  actionsRef: React.RefObject<MessageRowActions>;
  rowRefCallback: (el: HTMLDivElement | null) => void;
}

export function MessageRowUserTurn({
  msg,
  index,
  isLast,
  isStreaming,
  isTerminal,
  reducedMotion,
  animateEntry,
  sessionModel,
  sessionSkills,
  sessionTemperature,
  battleUrl,
  gatewayUrl,
  isCopied,
  isEditing,
  editingDraft,
  msgBranches,
  hasEditUserMessage,
  hasBranchFromMessage,
  hasSelectBranch,
  actionsRef,
  rowRefCallback,
}: MessageRowUserTurnProps) {
  const Wrapper: React.ElementType = animateEntry && !reducedMotion ? motion.div : 'div';
  const wrapperMotionProps =
    animateEntry && !reducedMotion
      ? {
          initial: { opacity: 0, y: 8 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.18, ease: [0.16, 1, 0.3, 1] },
        }
      : {};

  return (
    <div
      ref={rowRefCallback}
      data-message-index={index}
      data-message-id={msg.id}
      className={isLast ? '' : 'pb-6'}
    >
      <Wrapper
        data-user-turn="true"
        {...wrapperMotionProps}
        onContextMenu={(ev: React.MouseEvent) => actionsRef.current?.onContextMenu(ev, msg, false)}
        className={
          isTerminal
            ? 'group w-full space-y-1'
            : 'group flex flex-col items-end space-y-1'
        }
      >
        <div
          className={
            isTerminal
              ? 'w-full rounded-[var(--radius-base)] bg-[var(--bg-surface)] border border-[var(--border-strong)] px-4 py-2.5 space-y-2'
              : 'max-w-[82%] rounded-[var(--radius-base)] bg-[var(--bg-elevated)]/90 border border-[var(--border-subtle)] px-3.5 py-2.5 space-y-2'
          }
        >
          {msg.attachments && msg.attachments.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {msg.attachments.map((att) =>
                att.kind === 'image' && att.dataUrl ? (
                  <img
                    key={att.id}
                    src={att.dataUrl}
                    alt={att.name}
                    referrerPolicy="no-referrer"
                    className="h-20 w-auto rounded-[var(--radius-sm)] border border-[var(--border-subtle)] object-cover"
                  />
                ) : (
                  <div
                    key={att.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-secondary)]"
                  >
                    <FileCode2 className="w-3.5 h-3.5" />
                    <span className="truncate max-w-[160px]">{att.name}</span>
                  </div>
                )
              )}
            </div>
          )}
          {isEditing ? (
            <div className="space-y-2 min-w-[260px]">
              <textarea
                value={editingDraft}
                onChange={(e) => actionsRef.current?.onChangeEditDraft(e.target.value)}
                rows={3}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    actionsRef.current?.onCancelEdit();
                  } else if (
                    (e.metaKey || e.ctrlKey) &&
                    e.key === 'Enter' &&
                    editingDraft.trim()
                  ) {
                    e.preventDefault();
                    actionsRef.current?.onSaveEdit(msg.id, editingDraft.trim());
                  }
                }}
                className="w-full px-2.5 py-2 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--accent)]/60 text-[var(--text-primary)] outline-none resize-y"
              />
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => actionsRef.current?.onCancelEdit()}
                  className="px-2 py-1 text-[11px] rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!editingDraft.trim()}
                  onClick={() => {
                    if (!editingDraft.trim()) return;
                    actionsRef.current?.onSaveEdit(msg.id, editingDraft.trim());
                  }}
                  className="px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 cursor-pointer"
                >
                  Save &amp; Resend
                </button>
              </div>
            </div>
          ) : (
            msg.content && (
              <div
                className={
                  isTerminal
                    ? 'text-sm leading-relaxed font-mono text-[var(--text-primary)] whitespace-pre-wrap flex items-start gap-2'
                    : 'text-[14.5px] leading-relaxed text-[var(--text-primary)] whitespace-pre-wrap'
                }
              >
                {isTerminal && (
                  <span className="text-[var(--accent)] select-none shrink-0">$</span>
                )}
                <span>{msg.content}</span>
              </div>
            )
          )}
        </div>

        {/* Quiet hover-revealed action bar outside the user bubble */}
        {msg.content && !isEditing && (
          <div
            className={`flex flex-wrap items-center justify-end gap-1 px-0.5 transition-opacity duration-150 ${
              msgBranches.length > 0
                ? 'opacity-100'
                : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
            }`}
          >
            {msgBranches.length > 0 && hasSelectBranch && (
              <button
                type="button"
                onClick={() => actionsRef.current?.onSelectBranch?.(msgBranches[0].id)}
                title={`Switch to ${msgBranches[0].title}`}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] text-[10.5px] font-mono border border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors cursor-pointer"
              >
                <GitBranch className="w-3 h-3 text-[var(--accent)]" />
                <span>
                  {msgBranches.length} branch{msgBranches.length === 1 ? '' : 'es'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => actionsRef.current?.onCopyMessage(msg.id, msg.content)}
              title="Copy prompt"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] text-[10.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
            >
              {isCopied ? (
                <Check className="w-3 h-3 text-emerald-400" />
              ) : (
                <Copy className="w-3 h-3" />
              )}
              <span>{isCopied ? 'Copied' : 'Copy'}</span>
            </button>
            {battleUrl && msg.content.trim() && (
              <a
                href={buildBattlePromptUrl({
                  battleUrl,
                  gatewayUrl,
                  prompt: msg.content,
                  model: sessionModel,
                  skills: sessionSkills,
                  temperature: sessionTemperature,
                })}
                target="_blank"
                rel="noreferrer"
                title="Compare this prompt in eay battle"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] text-[10.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <GitCompare className="w-3 h-3" />
                <span>Compare</span>
              </a>
            )}
            {!isStreaming && hasEditUserMessage && (
              <button
                type="button"
                onClick={() => actionsRef.current?.onStartEdit(msg.id, msg.content)}
                title="Edit prompt and resend from here"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] text-[10.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
                <span>Edit</span>
              </button>
            )}
            {!isStreaming && hasBranchFromMessage && (
              <button
                type="button"
                onClick={() => actionsRef.current?.onBranchFromMessage?.(msg.id)}
                title="Fork a new conversation branch from this message"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] text-[10.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <GitBranch className="w-3 h-3" />
                <span>Branch</span>
              </button>
            )}
          </div>
        )}
      </Wrapper>
    </div>
  );
}
