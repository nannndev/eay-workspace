import { useEffect, useMemo, useRef } from 'react';
import {
  CanvasArtifact,
  GatewayConfig,
  MessageAttachment,
  WorkspaceMessage,
  WorkspaceSession,
} from '../../types/gateway';
import { appendProjectMemory, cancelSubagent, restoreProjectCheckpoint } from '../../lib/gateway';
import { loadSessionDraft } from '../../lib/workspace/workspaceStore';
import { shouldPromptResearchClarification } from '../../lib/workspace/modeGuidance';
import { ChatStreamController } from './useChatStream';
import { ProjectWorkspaceFilesController } from '../files/useProjectWorkspaceFiles';
import { emitToast } from '../../components/ui/ToastProvider';
import { useChatSessionPaneState } from './useChatSessionPaneState';

type ChatSessionPaneState = ReturnType<typeof useChatSessionPaneState>;

/** Scrubbing, prompt injection and every send / stop / revert / queue handler of ChatSessionPane. */
export function useChatSessionPaneActions({
  session,
  chat,
  config,
  workspaceFiles,
  onOpenArtifact,
  onUpdateSession,
  isStreaming,
  remoteActiveRunId,
  broadcastSessions,
  pendingPrompt,
  onConsumePendingPrompt,
  pendingArtifactAttachment,
  onConsumePendingArtifactAttachment,
  input,
  setInputState,
  setInput,
  attachments,
  setAttachments,
  busySendMode,
  broadcastOn,
  currentQueue,
  setQueuedBySession,
  scrubCount,
  setScrubCount,
  hasDockedQuestion,
  setShowComposerOverride,
  setPendingResearchClarify,
  undoBuffer,
  setUndoBuffer,
  messagesEndRef,
  textareaRef,
}: Pick<
  ChatSessionPaneState,
  | 'input'
  | 'setInputState'
  | 'setInput'
  | 'attachments'
  | 'setAttachments'
  | 'busySendMode'
  | 'broadcastOn'
  | 'currentQueue'
  | 'setQueuedBySession'
  | 'scrubCount'
  | 'setScrubCount'
  | 'hasDockedQuestion'
  | 'setShowComposerOverride'
  | 'setPendingResearchClarify'
  | 'undoBuffer'
  | 'setUndoBuffer'
  | 'messagesEndRef'
  | 'textareaRef'
> & {
  session: WorkspaceSession;
  chat: ChatStreamController;
  config: GatewayConfig;
  workspaceFiles?: ProjectWorkspaceFilesController;
  onOpenArtifact: (art: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
  onUpdateSession: (updater: (prev: WorkspaceSession) => WorkspaceSession) => void;
  isStreaming: boolean;
  remoteActiveRunId: string | null;
  broadcastSessions: WorkspaceSession[];
  pendingPrompt?: { id: number; prompt: string } | null;
  onConsumePendingPrompt?: () => void;
  pendingArtifactAttachment?: { id: number; artifact: CanvasArtifact } | null;
  onConsumePendingArtifactAttachment?: () => void;
}) {
  const isScrubbing = scrubCount !== null && scrubCount < session.messages.length;
  const visibleMessages = useMemo(
    () => (isScrubbing ? session.messages.slice(0, scrubCount) : session.messages),
    [isScrubbing, scrubCount, session.messages]
  );

  // Restore per-session draft and reset scrubber, undo state, and composer override when switching threads
  useEffect(() => {
    setInputState(loadSessionDraft(session.id));
    setScrubCount(null);
    setUndoBuffer(null);
    setShowComposerOverride(false);
    setPendingResearchClarify(null);
  }, [session.id]);

  useEffect(() => {
    if (!hasDockedQuestion) {
      setShowComposerOverride(false);
    }
  }, [hasDockedQuestion]);

  useEffect(() => {
    if (scrubCount !== null && scrubCount >= session.messages.length) {
      setScrubCount(null);
    }
  }, [scrubCount, session.messages.length]);

  const prevVisibleCountRef = useRef(visibleMessages.length);
  useEffect(() => {
    const prevCount = prevVisibleCountRef.current;
    prevVisibleCountRef.current = visibleMessages.length;
    // Scroll to bottom when a new message is appended; live streaming follow is handled by MessageList
    if (visibleMessages.length > prevCount) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [visibleMessages.length]);

  useEffect(() => {
    if (!textareaRef.current) return;
    textareaRef.current.style.height = 'auto';
    textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 180)}px`;
  }, [input]);

  // Inject prompt context coming from File Editor / Terminal / Changes panel
  useEffect(() => {
    if (!pendingPrompt) return;
    setInput((prev) => (prev.trim() ? `${prev}\n\n${pendingPrompt.prompt}` : pendingPrompt.prompt));
    onConsumePendingPrompt?.();
    requestAnimationFrame(() => textareaRef.current?.focus());
  }, [pendingPrompt, onConsumePendingPrompt]);

  // Inject artifact attachment sent from CanvasPanel
  useEffect(() => {
    if (!pendingArtifactAttachment) return;
    const { artifact } = pendingArtifactAttachment;
    const isBinary = Boolean(artifact.dataUrl) && !artifact.content;
    setAttachments((prev) => [
      ...prev.filter((a) => a.name !== artifact.title),
      isBinary
        ? {
            id: `att_${artifact.id}`,
            name: artifact.title,
            mimeType: artifact.mimeType || 'image/png',
            kind: artifact.kind === 'pdf' ? 'pdf' : 'image',
            dataUrl: artifact.dataUrl,
            size: artifact.dataUrl?.length || 0,
          }
        : {
            id: `att_${artifact.id}`,
            name: artifact.title,
            mimeType: artifact.mimeType || 'text/plain',
            kind: 'text',
            textContent: artifact.content,
            size: artifact.content.length,
          },
    ]);
    onConsumePendingArtifactAttachment?.();
    requestAnimationFrame(() => textareaRef.current?.focus());
  }, [pendingArtifactAttachment, onConsumePendingArtifactAttachment]);

  const handlePinMessageToCanvas = (msg: WorkspaceMessage) => {
    const title =
      session.mode === 'research'
        ? `research-note-${session.artifacts.length + 1}.md`
        : `excerpt-${session.artifacts.length + 1}.md`;
    onOpenArtifact({
      title,
      language: 'markdown',
      kind: 'markdown',
      content: msg.content,
    });
  };

  const handleSaveMessageToMemory = async (msg: WorkspaceMessage) => {
    if (!session.projectId || !msg.content.trim()) return;
    try {
      const clipped = msg.content.trim().slice(0, 2400);
      await appendProjectMemory(config, session.projectId, clipped, session.title || 'Chat Excerpt');
      emitToast('Pinned excerpt to Project Memory (.eay/memory.md)', 'success');
    } catch (err) {
      emitToast(err instanceof Error ? err.message : 'Failed to save to .eay/memory.md', 'error');
    }
  };

  const findCheckpointForRevert = (targetCount: number): string | null => {
    if (!session.projectId) return null;
    for (let i = Math.max(0, targetCount); i < session.messages.length; i++) {
      const cp = session.messages[i]?.checkpointId;
      if (cp) return cp;
    }
    return null;
  };

  const handleRevertFilesAndChat = async (targetCount: number) => {
    if (isStreaming || !session.projectId) return;
    const checkpointId = findCheckpointForRevert(targetCount);
    if (!checkpointId) {
      handleRevertToSnapshot(targetCount);
      return;
    }
    try {
      await restoreProjectCheckpoint(config, session.projectId, checkpointId);
      workspaceFiles?.refreshAll();
      handleRevertToSnapshot(targetCount);
      emitToast(`Restored project files & chat to snapshot #${targetCount}`, 'success');
    } catch (err) {
      emitToast(err instanceof Error ? err.message : 'Failed to restore file checkpoint', 'error');
    }
  };

  const handleStop = () => {
    chat.stop(session.id);
    if (remoteActiveRunId) {
      void cancelSubagent(config, remoteActiveRunId).catch(() => {});
      onUpdateSession((prev) => ({
        ...prev,
        messages: prev.messages.map((m, idx) =>
          idx === prev.messages.length - 1 &&
          m.role === 'assistant' &&
          m.runId === remoteActiveRunId &&
          m.durationMs === undefined
            ? {
                ...m,
                content: m.content || 'Generation stopped.',
                durationMs: Math.max(1, Date.now() - m.createdAt),
              }
            : m
        ),
        updatedAt: Date.now(),
      }));
    }
  };

  const handleRevertToSnapshot = (targetCount: number, prefillPrompt?: string) => {
    if (isStreaming) return;
    const clamped = Math.max(0, Math.min(session.messages.length, targetCount));
    if (clamped >= session.messages.length) {
      setScrubCount(null);
      return;
    }

    setUndoBuffer({
      sessionId: session.id,
      messages: session.messages,
      artifacts: session.artifacts,
      activeArtifactId: session.activeArtifactId,
    });

    const keptMessages = session.messages.slice(0, clamped);
    const cutoffTs =
      keptMessages.length > 0 ? keptMessages[keptMessages.length - 1].createdAt + 2000 : 0;

    onUpdateSession((prev) => {
      const nextArtifacts =
        clamped === 0
          ? []
          : prev.artifacts.filter((a) => !a.updatedAt || a.updatedAt <= cutoffTs);
      const nextActiveArtifactId = nextArtifacts.some((a) => a.id === prev.activeArtifactId)
        ? prev.activeArtifactId
        : nextArtifacts[0]?.id ?? null;

      return {
        ...prev,
        messages: keptMessages,
        artifacts: nextArtifacts,
        activeArtifactId: nextActiveArtifactId,
        updatedAt: Date.now(),
      };
    });

    setScrubCount(null);
    if (prefillPrompt) {
      setInput(prefillPrompt);
      requestAnimationFrame(() => textareaRef.current?.focus());
    }
  };

  const handleUndoRevert = () => {
    if (!undoBuffer || undoBuffer.sessionId !== session.id) return;
    onUpdateSession((prev) => ({
      ...prev,
      messages: undoBuffer.messages,
      artifacts: undoBuffer.artifacts,
      activeArtifactId: undoBuffer.activeArtifactId,
      updatedAt: Date.now(),
    }));
    setUndoBuffer(null);
    setScrubCount(null);
  };

  const dispatchPrompt = async (promptText: string, sent: MessageAttachment[]) => {
    const baseMessages = isScrubbing
      ? session.messages.slice(0, scrubCount)
      : session.messages;

    if (isScrubbing) {
      setUndoBuffer({
        sessionId: session.id,
        messages: session.messages,
        artifacts: session.artifacts,
        activeArtifactId: session.activeArtifactId,
      });
      setScrubCount(null);
    } else {
      setUndoBuffer(null);
    }

    if (broadcastOn) {
      // Mirror the prompt to idle chats in the other panes; busy ones are skipped, not interrupted.
      for (const other of broadcastSessions) {
        if (!chat.isSessionStreaming(other.id)) {
          void chat.send(other, other.messages, promptText, sent);
        }
      }
    }
    await chat.send(session, baseMessages, promptText, sent);
  };

  const handleSend = async (overridePrompt?: string) => {
    const promptText = (overridePrompt ?? input).trim();
    if (!promptText && attachments.length === 0) return;

    if (isStreaming) {
      const sent = attachments;
      setInput('');
      setAttachments([]);
      if (busySendMode === 'interrupt') {
        chat.stop(session.id);
        if (remoteActiveRunId) {
          cancelSubagent(config, remoteActiveRunId).catch(() => {});
        }
        await chat.send(session, session.messages, promptText, sent);
      } else {
        setQueuedBySession((prev) => ({
          ...prev,
          [session.id]: [
            ...(prev[session.id] || []),
            { id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, text: promptText, attachments: sent },
          ],
        }));
      }
      return;
    }

    const activeMessageCount = isScrubbing ? scrubCount : session.messages.length;
    if (
      !overridePrompt &&
      session.mode === 'research' &&
      shouldPromptResearchClarification(promptText, activeMessageCount)
    ) {
      setPendingResearchClarify({ prompt: promptText, attachments });
      setInput('');
      setAttachments([]);
      return;
    }

    const sent = attachments;
    setInput('');
    setAttachments([]);
    await dispatchPrompt(promptText, sent);
  };

  // Auto-dispatch the next queued prompt as soon as streaming finishes for this session
  const wasStreamingRef = useRef(isStreaming);
  useEffect(() => {
    const wasStreaming = wasStreamingRef.current;
    wasStreamingRef.current = isStreaming;
    if (wasStreaming && !isStreaming && currentQueue.length > 0) {
      const [nextItem, ...rest] = currentQueue;
      setQueuedBySession((prev) => ({ ...prev, [session.id]: rest }));
      void chat.send(session, session.messages, nextItem.text, nextItem.attachments);
    }
  }, [isStreaming, currentQueue, session, chat]);

  const handleSendQueuedNow = (itemId: string) => {
    const item = currentQueue.find((q) => q.id === itemId);
    if (!item) return;
    setQueuedBySession((prev) => ({
      ...prev,
      [session.id]: (prev[session.id] || []).filter((q) => q.id !== itemId),
    }));
    if (isStreaming) {
      chat.stop(session.id);
      if (remoteActiveRunId) {
        cancelSubagent(config, remoteActiveRunId).catch(() => {});
      }
    }
    void chat.send(session, session.messages, item.text, item.attachments);
  };

  const handleRemoveQueued = (itemId: string) => {
    setQueuedBySession((prev) => ({
      ...prev,
      [session.id]: (prev[session.id] || []).filter((q) => q.id !== itemId),
    }));
  };

  const handleEditUserMessage = async (userMsgId: string, nextContent: string) => {
    if (isStreaming || !nextContent.trim()) return;
    const idx = session.messages.findIndex((m) => m.id === userMsgId && m.role === 'user');
    if (idx === -1) return;
    const targetMsg = session.messages[idx];
    const baseMessages = session.messages.slice(0, idx);
    setUndoBuffer({
      sessionId: session.id,
      messages: session.messages,
      artifacts: session.artifacts,
      activeArtifactId: session.activeArtifactId,
    });
    setScrubCount(null);
    await chat.send(session, baseMessages, nextContent.trim(), targetMsg.attachments || []);
  };

  return {
    isScrubbing,
    visibleMessages,
    handlePinMessageToCanvas,
    handleSaveMessageToMemory,
    findCheckpointForRevert,
    handleRevertFilesAndChat,
    handleStop,
    handleRevertToSnapshot,
    handleUndoRevert,
    dispatchPrompt,
    handleSend,
    handleSendQueuedNow,
    handleRemoveQueued,
    handleEditUserMessage,
  };
}
