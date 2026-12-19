import React, { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { useGateway } from '../../../hooks/gateway/useGatewayConnection';
import { useApprovals, useSubagentTree, useTeams } from '../../../hooks/gateway/gatewayQueries';
import { FloatingQuestionPrompt } from '../../ui/FloatingQuestionPrompt';
import {
  CanvasArtifact,
  GatewaySessionSummary,
  WorkspaceSession,
} from '../../../types/gateway';
import { AppearancePreferences } from '../../../types/theme';
import { buildFinalSummaryPrompt } from '../../../lib/workspace/finalSummary';
import { ChatStreamController } from '../../../hooks/workspace/useChatStream';
import { useChatSoundEffects } from '../../../hooks/workspace/useChatSoundEffects';
import { useChatSessionPaneState } from '../../../hooks/workspace/useChatSessionPaneState';
import { useChatSessionPaneActions } from '../../../hooks/workspace/useChatSessionPaneActions';
import { useChatSessionPaneRunState } from '../../../hooks/workspace/useChatSessionPaneRunState';
import { useChatSessionPaneLinkedTasks } from '../../../hooks/workspace/useChatSessionPaneLinkedTasks';
import { MessageList } from './MessageList';
import { emitToast } from '../../ui/ToastProvider';
import { Composer } from '../composer/Composer';
import {
  SessionScrubberBar,
  SessionSnapshotProps,
  SessionSnapshotRail,
  SessionSnapshotStatusBanner,
} from '../activityHistory/SessionScrubberBar';
import { ProjectWorkspaceFilesController } from '../../../hooks/files/useProjectWorkspaceFiles';
import { WorkspaceBannersAndUtilityBar } from '../WorkspaceBannersAndUtilityBar';
import { useContainerWidth } from '../../../hooks/ui/useContainerWidth';
import { ResearchClarifyCard } from './ResearchClarifyCard';
import { ChatSessionPaneLinkedTasks } from './ChatSessionPaneLinkedTasks';
import { ChatSessionPaneActivityHistory } from './ChatSessionPaneActivityHistory';
import { ChatSessionPaneQueue } from './ChatSessionPaneQueue';
import { ChatSessionPaneModals } from './ChatSessionPaneModals';

export interface ChatSessionPaneProps {
  session: WorkspaceSession;
  allSessions: WorkspaceSession[];
  gatewaySessions: GatewaySessionSummary[];
  projectName?: string | null;
  appearance: AppearancePreferences;
  onUpdateAppearance?: (patch: Partial<AppearancePreferences>) => void;
  chat: ChatStreamController;
  compactLayout: boolean;
  onUpdateSession: (updater: (prev: WorkspaceSession) => WorkspaceSession) => void;
  onSelectSession?: (sessionId: string) => void;
  onOpenGatewaySession?: (summary: GatewaySessionSummary) => void;
  onForkSession?: (
    sessionId: string,
    options?: { upToMessageId?: string | null; upToCount?: number }
  ) => void;
  onImportJsonSession?: (imported: WorkspaceSession) => void;
  onOpenGatewaySettings: () => void;
  pendingPrompt?: { id: number; prompt: string } | null;
  onConsumePendingPrompt?: () => void;
  pendingArtifactAttachment?: { id: number; artifact: CanvasArtifact } | null;
  onConsumePendingArtifactAttachment?: () => void;
  workspaceFiles?: ProjectWorkspaceFilesController;
  onOpenArtifact: (art: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
  onPreviewUrlInCanvas?: (url: string) => void;
  onOpenFileInPane?: (path: string, preferDiff?: boolean) => void;
  splitLayoutVisible?: boolean;
  splitPaneCount?: number;
  onToggleSplitLayout?: () => void;
  showGatewayBanner?: boolean;
  paneWidth?: number;
  /** Chat sessions visible in the other split panes (targets for "send to all panes"). */
  broadcastSessions?: WorkspaceSession[];
}

export const ChatSessionPane: React.FC<ChatSessionPaneProps> = ({
  session,
  allSessions,
  gatewaySessions,
  projectName,
  appearance,
  onUpdateAppearance,
  chat,
  compactLayout,
  onUpdateSession,
  onSelectSession,
  onOpenGatewaySession,
  onForkSession,
  onImportJsonSession,
  onOpenGatewaySettings,
  pendingPrompt,
  onConsumePendingPrompt,
  pendingArtifactAttachment,
  onConsumePendingArtifactAttachment,
  workspaceFiles,
  onOpenArtifact,
  onPreviewUrlInCanvas,
  onOpenFileInPane,
  splitLayoutVisible,
  splitPaneCount,
  onToggleSplitLayout,
  showGatewayBanner = true,
  paneWidth,
  broadcastSessions = [],
}) => {
  const { ref: paneContainerRef, tier: paneTier } = useContainerWidth<HTMLDivElement>(paneWidth);
  const { config, health, liveEvents } = useGateway();
  const { data: approvals = [], refetch: refetchApprovals } = useApprovals();
  const { data: subagentTree = [] } = useSubagentTree();
  const { data: teams = [] } = useTeams();
  const onRefreshApprovals = () => void refetchApprovals();

  const localStreaming = chat.isSessionStreaming(session.id);
  const localRunId = chat.getActiveRunId(session.id);

  useChatSoundEffects({
    sessionId: session.id,
    messages: session.messages,
    enabled: appearance.agentSoundOn ?? true,
    soundStyle: appearance.agentSoundStyle ?? 'ping',
  });

  // Detect active remote run on eay-gateway (e.g. after full page reload)
  const remoteActiveRunId = useMemo(() => {
    const last = session.messages[session.messages.length - 1];
    if (!last || last.role !== 'assistant' || !last.runId || last.durationMs !== undefined || last.error) {
      return null;
    }
    const evs = liveEvents.filter((e) => e.id === last.runId || e.run_id === last.runId);
    if (evs.length === 0) return null;
    const latestPhase = (evs[0].phase || '').toLowerCase();
    const isTerminal =
      latestPhase === 'completed' ||
      latestPhase === 'done' ||
      latestPhase === 'error' ||
      latestPhase === 'cancelled' ||
      latestPhase === 'failed';
    return isTerminal ? null : last.runId;
  }, [session.messages, liveEvents]);

  const isStreaming = localStreaming || Boolean(remoteActiveRunId);
  const activeRunId = localRunId || remoteActiveRunId;

  const {
    input, setInputState, setInput, broadcastOn, setBroadcastOn, busySendMode, toggleBusySendMode,
    currentQueue, setQueuedBySession, attachments, setAttachments, inspectOpen, setInspectOpen,
    activityHistoryOpen, setActivityHistoryOpen, activityExpanded, setActivityExpanded,
    mediaStudio, setMediaStudio, copiedOriginCmd, setCopiedOriginCmd, scrubCount, setScrubCount,
    hasDockedQuestion, setHasDockedQuestion, showComposerOverride, setShowComposerOverride,
    pendingResearchClarify, setPendingResearchClarify, undoBuffer, setUndoBuffer,
    messagesEndRef, textareaRef, toggleActivityHistory, stickmanWhipOn, stickmanWhipSettings,
    toggleStickmanWhip, disableStickmanWhip, updateStickmanWhipSettings,
  } = useChatSessionPaneState({ session, appearance, onUpdateAppearance });

  const {
    isScrubbing, visibleMessages, handlePinMessageToCanvas, handleSaveMessageToMemory,
    findCheckpointForRevert, handleRevertFilesAndChat, handleStop, handleRevertToSnapshot,
    handleUndoRevert, dispatchPrompt, handleSend, handleSendQueuedNow, handleRemoveQueued,
    handleEditUserMessage,
  } = useChatSessionPaneActions({
    session, chat, config, workspaceFiles, onOpenArtifact, onUpdateSession, isStreaming,
    remoteActiveRunId, broadcastSessions, pendingPrompt, onConsumePendingPrompt,
    pendingArtifactAttachment, onConsumePendingArtifactAttachment, input, setInputState, setInput,
    attachments, setAttachments, busySendMode, broadcastOn, currentQueue, setQueuedBySession,
    scrubCount, setScrubCount, hasDockedQuestion, setShowComposerOverride,
    setPendingResearchClarify, undoBuffer, setUndoBuffer, messagesEndRef, textareaRef,
  });

  const {
    sessionTokenStats, branchesByMessageId, handleRunLocalCanvasDemo, activeTeam, eventsByRunId,
    subagentsByRunId, activeRunEvents, sessionRunIds, handleRetryTurn, nowMs, activeRunApprovals,
    handleAnswerApproval, stickmanContextMode, requestPreview,
  } = useChatSessionPaneRunState({
    session, allSessions, chat, config, onOpenArtifact, onUpdateSession, isStreaming, activeRunId,
    liveEvents, subagentTree, teams, approvals, refetchApprovals, onRefreshApprovals, inspectOpen,
    input,
  });

  const corsCommand = `eay-gateway --console-origin ${window.location.origin}`;

  const handleCopyCors = () => {
    navigator.clipboard.writeText(corsCommand);
    setCopiedOriginCmd(true);
    window.setTimeout(() => setCopiedOriginCmd(false), 1800);
  };

  const isTerminal =
    appearance.interfaceMode === 'terminal' || appearance.interfaceMode === 'ascii';
  const effectiveContainerWidthClass = compactLayout
    ? 'max-w-2xl mx-auto'
    : appearance.chatWidth === 'narrow'
    ? 'max-w-2xl mx-auto'
    : appearance.chatWidth === 'wide'
    ? 'max-w-5xl mx-auto'
    : 'max-w-3xl mx-auto';

  const navigate = useNavigate();
  const linkedTasks = useChatSessionPaneLinkedTasks({ session, isStreaming });

  const snapshotLayout = appearance.snapshotLayout || 'popover';
  const sharedSnapshotProps: SessionSnapshotProps = {
    messages: session.messages,
    scrubCount,
    disabled: isStreaming,
    isTerminal,
    canUndoRevert: Boolean(undoBuffer && undoBuffer.sessionId === session.id),
    undoMessageCount: undoBuffer?.messages.length || 0,
    layout: snapshotLayout,
    onLayoutChange: onUpdateAppearance
      ? (next) => onUpdateAppearance({ snapshotLayout: next })
      : undefined,
    onScrubChange: setScrubCount,
    onRevertToSnapshot: handleRevertToSnapshot,
    canRevertFilesForCount: session.projectId
      ? (targetCount) => Boolean(findCheckpointForRevert(targetCount))
      : undefined,
    onRevertFilesAndChat: session.projectId
      ? (targetCount) => {
          void handleRevertFilesAndChat(targetCount);
        }
      : undefined,
    onBranchFromSnapshot: onForkSession
      ? (targetCount) => {
          setScrubCount(null);
          onForkSession(session.id, { upToCount: targetCount });
        }
      : undefined,
    onUndoRevert: handleUndoRevert,
    onDismissUndo: () => setUndoBuffer(null),
  };

  return (
    <div
      ref={paneContainerRef}
      data-chat-pane="true"
      data-chat-pane-tier={paneTier}
      className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden"
    >
      <WorkspaceBannersAndUtilityBar
        health={health}
        config={config}
        copiedOriginCmd={copiedOriginCmd}
        onCopyCors={handleCopyCors}
        onOpenGatewaySettings={onOpenGatewaySettings}
        showGatewayBanner={showGatewayBanner}
        paneTier={paneTier}
        activeRunApprovals={activeRunApprovals}
        nowMs={nowMs}
        onAnswerApproval={handleAnswerApproval}
        session={session}
        allSessions={allSessions}
        projectName={projectName || workspaceFiles?.displayTitle}
        isStreaming={isStreaming}
        sessionTokenStats={sessionTokenStats}
        snapshotLayout={snapshotLayout}
        snapshotProps={sharedSnapshotProps}
        onUpdateSession={onUpdateSession}
        onSelectSession={onSelectSession}
        onForkSession={
          onForkSession ? (opts) => onForkSession(session.id, opts) : undefined
        }
        onImportJsonSession={onImportJsonSession}
        agentSoundOn={appearance.agentSoundOn ?? true}
        agentSoundStyle={appearance.agentSoundStyle ?? 'ping'}
        onToggleAgentSound={
          onUpdateAppearance
            ? () =>
                onUpdateAppearance({
                  agentSoundOn: !(appearance.agentSoundOn ?? true),
                })
            : undefined
        }
        stickmanWhipOn={stickmanWhipOn}
        onToggleStickmanWhip={toggleStickmanWhip}
        stickmanWhipSettings={stickmanWhipSettings}
        onUpdateStickmanWhipSettings={updateStickmanWhipSettings}
        activityHistoryOpen={activityHistoryOpen}
        onToggleActivityHistory={toggleActivityHistory}
        splitLayoutVisible={splitLayoutVisible}
        splitPaneCount={splitPaneCount}
        onToggleSplitLayout={onToggleSplitLayout}
      />

      <ChatSessionPaneLinkedTasks
        linkedTasks={linkedTasks}
        session={session}
        navigate={navigate}
      />

      <ChatSessionPaneActivityHistory
        activityHistoryOpen={activityHistoryOpen}
        setActivityHistoryOpen={setActivityHistoryOpen}
        activityExpanded={activityExpanded}
        setActivityExpanded={setActivityExpanded}
        appearance={appearance}
        session={session}
        allSessions={allSessions}
        gatewaySessions={gatewaySessions}
        projectName={projectName}
        workspaceFiles={workspaceFiles}
        onSelectSession={onSelectSession}
        onOpenGatewaySession={onOpenGatewaySession}
      />

      {/* Chat area; hidden (kept mounted) while Activity fills the pane. */}
      <div className={activityExpanded && activityHistoryOpen ? 'hidden' : 'contents'}>
        {snapshotLayout === 'top' ? (
          <SessionScrubberBar {...sharedSnapshotProps} />
        ) : (
          <SessionSnapshotStatusBanner {...sharedSnapshotProps} />
        )}

        <div className="flex-1 flex min-h-0 overflow-hidden">
          <MessageList
            session={session}
            visibleMessages={visibleMessages}
            isStreaming={isStreaming}
            isScrubbing={isScrubbing}
            isTerminal={isTerminal}
            containerWidthClass={effectiveContainerWidthClass}
            paneTier={paneTier}
            activeRunEvents={activeRunEvents}
            eventsByRunId={eventsByRunId}
            subagentsByRunId={subagentsByRunId}
            activeRunApprovals={activeRunApprovals}
            activeTeam={activeTeam}
            onAnswerApproval={handleAnswerApproval}
            onRetryTurn={handleRetryTurn}
            onEditUserMessage={(id, next) => void handleEditUserMessage(id, next)}
            onBranchFromMessage={
              onForkSession
                ? (messageId) => onForkSession(session.id, { upToMessageId: messageId })
                : undefined
            }
            branchesByMessageId={branchesByMessageId}
            onSelectBranch={onSelectSession}
            onOpenGatewaySettings={onOpenGatewaySettings}
            onOpenFile={
              onOpenFileInPane
                ? (path, preferDiff) => onOpenFileInPane(path, preferDiff)
                : workspaceFiles
                ? (path, preferDiff) => {
                    void workspaceFiles.openFile(path, { preferDiff, activateTab: true });
                  }
                : undefined
            }
            onApplyToFile={
              workspaceFiles && (workspaceFiles.hasGatewayRoot || workspaceFiles.isLocalMode)
                ? async ({ pathHint, code }) => {
                    const cleanHint = pathHint.trim().replace(/^['"`]|['"`]$/g, '');
                    const looksLikePath =
                      cleanHint.length > 0 && (cleanHint.includes('/') || cleanHint.includes('.'));
                    const targetPath = looksLikePath
                      ? cleanHint
                      : workspaceFiles.activeWorkspaceTab !== 'chat'
                      ? workspaceFiles.activeWorkspaceTab
                      : workspaceFiles.openFiles[0]?.path || '';
                    if (!targetPath) {
                      emitToast(
                        'Open a project file first (or include a file path on the code block) to apply changes.',
                        'info'
                      );
                      return;
                    }
                    await workspaceFiles.openFile(targetPath, {
                      preferDiff: true,
                      activateTab: true,
                    });
                    onOpenFileInPane?.(targetPath, true);
                    workspaceFiles.updateDraft(targetPath, code);
                    emitToast(`Applied snippet to ${targetPath} — review diff & save.`, 'success');
                  }
                : undefined
            }
            messagesEndRef={messagesEndRef}
            onPickStarter={(prompt) => {
              setInput(prompt);
              textareaRef.current?.focus();
            }}
            onAskFinalSummary={(msg) => {
              void chat.send(session, session.messages, buildFinalSummaryPrompt(msg), [], {
                reasoningEffort: 'off',
              });
            }}
            onOpenArtifact={onOpenArtifact}
            onPreviewUrl={onPreviewUrlInCanvas}
            onPinMessage={handlePinMessageToCanvas}
            onSaveToMemory={
              session.projectId ? (msg) => void handleSaveMessageToMemory(msg) : undefined
            }
            onReadAloud={(text) => setMediaStudio({ open: true, tab: 'tts', text })}
            onRunLocalDemo={handleRunLocalCanvasDemo}
            battleUrl={config.battleUrl}
            gatewayUrl={config.baseUrl}
            stickmanWhipOn={stickmanWhipOn}
            stickmanWhipSettings={stickmanWhipSettings}
            stickmanContextMode={stickmanContextMode}
            stickmanPhaseLabel={
              activeRunEvents[0]?.phase === 'calling_tool'
                ? 'Running tool…'
                : activeRunEvents[0]?.phase === 'thinking'
                ? 'Thinking…'
                : activeRunEvents[0]?.phase === 'failover'
                ? 'Trying next model…'
                : activeRunEvents[0]?.phase === 'routing'
                ? 'Routing…'
                : 'Working…'
            }
            queuedCount={currentQueue.length}
            reducedMotion={appearance.motionPreset === 'reduced'}
            onDisableStickmanWhip={disableStickmanWhip}
          />
          {snapshotLayout === 'rail' && (
            <SessionSnapshotRail {...sharedSnapshotProps} layout="rail" />
          )}
        </div>

        <FloatingQuestionPrompt
          mode="inline"
          config={config}
          connected={health.status === 'ok'}
          liveEvents={liveEvents}
          activeSessionRunIds={sessionRunIds}
          allSessions={allSessions}
          onSelectSession={onSelectSession}
          containerWidthClass={effectiveContainerWidthClass}
          onActiveQuestionChange={setHasDockedQuestion}
          composerVisible={showComposerOverride}
          onToggleComposer={() => setShowComposerOverride((v) => !v)}
        />

        <ChatSessionPaneQueue
          currentQueue={currentQueue}
          setQueuedBySession={setQueuedBySession}
          session={session}
          effectiveContainerWidthClass={effectiveContainerWidthClass}
          handleSendQueuedNow={handleSendQueuedNow}
          handleRemoveQueued={handleRemoveQueued}
        />

        {pendingResearchClarify && !isStreaming && (
          <div className={`w-full px-4 pb-3 ${effectiveContainerWidthClass}`}>
            <ResearchClarifyCard
              prompt={pendingResearchClarify.prompt}
              onConfirm={(enrichedPrompt) => {
                const pending = pendingResearchClarify;
                setPendingResearchClarify(null);
                void dispatchPrompt(enrichedPrompt, pending.attachments);
              }}
              onSkipAndSendRaw={() => {
                const pending = pendingResearchClarify;
                setPendingResearchClarify(null);
                void dispatchPrompt(pending.prompt, pending.attachments);
              }}
              onCancel={() => {
                const pending = pendingResearchClarify;
                setPendingResearchClarify(null);
                setInput(pending.prompt);
                setAttachments(pending.attachments);
                requestAnimationFrame(() => textareaRef.current?.focus());
              }}
            />
          </div>
        )}

        {(!hasDockedQuestion || showComposerOverride) && !(pendingResearchClarify && !isStreaming) && (
          <Composer
            busySendMode={busySendMode}
            onToggleBusySendMode={toggleBusySendMode}
            queuedCount={currentQueue.length}
            session={session}
            onUpdateSession={onUpdateSession}
            input={input}
            setInput={setInput}
            attachments={attachments}
            setAttachments={setAttachments}
            textareaRef={textareaRef}
            isStreaming={isStreaming}
            isScrubbing={isScrubbing}
            scrubCount={scrubCount}
            setScrubCount={setScrubCount}
            isTerminal={isTerminal}
            containerWidthClass={effectiveContainerWidthClass}
            paneTier={paneTier}
            broadcastTargetCount={broadcastSessions.length}
            broadcastOn={broadcastOn && broadcastSessions.length > 0}
            onToggleBroadcast={() => setBroadcastOn((v) => !v)}
            onSend={() => handleSend()}
            onStop={handleStop}
            onOpenInspector={() => setInspectOpen(true)}
            onOpenMedia={(tab = 'images') => setMediaStudio({ open: true, tab, text: '' })}
            battleUrl={config.battleUrl}
            gatewayUrl={config.baseUrl}
            gatewayConfig={config}
            workspaceFiles={workspaceFiles}
          />
        )}
      </div>

      <ChatSessionPaneModals
        inspectOpen={inspectOpen}
        setInspectOpen={setInspectOpen}
        requestPreview={requestPreview}
        mediaStudio={mediaStudio}
        setMediaStudio={setMediaStudio}
        config={config}
        health={health}
        setInput={setInput}
        textareaRef={textareaRef}
      />
    </div>
  );
};
