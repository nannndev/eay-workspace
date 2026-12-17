import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { ArrowUpRight, CornerDownRight, ListOrdered, X, Zap } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useGateway } from '../../hooks/gateway/useGatewayConnection';
import { useApprovals, useSubagentTree, useTeams } from '../../hooks/gateway/gatewayQueries';
import { FloatingQuestionPrompt } from '../ui/FloatingQuestionPrompt';
import {
  CanvasArtifact,
  GatewaySessionSummary,
  MessageAttachment,
  WorkspaceMessage,
  WorkspaceSession,
} from '../../types/gateway';
import {
  AppearancePreferences,
  DEFAULT_WHIP_SETTINGS,
  StickmanWhipSettings,
} from '../../types/theme';
import {
  answerApproval,
  appendProjectMemory,
  buildChatRequestSpec,
  cancelSubagent,
  restoreProjectCheckpoint,
} from '../../lib/gateway';
import { isApprovalActive } from '../../lib/agents/approvalTimer';
import { buildFinalSummaryPrompt } from '../../lib/workspace/finalSummary';
import { ChatStreamController } from '../../hooks/workspace/useChatStream';
import { useChatSoundEffects } from '../../hooks/workspace/useChatSoundEffects';
import {
  BusySendMode,
  loadBusySendMode,
  loadSessionDraft,
  saveBusySendMode,
  saveSessionDraft,
} from '../../lib/workspace/workspaceStore';
import { useProjectTasks } from '../../hooks/tasks/useProjectTasks';
import { TASK_STATUS_META } from '../../types/tasks';
import { TaskStatusGlyph } from '../tasks/TaskPrimitives';
import { MessageList } from './MessageList';
import { emitToast } from '../ui/ToastProvider';
import { Composer } from './Composer';
import {
  SessionScrubberBar,
  SessionSnapshotProps,
  SessionSnapshotRail,
  SessionSnapshotStatusBanner,
} from './SessionScrubberBar';
import { ProjectWorkspaceFilesController } from '../../hooks/files/useProjectWorkspaceFiles';
import { LOCAL_CANVAS_DEMO_HTML, computeRunLineageMaps } from './workspaceRunLineage';
import { detectWhipContext } from '../../lib/workspace/smartWhip';
import { WorkspaceBannersAndUtilityBar } from './WorkspaceBannersAndUtilityBar';
import { getWebMode } from '../../lib/workspace/webMode';
import { useContainerWidth } from '../../hooks/ui/useContainerWidth';
import { ResearchClarifyCard } from './ResearchClarifyCard';
import { shouldPromptResearchClarification } from '../../lib/workspace/modeGuidance';

const SessionActivityHistoryPanel = lazy(() =>
  import('./SessionActivityHistoryPanel').then((m) => ({
    default: m.SessionActivityHistoryPanel,
  }))
);

