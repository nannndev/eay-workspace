import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookmarkPlus,
  Brain,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FileCode2,
  GitCompare,
  GitBranch,
  Pencil,
  Pin,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import { buildBattlePromptUrl } from '../../../lib/workspace/battleLink';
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
import { MarkdownRenderer } from '../../ui/MarkdownRenderer';
import { sanitizeAssistantOutput } from '../../../lib/workspace/text/sanitizeAssistantOutput';
import { EayLogo } from '../../ui/EayLogo';
import { ProviderIcon } from '../../gateway/ProviderIcon';
import { LiveRunActivityPanel } from '../activityHistory/LiveRunActivityPanel';
import { TurnFileChangesCard } from './TurnFileChangesCard';
import { AgentCharacterAvatar } from '../../agents/AgentCharacterAvatar';
import { StickmanWhipStage } from '../stickmanWhip/StickmanWhipStage';
import { DEFAULT_WHIP_SETTINGS, StickmanWhipSettings, WhipContextMode } from '../../../types/theme';

export const EMPTY_EVENTS: GatewayEvent[] = [];
export const EMPTY_SUBAGENTS: GatewaySubagentRun[] = [];
export const EMPTY_APPROVALS: GatewayApproval[] = [];
export const EMPTY_BRANCHES: WorkspaceSession[] = [];

