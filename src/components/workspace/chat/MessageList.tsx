import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ArrowDown, ChevronDown, ChevronUp } from 'lucide-react';
import {
  CanvasArtifact,
  GatewayApproval,
  GatewayEvent,
  GatewaySubagentRun,
  GatewayTeam,
  WorkspaceMessage,
  WorkspaceSession,
} from '../../../types/gateway';
import { useContextMenu } from '../../ui/ContextMenuProvider';
import { PaneWidthTier } from '../../../hooks/ui/useContainerWidth';
import { DEFAULT_WHIP_SETTINGS, StickmanWhipSettings, WhipContextMode } from '../../../types/theme';
import { useMessageVirtualizer } from '../../../hooks/workspace/useMessageVirtualizer';
import {
  EMPTY_APPROVALS,
  EMPTY_BRANCHES,
  EMPTY_EVENTS,
  EMPTY_SUBAGENTS,
  MessageRow,
  MessageRowActions,
} from './MessageRow';
import { MessageListEmptyState } from './MessageListEmptyState';
import { useMessageListContextMenu } from './useMessageListContextMenu';

interface MessageListProps {
  session: WorkspaceSession;
  visibleMessages: WorkspaceMessage[];
  isStreaming: boolean;
  isScrubbing: boolean;
  isTerminal: boolean;
  containerWidthClass: string;
  paneTier?: PaneWidthTier;
  activeRunEvents: GatewayEvent[];
  eventsByRunId?: Map<string, GatewayEvent[]>;
  subagentsByRunId?: Map<string, GatewaySubagentRun[]>;
  activeRunApprovals?: GatewayApproval[];
  activeTeam?: GatewayTeam | null;
  onAnswerApproval?: (approvalId: string, approve: boolean) => Promise<void> | void;
  onRetryTurn?: (assistantMsgId: string, overrideModel?: string) => void;
  onEditUserMessage?: (userMsgId: string, nextContent: string) => void;
  onBranchFromMessage?: (messageId: string) => void;
  branchesByMessageId?: Map<string, WorkspaceSession[]>;
  onSelectBranch?: (sessionId: string) => void;
  onOpenGatewaySettings?: () => void;
  onOpenFile?: (path: string, preferDiff?: boolean) => void;
  onPreviewUrl?: (url: string) => void;
  onApplyToFile?: (payload: { pathHint: string; code: string; lang: string }) => void;
  messagesEndRef: React.RefObject<HTMLDivElement | null>;
  /** Put a starter prompt in the composer. */
  onPickStarter: (prompt: string) => void;
  onAskFinalSummary?: (msg: WorkspaceMessage) => void;
  onOpenArtifact: (art: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
  onPinMessage: (msg: WorkspaceMessage) => void;
  onSaveToMemory?: (msg: WorkspaceMessage) => void;
  onReadAloud: (text: string) => void;
  onRunLocalDemo: () => void;
  battleUrl?: string;
  gatewayUrl?: string;
  stickmanWhipOn?: boolean;
  stickmanWhipSettings?: StickmanWhipSettings;
  stickmanContextMode?: WhipContextMode;
  stickmanPhaseLabel?: string;
  queuedCount?: number;
  reducedMotion?: boolean;
  onDisableStickmanWhip?: () => void;
  /** Optional virtualization tuning overrides (primarily for testing). */
  virtualizeThreshold?: number;
  virtualizeOverscan?: number;
}

/** The conversation: empty-state starters, scrubbed-to-zero notice, or virtualized message rows. */
export const MessageList: React.FC<MessageListProps> = ({
  session,
  visibleMessages,
  isStreaming,
  isScrubbing,
  isTerminal,
  containerWidthClass,
  paneTier = 'wide',
  activeRunEvents,
  eventsByRunId,
  subagentsByRunId,
  activeRunApprovals = EMPTY_APPROVALS,
  activeTeam = null,
  onAnswerApproval,
  onRetryTurn,
  onEditUserMessage,
  onBranchFromMessage,
  branchesByMessageId,
  onSelectBranch,
  onOpenGatewaySettings,
  onOpenFile,
  onPreviewUrl,
  onApplyToFile,
  messagesEndRef,
  onPickStarter,
  onAskFinalSummary,
  onOpenArtifact: handleOpenArtifact,
  onPinMessage: handlePinMessageToCanvas,
  onSaveToMemory,
  onReadAloud,
  onRunLocalDemo: handleRunLocalCanvasDemo,
  battleUrl,
  gatewayUrl,
  stickmanWhipOn = false,
  stickmanWhipSettings = DEFAULT_WHIP_SETTINGS,
  stickmanContextMode,
  stickmanPhaseLabel,
  queuedCount = 0,
  reducedMotion = false,
  onDisableStickmanWhip,
  virtualizeThreshold,
  virtualizeOverscan,
}) => {
  const { openContextMenu } = useContextMenu();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState('');
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const {
    virtualWindow,
    showScrollBottom,
    handleScroll,
    registerRowRef,
    scrollToBottom,
    scrollToIndex,
    getItemOffset,
  } = useMessageVirtualizer(visibleMessages, session.id, isStreaming, scrollContainerRef, {
    threshold: virtualizeThreshold,
    overscan: virtualizeOverscan,
    pinLastItem: true,
  });

  const handleCopyMessage = useCallback((msgId: string, content: string) => {
    void Promise.resolve(navigator.clipboard?.writeText(content)).catch(() => {});
    setCopiedId(msgId);
    window.setTimeout(() => setCopiedId((prev) => (prev === msgId ? null : prev)), 1500);
  }, []);

  const handleMessageContextMenu = useMessageListContextMenu({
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
  });

  // Keep a single stable actionsRef so historical memoized MessageRows never re-render on handler identity changes
  const actionsRef = useRef<MessageRowActions>({
    onContextMenu: handleMessageContextMenu,
    onCopyMessage: handleCopyMessage,
    onStartEdit: (msgId, content) => {
      setEditingMsgId(msgId);
      setEditingDraft(content);
    },
    onChangeEditDraft: setEditingDraft,
    onCancelEdit: () => setEditingMsgId(null),
    onSaveEdit: (msgId, nextContent) => {
      onEditUserMessage?.(msgId, nextContent);
      setEditingMsgId(null);
    },
    onBranchFromMessage,
    onSelectBranch,
    onRetryTurn,
    onOpenGatewaySettings,
    onOpenFile,
    onPreviewUrl,
    onApplyToFile,
    onPickStarter,
    onAskFinalSummary,
    onOpenArtifact: handleOpenArtifact,
    onPinMessage: handlePinMessageToCanvas,
    onSaveToMemory,
    onReadAloud,
    onAnswerApproval,
    onDisableStickmanWhip,
  });

  actionsRef.current = {
    onContextMenu: handleMessageContextMenu,
    onCopyMessage: handleCopyMessage,
    onStartEdit: (msgId, content) => {
      setEditingMsgId(msgId);
      setEditingDraft(content);
    },
    onChangeEditDraft: setEditingDraft,
    onCancelEdit: () => setEditingMsgId(null),
    onSaveEdit: (msgId, nextContent) => {
      onEditUserMessage?.(msgId, nextContent);
      setEditingMsgId(null);
    },
    onBranchFromMessage,
    onSelectBranch,
    onRetryTurn,
    onOpenGatewaySettings,
    onOpenFile,
    onPreviewUrl,
    onApplyToFile,
    onPickStarter,
    onAskFinalSummary,
    onOpenArtifact: handleOpenArtifact,
    onPinMessage: handlePinMessageToCanvas,
    onSaveToMemory,
    onReadAloud,
    onAnswerApproval,
    onDisableStickmanWhip,
  };

  const isCompactPane = paneTier === 'compact';
  const isMediumPane = paneTier === 'medium';

  const userTurnIndices = useMemo(() => {
    const indices: number[] = [];
    for (let i = 0; i < visibleMessages.length; i++) {
      if (visibleMessages[i].role === 'user') indices.push(i);
    }
    return indices;
  }, [visibleMessages]);

  // Scroll to the previous/next user prompt relative to the current scroll position (virtualizer-aware).
  const jumpToTurn = useCallback(
    (dir: -1 | 1) => {
      const box = scrollContainerRef.current;
      if (!box) return;

      if (virtualWindow.isVirtualized) {
        const currentTop = box.scrollTop;
        const targetIndex =
          dir < 0
            ? [...userTurnIndices].reverse().find((i) => getItemOffset(i) < currentTop - 8)
            : userTurnIndices.find((i) => getItemOffset(i) > currentTop + 8);
        if (targetIndex !== undefined) {
          scrollToIndex(targetIndex, 'smooth');
        } else if (dir > 0) {
          scrollToBottom('smooth');
        }
        return;
      }

      const top = box.getBoundingClientRect().top;
      const turns = Array.from(box.querySelectorAll<HTMLElement>('[data-user-turn]'));
      const offsets = turns.map((el) => el.getBoundingClientRect().top - top);
      const target =
        dir < 0
          ? [...turns].reverse().find((_, i) => offsets[turns.length - 1 - i] < -8)
          : turns.find((_, i) => offsets[i] > 8);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      else if (dir > 0) messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    },
    [virtualWindow.isVirtualized, userTurnIndices, getItemOffset, scrollToIndex, scrollToBottom, messagesEndRef]
  );

  const renderMessageRow = (msg: WorkspaceMessage, idx: number) => {
    const isLast = idx === visibleMessages.length - 1;
    const isLastAssistant = !isScrubbing && msg.role === 'assistant' && isLast;
    const streamingThis = isLastAssistant && isStreaming;

    const msgBranches = branchesByMessageId?.get(msg.id) || EMPTY_BRANCHES;
    const runEvents =
      (msg.runId && eventsByRunId?.get(msg.runId)) ||
      (streamingThis ? activeRunEvents : msg.toolEvents || EMPTY_EVENTS);
    const runSubagents = (msg.runId && subagentsByRunId?.get(msg.runId)) || EMPTY_SUBAGENTS;
    const runApprovals = streamingThis ? activeRunApprovals : EMPTY_APPROVALS;

    return (
      <MessageRow
        key={msg.id}
        msg={msg}
        index={idx}
        isLast={isLast}
        streamingThis={streamingThis}
        isStreaming={isStreaming}
        isTerminal={isTerminal}
        isCompactPane={isCompactPane}
        reducedMotion={reducedMotion}
        animateEntry={!virtualWindow.isVirtualized}
        sessionModel={session.model}
        sessionMode={session.mode}
        sessionSkills={session.skills}
        sessionTemperature={session.temperature}
        battleUrl={battleUrl}
        gatewayUrl={gatewayUrl}
        isCopied={copiedId === msg.id}
        isEditing={editingMsgId === msg.id}
        editingDraft={editingMsgId === msg.id ? editingDraft : ''}
        msgBranches={msgBranches}
        runEvents={runEvents}
        runSubagents={runSubagents}
        runApprovals={runApprovals}
        activeTeam={activeTeam}
        hasEditUserMessage={Boolean(onEditUserMessage)}
        hasBranchFromMessage={Boolean(onBranchFromMessage)}
        hasRetryTurn={Boolean(onRetryTurn)}
        hasSaveToMemory={Boolean(onSaveToMemory)}
        hasOpenGatewaySettings={Boolean(onOpenGatewaySettings)}
        hasSelectBranch={Boolean(onSelectBranch)}
        hasOpenFile={Boolean(onOpenFile)}
        hasPreviewUrl={Boolean(onPreviewUrl)}
        hasApplyToFile={Boolean(onApplyToFile)}
        stickmanWhipOn={streamingThis ? stickmanWhipOn : false}
        stickmanWhipSettings={streamingThis ? stickmanWhipSettings : DEFAULT_WHIP_SETTINGS}
        stickmanContextMode={streamingThis ? stickmanContextMode : undefined}
        stickmanPhaseLabel={streamingThis ? stickmanPhaseLabel : undefined}
        queuedCount={streamingThis ? queuedCount : 0}
        actionsRef={actionsRef}
        registerRowRef={registerRowRef}
      />
    );
  };

  const renderedWindow =
    virtualWindow.endIndex >= virtualWindow.startIndex
      ? visibleMessages.slice(virtualWindow.startIndex, virtualWindow.endIndex + 1)
      : [];

  return (
    <div className="relative flex-1 min-w-0 min-h-0 flex flex-col">
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        tabIndex={-1}
        onKeyDown={(e) => {
          if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
            e.preventDefault();
            jumpToTurn(e.key === 'ArrowUp' ? -1 : 1);
          }
        }}
        className={`flex-1 overflow-y-auto overflow-x-hidden outline-none ${
          isCompactPane ? 'px-4 py-3.5' : isMediumPane ? 'px-5 py-4' : 'px-6 py-6'
        }`}
      >
        <div className={containerWidthClass}>
          {session.messages.length === 0 ? (
            <MessageListEmptyState
              session={session}
              isTerminal={isTerminal}
              isCompactPane={isCompactPane}
              isMediumPane={isMediumPane}
              onPickStarter={onPickStarter}
              onOpenArtifact={handleOpenArtifact}
              onRunLocalDemo={handleRunLocalCanvasDemo}
            />
          ) : visibleMessages.length === 0 && isScrubbing ? (
            <div className="py-16 text-center space-y-2.5">
              <div className="text-xs font-mono uppercase tracking-wider text-[var(--accent)]">
                Snapshot 0 / {session.messages.length}
              </div>
              <div className="text-sm font-medium text-[var(--text-primary)]">
                Previewing initial empty state of this session
              </div>
              <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto m-0">
                Drag the snapshot slider forward to inspect later turns, or click{' '}
                <span className="text-[var(--text-primary)] font-medium">Revert Here</span>{' '}
                to reset this thread back to the start.
              </p>
            </div>
          ) : (
            <div
              className="pb-4"
              data-virtualized={virtualWindow.isVirtualized ? 'true' : 'false'}
              data-virtual-range={
                virtualWindow.endIndex >= virtualWindow.startIndex
                  ? `${virtualWindow.startIndex}-${virtualWindow.endIndex}`
                  : 'empty'
              }
            >
              {virtualWindow.topSpacerHeight > 0 && (
                <div
                  aria-hidden="true"
                  data-virtual-spacer="top"
                  style={{ height: virtualWindow.topSpacerHeight }}
                />
              )}

              {renderedWindow.map((msg, offset) =>
                renderMessageRow(msg, virtualWindow.startIndex + offset)
              )}

              {virtualWindow.bottomSpacerHeight > 0 && (
                <div
                  aria-hidden="true"
                  data-virtual-spacer="bottom"
                  style={{ height: virtualWindow.bottomSpacerHeight }}
                />
              )}

              {virtualWindow.renderPinnedTail &&
                visibleMessages.length > 0 &&
                renderMessageRow(
                  visibleMessages[visibleMessages.length - 1],
                  visibleMessages.length - 1
                )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>
      </div>

      {userTurnIndices.length > 1 && (
        <div
          className={`absolute ${showScrollBottom ? 'bottom-12' : 'bottom-3'} right-6 z-20 flex flex-col rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 backdrop-blur-sm shadow-lg overflow-hidden`}
        >
          <button
            type="button"
            onClick={() => jumpToTurn(-1)}
            title="Previous prompt (Alt+↑)"
            aria-label="Jump to previous prompt"
            className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => jumpToTurn(1)}
            title="Next prompt (Alt+↓)"
            aria-label="Jump to next prompt"
            className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {showScrollBottom && (
        <button
          type="button"
          onClick={() => {
            scrollToBottom('smooth');
            if (!virtualWindow.isVirtualized) {
              messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
            }
          }}
          className="absolute bottom-3 right-6 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 backdrop-blur-sm shadow-lg text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors cursor-pointer"
          title="Scroll to latest message"
        >
          <ArrowDown className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span>Latest</span>
        </button>
      )}
    </div>
  );
};
