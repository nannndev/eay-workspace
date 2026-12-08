import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ChevronUp,
  BookmarkPlus,
  BookOpen,
  Brain,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  FileCode2,
  GitBranch,
  MessageSquare,
  Pencil,
  Pin,
  RotateCcw,
  Swords,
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
} from '../../types/gateway';
import { MarkdownRenderer } from '../ui/MarkdownRenderer';
import { sanitizeAssistantOutput } from '../../lib/workspace/sanitizeAssistantOutput';
import { EayLogo } from '../ui/EayLogo';
import { ProviderIcon } from '../gateway/ProviderIcon';
import { LiveRunActivityPanel } from './LiveRunActivityPanel';
import { TurnFileChangesCard } from './TurnFileChangesCard';
import { BATTLE_ENABLED, buildBattlePromptUrl } from '../../lib/workspace/battleLink';
import { ContextMenuEntry, useContextMenu } from '../ui/ContextMenuProvider';
import { AgentCharacterAvatar } from '../agents/AgentCharacterAvatar';
import { PaneWidthTier } from '../../hooks/ui/useContainerWidth';
import { StickmanWhipStage } from './StickmanWhipStage';
import { DEFAULT_WHIP_SETTINGS, StickmanWhipSettings, WhipContextMode } from '../../types/theme';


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

