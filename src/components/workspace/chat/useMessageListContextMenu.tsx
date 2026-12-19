import React, { useCallback } from 'react';
import { BookmarkPlus, Copy, GitBranch, MessageSquare, Pencil, Pin, RotateCcw, Volume2 } from 'lucide-react';
import { WorkspaceMessage, WorkspaceSession } from '../../../types/gateway';
import { ContextMenuEntry, useContextMenu } from '../../ui/ContextMenuProvider';
import { EMPTY_BRANCHES } from './MessageRow';

export interface UseMessageListContextMenuArgs {
  session: WorkspaceSession;
  isStreaming: boolean;
  branchesByMessageId?: Map<string, WorkspaceSession[]>;
  openContextMenu: ReturnType<typeof useContextMenu>['openContextMenu'];
  handleCopyMessage: (msgId: string, content: string) => void;
  handlePinMessageToCanvas: (msg: WorkspaceMessage) => void;
  setEditingMsgId: (id: string | null) => void;
  setEditingDraft: (draft: string) => void;
  onBranchFromMessage?: (messageId: string) => void;
  onEditUserMessage?: (userMsgId: string, nextContent: string) => void;
  onReadAloud: (text: string) => void;
  onRetryTurn?: (assistantMsgId: string, overrideModel?: string) => void;
  onSaveToMemory?: (msg: WorkspaceMessage) => void;
  onSelectBranch?: (sessionId: string) => void;
}

/** Right-click menu for a message row. Builds JSX icons, so it lives next to MessageList. */
export function useMessageListContextMenu({
  session,
  isStreaming,
  branchesByMessageId,
  openContextMenu,
  handleCopyMessage,
  handlePinMessageToCanvas,
  setEditingMsgId,
  setEditingDraft,
  onBranchFromMessage,
  onEditUserMessage,
  onReadAloud,
  onRetryTurn,
  onSaveToMemory,
  onSelectBranch,
}: UseMessageListContextMenuArgs) {
  return useCallback(
    (e: React.MouseEvent, msg: WorkspaceMessage, streamingThis: boolean) => {
      const selectedText = window.getSelection()?.toString() || '';
      const items: ContextMenuEntry[] = [];

      if (selectedText.trim()) {
        items.push({
          id: 'msg-copy-selection',
          label: 'Copy Selected Text',
          shortcut: 'Ctrl+C',
          icon: <Copy className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
          onSelect: () => {
            void navigator.clipboard?.writeText(selectedText).catch(() => {});
          },
        });
      }

      if (msg.content) {
        items.push({
          id: 'msg-copy-full',
          label: msg.role === 'user' ? 'Copy Prompt' : 'Copy Response',
          icon: <Copy className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
          onSelect: () => handleCopyMessage(msg.id, msg.content),
        });
      }

      if (onBranchFromMessage && !streamingThis) {
        items.push(
          { type: 'separator', id: 'sep-msg-branch' },
          {
            id: 'msg-branch-here',
            label: 'Branch Conversation from Here',
            disabled: isStreaming,
            icon: <GitBranch className="w-3.5 h-3.5 text-[var(--accent)]" />,
            onSelect: () => onBranchFromMessage(msg.id),
          }
        );
      }

      if (msg.role === 'user') {
        if (onEditUserMessage && msg.content) {
          items.push({
            id: 'msg-edit-resend',
            label: 'Edit & Resend',
            disabled: isStreaming,
            icon: <Pencil className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
            onSelect: () => {
              setEditingMsgId(msg.id);
              setEditingDraft(msg.content);
            },
          });
        }
      } else if (!streamingThis) {
        items.push({ type: 'separator', id: 'sep-msg-assistant' });
        if (onRetryTurn) {
          items.push({
            id: 'msg-regenerate',
            label: 'Regenerate Response',
            disabled: isStreaming,
            icon: <RotateCcw className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
            onSelect: () => onRetryTurn(msg.id),
          });
        }
        if (msg.content) {
          items.push(
            {
              id: 'msg-pin-canvas',
              label: 'Pin Response to Canvas',
              icon: <Pin className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
              onSelect: () => handlePinMessageToCanvas(msg),
            },
            ...(onSaveToMemory
              ? [
                  {
                    id: 'msg-save-memory',
                    label: 'Pin to Project Memory (.eay/memory.md)',
                    icon: <BookmarkPlus className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />,
                    onSelect: () => onSaveToMemory(msg),
                  },
                ]
              : []),
            {
              id: 'msg-speak',
              label: 'Read Aloud (TTS)',
              icon: <Volume2 className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
              onSelect: () => onReadAloud(msg.content.slice(0, 4000)),
            }
          );
        }
      }

      const forkedChildren = branchesByMessageId?.get(msg.id) || EMPTY_BRANCHES;
      if (forkedChildren.length > 0 && onSelectBranch) {
        items.push({ type: 'separator', id: 'sep-msg-children' });
        forkedChildren.forEach((child) => {
          items.push({
            id: `msg-open-branch-${child.id}`,
            label: `Switch to ${child.branchLabel || child.title}`,
            icon: <GitBranch className="w-3.5 h-3.5 text-[var(--accent)]" />,
            onSelect: () => onSelectBranch(child.id),
          });
        });
      }

      openContextMenu(e, {
        title: msg.role === 'user' ? 'User Message' : msg.model || session.model,
        subtitle: msg.content
          ? `${msg.content.replace(/\s+/g, ' ').trim().slice(0, 44)}${msg.content.length > 44 ? '…' : ''}`
          : undefined,
        headerIcon: <MessageSquare className="w-3.5 h-3.5 text-[var(--accent)]" />,
        items,
      });
    },
    [
      branchesByMessageId,
      handleCopyMessage,
      handlePinMessageToCanvas,
      isStreaming,
      onBranchFromMessage,
      onEditUserMessage,
      onReadAloud,
      onRetryTurn,
      onSaveToMemory,
      onSelectBranch,
      openContextMenu,
      session.model,
    ]
  );
}
