import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { useGateway } from '../../hooks/gateway/useGatewayConnection';
import { useApprovals, useSubagentTree, useTeams } from '../../hooks/gateway/gatewayQueries';
import { AnimatePresence, motion } from 'motion/react';
import { Terminal } from 'lucide-react';
import { FloatingQuestionPrompt } from '../ui/FloatingQuestionPrompt';
import {
  CanvasArtifact,
  GatewaySessionSummary,
  MessageAttachment,
  WorkspaceMessage,
  WorkspaceSession,
} from '../../types/gateway';
import { AppearancePreferences } from '../../types/theme';
import {
  answerApproval,
  buildChatRequestSpec,
  cancelSubagent,
} from '../../lib/gateway';
import { isApprovalActive } from '../../lib/agents/approvalTimer';
import { ChatStreamController, useChatStream } from '../../hooks/workspace/useChatStream';
import { useChatSoundEffects } from '../../hooks/workspace/useChatSoundEffects';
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
import { detectLanguage } from '../../lib/files/codeHighlighter';
import { isSupportedCsvFile, isSupportedImageFile } from '../../lib/files/filePreviewTypes';
import { useResizablePanel } from '../../hooks/ui/useResizablePanel';
import { ResizeHandle } from '../ui/ResizeHandle';
import { LOCAL_CANVAS_DEMO_HTML, computeRunLineageMaps } from './workspaceRunLineage';
import { WorkspaceTabBar } from './WorkspaceTabBar';
import { WorkspaceBannersAndUtilityBar } from './WorkspaceBannersAndUtilityBar';
import { SessionActivityHistoryPanel } from './SessionActivityHistoryPanel';
import { getWebMode } from '../../lib/workspace/webMode';

const RequestInspectorModal = lazy(() =>
  import('./RequestInspectorModal').then((m) => ({ default: m.RequestInspectorModal }))
);
const CanvasPanel = lazy(() =>
  import('./CanvasPanel').then((m) => ({ default: m.CanvasPanel }))
);
const MediaStudioModal = lazy(() =>
  import('./MediaStudioModal').then((m) => ({ default: m.MediaStudioModal }))
);
const FileEditorView = lazy(() =>
  import('../files/FileEditorView').then((m) => ({ default: m.FileEditorView }))
);
const IntegratedTerminalDrawer = lazy(() =>
  import('./IntegratedTerminalDrawer').then((m) => ({
    default: m.IntegratedTerminalDrawer,
  }))
);

