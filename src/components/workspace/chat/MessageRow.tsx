import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import { GitBranch } from 'lucide-react';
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
import { ReasoningAccordion } from './MessageRowReasoningAccordion';
import { MessageRowUserTurn } from './MessageRowUserTurn';
import { MessageRowAssistantActions } from './MessageRowAssistantActions';
import { MessageRowEmptyResponse, MessageRowErrorCard } from './MessageRowAssistantFallbacks';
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
    return (
      <MessageRowUserTurn
        msg={msg}
        index={index}
        isLast={isLast}
        isStreaming={isStreaming}
        isTerminal={isTerminal}
        reducedMotion={reducedMotion}
        animateEntry={animateEntry}
        sessionModel={sessionModel}
        sessionSkills={sessionSkills}
        sessionTemperature={sessionTemperature}
        battleUrl={battleUrl}
        gatewayUrl={gatewayUrl}
        isCopied={isCopied}
        isEditing={isEditing}
        editingDraft={editingDraft}
        msgBranches={msgBranches}
        hasEditUserMessage={hasEditUserMessage}
        hasBranchFromMessage={hasBranchFromMessage}
        hasSelectBranch={hasSelectBranch}
        actionsRef={actionsRef}
        rowRefCallback={rowRefCallback}
      />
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
            <MessageRowAssistantActions
              msg={msg}
              isStreaming={isStreaming}
              isCopied={isCopied}
              hasBranchFromMessage={hasBranchFromMessage}
              hasRetryTurn={hasRetryTurn}
              hasSaveToMemory={hasSaveToMemory}
              actionsRef={actionsRef}
            />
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
          <MessageRowErrorCard
            msg={msg}
            isStreaming={isStreaming}
            sessionModel={sessionModel}
            hasRetryTurn={hasRetryTurn}
            hasOpenGatewaySettings={hasOpenGatewaySettings}
            actionsRef={actionsRef}
          />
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
          <MessageRowEmptyResponse
            msg={msg}
            sessionModel={sessionModel}
            runEvents={runEvents}
            hasRetryTurn={hasRetryTurn}
            actionsRef={actionsRef}
          />
        ) : null}

        {/* Per-turn File Changes Summary (Created / Modified / Deleted / Renamed) */}
        {runEvents.length > 0 && (
          <TurnFileChangesCard events={runEvents} onOpenFile={handleOpenFile} />
        )}
      </ArticleWrapper>
    </div>
  );
});
