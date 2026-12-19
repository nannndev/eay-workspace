import React from 'react';
import { WorkspaceSession } from '../../../types/gateway';
import { PromptTemplate } from '../../../lib/workspace/promptLibrary';
import { getNextExecutionMode } from '../../../lib/workspace/executionModes';
import { MentionItem } from './ComposerPowerupsPopover';

interface ComposerPromptTextareaProps {
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  input: string;
  setInput: React.Dispatch<React.SetStateAction<string>>;
  setPopoverIndex: React.Dispatch<React.SetStateAction<number>>;
  popoverIndex: number;
  dismissedTrigger: string | null;
  setDismissedTrigger: React.Dispatch<React.SetStateAction<string | null>>;
  showMentionPopover: boolean;
  mentionItems: MentionItem[];
  handleSelectMention: (item: MentionItem) => Promise<void>;
  showPromptPopover: boolean;
  filteredPrompts: PromptTemplate[];
  promptLibraryOpen: boolean;
  handleSelectPromptTemplate: (tpl: PromptTemplate) => void;
  onUpdateSession: (updater: (prev: WorkspaceSession) => WorkspaceSession) => void;
  onSend: () => void;
  isCompactPane: boolean;
  isTerminal: boolean;
  session: WorkspaceSession;
}

/** Composer prompt textarea with mention / slash-prompt keyboard navigation. */
export const ComposerPromptTextarea: React.FC<ComposerPromptTextareaProps> = ({
  textareaRef,
  input,
  setInput,
  setPopoverIndex,
  popoverIndex,
  dismissedTrigger,
  setDismissedTrigger,
  showMentionPopover,
  mentionItems,
  handleSelectMention,
  showPromptPopover,
  filteredPrompts,
  promptLibraryOpen,
  handleSelectPromptTemplate,
  onUpdateSession,
  onSend,
  isCompactPane,
  isTerminal,
  session,
}) => (
  <textarea
    ref={textareaRef}
    value={input}
    onChange={(e) => {
      setInput(e.target.value);
      setPopoverIndex(0);
      if (dismissedTrigger) setDismissedTrigger(null);
    }}
    onKeyDown={(e) => {
      if (showMentionPopover) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setPopoverIndex((i) => (i + 1) % mentionItems.length);
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setPopoverIndex((i) => (i - 1 + mentionItems.length) % mentionItems.length);
          return;
        }
        if (e.key === 'Enter' || e.key === 'Tab') {
          e.preventDefault();
          void handleSelectMention(mentionItems[popoverIndex % mentionItems.length]);
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          setDismissedTrigger(input);
          return;
        }
      }
      if (showPromptPopover && filteredPrompts.length > 0 && !promptLibraryOpen) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setPopoverIndex((i) => (i + 1) % filteredPrompts.length);
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setPopoverIndex((i) => (i - 1 + filteredPrompts.length) % filteredPrompts.length);
          return;
        }
        if (e.key === 'Enter' || e.key === 'Tab') {
          e.preventDefault();
          handleSelectPromptTemplate(filteredPrompts[popoverIndex % filteredPrompts.length]);
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          setDismissedTrigger(input);
          return;
        }
      }
      if (e.key === 'Tab' && e.shiftKey) {
        e.preventDefault();
        onUpdateSession((prev) => ({
          ...prev,
          executionMode: getNextExecutionMode(prev.executionMode),
        }));
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        onSend();
      }
    }}
    rows={1}
    aria-label="Prompt"
    placeholder={
      isCompactPane
        ? isTerminal
          ? 'Prompt or command...'
          : 'Message or describe task...'
        : isTerminal
        ? 'Enter prompt or command... (Enter to execute)'
        : session.mode === 'vibe'
        ? 'Describe what to build, refactor, or prototype... (Enter to send)'
        : session.mode === 'research'
        ? 'Ask a research question, paste notes, or attach a PDF...'
        : session.mode === 'writing'
        ? 'Draft, outline, or refine a document...'
        : 'Message eay-gateway...'
    }
    className={`w-full resize-none bg-transparent ${
      isCompactPane ? 'px-3 pt-2.5 pb-1.5 text-[13px]' : 'px-4 pt-3 pb-2 text-sm'
    } text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none leading-relaxed max-h-[180px]`}
  />
);