const RequestInspectorModal = lazy(() =>
  import('./RequestInspectorModal').then((m) => ({ default: m.RequestInspectorModal }))
);
const MediaStudioModal = lazy(() =>
  import('./MediaStudioModal').then((m) => ({ default: m.MediaStudioModal }))
);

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

  const [input, setInputState] = useState<string>(() => loadSessionDraft(session.id));
  const [broadcastOn, setBroadcastOn] = useState(false);
  const [busySendMode, setBusySendMode] = useState<BusySendMode>(() => loadBusySendMode());
  const [queuedBySession, setQueuedBySession] = useState<
    Record<string, Array<{ id: string; text: string; attachments: MessageAttachment[] }>>
  >({});
  const sessionIdRef = useRef(session.id);
  sessionIdRef.current = session.id;

  const toggleBusySendMode = React.useCallback(() => {
    setBusySendMode((prev) => {
      const next: BusySendMode = prev === 'queue' ? 'interrupt' : 'queue';
      saveBusySendMode(next);
      return next;
    });
  }, []);

  const currentQueue = queuedBySession[session.id] || [];

  const setInput = React.useCallback((next: string | ((prev: string) => string)) => {
    setInputState((prev) => {
      const value = typeof next === 'function' ? next(prev) : next;
      saveSessionDraft(sessionIdRef.current, value);
      return value;
    });
  }, []);
  const [attachments, setAttachments] = useState<MessageAttachment[]>([]);
  const [inspectOpen, setInspectOpen] = useState(false);
  const [activityHistoryOpen, setActivityHistoryOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem('eay_workspace_activity_history_open_v1') === '1';
    } catch {
      return false;
    }
  });
  const [activityExpanded, setActivityExpanded] = useState(false);
  const [mediaStudio, setMediaStudio] = useState<{
    open: boolean;
    tab: 'images' | 'tts' | 'transcribe' | 'protocols';
    text: string;
  }>({ open: false, tab: 'images', text: '' });
  const [copiedOriginCmd, setCopiedOriginCmd] = useState(false);
  const [scrubCount, setScrubCount] = useState<number | null>(null);
  const [hasDockedQuestion, setHasDockedQuestion] = useState(false);
  const [showComposerOverride, setShowComposerOverride] = useState(false);
  const [pendingResearchClarify, setPendingResearchClarify] = useState<{
    prompt: string;
    attachments: MessageAttachment[];
  } | null>(null);
  const [undoBuffer, setUndoBuffer] = useState<{
    sessionId: string;
    messages: WorkspaceMessage[];
    artifacts: CanvasArtifact[];
    activeArtifactId: string | null;
  } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const toggleActivityHistory = () => {
    setActivityHistoryOpen((prev) => {
      const next = !prev;
      if (!next) setActivityExpanded(false);
      try {
        localStorage.setItem('eay_workspace_activity_history_open_v1', next ? '1' : '0');
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  };

  const [localStickmanWhipOn, setLocalStickmanWhipOn] = useState<boolean>(
    () => appearance.stickmanWhipOn ?? false
  );
  const [localStickmanWhipSettings, setLocalStickmanWhipSettings] = useState<StickmanWhipSettings>(
    () => appearance.stickmanWhipSettings ?? DEFAULT_WHIP_SETTINGS
  );
  const stickmanWhipOn = onUpdateAppearance
    ? appearance.stickmanWhipOn ?? false
    : localStickmanWhipOn;
  const stickmanWhipSettings = onUpdateAppearance
    ? appearance.stickmanWhipSettings ?? DEFAULT_WHIP_SETTINGS
    : localStickmanWhipSettings;

  const toggleStickmanWhip = useCallback(() => {
    const next = !stickmanWhipOn;
    if (onUpdateAppearance) {
      onUpdateAppearance({ stickmanWhipOn: next });
    } else {
      setLocalStickmanWhipOn(next);
    }
  }, [onUpdateAppearance, stickmanWhipOn]);

  const disableStickmanWhip = useCallback(() => {
    if (onUpdateAppearance) {
      onUpdateAppearance({ stickmanWhipOn: false });
    } else {
      setLocalStickmanWhipOn(false);
    }
  }, [onUpdateAppearance]);

  const updateStickmanWhipSettings = useCallback(
    (patch: Partial<StickmanWhipSettings>) => {
      const next: StickmanWhipSettings = {
        ...DEFAULT_WHIP_SETTINGS,
        ...stickmanWhipSettings,
        ...patch,
      };
      if (onUpdateAppearance) {
        onUpdateAppearance({ stickmanWhipSettings: next });
      } else {
        setLocalStickmanWhipSettings(next);
      }
    },
    [onUpdateAppearance, stickmanWhipSettings]
  );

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

  const sessionTokenStats = useMemo(() => {
    let prompt = 0;
    let completion = 0;
    let total = 0;
    for (const m of session.messages) {
      if (m.usage) {
        const p = m.usage.prompt_tokens || 0;
        const c = m.usage.completion_tokens || 0;
        const t = m.usage.total_tokens || p + c;
        prompt += p;
        completion += c;
        total += t;
      }
    }
    return { prompt, completion, total };
  }, [session.messages]);

  const branchesByMessageId = useMemo(() => {
    const map = new Map<string, WorkspaceSession[]>();
    for (const s of allSessions) {
      if (s.parentSessionId === session.id && s.forkedFromMessageId) {
        const list = map.get(s.forkedFromMessageId) || [];
        list.push(s);
        map.set(s.forkedFromMessageId, list);
      }
    }
    return map;
  }, [allSessions, session.id]);

  const handleRunLocalCanvasDemo = () => {
    onOpenArtifact({
      title: 'focus-timer.html',
      language: 'html',
      kind: 'html',
      content: LOCAL_CANVAS_DEMO_HTML,
    });
  };

  const activeTeam = useMemo(
    () => (session.teamId ? teams.find((t) => t.id === session.teamId) || null : null),
    [session.teamId, teams]
  );

  const messageRunIdSignature = useMemo(() => {
    let sig = '';
    for (let i = 0; i < session.messages.length; i++) {
      const rid = session.messages[i].runId;
      if (rid) sig += `${rid}|`;
    }
    return sig;
  }, [session.messages]);

  const { eventsByRunId, subagentsByRunId, activeLineageIds } = useMemo(
    () => computeRunLineageMaps(liveEvents, subagentTree, session.messages, activeRunId),
    // computeRunLineageMaps only inspects msg.runId; keying on messageRunIdSignature keeps Maps stable during text streaming
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [liveEvents, subagentTree, messageRunIdSignature, activeRunId]
  );

  const activeRunEvents = useMemo(
    () => (activeRunId ? eventsByRunId.get(activeRunId) || [] : []),
    [eventsByRunId, activeRunId]
  );

  const sessionRunIds = useMemo(() => {
    const ids = new Set<string>();
    if (activeRunId) ids.add(activeRunId);
    for (const id of activeLineageIds) ids.add(id);
    for (const m of session.messages) {
      if (m.runId) ids.add(m.runId);
    }
    return ids;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRunId, activeLineageIds, messageRunIdSignature]);

  useEffect(() => {
    if (!activeRunId || activeRunEvents.length === 0) return;
    onUpdateSession((prev) => {
      const target = prev.messages.find((m) => m.runId === activeRunId);
      if (!target || (target.toolEvents && target.toolEvents.length === activeRunEvents.length)) {
        return prev;
      }
      return {
        ...prev,
        messages: prev.messages.map((m) =>
          m.runId === activeRunId ? { ...m, toolEvents: activeRunEvents } : m
        ),
      };
    });
  }, [activeRunId, activeRunEvents, onUpdateSession]);

  const handleRetryTurn = (assistantMsgId: string, overrideModel?: string) => {
    if (isStreaming) return;
    const idx = session.messages.findIndex((m) => m.id === assistantMsgId);
    if (idx < 1) return;
    const prevUser = session.messages[idx - 1];
    if (!prevUser || prevUser.role !== 'user') return;
    const baseMessages = session.messages.slice(0, idx - 1);
    const nextSession = overrideModel ? { ...session, model: overrideModel } : session;
    if (overrideModel) {
      onUpdateSession((prev) => ({ ...prev, model: overrideModel }));
    }
    void chat.send(nextSession, baseMessages, prevUser.content, prevUser.attachments || []);
  };

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (approvals.length === 0) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      if (approvals.some((a) => !isApprovalActive(a, t))) {
        void refetchApprovals();
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [approvals, refetchApprovals]);

  const activeRunApprovals = useMemo(() => {
    const live = approvals.filter((a) => isApprovalActive(a, nowMs));
    if (!activeRunId) return live;
    return live.filter(
      (a) => !a.run_id || a.run_id === activeRunId || activeLineageIds.has(a.run_id)
    );
  }, [approvals, activeRunId, activeLineageIds, nowMs]);

  const handleAnswerApproval = async (approvalId: string, approve: boolean) => {
    await answerApproval(config, approvalId, approve).catch(() => {});
    onRefreshApprovals();
  };

  // Smart Stickman Whip live stall detector: tracks latest streaming text/reasoning/event progress
  const lastAssistantMsg = session.messages[session.messages.length - 1];
  const liveProgressSignature = isStreaming
    ? `${activeRunId || ''}:${activeRunEvents.length}:${activeRunEvents[0]?.phase || ''}:${lastAssistantMsg?.content?.length || 0}:${lastAssistantMsg?.reasoning?.length || 0}`
    : '';
  const lastProgressAtRef = useRef<number>(Date.now());
  const [isWhipStalled, setIsWhipStalled] = useState(false);

  useEffect(() => {
    lastProgressAtRef.current = Date.now();
    setIsWhipStalled(false);
  }, [liveProgressSignature, isStreaming]);

  useEffect(() => {
    if (!isStreaming || activeRunApprovals.length > 0) {
      setIsWhipStalled(false);
      return;
    }
    const id = window.setInterval(() => {
      if (Date.now() - lastProgressAtRef.current >= 10000) {
        setIsWhipStalled(true);
      }
    }, 2000);
    return () => window.clearInterval(id);
  }, [isStreaming, activeRunApprovals.length]);

  const stickmanContextMode = useMemo(
    () =>
      detectWhipContext({
        activeRunEvents,
        hasPendingApprovals: activeRunApprovals.length > 0,
        isStalled: isWhipStalled,
      }),
    [activeRunEvents, activeRunApprovals.length, isWhipStalled]
  );

  const requestPreview = useMemo(() => {
    if (!inspectOpen) return null;
    const msgs = [
      ...session.messages.slice(-4).map((m) => ({ role: m.role, content: m.content })),
      ...(input.trim() ? [{ role: 'user' as const, content: input.trim() }] : []),
    ];
    return buildChatRequestSpec({
      config,
      model: session.model,
      protocol: session.protocol,
      messages: msgs.length > 0 ? msgs : [{ role: 'user', content: 'Hello gateway' }],
      sessionId: session.id,
      runId: 'run_preview',
      projectId: session.projectId,
      teamId: session.teamId,
      skills: session.skills,
      mcpServers: session.mcpServers,
      reasoningEffort: session.reasoningEffort,
      executionMode: session.executionMode,
      webSearch: getWebMode(session) !== 'off',
      deepResearch: getWebMode(session) === 'deep',
      cortexOff: session.cortexOff,
      redactSecrets: session.redactSecrets,
      maxContextChars: session.maxContextChars,
      temperature: session.temperature,
    });
  }, [inspectOpen, config, session, input]);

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
  const { tasks: projectTasks } = useProjectTasks(session.projectId);

  // Freeze task-reference full-thread scan while streaming tokens; refreshes when turn count changes or stream finishes
  const linkedTasksCacheRef = useRef<typeof projectTasks>([]);
  const linkedTasks = useMemo(() => {
    if (!session.projectId || projectTasks.length === 0) {
      linkedTasksCacheRef.current = [];
      return [];
    }
    if (isStreaming && linkedTasksCacheRef.current.length > 0) {
      return linkedTasksCacheRef.current;
    }
    const seen = new Set<string>();
    const result: typeof projectTasks = [];
    // 1. Direct task run session match
    for (const t of projectTasks) {
      if (t.session_id === session.id) {
        seen.add(t.id);
        result.push(t);
      }
    }
    // 2. Tasks mentioned in session title or completed messages (@KEY or [KEY])
    const scanMessages = isStreaming ? session.messages.slice(0, -1) : session.messages;
    const haystack = [
      session.title || '',
      ...scanMessages.map((m) => m.content || ''),
    ].join('\n');
    for (const t of projectTasks) {
      if (seen.has(t.id)) continue;
      if (haystack.includes(`@${t.key}`) || haystack.includes(`[${t.key}]`)) {
        seen.add(t.id);
        result.push(t);
      }
    }
    const sliced = result.slice(0, 6);
    linkedTasksCacheRef.current = sliced;
    return sliced;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.id, session.projectId, session.title, session.messages.length, isStreaming, projectTasks]);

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

      {linkedTasks.length > 0 && session.projectId && (
        <div className="shrink-0 px-3 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/55 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] shrink-0 mr-0.5">
            Tasks
          </span>
          {linkedTasks.map((t) => {
            const isDirect = t.session_id === session.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() =>
                  navigate(
                    `/tasks/${encodeURIComponent(session.projectId!)}?task=${encodeURIComponent(t.id)}`,
                    { flushSync: true }
                  )
                }
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] text-[11px] border transition-colors shrink-0 max-w-[280px] cursor-pointer ${
                  isDirect
                    ? 'bg-[var(--accent-secondary-soft)] border-[var(--accent-secondary)]/40 text-[var(--text-primary)] hover:border-[var(--accent-secondary)]'
                    : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
                title={`Open ${t.key} — ${t.title} (${TASK_STATUS_META[t.status]?.label || t.status})`}
              >
                <TaskStatusGlyph
                  status={t.status}
                  running={Boolean(t.active_run_id)}
                  size={11}
                />
                <span className="font-mono font-semibold shrink-0">{t.key}</span>
                <span className="truncate">{t.title}</span>
                <span className="text-[9.5px] font-mono text-[var(--text-muted)] shrink-0">
                  {TASK_STATUS_META[t.status]?.label || t.status}
                </span>
                <ArrowUpRight className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
              </button>
            );
          })}
        </div>
      )}

      <AnimatePresence initial={false}>
        {activityHistoryOpen && (
          <motion.div
            key="workspace-activity-history"
            className={activityExpanded ? 'flex-1 min-h-0 flex flex-col' : undefined}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{
              duration: appearance.motionPreset === 'reduced' ? 0.01 : 0.16,
              ease: [0.16, 1, 0.3, 1],
            }}
          >
            <Suspense fallback={null}>
              <SessionActivityHistoryPanel
                session={session}
                allSessions={allSessions}
                gatewaySessions={gatewaySessions}
                projectName={projectName || workspaceFiles?.displayTitle}
                onSelectSession={onSelectSession}
                onOpenGatewaySession={onOpenGatewaySession}
                expanded={activityExpanded}
                onToggleExpanded={() => setActivityExpanded((v) => !v)}
                onClose={() => {
                  setActivityExpanded(false);
                  setActivityHistoryOpen(false);
                  try {
                    localStorage.setItem('eay_workspace_activity_history_open_v1', '0');
                  } catch {
                    // Ignore storage restrictions
                  }
                }}
              />
            </Suspense>
          </motion.div>
        )}
      </AnimatePresence>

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

        {/* Queued follow-up messages waiting for current run to finish */}
        {currentQueue.length > 0 && (
          <div className={`w-full px-4 pb-1.5 ${effectiveContainerWidthClass}`}>
            <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80 overflow-hidden">
              <div className="flex items-center justify-between px-3 py-1 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 text-[10.5px] font-mono text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <ListOrdered className="w-3 h-3 text-[var(--accent-secondary)]" />
                  Queued ({currentQueue.length}) — sends automatically when current run finishes
                </span>
                <button
                  type="button"
                  onClick={() => setQueuedBySession((prev) => ({ ...prev, [session.id]: [] }))}
                  className="hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Clear
                </button>
              </div>
              <div className="divide-y divide-[var(--border-subtle)]/60 max-h-32 overflow-y-auto">
                {currentQueue.map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 text-[12px]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <CornerDownRight className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
                      <span className="text-[10px] font-mono text-[var(--text-muted)] shrink-0">
                        #{idx + 1}
                      </span>
                      <span className="text-[var(--text-primary)] truncate">
                        {item.text || `(${item.attachments.length} attachment)`}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleSendQueuedNow(item.id)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[5px] text-[10.5px] font-medium border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                        title="Stop current run and send this message now"
                      >
                        <Zap className="w-2.5 h-2.5 text-amber-400" />
                        Send now
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveQueued(item.id)}
                        className="p-0.5 text-[var(--text-muted)] hover:text-[var(--status-err)] cursor-pointer"
                        aria-label="Remove queued message"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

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

      {/* Request Inspector Modal */}
      {inspectOpen && requestPreview && (
        <Suspense fallback={null}>
          <RequestInspectorModal
            isOpen={inspectOpen}
            onClose={() => setInspectOpen(false)}
            requestPreview={requestPreview}
          />
        </Suspense>
      )}

      {/* Media & Multi-Protocol Studio Modal */}
      {mediaStudio.open && (
        <Suspense fallback={null}>
          <MediaStudioModal
            isOpen={mediaStudio.open}
            initialTab={mediaStudio.tab}
            initialText={mediaStudio.text}
            config={config}
            isConnected={health.status === 'ok'}
            onClose={() => setMediaStudio((prev) => ({ ...prev, open: false }))}
            onInsertText={(text) => {
              setInput((prev) => (prev ? `${prev}\n${text}` : text));
              textareaRef.current?.focus();
            }}
          />
        </Suspense>
      )}
    </div>
  );
};
