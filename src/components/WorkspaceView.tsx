import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { useGateway } from '../hooks/useGatewayConnection';
import { useApprovals, useSubagentTree, useTeams } from '../hooks/gatewayQueries';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Check,
  Code2,
  Compass,
  Copy,
  MessageSquare,
  PenLine,
  ShieldAlert,
  Terminal,
  Wrench,
  X,
} from 'lucide-react';
import {
  CanvasArtifact,
  MessageAttachment,
  WorkspaceMessage,
  WorkspaceMode,
  WorkspaceSession,
} from '../types/gateway';
import { AppearancePreferences } from '../types/theme';
import {
  answerApproval,
  buildChatRequestSpec,
  cancelSubagent,
} from '../lib/gatewayClient';
import { approvalRemainingSeconds, isApprovalActive } from '../lib/approvalTimer';
import { ChatStreamController, useChatStream } from '../hooks/useChatStream';
import { MessageList } from './workspace/MessageList';
import { ChatBranchExportControls } from './workspace/ChatBranchExportControls';
import { Composer } from './workspace/Composer';
import {
  SessionScrubberBar,
  SessionSnapshotProps,
  SessionSnapshotRail,
  SessionSnapshotStatusBanner,
  SessionSnapshotUtilityControl,
} from './SessionScrubberBar';
import { ProjectWorkspaceFilesController } from '../hooks/useProjectWorkspaceFiles';
import { detectLanguage } from '../lib/codeHighlighter';
import { renderFileIcon } from '../lib/fileIcons';
import { isSupportedCsvFile } from './CSVPreview';
import { isSupportedImageFile } from './ImagePreview';
import { useResizablePanel } from '../hooks/useResizablePanel';
import { ResizeHandle } from './ui/ResizeHandle';

const CanvasPanel = lazy(() =>
  import('./CanvasPanel').then((m) => ({ default: m.CanvasPanel }))
);
const MediaStudioModal = lazy(() =>
  import('./MediaStudioModal').then((m) => ({ default: m.MediaStudioModal }))
);
const FileEditorView = lazy(() =>
  import('./FileEditorView').then((m) => ({ default: m.FileEditorView }))
);
const IntegratedTerminalDrawer = lazy(() =>
  import('./workspace/IntegratedTerminalDrawer').then((m) => ({
    default: m.IntegratedTerminalDrawer,
  }))
);

interface WorkspaceViewProps {
  session: WorkspaceSession;
  allSessions?: WorkspaceSession[];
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
  projectName,
  appearance,
  onUpdateAppearance,
  showCanvas,
  onToggleCanvas,
  onUpdateSession,
  onUpdateSessionById,
  onSelectSession,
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