export interface MessageRowActions {
  onContextMenu: (e: React.MouseEvent, msg: WorkspaceMessage, streamingThis: boolean) => void;
  onCopyMessage: (msgId: string, content: string) => void;
  onStartEdit: (msgId: string, content: string) => void;
  onChangeEditDraft: (next: string) => void;
  onCancelEdit: () => void;
  onSaveEdit: (msgId: string, nextContent: string) => void;
  onBranchFromMessage?: (messageId: string) => void;
  onSelectBranch?: (sessionId: string) => void;
  onRetryTurn?: (assistantMsgId: string, overrideModel?: string) => void;
  onOpenGatewaySettings?: () => void;
  onOpenFile?: (path: string, preferDiff?: boolean) => void;
  onPreviewUrl?: (url: string) => void;
  onApplyToFile?: (payload: { pathHint: string; code: string; lang: string }) => void;
  onPickStarter: (prompt: string) => void;
  /** Send a final-answer turn immediately, with this message's reasoning and thinking forced off. */
  onAskFinalSummary?: (msg: WorkspaceMessage) => void;
  onOpenArtifact: (art: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
  onPinMessage: (msg: WorkspaceMessage) => void;
  onSaveToMemory?: (msg: WorkspaceMessage) => void;
  onReadAloud: (text: string) => void;
  onAnswerApproval?: (approvalId: string, approve: boolean) => Promise<void> | void;
  onDisableStickmanWhip?: () => void;
}

const ReasoningAccordion = React.memo(function ReasoningAccordion({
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
});

export interface MessageRowProps {
  msg: WorkspaceMessage;
  index: number;
  isLast: boolean;
  streamingThis: boolean;
  isStreaming: boolean;
  isTerminal: boolean;
  isCompactPane: boolean;
  reducedMotion: boolean;
  animateEntry: boolean;
  sessionModel: string;
  sessionMode: WorkspaceMode;
  sessionSkills: string[];
  sessionTemperature: number;
  battleUrl?: string;
  gatewayUrl?: string;
  isCopied: boolean;
  isEditing: boolean;
  editingDraft: string;
  msgBranches: WorkspaceSession[];
  runEvents: GatewayEvent[];
  runSubagents: GatewaySubagentRun[];
  runApprovals: GatewayApproval[];
  activeTeam: GatewayTeam | null;
  hasEditUserMessage: boolean;
  hasBranchFromMessage: boolean;
  hasRetryTurn: boolean;
  hasSaveToMemory: boolean;
  hasOpenGatewaySettings: boolean;
  hasSelectBranch: boolean;
  hasOpenFile: boolean;
  hasPreviewUrl?: boolean;
  hasApplyToFile: boolean;
  stickmanWhipOn: boolean;
  stickmanWhipSettings?: StickmanWhipSettings;
  stickmanContextMode?: WhipContextMode;
  stickmanPhaseLabel?: string;
  queuedCount: number;
  actionsRef: React.RefObject<MessageRowActions>;
  registerRowRef: (id: string, index: number, el: HTMLDivElement | null) => void;
}

export const MessageRow = React.memo<MessageRowProps>(function MessageRow({
  msg,
  index,
  isLast,
  streamingThis,
  isStreaming,
  isTerminal,
  isCompactPane,
  reducedMotion,
  animateEntry,
  sessionModel,
  sessionMode,
  sessionSkills,
  sessionTemperature,
  battleUrl,
  gatewayUrl,
  isCopied,
  isEditing,
  editingDraft,
  msgBranches,
  runEvents,
  runSubagents,
  runApprovals,
  activeTeam,
  hasEditUserMessage,
  hasBranchFromMessage,
  hasRetryTurn,
  hasSaveToMemory,
  hasOpenGatewaySettings,
  hasSelectBranch,
  hasOpenFile,
  hasPreviewUrl = false,
  hasApplyToFile,
  stickmanWhipOn,
  stickmanWhipSettings = DEFAULT_WHIP_SETTINGS,
  stickmanContextMode,
  stickmanPhaseLabel,
  queuedCount,
  actionsRef,
  registerRowRef,
}) {
  const sanitizedContent = useMemo(
    () => (msg.role === 'assistant' && msg.content ? sanitizeAssistantOutput(msg.content) : ''),
    [msg.role, msg.content]
  );

  // Stable thin bridges into actionsRef so MarkdownRenderer / LiveRunActivityPanel keep memo hits
  const handleOpenArtifact = useMemo(
    () => (art: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => actionsRef.current?.onOpenArtifact(art),
    [actionsRef]
  );
  const handlePickStarter = useMemo(
    () => (prompt: string) => actionsRef.current?.onPickStarter(prompt),
    [actionsRef]
  );
  const handleApplyToFile = useMemo(
    () =>
      hasApplyToFile
        ? (payload: { pathHint: string; code: string; lang: string }) =>
            actionsRef.current?.onApplyToFile?.(payload)
        : undefined,
    [actionsRef, hasApplyToFile]
  );
  const handleOpenFile = useMemo(
    () =>
      hasOpenFile
        ? (path: string, preferDiff?: boolean) => actionsRef.current?.onOpenFile?.(path, preferDiff)
        : undefined,
    [actionsRef, hasOpenFile]
  );
  const handlePreviewUrl = useMemo(
    () =>
      hasPreviewUrl
        ? (url: string) => actionsRef.current?.onPreviewUrl?.(url)
        : undefined,
    [actionsRef, hasPreviewUrl]
  );
  const handleAnswerApproval = useMemo(
    () => (approvalId: string, approve: boolean) =>
      actionsRef.current?.onAnswerApproval?.(approvalId, approve),
    [actionsRef]
  );
  const handleDisableWhip = useMemo(
    () => () => actionsRef.current?.onDisableStickmanWhip?.(),
    [actionsRef]
  );

  const rowRefCallback = useMemo(
    () => (el: HTMLDivElement | null) => registerRowRef(msg.id, index, el),
    [registerRowRef, msg.id, index]
  );

  if (msg.role === 'user') {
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

  const effectiveModel = msg.model || sessionModel;
  const ArticleWrapper: React.ElementType =
    animateEntry && !reducedMotion ? motion.article : 'article';
  const articleMotionProps =
    animateEntry && !reducedMotion
      ? {
          initial: { opacity: 0, y: 8 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.2, ease: [0.16, 1, 0.3, 1] },
        }
      : {};

  return (
    <div
      ref={rowRefCallback}
      data-message-index={index}
      data-message-id={msg.id}
      className={isLast ? '' : 'pb-6'}
    >
      <ArticleWrapper
        {...articleMotionProps}
        onContextMenu={(ev: React.MouseEvent) =>
          actionsRef.current?.onContextMenu(ev, msg, streamingThis)
        }
        className={`group space-y-2.5 pb-5 ${
          isLast ? '' : 'border-b border-[var(--border-subtle)]/60'
        }`}
      >
        {/* Unboxed quiet metadata header */}
        <div className="flex items-center justify-between gap-3 text-xs text-[var(--text-muted)] font-mono tabular-nums">
          <div className="flex items-start gap-2 min-w-0">
            <span
              data-whip-target={streamingThis ? 'response-agent' : undefined}
              className="inline-flex items-start gap-2 min-w-0 rounded-[var(--radius-sm)] px-1 -mx-1"
            >
              {effectiveModel.toLowerCase().startsWith('agent/') ? (
                <AgentCharacterAvatar
                  agentName={effectiveModel}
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
                  state={
                    msg.error
                      ? 'error'
                      : msg.reasoning && !msg.content
                        ? 'thinking'
                        : 'working'
                  }
                  interactive={false}
                />
              ) : (
                <ProviderIcon value={effectiveModel} size={13} />
              )}
              <span title={effectiveModel} className="text-[var(--text-secondary)] font-medium break-all">
                {effectiveModel}
              </span>
            </span>
            {streamingThis && stickmanWhipOn && (
              <StickmanWhipStage
                isStreaming={streamingThis}
                enabled={stickmanWhipOn}
                whipSettings={stickmanWhipSettings}
                contextMode={stickmanContextMode}
                queuedCount={queuedCount}
                modelLabel={effectiveModel}
                phaseLabel={stickmanPhaseLabel}
                isTerminal={isTerminal}
                compact={isCompactPane}
                reducedMotion={reducedMotion}
                showTargetBar={false}
                facing={-1}
                inlineTargetSelector='[data-whip-target="response-agent"]'
                onDisable={handleDisableWhip}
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
                <span className="whitespace-nowrap">
                  {msg.usage.total_tokens.toLocaleString()} tok
                </span>
              </>
            ) : null}
            {msgBranches.length > 0 && hasSelectBranch && (
              <button
                type="button"
                onClick={() => actionsRef.current?.onSelectBranch?.(msgBranches[0].id)}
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
          )}
        </div>

        {/* Live & historical gateway execution activity (single, agent, or team) */}
        <LiveRunActivityPanel
          model={effectiveModel}
          isStreaming={streamingThis}
          hasContent={Boolean(msg.content)}
          startedAtMs={msg.createdAt}
          durationMs={msg.durationMs}
          events={runEvents}
          subagents={runSubagents}
          approvals={runApprovals}
          team={activeTeam}
          onAnswerApproval={handleAnswerApproval}
          onOpenFile={handleOpenFile}
        />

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
        ) : sanitizedContent ? (
          <MarkdownRenderer
            content={sanitizedContent}
            gatewayUrl={gatewayUrl}
            compact={isCompactPane}
            isStreaming={streamingThis}
            onOpenArtifact={handleOpenArtifact}
            onQuickReply={handlePickStarter}
            onApplyToFile={handleApplyToFile}
            onOpenFile={handleOpenFile}
            onPreviewUrl={handlePreviewUrl}
          />
        ) : streamingThis && runEvents[0]?.phase === 'failover' ? (
          <p className="m-0 text-xs font-mono text-[var(--text-muted)]">
            {runEvents[0].message || 'No answer from that model. Trying the next one…'}
          </p>
        ) : !streamingThis ? (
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
        ) : null}

        {/* Per-turn File Changes Summary (Created / Modified / Deleted / Renamed) */}
        {runEvents.length > 0 && (
          <TurnFileChangesCard events={runEvents} onOpenFile={handleOpenFile} />
        )}
      </ArticleWrapper>
    </div>
  );
});