interface WorkspaceViewProps {
  session: WorkspaceSession;
  allSessions?: WorkspaceSession[];
  gatewaySessions?: GatewaySessionSummary[];
  projectName?: string | null;
  appearance: AppearancePreferences;
  onUpdateAppearance?: (patch: Partial<AppearancePreferences>) => void;
  showCanvas: boolean;
  onToggleCanvas: (open: boolean) => void;
  onUpdateSession: (updater: (prev: WorkspaceSession) => WorkspaceSession) => void;
  onUpdateSessionById?: (
    sessionId: string,
    updater: (prev: WorkspaceSession) => WorkspaceSession
  ) => void;
  onSelectSession?: (sessionId: string) => void;
  onOpenGatewaySession?: (summary: GatewaySessionSummary) => void;
  onForkSession?: (options?: { upToMessageId?: string | null; upToCount?: number }) => void;
  onImportJsonSession?: (imported: WorkspaceSession) => void;
  chatStream?: ChatStreamController;
  onOpenGatewaySettings: () => void;
  pendingPrompt?: { id: number; prompt: string } | null;
  onConsumePendingPrompt?: () => void;
  workspaceFiles?: ProjectWorkspaceFilesController;
  onOpenFileInCanvas?: (artifact: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
  onSendFileToChat?: (payload: { prompt: string; title?: string }) => void;
}

export const WorkspaceView: React.FC<WorkspaceViewProps> = ({
  session,
  allSessions = [],
  gatewaySessions = [],
  projectName,
  appearance,
  onUpdateAppearance,
  showCanvas,
  onToggleCanvas,
  onUpdateSession,
  onUpdateSessionById,
  onSelectSession,
  onOpenGatewaySession,
  onForkSession,
  onImportJsonSession,
  chatStream,
  onOpenGatewaySettings,
  pendingPrompt,
  onConsumePendingPrompt,
  workspaceFiles,
  onOpenFileInCanvas,
  onSendFileToChat,
}) => {
  const { config, health, liveEvents } = useGateway();
  const { data: approvals = [], refetch: refetchApprovals } = useApprovals();
  const { data: subagentTree = [] } = useSubagentTree();
  const { data: teams = [] } = useTeams();
  const onRefreshApprovals = () => void refetchApprovals();
  const localChat = useChatStream(config, onUpdateSession, onUpdateSessionById);
  const chat = chatStream || localChat;
  const localStreaming = chat.isSessionStreaming(session.id);
  const localRunId = chat.getActiveRunId(session.id);

  useChatSoundEffects({
    sessionId: session.id,
    messages: session.messages,
    enabled: appearance.agentSoundOn ?? true,
    soundStyle: appearance.agentSoundStyle ?? 'ping',
  });

  // Also detect an active remote run on eay-gateway (e.g. after full page reload) so Stop stays live
  const remoteActiveRunId = useMemo(() => {
    const last = session.messages[session.messages.length - 1];
    if (!last || last.role !== 'assistant' || !last.runId || last.durationMs !== undefined || last.error) {
      return null;
    }
    const evs = liveEvents.filter((e) => e.run_id === last.runId);
    if (evs.length === 0) return null;
    const latestPhase = (evs[evs.length - 1].phase || '').toLowerCase();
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
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<MessageAttachment[]>([]);
  const [inspectOpen, setInspectOpen] = useState(false);
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [activityHistoryOpen, setActivityHistoryOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem('eay_workspace_activity_history_open_v1') === '1';
    } catch {
      return false;
    }
  });
  const [activityExpanded, setActivityExpanded] = useState(false);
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
  const canvasResize = useResizablePanel({
    storageKey: 'canvas',
    defaultSize: 520,
    min: 320,
    max: 860,
    edge: 'left',
  });
  const [mediaStudio, setMediaStudio] = useState<{
    open: boolean;
    tab: 'images' | 'tts' | 'transcribe' | 'protocols';
    text: string;
  }>({ open: false, tab: 'images', text: '' });
  const [copiedOriginCmd, setCopiedOriginCmd] = useState(false);
  const [scrubCount, setScrubCount] = useState<number | null>(null);
  const [hasDockedQuestion, setHasDockedQuestion] = useState(false);
  const [showComposerOverride, setShowComposerOverride] = useState(false);
  const [undoBuffer, setUndoBuffer] = useState<{
    sessionId: string;
    messages: WorkspaceMessage[];
    artifacts: CanvasArtifact[];
    activeArtifactId: string | null;
  } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const isScrubbing = scrubCount !== null && scrubCount < session.messages.length;
  const visibleMessages = useMemo(
    () => (isScrubbing ? session.messages.slice(0, scrubCount) : session.messages),
    [isScrubbing, scrubCount, session.messages]
  );

  // Reset scrubber, undo state, and composer override when switching threads
  useEffect(() => {
    setScrubCount(null);
    setUndoBuffer(null);
    setShowComposerOverride(false);
  }, [session.id]);

  useEffect(() => {
    if (!hasDockedQuestion) {
      setShowComposerOverride(false);
    }
  }, [hasDockedQuestion]);

  // Clamp scrubber if session messages shrink externally
  useEffect(() => {
    if (scrubCount !== null && scrubCount >= session.messages.length) {
      setScrubCount(null);
    }
  }, [scrubCount, session.messages.length]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [visibleMessages.length, isStreaming]);

  useEffect(() => {
    if (!textareaRef.current) return;
    textareaRef.current.style.height = 'auto';
    textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 180)}px`;
  }, [input]);

  // Inject prompt context coming from File Editor / Changes panel
  useEffect(() => {
    if (!pendingPrompt) return;
    setInput((prev) => (prev.trim() ? `${prev}\n\n${pendingPrompt.prompt}` : pendingPrompt.prompt));
    onConsumePendingPrompt?.();
    requestAnimationFrame(() => textareaRef.current?.focus());
  }, [pendingPrompt, onConsumePendingPrompt]);

  // Toggle integrated terminal drawer with Ctrl+`
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === '`') {
        e.preventDefault();
        setTerminalOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleOpenArtifact = (art: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => {
    const newId = `art_${Math.random().toString(36).slice(2, 9)}`;
    onUpdateSession((prev) => {
      const existing = prev.artifacts.find(
        (a) => a.title === art.title && a.content === art.content
      );
      if (existing) {
        return { ...prev, activeArtifactId: existing.id };
      }
      const next: CanvasArtifact = {
        ...art,
        id: newId,
        updatedAt: Date.now(),
      };
      return {
        ...prev,
        artifacts: [...prev.artifacts, next],
        activeArtifactId: next.id,
      };
    });
    onToggleCanvas(true);
  };

  const handlePinMessageToCanvas = (msg: WorkspaceMessage) => {
    const title =
      session.mode === 'research'
        ? `research-note-${session.artifacts.length + 1}.md`
        : `excerpt-${session.artifacts.length + 1}.md`;
    handleOpenArtifact({
      title,
      language: 'markdown',
      kind: 'markdown',
      content: msg.content,
    });
  };

  const handleSendArtifactToPrompt = (artifact: CanvasArtifact) => {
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
    workspaceFiles?.selectWorkspaceTab('chat');
    textareaRef.current?.focus();
  };

  const handleStop = () => {
    chat.stop(session.id);
    if (remoteActiveRunId) {
      void cancelSubagent(config, remoteActiveRunId).catch(() => {});
      // Also mark the in-flight assistant message as stopped locally so UI & sidebar clear immediately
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

  const handleSend = async (overridePrompt?: string) => {
    const promptText = (overridePrompt ?? input).trim();
    if ((!promptText && attachments.length === 0) || isStreaming) return;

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

    const sent = attachments;
    setInput('');
    setAttachments([]);
    await chat.send(session, baseMessages, promptText, sent);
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

  // Optional local preview demo when gateway is offline so users can evaluate the UI flow
  const handleRunLocalCanvasDemo = () => {
    handleOpenArtifact({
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

  const { eventsByRunId, subagentsByRunId, activeLineageIds } = useMemo(
    () => computeRunLineageMaps(liveEvents, subagentTree, session.messages, activeRunId),
    [liveEvents, subagentTree, session.messages, activeRunId]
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
  }, [activeRunId, activeLineageIds, session.messages]);

  // Persist live run events into msg.toolEvents so execution history survives page reloads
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

  const requestPreview = useMemo(() => {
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
      redactSecrets: session.redactSecrets,
      maxContextChars: session.maxContextChars,
      temperature: session.temperature,
    });
  }, [config, session, input]);

  const corsCommand = `eay-gateway --console-origin ${window.location.origin}`;

  const handleCopyCors = () => {
    navigator.clipboard.writeText(corsCommand);
    setCopiedOriginCmd(true);
    window.setTimeout(() => setCopiedOriginCmd(false), 1800);
  };

  const isTerminal = appearance.interfaceMode === 'terminal';
  const containerWidthClass = showCanvas
    ? 'max-w-2xl mx-auto'
    : appearance.chatWidth === 'narrow'
    ? 'max-w-2xl mx-auto'
    : appearance.chatWidth === 'wide'
    ? 'max-w-5xl mx-auto'
    : 'max-w-3xl mx-auto';

  const activeFileTab = useMemo(() => {
    if (!workspaceFiles || workspaceFiles.activeWorkspaceTab === 'chat') return null;
    return (
      workspaceFiles.openFiles.find((f) => f.path === workspaceFiles.activeWorkspaceTab) || null
    );
  }, [workspaceFiles]);

  const splitFileTab = useMemo(() => {
    if (!workspaceFiles?.splitFilePath) return null;
    if (activeFileTab && activeFileTab.path === workspaceFiles.splitFilePath) return null;
    return (
      workspaceFiles.openFiles.find((f) => f.path === workspaceFiles.splitFilePath) || null
    );
  }, [workspaceFiles, activeFileTab]);

  // Keep the right split stage cleanly focused: opening Canvas closes Split File, and vice versa
  const closeSplitFileRef = useRef(workspaceFiles?.closeSplitFile);
  closeSplitFileRef.current = workspaceFiles?.closeSplitFile;
  useEffect(() => {
    if (showCanvas && workspaceFiles?.splitFilePath) {
      closeSplitFileRef.current?.();
    }
  }, [showCanvas, workspaceFiles?.splitFilePath]);

  const handleSplitFileWithChat = (path: string) => {
    if (!workspaceFiles?.openFileInSplit) return;
    if (showCanvas) onToggleCanvas(false);
    void workspaceFiles.openFileInSplit(path);
  };

  const hasRightSplitPane = Boolean(splitFileTab || showCanvas);
  const effectiveContainerWidthClass = hasRightSplitPane
    ? 'max-w-2xl mx-auto'
    : containerWidthClass;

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
    onBranchFromSnapshot: onForkSession
      ? (targetCount) => {
          setScrubCount(null);
          onForkSession({ upToCount: targetCount });
        }
      : undefined,
    onUndoRevert: handleUndoRevert,
    onDismissUndo: () => setUndoBuffer(null),
  };

  return (
    <div className="flex-1 flex min-h-0 overflow-hidden">
      {/* Main workspace column: IDE Tab Bar + Chat OR Active File Tab */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[var(--bg-canvas)] workspace-canvas-surface">
        {workspaceFiles && (
          <WorkspaceTabBar
            sessionTitle={session.title}
            isStreaming={isStreaming}
            workspaceFiles={workspaceFiles}
            activeFileTab={activeFileTab}
            onSplitFile={workspaceFiles.openFileInSplit ? handleSplitFileWithChat : undefined}
          />
        )}

        {activeFileTab && workspaceFiles ? (
          <Suspense
            fallback={
              <div className="flex-1 flex items-center justify-center text-xs font-mono text-[var(--text-muted)]">
                Loading file…
              </div>
            }
          >
            <FileEditorView
              activeFile={activeFileTab}
              viewMode={
                workspaceFiles.fileViewModes[activeFileTab.path] ||
                (isSupportedImageFile(activeFileTab.path, activeFileTab.mimeType) ||
                isSupportedCsvFile(activeFileTab.path, activeFileTab.mimeType) ||
                detectLanguage(activeFileTab.path).previewKind === 'markdown'
                  ? 'preview'
                  : 'code')
              }
              onViewModeChange={(mode) => workspaceFiles.setFileViewMode(activeFileTab.path, mode)}
              changes={workspaceFiles.mergedChanges}
              projectName={workspaceFiles.displayTitle}
              dirs={workspaceFiles.dirs}
              onEnsureDirLoaded={workspaceFiles.ensureDirLoaded}
              onSelectFile={(path, preferDiff) =>
                void workspaceFiles.openFile(path, { preferDiff, activateTab: true })
              }
              onReloadFile={(path) => void workspaceFiles.reloadFile(path)}
              onUpdateDraft={workspaceFiles.updateDraft}
              onRevertDraft={workspaceFiles.revertDraft}
              onSaveFile={workspaceFiles.saveFile}
              onSplitWithChat={
                workspaceFiles.openFileInSplit
                  ? () => handleSplitFileWithChat(activeFileTab.path)
                  : undefined
              }
              onOpenInCanvas={onOpenFileInCanvas || handleOpenArtifact}
              onSendToChat={(payload) => {
                workspaceFiles.selectWorkspaceTab('chat');
                if (onSendFileToChat) {
                  onSendFileToChat(payload);
                } else {
                  setInput((prev) => (prev.trim() ? `${prev}\n\n${payload.prompt}` : payload.prompt));
                  requestAnimationFrame(() => textareaRef.current?.focus());
                }
              }}
            />
          </Suspense>
        ) : (
          <>
            <WorkspaceBannersAndUtilityBar
              health={health}
              config={config}
              copiedOriginCmd={copiedOriginCmd}
              onCopyCors={handleCopyCors}
              onOpenGatewaySettings={onOpenGatewaySettings}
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
              onForkSession={onForkSession}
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
              activityHistoryOpen={activityHistoryOpen}
              onToggleActivityHistory={toggleActivityHistory}
            />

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
                </motion.div>
              )}
            </AnimatePresence>

            {/* Chat area; hidden (kept mounted) while Activity fills the column. */}
            <div className={activityExpanded && activityHistoryOpen ? 'hidden' : 'contents'}>
            {/* Snapshot Top Bar (classic) OR slim active-scrub/undo strip (popover/rail/inline) */}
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
                activeRunEvents={activeRunEvents}
                eventsByRunId={eventsByRunId}
                subagentsByRunId={subagentsByRunId}
                activeRunApprovals={activeRunApprovals}
                activeTeam={activeTeam}
                onAnswerApproval={handleAnswerApproval}
                onRetryTurn={handleRetryTurn}
                onEditUserMessage={(id, next) => void handleEditUserMessage(id, next)}
                onBranchFromMessage={
                  onForkSession ? (messageId) => onForkSession({ upToMessageId: messageId }) : undefined
                }
                branchesByMessageId={branchesByMessageId}
                onSelectBranch={onSelectSession}
                onOpenGatewaySettings={onOpenGatewaySettings}
                onOpenFile={
                  workspaceFiles
                    ? (path, preferDiff) => {
                        void workspaceFiles.openFile(path, { preferDiff, activateTab: true });
                      }
                    : undefined
                }
                onApplyToFile={
                  workspaceFiles && (workspaceFiles.hasGatewayRoot || workspaceFiles.isLocalMode)
                    ? async ({ pathHint, code }) => {
                        const cleanHint = pathHint.trim().replace(/^['"`]|['"`]$/g, '');
                        const looksLikePath = cleanHint.length > 0 && (cleanHint.includes('/') || cleanHint.includes('.'));
                        const targetPath = looksLikePath
                          ? cleanHint
                          : workspaceFiles.activeWorkspaceTab !== 'chat'
                          ? workspaceFiles.activeWorkspaceTab
                          : workspaceFiles.openFiles[0]?.path || '';
                        if (!targetPath) {
                          emitToast('Open a project file first (or include a file path on the code block) to apply changes.', 'info');
                          return;
                        }
                        await workspaceFiles.openFile(targetPath, { preferDiff: true, activateTab: true });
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
                onOpenArtifact={handleOpenArtifact}
                onPinMessage={handlePinMessageToCanvas}
                onReadAloud={(text) => setMediaStudio({ open: true, tab: 'tts', text })}
                onRunLocalDemo={handleRunLocalCanvasDemo}
                battleUrl={config.battleUrl}
                gatewayUrl={config.baseUrl}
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

            {(!hasDockedQuestion || showComposerOverride) && (
              <Composer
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
          </>
        )}

        {/* Bottom Integrated Terminal Toggle Strip & Drawer */}
        {session.projectId && (
          <>
            {!terminalOpen ? (
              <div className="shrink-0 h-7 px-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between text-[11px]">
                <button
                  type="button"
                  onClick={() => setTerminalOpen(true)}
                  title="Open Integrated Terminal (Ctrl+`)"
                  className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-mono transition-colors"
                >
                  <Terminal className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Terminal</span>
                  <kbd className="px-1 py-0.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[9.5px] text-[var(--text-muted)]">
                    Ctrl+`
                  </kbd>
                </button>
                {workspaceFiles?.gitMeta?.branch && (
                  <span className="font-mono text-[10.5px] text-[var(--text-muted)] truncate">
                    {workspaceFiles.gitMeta.branch}
                    {workspaceFiles.mergedChanges.length > 0
                      ? ` · ${workspaceFiles.mergedChanges.length} change${workspaceFiles.mergedChanges.length === 1 ? '' : 's'}`
                      : ' · clean'}
                  </span>
                )}
              </div>
            ) : (
              <Suspense
                fallback={
                  <div className="h-[260px] shrink-0 border-t border-[var(--border-strong)] bg-[var(--bg-code)] flex items-center justify-center text-xs font-mono text-[var(--text-muted)]">
                    Loading Terminal…
                  </div>
                }
              >
                <IntegratedTerminalDrawer
                  config={config}
                  projectId={session.projectId}
                  projectName={workspaceFiles?.displayTitle}
                  hasGatewayRoot={workspaceFiles?.hasGatewayRoot}
                  onClose={() => setTerminalOpen(false)}
                  onSendToChat={(prompt) => {
                    workspaceFiles?.selectWorkspaceTab('chat');
                    setInput((prev) => (prev.trim() ? `${prev}\n\n${prompt}` : prompt));
                    requestAnimationFrame(() => textareaRef.current?.focus());
                  }}
                  onCommandComplete={() => {
                    workspaceFiles?.refreshAll();
                  }}
                />
              </Suspense>
            )}
          </>
        )}
      </div>

      {/* Unified Right Split Stage: either Live Project File beside Chat OR AI Canvas Scratchpad */}
      {hasRightSplitPane && (
        <div className="hidden lg:flex">
          <ResizeHandle
            orientation="vertical"
            isDragging={canvasResize.isDragging}
            {...canvasResize.handleProps}
            label={
              splitFileTab
                ? 'Resize split file pane (double-click to reset)'
                : 'Resize canvas panel (double-click to reset)'
            }
          />
        </div>
      )}
      <AnimatePresence initial={false}>
        {splitFileTab && workspaceFiles ? (
          <motion.div
            key="workspace-split-file-panel"
            initial={{ opacity: 0, x: 32 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 28 }}
            transition={
              canvasResize.isDragging
                ? { duration: 0 }
                : { type: 'spring', stiffness: 360, damping: 32 }
            }
            style={{ width: canvasResize.size }}
            className="fixed inset-0 z-30 lg:static lg:z-auto lg:shrink-0 flex flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-canvas)] max-w-full"
          >
            <Suspense
              fallback={
                <div className="flex-1 flex items-center justify-center text-xs font-mono text-[var(--text-muted)]">
                  Loading file…
                </div>
              }
            >
              <FileEditorView
                activeFile={splitFileTab}
                isSplitPane
                viewMode={
                  workspaceFiles.fileViewModes[splitFileTab.path] ||
                  (isSupportedImageFile(splitFileTab.path, splitFileTab.mimeType) ||
                  isSupportedCsvFile(splitFileTab.path, splitFileTab.mimeType) ||
                  detectLanguage(splitFileTab.path).previewKind === 'markdown'
                    ? 'preview'
                    : 'code')
                }
                onViewModeChange={(mode) =>
                  workspaceFiles.setFileViewMode(splitFileTab.path, mode)
                }
                changes={workspaceFiles.mergedChanges}
                projectName={workspaceFiles.displayTitle}
                dirs={workspaceFiles.dirs}
                onEnsureDirLoaded={workspaceFiles.ensureDirLoaded}
                onSelectFile={(path, preferDiff) =>
                  void workspaceFiles.openFileInSplit?.(path, { preferDiff })
                }
                onReloadFile={(path) => void workspaceFiles.reloadFile(path)}
                onUpdateDraft={workspaceFiles.updateDraft}
                onRevertDraft={workspaceFiles.revertDraft}
                onSaveFile={workspaceFiles.saveFile}
                onExpandFromSplit={() => {
                  const target = splitFileTab.path;
                  workspaceFiles.closeSplitFile?.();
                  workspaceFiles.selectWorkspaceTab(target);
                }}
                onCloseSplit={() => workspaceFiles.closeSplitFile?.()}
                onSendToChat={(payload) => {
                  workspaceFiles.selectWorkspaceTab('chat');
                  if (onSendFileToChat) {
                    onSendFileToChat(payload);
                  } else {
                    setInput((prev) =>
                      prev.trim() ? `${prev}\n\n${payload.prompt}` : payload.prompt
                    );
                    requestAnimationFrame(() => textareaRef.current?.focus());
                  }
                }}
              />
            </Suspense>
          </motion.div>
        ) : showCanvas ? (
          <motion.div
            key="workspace-canvas-panel"
            initial={{ opacity: 0, x: 32 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 28 }}
            transition={
              canvasResize.isDragging
                ? { duration: 0 }
                : { type: 'spring', stiffness: 360, damping: 32 }
            }
            style={{ width: canvasResize.size }}
            className="fixed inset-0 z-30 lg:static lg:z-auto lg:shrink-0 flex flex-col bg-[var(--bg-surface)] max-w-full"
          >
            <Suspense
              fallback={
                <div className="flex-1 flex items-center justify-center text-xs font-mono text-[var(--text-muted)]">
                  Loading Canvas…
                </div>
              }
            >
              <CanvasPanel
                mode={session.mode}
                artifacts={session.artifacts}
                activeArtifactId={session.activeArtifactId}
                onSelectArtifact={(id) =>
                  onUpdateSession((prev) => ({ ...prev, activeArtifactId: id }))
                }
                onCreateArtifact={handleOpenArtifact}
                onUpdateArtifact={(id, patch) =>
                  onUpdateSession((prev) => ({
                    ...prev,
                    artifacts: prev.artifacts.map((a) =>
                      a.id === id ? { ...a, ...patch, updatedAt: Date.now() } : a
                    ),
                  }))
                }
                onDeleteArtifact={(id) =>
                  onUpdateSession((prev) => {
                    const next = prev.artifacts.filter((a) => a.id !== id);
                    return {
                      ...prev,
                      artifacts: next,
                      activeArtifactId:
                        prev.activeArtifactId === id ? next[0]?.id || null : prev.activeArtifactId,
                    };
                  })
                }
                onSendArtifactToPrompt={handleSendArtifactToPrompt}
                onClose={() => onToggleCanvas(false)}
              />
            </Suspense>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Request Inspector Modal (lazy-loaded on demand) */}
      {inspectOpen && (
        <Suspense fallback={null}>
          <RequestInspectorModal
            isOpen={inspectOpen}
            onClose={() => setInspectOpen(false)}
            requestPreview={requestPreview}
          />
        </Suspense>
      )}

      {/* Media & Multi-Protocol Studio Modal (lazy-loaded on demand) */}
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
