import React, { useCallback, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowDown,
  BookmarkPlus,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  GitBranch,
  MessageSquare,
  Pencil,
  Pin,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import {
  CanvasArtifact,
  GatewayApproval,
  GatewayEvent,
  GatewaySubagentRun,
  GatewayTeam,
  WorkspaceMessage,
  WorkspaceMode,
  WorkspaceSession,
} from '../../../types/gateway';
import { EayLogo } from '../../ui/EayLogo';
import { ContextMenuEntry, useContextMenu } from '../../ui/ContextMenuProvider';
import { AgentCharacterAvatar } from '../../agents/AgentCharacterAvatar';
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

const MODE_STARTERS: Record<
  WorkspaceMode,
  Array<{ title: string; prompt: string; meta: string }>
> = {
  vibe: [
    {
      title: 'Build an interactive HTML prototype',
      prompt:
        'Create a single-file HTML/CSS/JS interactive Pomodoro focus timer with a deep dark minimal aesthetic, keyboard shortcuts, and session counter.',
      meta: 'HTML · Live Preview',
    },
    {
      title: 'Design a Rust / Axum endpoint',
      prompt:
        'Write a clean Axum handler with typed error mapping, request validation, and streaming SSE output.',
      meta: 'Rust · Backend',
    },
    {
      title: 'Refactor React state & hooks',
      prompt:
        'Review this state architecture and propose a simpler, zero-waterfall React hook design with strict TypeScript types.',
      meta: 'TypeScript · Frontend',
    },
  ],
  research: [
    {
      title: 'Compare system architectures',
      prompt:
        'Compare SQLite WAL mode vs embedded DuckDB vs PostgreSQL for a local-first AI developer gateway. Include a structured decision table and trade-offs.',
      meta: 'Comparison · Table',
    },
    {
      title: 'Synthesize technical literature',
      prompt:
        'Outline the core mechanisms, failure modes, and benchmark trade-offs of speculative decoding vs KV-cache quantization in 2026 inference engines.',
      meta: 'Deep Synthesis · High Reasoning',
    },
    {
      title: 'Audit an engineering RFC',
      prompt:
        'Critically evaluate a proposed multi-agent delegation architecture for latency bottlenecks, permission escalation risks, and cancellation semantics.',
      meta: 'Risk Matrix · Review',
    },
  ],
  writing: [
    {
      title: 'Draft a crisp engineering RFC',
      prompt:
        'Draft a concise RFC for adding workspace-scoped memory and project instructions to a developer tool. Keep it direct, scannable, and concrete.',
      meta: 'RFC · Markdown',
    },
    {
      title: 'Write release notes from changes',
      prompt:
        'Turn a rough list of technical commits into clear, user-facing release notes grouped by highlights, breaking changes, and migration steps.',
      meta: 'Changelog · Editorial',
    },
    {
      title: 'Condense a long brief',
      prompt:
        'Rewrite my notes into an executive one-pager with Context, Decision, Trade-offs, and Next Steps.',
      meta: 'Executive Brief',
    },
  ],
  general: [
    {
      title: 'Break down a complex goal',
      prompt:
        'Help me break a 2-week product launch into a realistic milestone plan with clear dependencies and daily focus blocks.',
      meta: 'Planning',
    },
    {
      title: 'Think through a tough decision',
      prompt:
        'Walk me through a structured pros/cons and second-order effects analysis before committing to a major technical pivot.',
      meta: 'Strategy',
    },
    {
      title: 'Explain a concept from first principles',
      prompt:
        'Explain how AES-256-GCM authenticated encryption works from first principles, with a concise mental model and practical pitfalls.',
      meta: 'Learning',
    },
  ],
};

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

  const handleMessageContextMenu = useCallback(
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
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className={
                isCompactPane
                  ? 'pt-2 pb-3 space-y-4'
                  : isMediumPane
                    ? 'pt-5 pb-4 space-y-5'
                    : 'pt-10 pb-6 space-y-8'
              }
            >
              <div className={isCompactPane ? 'space-y-2' : 'space-y-3'}>
                <div className="flex items-center gap-2.5 min-w-0">
                  {session.model.toLowerCase().startsWith('agent/') ? (
                    <AgentCharacterAvatar
                      agentName={session.model}
                      mood="idle"
                      variant="stage"
                      size={isCompactPane ? 32 : isMediumPane ? 40 : 48}
                      isTerminal={isTerminal}
                    />
                  ) : (
                    <EayLogo
                      size={isCompactPane ? 32 : isMediumPane ? 40 : 48}
                      terminal={isTerminal}
                      ambient
                      className="shrink-0 cursor-pointer transition-transform duration-200 hover:scale-105"
                    />
                  )}
                  <div
                    className={`${
                      isCompactPane ? 'text-[11px] truncate' : 'text-xs'
                    } font-mono text-[var(--text-muted)] min-w-0`}
                  >
                    {isTerminal
                      ? `eay-shell · ${session.mode} · ${session.model}`
                      : session.mode === 'vibe'
                        ? 'Vibe Coding · Code & Live Preview'
                        : session.mode === 'research'
                          ? 'Research Studio · Deep Reasoning & Synthesis'
                          : session.mode === 'writing'
                            ? 'Writing Desk · Structured Markdown'
                            : 'General Workspace · Multi-Model Routing'}
                  </div>
                </div>
                <h1
                  className={`${
                    isCompactPane
                      ? 'text-base leading-snug'
                      : isMediumPane
                        ? 'text-xl leading-tight'
                        : 'text-2xl sm:text-3xl'
                  } font-semibold tracking-tight text-[var(--text-primary)] m-0 [text-wrap:balance]`}
                >
                  {session.mode === 'vibe'
                    ? 'Build, iterate, and preview without IDE bloat.'
                    : session.mode === 'research'
                      ? 'Investigate deeply with transparent reasoning traces.'
                      : session.mode === 'writing'
                        ? 'Draft specs, briefs, and technical docs with clarity.'
                        : 'One fast workspace across every model in eay-gateway.'}
                </h1>
                <p
                  className={`${
                    isCompactPane ? 'text-xs' : 'text-sm'
                  } text-[var(--text-secondary)] max-w-xl m-0 leading-relaxed break-words`}
                >
                  Routing through{' '}
                  <code className="font-mono text-xs text-[var(--text-primary)]">
                    {session.model}
                  </code>
                  {session.projectId ? ` · project ${session.projectId}` : ''}
                  {session.teamId ? ` · team ${session.teamId}` : ''}
                  {session.reasoningEffort !== 'off'
                    ? ` · reasoning ${session.reasoningEffort}`
                    : ''}
                  .
                </p>
              </div>

              {/* Starters: one-line chips in split panes, cards otherwise */}
              {isCompactPane || isMediumPane ? (
                <div className="flex flex-wrap gap-1.5">
                  {MODE_STARTERS[session.mode].map((item, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => onPickStarter(item.prompt)}
                      title={item.prompt}
                      className="max-w-full truncate px-2.5 py-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                    >
                      {item.title}
                    </button>
                  ))}
                </div>
              ) : (
                <div
                  className={
                    isCompactPane || isMediumPane
                      ? 'grid grid-cols-1 gap-2'
                      : 'grid grid-cols-1 sm:grid-cols-3 gap-3'
                  }
                >
                  {MODE_STARTERS[session.mode].map((item, i) => (
                    <motion.button
                      key={i}
                      type="button"
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.99 }}
                      transition={{ duration: 0.14 }}
                      onClick={() => onPickStarter(item.prompt)}
                      className={`text-left ${
                        isCompactPane
                          ? 'p-2.5 gap-1.5'
                          : isMediumPane
                            ? 'p-3 gap-2'
                            : 'p-4 gap-3'
                      } rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] transition-colors flex flex-col justify-between cursor-pointer`}
                    >
                      <div className="min-w-0">
                        <div
                          className={`${
                            isCompactPane ? 'text-xs' : 'text-sm'
                          } font-medium text-[var(--text-primary)] leading-snug`}
                        >
                          {item.title}
                        </div>
                        <p
                          className={`mt-1 ${
                            isCompactPane ? 'text-[11px] line-clamp-1' : 'text-xs line-clamp-2'
                          } text-[var(--text-muted)] m-0 leading-relaxed`}
                        >
                          {item.prompt}
                        </p>
                      </div>
                      {!isCompactPane && (
                        <div className="text-[11px] font-mono text-[var(--text-muted)]">
                          {item.meta}
                        </div>
                      )}
                    </motion.button>
                  ))}
                </div>
              )}

              {/* Quick canvas launcher */}
              <div
                className={`flex flex-wrap items-center ${
                  isCompactPane ? 'gap-1.5 pt-1 text-[11px]' : 'gap-3 pt-2 text-xs'
                } text-[var(--text-muted)]`}
              >
                <button
                  type="button"
                  onClick={handleRunLocalCanvasDemo}
                  className={`inline-flex items-center gap-1.5 ${
                    isCompactPane ? 'px-2.5 py-1' : 'px-3 py-1.5'
                  } rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer`}
                >
                  <Code2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Open Sample HTML Canvas</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleOpenArtifact({
                      title: 'research-brief.md',
                      language: 'markdown',
                      kind: 'markdown',
                      content:
                        '# Research Brief\n\n## Hypothesis\n\n## Evidence & Findings\n- \n\n## Next Steps\n',
                    });
                  }}
                  className={`inline-flex items-center gap-1.5 ${
                    isCompactPane ? 'px-2.5 py-1' : 'px-3 py-1.5'
                  } rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer`}
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Open Research Scratchpad</span>
                </button>
              </div>
            </motion.div>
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