function ReasoningAccordion({
  reasoning,
  isStreaming,
  defaultOpen,
}: {
  reasoning: string;
  isStreaming?: boolean;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(Boolean(isStreaming || defaultOpen));
  // Auto-collapse once the answer starts; the user can still reopen it.
  const wasStreamingRef = useRef(isStreaming);
  useEffect(() => {
    if (wasStreamingRef.current && !isStreaming) setOpen(false);
    wasStreamingRef.current = isStreaming;
  }, [isStreaming]);

  return (
    <div className="mb-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]/50 transition-colors"
      >
        <span className="inline-flex items-center gap-2 font-medium">
          <Brain className="w-3.5 h-3.5 text-[var(--text-muted)]" />
          <span>{isStreaming ? 'Reasoning in progress' : 'Reasoning trace'}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
          <span>{reasoning.length} chars</span>
          {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div className="px-3.5 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs leading-relaxed font-mono text-[var(--text-secondary)] whitespace-pre-wrap break-words max-h-64 overflow-y-auto">
              {reasoning}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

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
  onApplyToFile?: (payload: { pathHint: string; code: string; lang: string }) => void;
  messagesEndRef: React.RefObject<HTMLDivElement | null>;
  /** Put a starter prompt in the composer. */
  onPickStarter: (prompt: string) => void;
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
}

/** The conversation: empty-state starters, the scrubbed-to-zero notice, or the message rows. */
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
  activeRunApprovals = [],
  activeTeam = null,
  onAnswerApproval,
  onRetryTurn,
  onEditUserMessage,
  onBranchFromMessage,
  branchesByMessageId,
  onSelectBranch,
  onOpenGatewaySettings,
  onOpenFile,
  onApplyToFile,
  messagesEndRef,
  onPickStarter,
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
}) => {
  const { openContextMenu } = useContextMenu();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState('');
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distanceFromBottom > 180);
  };

  const handleMessageContextMenu = (e: React.MouseEvent, msg: WorkspaceMessage, streamingThis: boolean) => {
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
        onSelect: () => {
          void navigator.clipboard?.writeText(msg.content).catch(() => {});
          setCopiedId(msg.id);
          window.setTimeout(() => setCopiedId((prev) => (prev === msg.id ? null : prev)), 1500);
        },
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

    const forkedChildren = branchesByMessageId?.get(msg.id) || [];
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
  };

  const isCompactPane = paneTier === 'compact';
  const isMediumPane = paneTier === 'medium';

  // Scroll to the previous/next user prompt relative to the current scroll position.
  const jumpToTurn = (dir: -1 | 1) => {
    const box = scrollContainerRef.current;
    if (!box) return;
    const top = box.getBoundingClientRect().top;
    const turns = Array.from(box.querySelectorAll<HTMLElement>('[data-user-turn]'));
    const offsets = turns.map((el) => el.getBoundingClientRect().top - top);
    const target =
      dir < 0
        ? [...turns].reverse().find((_, i) => offsets[turns.length - 1 - i] < -8)
        : turns.find((_, i) => offsets[i] > 8);
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else if (dir > 0) messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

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
        <div className="space-y-6 pb-4">
          {visibleMessages.map((msg, idx) => {
            const isLastAssistant =
              !isScrubbing &&
              msg.role === 'assistant' &&
              idx === visibleMessages.length - 1;
            const streamingThis = isLastAssistant && isStreaming;

            const msgBranches = branchesByMessageId?.get(msg.id) || [];

            if (msg.role === 'user') {
              return (
                <motion.div
                  key={msg.id}
                  data-user-turn="true"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  onContextMenu={(ev) => handleMessageContextMenu(ev, msg, false)}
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
                    {editingMsgId === msg.id ? (
                      <div className="space-y-2 min-w-[260px]">
                        <textarea
                          value={editingDraft}
                          onChange={(e) => setEditingDraft(e.target.value)}
                          rows={3}
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                              setEditingMsgId(null);
                            } else if (
                              (e.metaKey || e.ctrlKey) &&
                              e.key === 'Enter' &&
                              editingDraft.trim()
                            ) {
                              e.preventDefault();
                              onEditUserMessage?.(msg.id, editingDraft.trim());
                              setEditingMsgId(null);
                            }
                          }}
                          className="w-full px-2.5 py-2 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--accent)]/60 text-[var(--text-primary)] outline-none resize-y"
                        />
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingMsgId(null)}
                            className="px-2 py-1 text-[11px] rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={!editingDraft.trim()}
                            onClick={() => {
                              if (!editingDraft.trim()) return;
                              onEditUserMessage?.(msg.id, editingDraft.trim());
                              setEditingMsgId(null);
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
                            <span className="text-[var(--accent)] select-none shrink-0">
                              $
                            </span>
                          )}
                          <span>{msg.content}</span>
                        </div>
                      )
                    )}
                  </div>

                  {/* Quiet hover-revealed action bar outside the user bubble */}
                  {msg.content && editingMsgId !== msg.id && (
                    <div
                      className={`flex flex-wrap items-center justify-end gap-1 px-0.5 transition-opacity duration-150 ${
                        msgBranches.length > 0
                          ? 'opacity-100'
                          : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                      }`}
                    >
                      {msgBranches.length > 0 && onSelectBranch && (
                        <button
                          type="button"
                          onClick={() => onSelectBranch(msgBranches[0].id)}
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
                        onClick={() => {
                          void navigator.clipboard?.writeText(msg.content).catch(() => {});
                          setCopiedId(msg.id);
                          window.setTimeout(
                            () => setCopiedId((prev) => (prev === msg.id ? null : prev)),
                            1500
                          );
                        }}
                        title="Copy prompt"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] text-[10.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                      >
                        {copiedId === msg.id ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                      </button>
                      {!isStreaming && onEditUserMessage && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMsgId(msg.id);
                            setEditingDraft(msg.content);
                          }}
                          title="Edit prompt and resend from here"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] text-[10.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                      )}
                      {!isStreaming && onBranchFromMessage && (
                        <button
                          type="button"
                          onClick={() => onBranchFromMessage(msg.id)}
                          title="Fork a new conversation branch from this message"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] text-[10.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                        >
                          <GitBranch className="w-3 h-3" />
                          <span>Branch</span>
                        </button>
                      )}
                      {BATTLE_ENABLED && (
                        <a
                          href={buildBattlePromptUrl({
                            battleUrl,
                            gatewayUrl,
                            prompt: msg.content,
                            model: session.model,
                            mode: session.mode,
                            skills: session.skills,
                            temperature: session.temperature,
                          })}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Compare this prompt head-to-head across models in eay-battle"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] text-[10.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors no-underline"
                        >
                          <Swords className="w-3 h-3 text-[var(--icon-accent)]" />
                          <span>Battle</span>
                        </a>
                      )}
                    </div>
                  )}
                </motion.div>
              );
            }

            return (
              <motion.article
                key={msg.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                onContextMenu={(ev) => handleMessageContextMenu(ev, msg, streamingThis)}
                className="group space-y-2.5 pb-5 border-b border-[var(--border-subtle)]/60 last:border-b-0"
              >
                {/* Unboxed quiet metadata header */}
                <div className="flex items-center justify-between gap-3 text-xs text-[var(--text-muted)] font-mono tabular-nums">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      data-whip-target={streamingThis ? 'response-agent' : undefined}
                      className="inline-flex items-center gap-2 min-w-0 truncate rounded-[var(--radius-sm)] px-1 -mx-1"
                    >
                      {(msg.model || session.model).toLowerCase().startsWith('agent/') ? (
                        <AgentCharacterAvatar
                          agentName={msg.model || session.model}
                          mood={
                            msg.error
                              ? 'error'
                              : streamingThis
                              ? msg.reasoning && !msg.content
                                ? 'thinking'
                                : 'working'
                              : 'idle'
                          }
                          variant="inline"
                          isTerminal={isTerminal}
                        />
                      ) : streamingThis ? (
                        <EayLogo
                          size={16}
                          terminal={isTerminal}
                          state={msg.error ? 'error' : msg.reasoning && !msg.content ? 'thinking' : 'working'}
                          interactive={false}
                        />
                      ) : (
                        <ProviderIcon value={msg.model || session.model} size={13} />
                      )}
                      <span
                        title={msg.model || session.model}
                        className={`text-[var(--text-secondary)] font-medium ${
                          isCompactPane ? 'truncate max-w-[165px]' : ''
                        }`}
                      >
                        {msg.model || session.model}
                      </span>
                    </span>
                    {streamingThis && stickmanWhipOn && (
                      <StickmanWhipStage
                        isStreaming={streamingThis}
                        enabled={stickmanWhipOn}
                        whipSettings={stickmanWhipSettings}
                        contextMode={stickmanContextMode}
                        queuedCount={queuedCount}
                        modelLabel={msg.model || session.model}
                        phaseLabel={stickmanPhaseLabel}
                        isTerminal={isTerminal}
                        compact={isCompactPane}
                        reducedMotion={reducedMotion}
                        showTargetBar={false}
                        facing={-1}
                        inlineTargetSelector='[data-whip-target="response-agent"]'
                        onDisable={onDisableStickmanWhip}
                      />
                    )}
                    {msg.durationMs ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="whitespace-nowrap">{(msg.durationMs / 1000).toFixed(2)}s</span>
                      </>
                    ) : null}
                    {msg.usage?.total_tokens ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="whitespace-nowrap">{msg.usage.total_tokens.toLocaleString()} tok</span>
                      </>
                    ) : null}
                    {msgBranches.length > 0 && onSelectBranch && (
                      <button
                        type="button"
                        onClick={() => onSelectBranch(msgBranches[0].id)}
                        title={`Switch to ${msgBranches[0].title}`}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[var(--radius-sm)] text-[10px] border border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors cursor-pointer"
                      >
                        <GitBranch className="w-2.5 h-2.5 text-[var(--accent)]" />
                        <span>
                          {msgBranches.length} branch{msgBranches.length === 1 ? '' : 'es'}
                        </span>
                      </button>
                    )}
                  </div>

                  {!streamingThis && msg.content && (
                    <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150">
                      {!isStreaming && onBranchFromMessage && (
                        <button
                          type="button"
                          onClick={() => onBranchFromMessage(msg.id)}
                          title="Fork a new conversation branch from this response"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] text-[11px] font-sans text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                        >
                          <GitBranch className="w-3 h-3" />
                          <span>Branch</span>
                        </button>
                      )}
                      {!isStreaming && onRetryTurn && (
                        <button
                          type="button"
                          onClick={() => onRetryTurn(msg.id)}
                          title="Regenerate this response"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] text-[11px] font-sans text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Regenerate</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onReadAloud(msg.content.slice(0, 4000))}
                        title="Read aloud via /v1/audio/speech"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] text-[11px] font-sans text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                      >
                        <Volume2 className="w-3 h-3" />
                        <span>Speak</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePinMessageToCanvas(msg)}
                        title="Pin response to Canvas"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] text-[11px] font-sans text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                      >
                        <Pin className="w-3 h-3" />
                        <span>Pin</span>
                      </button>
                      {onSaveToMemory && (
                        <button
                          type="button"
                          onClick={() => onSaveToMemory(msg)}
                          title="Save excerpt to persistent Project Memory (.eay/memory.md)"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] text-[11px] font-sans text-[var(--text-muted)] hover:text-[var(--accent-secondary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                        >
                          <BookmarkPlus className="w-3 h-3" />
                          <span>Memory</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(msg.content);
                          setCopiedId(msg.id);
                          window.setTimeout(() => setCopiedId(null), 1500);
                        }}
                        title="Copy response"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] text-[11px] font-sans text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                      >
                        {copiedId === msg.id ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Live & historical gateway execution activity (single, agent, or team) */}
                {(() => {
                  const runEvents =
                    (msg.runId && eventsByRunId?.get(msg.runId)) ||
                    (streamingThis ? activeRunEvents : msg.toolEvents || []);
                  const runSubagents = (msg.runId && subagentsByRunId?.get(msg.runId)) || [];
                  const runApprovals = streamingThis ? activeRunApprovals : [];
                  return (
                    <LiveRunActivityPanel
                      model={msg.model || session.model}
                      isStreaming={streamingThis}
                      hasContent={Boolean(msg.content)}
                      startedAtMs={msg.createdAt}
                      durationMs={msg.durationMs}
                      events={runEvents}
                      subagents={runSubagents}
                      approvals={runApprovals}
                      team={activeTeam}
                      onAnswerApproval={onAnswerApproval}
                      onOpenFile={onOpenFile}
                    />
                  );
                })()}

                {/* Collapsible reasoning block */}
                {msg.reasoning && (
                  <ReasoningAccordion
                    reasoning={msg.reasoning}
                    isStreaming={streamingThis && !msg.content}
                    defaultOpen={!msg.content}
                  />
                )}

                {/* Error state with 1-click recovery actions */}
                {msg.error ? (
                  <div className="p-3.5 rounded-[var(--radius-sm)] border border-red-500/30 bg-red-500/10 text-xs text-red-300 space-y-2.5">
                    <div className="space-y-1">
                      <div className="font-medium">Gateway request error</div>
                      <div className="font-mono text-[11px] break-all leading-relaxed">
                        {msg.error}
                      </div>
                    </div>
                    {!isStreaming && (onRetryTurn || onOpenGatewaySettings) && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {onRetryTurn && (
                          <button
                            type="button"
                            onClick={() => onRetryTurn(msg.id)}
                            className="px-2.5 py-1 rounded-[var(--radius-sm)] border border-red-400/40 bg-red-500/15 text-red-200 hover:bg-red-500/25 font-medium transition-colors cursor-pointer"
                          >
                            Retry
                          </button>
                        )}
                        {onRetryTurn && session.model !== 'auto' && (
                          <button
                            type="button"
                            onClick={() => onRetryTurn(msg.id, 'auto')}
                            className="px-2.5 py-1 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)] font-mono text-[11px] transition-colors cursor-pointer"
                          >
                            Switch to auto &amp; Retry
                          </button>
                        )}
                        {onOpenGatewaySettings && (
                          <button
                            type="button"
                            onClick={onOpenGatewaySettings}
                            className="px-2.5 py-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                          >
                            Configure Providers &amp; Combos
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ) : msg.content && sanitizeAssistantOutput(msg.content) ? (
                  <MarkdownRenderer
                    content={sanitizeAssistantOutput(msg.content)}
                    gatewayUrl={gatewayUrl}
                    compact={isCompactPane}
                    onOpenArtifact={handleOpenArtifact}
                    onQuickReply={onPickStarter}
                    onApplyToFile={onApplyToFile}
                  />
                ) : !streamingThis ? (
                  <div className="p-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-[var(--text-muted)]">
                      {msg.reasoning
                        ? 'Model spent its output budget in reasoning trace above without writing a final answer.'
                        : (msg.toolEvents?.some((e) => e.phase === 'calling_tool') ?? false)
                          ? 'Tool loop finished before final summary text was generated.'
                          : 'Model returned an empty response.'}
                    </span>
                    <div className="flex items-center gap-2">
                      {onRetryTurn && (
                        <button
                          type="button"
                          onClick={() => onRetryTurn(msg.id)}
                          className="px-2.5 py-1 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent)] font-medium transition-colors cursor-pointer"
                        >
                          Retry
                        </button>
                      )}
                      {onRetryTurn && session.model !== 'auto' && (
                        <button
                          type="button"
                          onClick={() => onRetryTurn(msg.id, 'auto')}
                          className="px-2.5 py-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-mono text-[11px] transition-colors cursor-pointer"
                        >
                          Switch to auto
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onPickStarter(
                            'Based on your reasoning and tool calls above, please provide your concise final answer now.'
                          )
                        }
                        className="px-2.5 py-1 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] font-medium hover:opacity-90 transition-opacity cursor-pointer"
                      >
                        Ask for Final Summary
                      </button>
                    </div>
                  </div>
                ) : null}

                {/* Per-turn File Changes Summary (Created / Modified / Deleted / Renamed) */}
                {(() => {
                  const turnEvents =
                    (msg.runId && eventsByRunId?.get(msg.runId)) ||
                    (streamingThis ? activeRunEvents : msg.toolEvents || []);
                  return turnEvents.length > 0 ? (
                    <TurnFileChangesCard events={turnEvents} onOpenFile={onOpenFile} />
                  ) : null;
                })()}
              </motion.article>
            );
          })}
          <div ref={messagesEndRef} />
        </div>
      )}
    </div>
  </div>
  {visibleMessages.filter((m) => m.role === 'user').length > 1 && (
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
      onClick={() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })}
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