  // Reset scrubber and undo state when switching threads
  useEffect(() => {
    setScrubCount(null);
    setUndoBuffer(null);
  }, [session.id]);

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
    const sampleHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <style>
      * { box-sizing: border-box; }
      body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #09090b; color: #f4f4f5; display: grid; place-items: center; min-height: 100vh; }
      .panel { width: 320px; padding: 24px; border: 1px solid #27272a; border-radius: 10px; background: #111114; }
      .label { font-size: 12px; color: #a1a1aa; margin-bottom: 8px; }
      .clock { font-family: ui-monospace, monospace; font-size: 48px; font-weight: 600; letter-spacing: -0.02em; margin: 8px 0 20px; }
      .row { display: flex; gap: 8px; }
      button { flex: 1; padding: 10px; border-radius: 6px; border: 1px solid #2e2e38; background: #18181c; color: #f4f4f5; font-weight: 500; cursor: pointer; }
      button.primary { background: #f4f4f5; color: #09090b; border-color: #f4f4f5; }
    </style>
  </head>
  <body>
    <div class="panel">
      <div class="label">Focus Session · 25 min</div>
      <div class="clock" id="t">25:00</div>
      <div class="row">
        <button class="primary" id="toggle">Start</button>
        <button id="reset">Reset</button>
      </div>
    </div>
    <script>
      let sec = 1500, timer = null;
      const el = document.getElementById('t');
      const btn = document.getElementById('toggle');
      const render = () => {
        const m = String(Math.floor(sec / 60)).padStart(2, '0');
        const s = String(sec % 60).padStart(2, '0');
        el.textContent = m + ':' + s;
      };
      btn.onclick = () => {
        if (timer) { clearInterval(timer); timer = null; btn.textContent = 'Start'; }
        else { timer = setInterval(() => { if (sec > 0) { sec--; render(); } }, 1000); btn.textContent = 'Pause'; }
      };
      document.getElementById('reset').onclick = () => { clearInterval(timer); timer = null; sec = 1500; btn.textContent = 'Start'; render(); };
    </script>
  </body>
</html>`;

    handleOpenArtifact({
      title: 'focus-timer.html',
      language: 'html',
      kind: 'html',
      content: sampleHtml,
    });
  };

  const activeTeam = useMemo(
    () => (session.teamId ? teams.find((t) => t.id === session.teamId) || null : null),
    [session.teamId, teams]
  );

  // Group live gateway events & subagent trees by each assistant message's runId (including child subagents)
  const { eventsByRunId, subagentsByRunId, activeLineageIds } = useMemo(() => {
    const evMap = new Map<string, typeof liveEvents>();
    const subMap = new Map<string, typeof subagentTree>();

    // Collect runIds present in this session + activeRunId
    const rootRunIds = new Set<string>();
    if (activeRunId) rootRunIds.add(activeRunId);
    for (const m of session.messages) {
      if (m.runId) rootRunIds.add(m.runId);
    }

    // Build parent -> children map from both subagentTree and liveEvents
    const childrenByParent = new Map<string, Set<string>>();
    const addLink = (parent: string | null | undefined, child: string | null | undefined) => {
      if (!parent || !child) return;
      const s = childrenByParent.get(parent) || new Set<string>();
      s.add(child);
      childrenByParent.set(parent, s);
    };

    const walkSub = (runs: typeof subagentTree) => {
      for (const r of runs) {
        addLink(r.parent_id, r.id);
        if (r.children?.length) {
          for (const c of r.children) addLink(r.id, c.id);
          walkSub(r.children);
        }
      }
    };
    walkSub(subagentTree);

    for (const ev of liveEvents) {
      const rid = ev.run_id || ev.id;
      addLink(ev.parent_id, rid);
    }

    const collectLineage = (rootId: string): Set<string> => {
      const ids = new Set<string>([rootId]);
      const queue = [rootId];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        const kids = childrenByParent.get(cur);
        if (!kids) continue;
        for (const k of kids) {
          if (!ids.has(k)) {
            ids.add(k);
            queue.push(k);
          }
        }
      }
      return ids;
    };

    // Index subagent tree nodes by parent_id or root id
    const findSubagentsFor = (lineage: Set<string>): typeof subagentTree => {
      const matched: typeof subagentTree = [];
      const seen = new Set<string>();
      const walk = (runs: typeof subagentTree) => {
        for (const r of runs) {
          if (seen.has(r.id)) continue;
          if (lineage.has(r.id) || (r.parent_id && lineage.has(r.parent_id))) {
            // If r itself is the root chat run, include its children as workers; otherwise include r
            if (r.id === activeRunId || rootRunIds.has(r.id)) {
              if (r.children?.length) {
                for (const c of r.children) {
                  if (!seen.has(c.id)) {
                    seen.add(c.id);
                    matched.push(c);
                  }
                }
              }
            } else {
              seen.add(r.id);
              matched.push(r);
            }
          } else if (r.children?.length) {
            walk(r.children);
          }
        }
      };
      walk(subagentTree);
      return matched;
    };

    let activeLineage = new Set<string>();

    for (const rootId of rootRunIds) {
      const lineage = collectLineage(rootId);
      if (rootId === activeRunId) activeLineage = lineage;

      // Chronological order (oldest -> newest)
      const matchedEvents = liveEvents
        .filter((ev) => {
          const rid = ev.run_id || ev.id;
          return Boolean(rid && lineage.has(rid));
        })
        .slice()
        .sort((a, b) => (a.ts || 0) - (b.ts || 0));

      if (matchedEvents.length > 0) evMap.set(rootId, matchedEvents);
      const subs = findSubagentsFor(lineage);
      if (subs.length > 0) subMap.set(rootId, subs);
    }

    return {
      eventsByRunId: evMap,
      subagentsByRunId: subMap,
      activeLineageIds: activeLineage,
    };
  }, [liveEvents, subagentTree, session.messages, activeRunId]);

  const activeRunEvents = useMemo(
    () => (activeRunId ? eventsByRunId.get(activeRunId) || [] : []),
    [eventsByRunId, activeRunId]
  );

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

  const openFileTabs = workspaceFiles?.openFiles ?? [];
  const activeFileTab = useMemo(() => {
    if (!workspaceFiles || workspaceFiles.activeWorkspaceTab === 'chat') return null;
    return (
      workspaceFiles.openFiles.find((f) => f.path === workspaceFiles.activeWorkspaceTab) || null
    );
  }, [workspaceFiles]);

  return (
    <div className="flex-1 flex min-h-0 overflow-hidden">
      {/* Main workspace column: IDE Tab Bar + Chat OR Active File Tab */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[var(--bg-canvas)] workspace-canvas-surface">
        {/* IDE Workspace Tab Bar (shown whenever at least 1 file tab is open) */}
        {workspaceFiles && openFileTabs.length > 0 && (
          <div
            role="tablist"
            aria-label="Workspace tabs"
            className="shrink-0 h-9 px-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center gap-1 overflow-x-auto"
          >
            {/* Pinned Chat Tab */}
            <button
              type="button"
              role="tab"
              aria-selected={!activeFileTab}
              onClick={() => workspaceFiles.selectWorkspaceTab('chat')}
              className={`h-7 px-2.5 rounded-[var(--radius-sm)] text-[11.5px] inline-flex items-center gap-1.5 transition-colors shrink-0 max-w-[190px] ${
                !activeFileTab
                  ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] font-medium border border-[var(--border-subtle)] shadow-2xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" />
              <span className="truncate">{session.title || 'Chat'}</span>
              {isStreaming && activeFileTab && (
                <span
                  title="Assistant streaming in Chat"
                  className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0"
                />
              )}
            </button>

            <span
              aria-hidden="true"
              className="h-4 w-px bg-[var(--border-subtle)] mx-0.5 shrink-0"
            />

            {/* Open Project File Tabs */}
            {openFileTabs.map((file) => {
              const isSelected = activeFileTab?.path === file.path;
              const fileName = file.path.split('/').pop() || file.path;
              const isDirty = !file.isBinary && file.draftContent !== file.diskContent;
              const chg = workspaceFiles.changeByPath.get(file.path);
              return (
                <div
                  key={file.path}
                  role="tab"
                  aria-selected={isSelected}
                  title={file.path}
                  onAuxClick={(e) => {
                    if (e.button === 1) {
                      e.preventDefault();
                      workspaceFiles.closeFileTab(file.path);
                    }
                  }}
                  className={`group h-7 pl-2.5 pr-1 rounded-[var(--radius-sm)] text-[11.5px] inline-flex items-center gap-1.5 transition-colors shrink-0 max-w-[210px] ${
                    isSelected
                      ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] font-medium border border-[var(--border-subtle)] shadow-2xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => workspaceFiles.selectWorkspaceTab(file.path)}
                    className="flex items-center gap-1.5 min-w-0 flex-1 text-left"
                  >
                    {renderFileIcon(file.path, 'w-3.5 h-3.5 shrink-0')}
                    <span className="truncate">{fileName}</span>
                    {isDirty ? (
                      <span title="Unsaved changes" className="text-[10px] text-amber-500 shrink-0">
                        ●
                      </span>
                    ) : chg ? (
                      <span
                        className={`font-mono text-[9.5px] font-semibold shrink-0 ${
                          chg.status === 'A'
                            ? 'text-emerald-500'
                            : chg.status === 'D'
                            ? 'text-red-400'
                            : 'text-amber-500'
                        }`}
                      >
                        {chg.status}
                      </span>
                    ) : null}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      workspaceFiles.closeFileTab(file.path);
                    }}
                    aria-label={`Close ${fileName}`}
                    className={`p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-opacity ${
                      isSelected ? 'opacity-80 hover:opacity-100' : 'opacity-0 group-hover:opacity-100'
                    }`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}

            {openFileTabs.length > 1 && (
              <button
                type="button"
                onClick={workspaceFiles.closeAllFileTabs}
                title="Close all file tabs"
                className="ml-auto px-2 h-6 rounded text-[10.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] shrink-0 whitespace-nowrap"
              >
                Close tabs
              </button>
            )}
          </div>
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
            {/* Disconnected / CORS helper strip (only when gateway isn't reachable) */}
            {health.status !== 'ok' && (
          <div className="px-5 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 min-w-0 text-[var(--text-secondary)]">
              <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">
                {health.status === 'cors_blocked'
                  ? `Gateway blocked browser origin ${window.location.origin}.`
                  : `Gateway unreachable at ${config.baseUrl}. Start eay-gateway locally to stream responses.`}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyCors}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono text-[11px] text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap"
              >
                {copiedOriginCmd ? (
                  <Check className="w-3 h-3 text-emerald-400" />
                ) : (
                  <Copy className="w-3 h-3 text-[var(--text-muted)]" />
                )}
                <span>{copiedOriginCmd ? 'Copied launch cmd' : 'Copy --console-origin cmd'}</span>
              </button>
              <button
                type="button"
                onClick={onOpenGatewaySettings}
                className="px-2.5 py-1 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap"
              >
                Configure
              </button>
            </div>
          </div>
        )}

        {/* Inline pending tool approval banner if any */}
        {activeRunApprovals.length > 0 && (
          <div className="px-5 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2">
            {activeRunApprovals.map((app) => (
              <div
                key={app.id}
                className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="font-medium text-[var(--text-primary)]">
                    Approval required:
                  </span>
                  <code className="font-mono text-[var(--text-secondary)] truncate">
                    {app.tool}
                  </code>
                  {app.agent && (
                    <span className="text-[var(--text-muted)]">· {app.agent}</span>
                  )}
                  {(() => {
                    const rem = approvalRemainingSeconds(app, nowMs);
                    return rem !== null ? (
                      <span
                        className={`px-1.5 py-0.5 rounded font-mono text-[10px] tabular-nums shrink-0 ${
                          rem <= 15
                            ? 'bg-red-500/20 text-red-300 animate-pulse'
                            : 'bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        {rem}s left
                      </span>
                    ) : null;
                  })()}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      await answerApproval(config, app.id, false).catch(() => {});
                      onRefreshApprovals();
                    }}
                    className="px-3 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-red-400 transition-colors"
                  >
                    Deny
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await answerApproval(config, app.id, true).catch(() => {});
                      onRefreshApprovals();
                    }}
                    className="px-3 py-1.5 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] font-medium hover:opacity-90 transition-opacity"
                  >
                    Approve
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Slim Chat Utility Bar: Quick Mode Switcher + Token Usage + Export Markdown */}
        <div className="px-5 py-1.5 border-b border-[var(--border-subtle)]/70 bg-[var(--bg-canvas)]/70 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
            {(
              [
                { id: 'vibe', label: 'Code', icon: Code2 },
                { id: 'research', label: 'Research', icon: Compass },
                { id: 'writing', label: 'Writing', icon: PenLine },
                { id: 'general', label: 'Chat', icon: MessageSquare },
              ] as Array<{ id: WorkspaceMode; label: string; icon: React.ComponentType<{ className?: string }> }>
            ).map((m) => {
              const Icon = m.icon;
              const active = session.mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onUpdateSession((prev) => ({ ...prev, mode: m.id }))}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] text-[var(--text-muted)]">
            {sessionTokenStats.total > 0 && (
              <span
                title={`Prompt: ${sessionTokenStats.prompt.toLocaleString()} · Completion: ${sessionTokenStats.completion.toLocaleString()}`}
                className="px-2 py-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] tabular-nums"
              >
                {sessionTokenStats.total >= 1000
                  ? `${(sessionTokenStats.total / 1000).toFixed(1)}K`
                  : sessionTokenStats.total}{' '}
                tok
              </span>
            )}
            {(() => {
              const snapshotLayout = appearance.snapshotLayout || 'popover';
              if (snapshotLayout !== 'popover' && snapshotLayout !== 'inline') return null;
              const sharedProps: SessionSnapshotProps = {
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
              return <SessionSnapshotUtilityControl {...sharedProps} />;
            })()}
            <ChatBranchExportControls
              session={session}
              allSessions={allSessions}
              projectName={projectName || workspaceFiles?.displayTitle}
              disabled={isStreaming}
              onSelectSession={onSelectSession}
              onForkSession={onForkSession}
              onImportJsonSession={onImportJsonSession}
            />
          </div>
        </div>

        {/* Snapshot Top Bar (classic) OR slim active-scrub/undo strip (popover/rail/inline) */}
        {(() => {
          const snapshotLayout = appearance.snapshotLayout || 'popover';
          const sharedProps: SessionSnapshotProps = {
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
          return snapshotLayout === 'top' ? (
            <SessionScrubberBar {...sharedProps} />
          ) : (
            <SessionSnapshotStatusBanner {...sharedProps} />
          );
        })()}

        <div className="flex-1 flex min-h-0 overflow-hidden">
          <MessageList
            session={session}
            visibleMessages={visibleMessages}
            isStreaming={isStreaming}
            isScrubbing={isScrubbing}
            isTerminal={isTerminal}
            containerWidthClass={containerWidthClass}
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
          {(appearance.snapshotLayout || 'popover') === 'rail' && (
            <SessionSnapshotRail
              messages={session.messages}
              scrubCount={scrubCount}
              disabled={isStreaming}
              isTerminal={isTerminal}
              canUndoRevert={Boolean(undoBuffer && undoBuffer.sessionId === session.id)}
              undoMessageCount={undoBuffer?.messages.length || 0}
              layout="rail"
              onLayoutChange={
                onUpdateAppearance
                  ? (next) => onUpdateAppearance({ snapshotLayout: next })
                  : undefined
              }
              onScrubChange={setScrubCount}
              onRevertToSnapshot={handleRevertToSnapshot}
              onBranchFromSnapshot={
                onForkSession
                  ? (targetCount) => {
                      setScrubCount(null);
                      onForkSession({ upToCount: targetCount });
                    }
                  : undefined
              }
              onUndoRevert={handleUndoRevert}
              onDismissUndo={() => setUndoBuffer(null)}
            />
          )}
        </div>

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
          containerWidthClass={containerWidthClass}
          onSend={() => handleSend()}
          onStop={handleStop}
          onOpenInspector={() => setInspectOpen(true)}
          onOpenMedia={(tab = 'images') => setMediaStudio({ open: true, tab, text: '' })}
          battleUrl={config.battleUrl}
          gatewayUrl={config.baseUrl}
          gatewayConfig={config}
          workspaceFiles={workspaceFiles}
        />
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

      {/* Right Split Canvas (smooth slide-in panel + resizable handle) */}
      {showCanvas && (
        <div className="hidden lg:flex">
          <ResizeHandle
            orientation="vertical"
            isDragging={canvasResize.isDragging}
            {...canvasResize.handleProps}
            label="Resize canvas panel (double-click to reset)"
          />
        </div>
      )}
      <AnimatePresence initial={false}>
        {showCanvas && (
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
        )}
      </AnimatePresence>

      {/* Request Inspector Modal */}
      <AnimatePresence>
        {inspectOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[3px] p-4"
            onClick={() => setInspectOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[82vh] flex flex-col rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] overflow-hidden shadow-2xl"
            >
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-subtle)]">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Wrench className="w-4 h-4 text-[var(--text-secondary)]" />
                  <span>Gateway Request Inspector</span>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectOpen(false)}
                  className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs font-mono">
                <div>
                  <div className="text-[var(--text-muted)] mb-1">Endpoint</div>
                  <div className="p-2.5 rounded-[var(--radius-sm)] bg-[var(--bg-code)] border border-[var(--border-subtle)]">
                    POST {requestPreview.url}
                  </div>
                </div>
                <div>
                  <div className="text-[var(--text-muted)] mb-1">Headers</div>
                  <pre className="p-3 rounded-[var(--radius-sm)] bg-[var(--bg-code)] border border-[var(--border-subtle)] overflow-x-auto m-0">
                    {JSON.stringify(requestPreview.headers, null, 2)}
                  </pre>
                </div>
                <div>
                  <div className="text-[var(--text-muted)] mb-1">JSON Body</div>
                  <pre className="p-3 rounded-[var(--radius-sm)] bg-[var(--bg-code)] border border-[var(--border-subtle)] overflow-x-auto m-0">
                    {JSON.stringify(requestPreview.body, null, 2)}
                  </pre>
                </div>
              </div>
              <div className="px-5 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex justify-between items-center text-xs">
                <span className="text-[var(--text-muted)]">
                  Exact request sent to your eay-gateway daemon
                </span>
                <button
                  type="button"
                  onClick={() => setInspectOpen(false)}
                  className="px-3.5 py-1.5 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] font-medium"
                >
                  Done
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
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
