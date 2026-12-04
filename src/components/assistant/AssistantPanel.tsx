import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Check,
  Copy,
  History,
  Layers,
  Lightbulb,
  Loader2,
  Palette,
  Plus,
  RotateCcw,
  Server,
  Settings2,
  Sparkles,
  Square,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { useGateway } from '../../hooks/gateway/useGatewayConnection';
import { useAssistantSettings } from '../../hooks/gateway/gatewayQueries';
import {
  answerApproval,
  deleteWorkspaceSession,
  listAssistantThreads,
  saveAssistantThread,
  streamChatCompletion,
} from '../../lib/gateway';
import {
  ASSISTANT_AGENT_MODEL,
  AssistantMessage,
  AssistantThread,
  AssistantToolStep,
  UiContext,
  buildAssistantExplorePrompts,
  buildAssistantMessages,
  buildAssistantQuickPrompts,
  deriveAssistantTitle,
  extractAssistantRunSteps,
  newAssistantThread,
  sortAssistantThreads,
} from '../../lib/workspace/assistantThread';
import type { GatewayApproval, GatewayEvent } from '../../types/gateway';
import type { MotionPreset } from '../../types/theme';
import { MarkdownRenderer } from '../ui/MarkdownRenderer';
import { COPILOT_NAME, EyaCharacter, EyaMood } from './EyaCharacter';
import type { AssistantLiveState } from './Eya';
import {
  analyzeChatSentiment,
  detectChatGesture,
  reactionForSentiment,
  type EyaGesture,
  type EyaReaction,
  type EyaSentiment,
} from '../../lib/workspace/eyaReactions';
import { AssistantHistoryDrawer } from './AssistantHistoryDrawer';
import { AssistantApprovalCard } from './AssistantApprovalCard';
import { AssistantModelPicker } from './AssistantModelPicker';

export interface AssistantPanelProps {
  open: boolean;
  onClose: () => void;
  uiContext: UiContext;
  approvals: GatewayApproval[];
  onApprovalAnswered: () => void;
  onOpenSettings: () => void;
  liveEvents?: GatewayEvent[];
  isAscii?: boolean;
  motionPreset?: MotionPreset;
  /** Publishes live streaming/mood/activity state for external companions like sidebar Eya */
  onStateChange?: (state: AssistantLiveState) => void;
}

const WIDTH_STORAGE_KEY = 'eay_assistant_width_v1';
const DEFAULT_WIDTH = 420;
const MIN_WIDTH = 340;
const MAX_WIDTH = 680;

const MODE_LABELS: Record<string, string> = {
  read_only: 'Read only',
  standard: 'Standard',
  god: 'God mode',
};

const PAGE_LABELS: Record<string, string> = {
  workspace: 'Workspace',
  projects: 'Project Details',
  tasks: 'Tasks',
  agents: 'Agents & Teams',
  activity: 'Agent Tree',
  skills: 'Skills',
  mcp: 'MCP Servers',
  github: 'GitHub',
  gateway: 'Gateway',
};

const msgId = () => `m-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

function loadSavedWidth(): number {
  try {
    const raw = Number(localStorage.getItem(WIDTH_STORAGE_KEY));
    if (Number.isFinite(raw) && raw >= MIN_WIDTH && raw <= MAX_WIDTH) return raw;
  } catch {
    // ignore storage errors
  }
  return DEFAULT_WIDTH;
}

function formatMessageTime(ts: number): string {
  if (!ts) return '';
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDuration(ms?: number): string {
  if (!ms || ms < 100) return '';
  return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`;
}

const ToolStepsList: React.FC<{ steps: AssistantToolStep[]; active: boolean }> = ({ steps, active }) => {
  if (steps.length === 0) return null;
  return (
    <div className="mb-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 divide-y divide-[var(--border-subtle)]/70">
      {steps.map((step) => (
        <div
          key={step.id}
          className="px-2.5 py-1.5 flex items-center gap-2 text-[11px] font-mono"
        >
          {step.status === 'running' && active ? (
            <Loader2 className="w-3 h-3 text-[var(--accent)] animate-spin shrink-0" />
          ) : step.status === 'error' ? (
            <AlertCircle className="w-3 h-3 text-[var(--status-err)] shrink-0" />
          ) : step.kind === 'ui_action' ? (
            <Zap className="w-3 h-3 text-[var(--accent)] shrink-0" />
          ) : (
            <Wrench className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
          )}
          <span className="text-[var(--text-primary)] truncate">{step.label}</span>
          {step.detail && (
            <span className="text-[var(--text-muted)] truncate ml-auto max-w-[48%]">
              {step.detail}
            </span>
          )}
        </div>
      ))}
    </div>
  );
};

/** Global right-side drawer for the Workspace Assistant (`agent/eay-assistant`). */
export const AssistantPanel: React.FC<AssistantPanelProps> = ({
  open,
  onClose,
  uiContext,
  approvals,
  onApprovalAnswered,
  onOpenSettings,
  liveEvents: propLiveEvents,
  isAscii = false,
  motionPreset = 'smooth',
  onStateChange,
}) => {
  const gw = useGateway();
  const { config, isConnected } = gw;
  const liveEvents = propLiveEvents ?? gw.liveEvents;
  const { data: settings } = useAssistantSettings();

  const [threads, setThreads] = useState<AssistantThread[]>([]);
  const [thread, setThread] = useState<AssistantThread>(() => newAssistantThread());
  const [historyOpen, setHistoryOpen] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [justCompleted, setJustCompleted] = useState(false);
  const [justAnsweredId, setJustAnsweredId] = useState<string | null>(null);
  const [submitPulseNonce, setSubmitPulseNonce] = useState(0);
  const [templateTab, setTemplateTab] = useState<'suggested' | 'explore'>('suggested');
  const [sentiment, setSentiment] = useState<EyaSentiment>('neutral');
  const [reaction, setReaction] = useState<{ kind: EyaReaction; nonce: number } | null>(null);
  const [gesture, setGesture] = useState<{ kind: EyaGesture; nonce: number } | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [panelWidth, setPanelWidth] = useState<number>(loadSavedWidth);
  const [resizing, setResizing] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const happyTimerRef = useRef<number | null>(null);
  const answeredTimerRef = useRef<number | null>(null);
  const reactionTimerRef = useRef<number | null>(null);
  const gestureTimerRef = useRef<number | null>(null);
  const lastStreamGestureRef = useRef<EyaGesture | null>(null);
  const prevErrorStepCountRef = useRef(0);
  const streamWincedRef = useRef(false);
  const runIdRef = useRef<string | null>(null);
  const loadedRef = useRef(false);
  const nearBottomRef = useRef(true);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const liveStepsRef = useRef<AssistantToolStep[]>([]);

  const reducedMotion = motionPreset === 'reduced';

  // Load saved threads from gateway on first open
  useEffect(() => {
    if (!open || !isConnected || loadedRef.current) return;
    loadedRef.current = true;
    listAssistantThreads(config)
      .then((all) => {
        const sorted = sortAssistantThreads(all);
        setThreads(sorted);
        if (sorted[0]) setThread(sorted[0]);
      })
      .catch(() => {});
  }, [open, isConnected, config]);

  // Focus composer when opened
  useEffect(() => {
    if (open && !historyOpen) {
      const id = window.setTimeout(() => inputRef.current?.focus(), 60);
      return () => window.clearTimeout(id);
    }
  }, [open, historyOpen]);

  // Close history overlay or drawer on Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      if (historyOpen) {
        setHistoryOpen(false);
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, historyOpen, onClose]);

  useEffect(() => {
    return () => {
      if (happyTimerRef.current !== null) window.clearTimeout(happyTimerRef.current);
    };
  }, []);

  // Auto-resize composer textarea up to 140px
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [input, open]);

  const triggerReaction = useCallback((kind: EyaReaction, nextSentiment?: EyaSentiment) => {
    if (nextSentiment) setSentiment(nextSentiment);
    setReaction((prev) => ({ kind, nonce: (prev?.nonce ?? 0) + 1 }));
    if (reactionTimerRef.current !== null) window.clearTimeout(reactionTimerRef.current);
    reactionTimerRef.current = window.setTimeout(() => {
      setReaction(null);
    }, 1600);
  }, []);

  const triggerGesture = useCallback((kind: EyaGesture, durationMs = 4600) => {
    setGesture((prev) => ({ kind, nonce: (prev?.nonce ?? 0) + 1 }));
    if (gestureTimerRef.current !== null) window.clearTimeout(gestureTimerRef.current);
    gestureTimerRef.current = window.setTimeout(() => {
      setGesture(null);
    }, durationMs);
  }, []);

  useEffect(() => {
    return () => {
      if (happyTimerRef.current !== null) window.clearTimeout(happyTimerRef.current);
      if (answeredTimerRef.current !== null) window.clearTimeout(answeredTimerRef.current);
      if (reactionTimerRef.current !== null) window.clearTimeout(reactionTimerRef.current);
      if (gestureTimerRef.current !== null) window.clearTimeout(gestureTimerRef.current);
    };
  }, []);

  // Extract live tool/UI-action steps for the current streaming run
  const liveRunSteps = useMemo(
    () => (busy ? extractAssistantRunSteps(liveEvents, activeRunId) : []),
    [busy, liveEvents, activeRunId]
  );
  liveStepsRef.current = liveRunSteps;

  // Wince immediately when a tool step in the live assistant run fails
  useEffect(() => {
    const errorCount = liveRunSteps.filter((s) => s.status === 'error').length;
    if (errorCount > prevErrorStepCountRef.current) {
      triggerReaction('wince', 'error');
    }
    prevErrorStepCountRef.current = errorCount;
  }, [liveRunSteps, triggerReaction]);

  // Smart auto-scroll when near bottom
  const lastMsgContentLen = thread.messages[thread.messages.length - 1]?.content.length ?? 0;
  useEffect(() => {
    if (nearBottomRef.current) {
      endRef.current?.scrollIntoView?.({ block: 'end' });
    }
  }, [thread.messages.length, lastMsgContentLen, busy, liveRunSteps.length]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const isNear = distFromBottom < 72;
    nearBottomRef.current = isNear;
    setShowScrollBottom(!isNear && thread.messages.length > 0);
  };

  const scrollToLatest = () => {
    nearBottomRef.current = true;
    setShowScrollBottom(false);
    endRef.current?.scrollIntoView?.({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'end' });
  };

  // Drag left border to resize drawer width on desktop
  const handleStartResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    setResizing(true);
    const startX = e.clientX;
    const startWidth = panelWidth;

    const onMove = (ev: PointerEvent) => {
      const next = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, startWidth + (startX - ev.clientX)));
      setPanelWidth(next);
    };
    const onUp = () => {
      setResizing(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      try {
        localStorage.setItem(WIDTH_STORAGE_KEY, String(Math.round(panelWidth)));
      } catch {
        // ignore storage errors
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Persist width after resize settles
  useEffect(() => {
    if (resizing) return;
    try {
      localStorage.setItem(WIDTH_STORAGE_KEY, String(Math.round(panelWidth)));
    } catch {
      // ignore storage errors
    }
  }, [panelWidth, resizing]);

  const persist = useCallback(
    (saved: AssistantThread) => {
      setThreads((prev) => {
        const next = [saved, ...prev.filter((item) => item.id !== saved.id)];
        return next.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      });
      void saveAssistantThread(config, saved).catch(() => {});
    },
    [config]
  );

  const runPrompt = useCallback(
    async (rawText: string, baseThread: AssistantThread) => {
      const text = rawText.trim();
      if (!text || busy || !isConnected) return;

      setInput('');
      setError('');
      setHistoryOpen(false);
      setSubmitPulseNonce((n) => n + 1);
      nearBottomRef.current = true;

      // Immediately react to keyword gestures in the user's submitted prompt (e.g. "idea" -> lightbulb, "cool" -> sunglasses)
      const promptGesture = detectChatGesture(text);
      if (promptGesture) {
        triggerGesture(promptGesture);
      }

      const startedAt = Date.now();
      const user: AssistantMessage = {
        id: msgId(),
        role: 'user',
        content: text,
        createdAt: startedAt,
      };
      const reply: AssistantMessage = {
        id: msgId(),
        role: 'assistant',
        content: '',
        createdAt: startedAt,
      };

      const nextTitle =
        baseThread.messages.length === 0 || baseThread.title === 'Workspace Assistant'
          ? deriveAssistantTitle(text)
          : baseThread.title;

      const withUser: AssistantThread = {
        ...baseThread,
        title: nextTitle,
        messages: [...baseThread.messages, user],
        updatedAt: startedAt,
      };

      setThread({ ...withUser, messages: [...withUser.messages, reply] });

      const controller = new AbortController();
      const nextRunId = `assistant-run-${startedAt}`;
      abortRef.current = controller;
      runIdRef.current = nextRunId;
      streamWincedRef.current = false;
      lastStreamGestureRef.current = promptGesture;
      prevErrorStepCountRef.current = 0;
      setSentiment('neutral');
      setActiveRunId(nextRunId);
      setBusy(true);

      let content = '';
      let hadStreamError = false;
      try {
        await streamChatCompletion({
          config,
          model: ASSISTANT_AGENT_MODEL,
          messages: buildAssistantMessages(withUser, uiContext),
          sessionId: withUser.id,
          runId: nextRunId,
          // The agent's own skills/policy apply; no extra skill catalog in this panel.
          skills: ['none'],
          signal: controller.signal,
          onToken: (d) => {
            if (!d.content) return;
            content += d.content;
            // Trigger context-sensitive gesture accessories live as keywords stream in
            const streamGesture = detectChatGesture(content);
            if (streamGesture && streamGesture !== lastStreamGestureRef.current) {
              lastStreamGestureRef.current = streamGesture;
              triggerGesture(streamGesture);
            }
            // React early if an error/failure appears mid-stream
            if (!streamWincedRef.current && content.length >= 16) {
              const midSentiment = analyzeChatSentiment(content);
              if (midSentiment === 'error') {
                streamWincedRef.current = true;
                triggerReaction('wince', 'error');
              }
            }
            setThread((t) => ({
              ...t,
              messages: t.messages.map((m) => (m.id === reply.id ? { ...m, content } : m)),
            }));
          },
        });
      } catch (e) {
        if (!controller.signal.aborted) {
          hadStreamError = true;
          setError(e instanceof Error ? e.message : String(e));
          triggerReaction('wince', 'error');
        }
      } finally {
        const finishedAt = Date.now();
        const completedSteps: AssistantToolStep[] = liveStepsRef.current.map((s) =>
          s.status === 'running' ? { ...s, status: 'done' } : s
        );
        setBusy(false);
        setActiveRunId(null);
        abortRef.current = null;

        const final: AssistantThread = {
          ...withUser,
          messages: content
            ? [
                ...withUser.messages,
                {
                  ...reply,
                  content,
                  durationMs: finishedAt - startedAt,
                  ...(completedSteps.length > 0 ? { toolSteps: completedSteps } : {}),
                },
              ]
            : withUser.messages,
          updatedAt: finishedAt,
        };
        setThread(final);
        persist(final);

        if (content && !controller.signal.aborted && !hadStreamError) {
          const finalGesture = detectChatGesture(content);
          if (finalGesture) {
            triggerGesture(finalGesture, 4800);
          }

          const finalSentiment = analyzeChatSentiment(content);
          setSentiment(finalSentiment);
          const nextReaction = reactionForSentiment(finalSentiment);
          if (nextReaction) {
            triggerReaction(nextReaction, finalSentiment);
          }

          // Highlight the newly landed answer with a smooth completion reveal
          setJustAnsweredId(reply.id);
          if (answeredTimerRef.current !== null) window.clearTimeout(answeredTimerRef.current);
          answeredTimerRef.current = window.setTimeout(() => {
            setJustAnsweredId((cur) => (cur === reply.id ? null : cur));
          }, 2400);

          if (finalSentiment !== 'error') {
            setJustCompleted(true);
            if (happyTimerRef.current !== null) window.clearTimeout(happyTimerRef.current);
            happyTimerRef.current = window.setTimeout(() => setJustCompleted(false), 3200);
          }
        }
      }
    },
    [busy, config, isConnected, persist, triggerGesture, triggerReaction, uiContext]
  );

  const send = () => void runPrompt(input, thread);

  const retryLastTurn = () => {
    if (busy || !isConnected) return;
    const msgs = thread.messages;
    if (msgs.length === 0) return;

    // Find the last user prompt and rewind right before it
    let lastUserIdx = -1;
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i].role === 'user') {
        lastUserIdx = i;
        break;
      }
    }
    if (lastUserIdx === -1) return;
    const promptText = msgs[lastUserIdx].content;
    const rewound: AssistantThread = {
      ...thread,
      messages: msgs.slice(0, lastUserIdx),
      updatedAt: Date.now(),
    };
    void runPrompt(promptText, rewound);
  };

  const newChat = () => {
    abortRef.current?.abort();
    setBusy(false);
    setActiveRunId(null);
    setThread(newAssistantThread());
    setError('');
    setHistoryOpen(false);
    inputRef.current?.focus();
  };

  const handleDeleteThread = (threadId: string) => {
    setThreads((prev) => prev.filter((item) => item.id !== threadId));
    if (thread.id === threadId) {
      setThread(newAssistantThread());
      setError('');
    }
    void deleteWorkspaceSession(config, threadId).catch(() => {});
  };

  const handleCopyMessage = (id: string, text: string) => {
    void navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => {
      setCopiedId((cur) => (cur === id ? null : cur));
    }, 1500);
  };

  // Approvals for this panel's current run (the assistant asks before changes).
  const pending = approvals.filter(
    (a) => a.agent === 'eay-assistant' || (runIdRef.current && a.run_id === runIdRef.current)
  );

  const quickPrompts = useMemo(() => buildAssistantQuickPrompts(uiContext), [uiContext]);
  const explorePrompts = useMemo(() => buildAssistantExplorePrompts(uiContext), [uiContext]);
  const visibleTemplates = templateTab === 'suggested' ? quickPrompts : explorePrompts;

  const activeThemeLabel = useMemo(
    () => uiContext.themes.find((t) => t.id === uiContext.theme)?.name || uiContext.theme,
    [uiContext.themes, uiContext.theme]
  );

  const eyaMood: EyaMood = !isConnected
    ? 'offline'
    : error
    ? 'error'
    : pending.length > 0
    ? 'approval'
    : busy
    ? 'thinking'
    : justCompleted
    ? 'happy'
    : input.trim().length > 0
    ? 'listening'
    : 'idle';

  const activeToolLabel = useMemo(() => {
    const running = [...liveRunSteps].reverse().find((s) => s.status === 'running');
    return running?.label;
  }, [liveRunSteps]);

  const isListening = input.trim().length > 0;
  const pendingCount = pending.length;

  useEffect(() => {
    onStateChange?.({
      mood: eyaMood,
      streaming: busy,
      listening: isListening,
      justCompleted,
      pendingApprovalsCount: pendingCount,
      error,
      activeToolLabel,
      sentiment,
      reaction: reaction?.kind ?? null,
      reactionNonce: reaction?.nonce ?? 0,
      gesture: gesture?.kind ?? null,
      gestureNonce: gesture?.nonce ?? 0,
      lastActivityAt: Date.now(),
    });
  }, [
    onStateChange,
    eyaMood,
    busy,
    isListening,
    justCompleted,
    pendingCount,
    error,
    activeToolLabel,
    sentiment,
    reaction,
    gesture,
  ]);

  const subtitleParts: string[] = ['Copilot'];
  if (!isConnected) {
    subtitleParts.push('Offline');
  } else if (settings) {
    subtitleParts.push(MODE_LABELS[settings.mode] || settings.mode);
    if (settings.model) subtitleParts.push(settings.model);
  } else {
    subtitleParts.push('Connected');
  }

  const iconBtn =
    'p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer';

  const lastMessageId = thread.messages[thread.messages.length - 1]?.id;

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Mobile backdrop scrim */}
          <motion.div
            key="assistant-mobile-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0.01 : 0.16 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/40 sm:hidden"
            aria-hidden="true"
          />

          <motion.aside
            key="assistant-drawer"
            aria-label="Workspace Assistant"
            initial={{ x: '100%', opacity: 0.5 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: '100%', opacity: 0.4 }}
            transition={{
              duration: reducedMotion ? 0.01 : 0.2,
              ease: [0.16, 1, 0.3, 1],
            }}
            style={{
              width: `min(100vw, ${panelWidth}px)`,
              willChange: 'transform, opacity',
            }}
            data-resizing={resizing ? 'true' : undefined}
            className="fixed right-0 top-0 bottom-0 z-50 flex flex-col bg-[var(--bg-surface)] border-l border-[var(--border-strong)] shadow-2xl"
          >
            {/* Desktop Left Resize Edge */}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize assistant panel"
              title="Drag to resize (double-click to reset)"
              onPointerDown={handleStartResize}
              onDoubleClick={() => setPanelWidth(DEFAULT_WIDTH)}
              className="hidden sm:block absolute -left-1 top-0 bottom-0 w-2 z-40 cursor-col-resize group"
            >
              <div
                className={`mx-auto w-[2px] h-full transition-colors ${
                  resizing ? 'bg-[var(--accent)]' : 'bg-transparent group-hover:bg-[var(--accent)]/60'
                }`}
              />
            </div>

            {/* Header (h-13 matches AppTopBar hairline) */}
            <header className="h-13 px-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0 bg-[var(--bg-surface)]">
              <div className="flex items-center gap-2.5 min-w-0">
                <EyaCharacter
                  size="sm"
                  mood={eyaMood}
                  reaction={reaction?.kind ?? null}
                  reactionNonce={reaction?.nonce ?? 0}
                  gesture={gesture?.kind ?? null}
                  gestureNonce={gesture?.nonce ?? 0}
                  interactive
                  isAscii={isAscii}
                  reducedMotion={reducedMotion}
                  projectName={uiContext.projectName}
                />
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-[var(--text-primary)] leading-tight truncate">
                    {COPILOT_NAME}
                  </div>
                  <div className="text-[10.5px] font-mono text-[var(--text-muted)] leading-tight mt-0.5 truncate">
                    {subtitleParts.join(' · ')}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setHistoryOpen((v) => !v)}
                  aria-label="Conversation history"
                  aria-expanded={historyOpen}
                  title="Conversation history"
                  className={`inline-flex items-center gap-1 px-1.5 py-1.5 rounded-[var(--radius-sm)] text-xs transition-colors cursor-pointer ${
                    historyOpen
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-strong)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-transparent'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  {threads.length > 0 && (
                    <span className="text-[10px] font-mono tabular-nums">{threads.length}</span>
                  )}
                </button>
                <button
                  type="button"
                  className={iconBtn}
                  onClick={newChat}
                  aria-label="New chat"
                  title="New chat"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  className={iconBtn}
                  onClick={onOpenSettings}
                  aria-label="Assistant settings"
                  title="Assistant settings"
                >
                  <Settings2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  className={iconBtn}
                  onClick={onClose}
                  aria-label="Close assistant"
                  title="Close (Esc)"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </header>

            {/* Quiet Live UI Context Strip (unboxed metadata, zero pills) */}
            <div className="px-3.5 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/55 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] min-w-0 shrink-0">
              <span className="font-medium text-[var(--text-secondary)] shrink-0">
                {PAGE_LABELS[uiContext.page] || uiContext.page}
              </span>
              {uiContext.projectName && (
                <>
                  <span aria-hidden="true">/</span>
                  <span className="truncate text-[var(--text-secondary)]">
                    {uiContext.projectName}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="truncate font-mono text-[10.5px]">{activeThemeLabel}</span>
            </div>

            {/* Thread History Overlay */}
            <AssistantHistoryDrawer
              open={historyOpen}
              threads={threads}
              activeThreadId={thread.id}
              reducedMotion={reducedMotion}
              onSelectThread={(selected) => {
                abortRef.current?.abort();
                setBusy(false);
                setActiveRunId(null);
                setThread(selected);
                setError('');
              }}
              onNewThread={newChat}
              onDeleteThread={handleDeleteThread}
              onClose={() => setHistoryOpen(false)}
            />

            {/* Scrollable Messages Viewport */}
            <div className="relative flex-1 min-h-0 flex flex-col">
              <div
                ref={scrollContainerRef}
                onScroll={handleScroll}
                className="flex-1 overflow-y-auto px-3.5 py-4 space-y-4"
              >
                {thread.messages.length === 0 && (
                  <div className="pt-2 space-y-5">
                    <div className="space-y-3">
                      <div className="py-1">
                        <EyaCharacter
                          size="lg"
                          mood={eyaMood}
                          reaction={reaction?.kind ?? null}
                          reactionNonce={reaction?.nonce ?? 0}
                          gesture={gesture?.kind ?? null}
                          gestureNonce={gesture?.nonce ?? 0}
                          interactive
                          showSpeechBubble
                          isAscii={isAscii}
                          reducedMotion={reducedMotion}
                          projectName={uiContext.projectName}
                        />
                      </div>
                      <div>
                        <h2 className="text-sm font-semibold tracking-tight text-[var(--text-primary)] m-0">
                          Hi, I&apos;m {COPILOT_NAME} — your cozy workspace copilot
                        </h2>
                        <p className="text-xs text-[var(--text-muted)] leading-relaxed m-0 mt-1">
                          Ask about providers, models, projects, or sessions — or tell me to switch themes, navigate pages, and adjust gateway settings. Give me a headpat anytime!
                        </p>
                      </div>
                    </div>

                    {/* Upgraded Cozy 2-Column Template Chat Grid */}
                    <div className="space-y-2.5" data-assistant-templates="true">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Start with a template
                        </span>
                        <div
                          role="tablist"
                          aria-label="Prompt templates"
                          className="inline-flex items-center p-0.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                        >
                          <button
                            type="button"
                            role="tab"
                            aria-selected={templateTab === 'suggested'}
                            onClick={() => setTemplateTab('suggested')}
                            className={`px-2 py-0.5 text-[10.5px] font-medium rounded-[calc(var(--radius-sm)-2px)] transition-colors cursor-pointer ${
                              templateTab === 'suggested'
                                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-xs'
                                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            Suggested
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={templateTab === 'explore'}
                            onClick={() => setTemplateTab('explore')}
                            className={`px-2 py-0.5 text-[10.5px] font-medium rounded-[calc(var(--radius-sm)-2px)] transition-colors cursor-pointer ${
                              templateTab === 'explore'
                                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-xs'
                                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            Ideas &amp; Debug
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {visibleTemplates.map((item, idx) => {
                          const CategoryIcon =
                            item.category === 'gateway'
                              ? Server
                              : item.category === 'appearance'
                              ? Palette
                              : item.category === 'capabilities'
                              ? Sparkles
                              : item.category === 'creative'
                              ? Lightbulb
                              : Layers;

                          return (
                            <motion.button
                              key={item.id}
                              type="button"
                              disabled={!isConnected || busy}
                              initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{
                                duration: reducedMotion ? 0.01 : 0.18,
                                delay: reducedMotion ? 0 : idx * 0.035,
                              }}
                              whileHover={
                                reducedMotion || !isConnected || busy ? undefined : { y: -1.5 }
                              }
                              whileTap={
                                reducedMotion || !isConnected || busy ? undefined : { scale: 0.985 }
                              }
                              onClick={() => void runPrompt(item.prompt, thread)}
                              className="group relative flex flex-col justify-between gap-2 p-2.5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 hover:bg-[var(--bg-elevated)]/85 hover:border-[var(--accent)]/55 text-left transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="w-6 h-6 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center text-[var(--accent)] shrink-0 group-hover:border-[var(--accent)]/40 transition-colors">
                                  <CategoryIcon className="w-3.5 h-3.5" />
                                </span>
                                <ArrowUpRight className="w-3.5 h-3.5 text-[var(--text-muted)] opacity-60 group-hover:opacity-100 group-hover:text-[var(--accent)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0" />
                              </div>

                              <div className="min-w-0">
                                <div className="text-[12px] font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors leading-snug line-clamp-1">
                                  {item.label}
                                </div>
                                <div className="text-[11px] text-[var(--text-muted)] leading-snug mt-0.5 line-clamp-2">
                                  {item.description}
                                </div>
                              </div>

                              <div className="text-[9.5px] font-mono uppercase tracking-wider text-[var(--text-muted)]/85">
                                {item.hint}
                              </div>
                            </motion.button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {thread.messages.map((m) => {
                  const isLast = m.id === lastMessageId;
                  const isStreamingThis = busy && isLast && m.role === 'assistant';
                  const isJustAnswered = justAnsweredId === m.id && !isStreamingThis;
                  const steps = isStreamingThis ? liveRunSteps : m.toolSteps || [];

                  if (m.role === 'user') {
                    return (
                      <motion.div
                        key={m.id}
                        initial={
                          reducedMotion ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.96 }
                        }
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={
                          reducedMotion
                            ? { duration: 0.01 }
                            : { type: 'spring', stiffness: 420, damping: 28 }
                        }
                        className="group flex flex-col items-end"
                      >
                        <div className="max-w-[88%] px-3 py-2 rounded-[var(--radius-base)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[13px] text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed break-words shadow-xs">
                          {m.content}
                        </div>
                        {m.createdAt > 0 && (
                          <span className="mt-1 px-1 text-[10px] font-mono tabular-nums text-[var(--text-muted)] opacity-0 group-hover:opacity-100 transition-opacity">
                            {formatMessageTime(m.createdAt)}
                          </span>
                        )}
                      </motion.div>
                    );
                  }

                  return (
                    <motion.div
                      key={m.id}
                      data-eya-answered={isJustAnswered ? 'true' : undefined}
                      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={
                        reducedMotion
                          ? { duration: 0.01 }
                          : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }
                      }
                      className={`group space-y-1.5 rounded-[var(--radius-base)] transition-colors ${
                        isJustAnswered && !reducedMotion
                          ? 'eya-answer-reveal px-2.5 py-2 -mx-2.5'
                          : ''
                      }`}
                    >
                      <ToolStepsList steps={steps} active={isStreamingThis} />

                      <div className="text-[13px] text-[var(--text-primary)] leading-relaxed">
                        <AnimatePresence mode="wait" initial={false}>
                          {m.content ? (
                            <motion.div
                              key="reply-content"
                              initial={reducedMotion ? false : { opacity: 0, y: 4 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ duration: reducedMotion ? 0.01 : 0.18 }}
                            >
                              <MarkdownRenderer content={m.content} />
                              {isStreamingThis && !reducedMotion && (
                                <span
                                  aria-hidden="true"
                                  className="inline-block w-1.5 h-3.5 ml-1 align-middle rounded-full bg-[var(--accent)] eya-orb-glow"
                                />
                              )}
                            </motion.div>
                          ) : (
                            <motion.div
                              key="reply-thinking"
                              initial={reducedMotion ? false : { opacity: 0, y: 6, scale: 0.97 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={reducedMotion ? undefined : { opacity: 0, y: -4 }}
                              transition={{ duration: reducedMotion ? 0.01 : 0.16 }}
                              className="inline-flex items-center gap-2.5 px-3 py-2 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 text-xs text-[var(--text-muted)]"
                            >
                              <span className="inline-flex items-center gap-1" aria-hidden="true">
                                <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] eya-thinking-dot" />
                                <span
                                  className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] eya-thinking-dot"
                                  style={{ animationDelay: '160ms' }}
                                />
                                <span
                                  className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] eya-thinking-dot"
                                  style={{ animationDelay: '320ms' }}
                                />
                              </span>
                              <span>
                                {activeToolLabel
                                  ? `${COPILOT_NAME} is running ${activeToolLabel}…`
                                  : `${COPILOT_NAME} is thinking…`}
                              </span>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>

                      {!isStreamingThis && m.content && (
                        <motion.div
                          initial={reducedMotion ? false : { opacity: 0, y: 3 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: reducedMotion ? 0.01 : 0.2 }}
                          className="flex items-center justify-between gap-2 pt-0.5"
                        >
                          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={() => handleCopyMessage(m.id, m.content)}
                              aria-label="Copy response"
                              title="Copy response"
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                            >
                              {copiedId === m.id ? (
                                <>
                                  <Check className="w-3 h-3 text-[var(--accent)]" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                            {isLast && isConnected && (
                              <button
                                type="button"
                                onClick={retryLastTurn}
                                aria-label="Retry response"
                                title="Retry response"
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Retry</span>
                              </button>
                            )}
                          </div>

                          <div className="text-[10px] font-mono tabular-nums text-[var(--text-muted)] flex items-center gap-1.5">
                            {isJustAnswered && (
                              <motion.span
                                initial={reducedMotion ? false : { opacity: 0, scale: 0.85 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={{ type: 'spring', stiffness: 440, damping: 24 }}
                                className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400 font-medium"
                              >
                                <Check className="w-2.5 h-2.5" />
                                <span>Answered</span>
                              </motion.span>
                            )}
                            {isJustAnswered && (m.durationMs || m.createdAt) ? (
                              <span aria-hidden="true">·</span>
                            ) : null}
                            {m.durationMs ? <span>{formatDuration(m.durationMs)}</span> : null}
                            {m.durationMs && m.createdAt ? <span aria-hidden="true">·</span> : null}
                            {m.createdAt ? <span>{formatMessageTime(m.createdAt)}</span> : null}
                          </div>
                        </motion.div>
                      )}
                    </motion.div>
                  );
                })}

                <AnimatePresence initial={false}>
                  {pending.map((a) => (
                    <AssistantApprovalCard
                      key={a.id}
                      approval={a}
                      reducedMotion={reducedMotion}
                      onDecision={async (id, approve) => {
                        triggerReaction(approve ? 'nod' : 'wince', approve ? 'approval' : 'warning');
                        await answerApproval(config, id, approve).finally(onApprovalAnswered);
                      }}
                    />
                  ))}
                </AnimatePresence>

                {error && (
                  <div
                    role="alert"
                    className="p-2.5 rounded-[var(--radius-sm)] border border-[var(--status-err)]/50 bg-[var(--bg-canvas)] flex items-start justify-between gap-2.5"
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <AlertCircle className="w-3.5 h-3.5 text-[var(--status-err)] shrink-0 mt-0.5" />
                      <p className="text-xs text-[var(--status-err)] m-0 break-words leading-relaxed">
                        {error}
                      </p>
                    </div>
                    {isConnected && thread.messages.some((m) => m.role === 'user') && (
                      <button
                        type="button"
                        onClick={retryLastTurn}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] text-[11px] font-medium border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)] shrink-0 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Retry</span>
                      </button>
                    )}
                  </div>
                )}

                <div ref={endRef} />
              </div>

              {/* Floating Scroll-to-Latest Button */}
              <AnimatePresence>
                {showScrollBottom && (
                  <motion.button
                    type="button"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    transition={{ duration: reducedMotion ? 0.01 : 0.14 }}
                    onClick={scrollToLatest}
                    aria-label="Scroll to latest message"
                    className="absolute bottom-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-md hover:border-[var(--accent)] transition-colors cursor-pointer"
                  >
                    <ArrowDown className="w-3 h-3 text-[var(--accent)]" />
                    <span>Latest</span>
                  </motion.button>
                )}
              </AnimatePresence>
            </div>

            {/* Composer Footer */}
            <div className="p-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] shrink-0 space-y-2">
              {!isConnected && (
                <div className="px-2.5 py-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-center justify-between gap-2 text-xs">
                  <span className="text-[var(--text-muted)]">
                    Local gateway is offline.
                  </span>
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="text-xs font-medium text-[var(--accent)] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    Configure Gateway
                  </button>
                </div>
              )}

              <motion.form
                key={`composer-${submitPulseNonce}`}
                initial={submitPulseNonce > 0 && !reducedMotion ? { scale: 0.99 } : false}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 460, damping: 28 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  send();
                }}
                className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] focus-within:border-[var(--accent)] transition-colors"
              >
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      send();
                    }
                  }}
                  rows={1}
                  placeholder={isConnected ? `Ask ${COPILOT_NAME} anything about your workspace…` : 'Gateway offline'}
                  disabled={!isConnected}
                  aria-label="Message the assistant"
                  className="w-full resize-none px-3 pt-2.5 pb-1.5 text-[13px] bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none max-h-[140px] leading-relaxed"
                />

                <div className="px-2.5 pb-2 pt-1 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <AssistantModelPicker />
                    <span className="text-[10.5px] font-mono text-[var(--text-muted)] truncate">↵ send · ⇧↵ newline</span>
                  </div>

                  {busy ? (
                    <motion.button
                      type="button"
                      initial={reducedMotion ? false : { scale: 0.9, opacity: 0.8 }}
                      animate={{ scale: 1, opacity: 1 }}
                      onClick={() => abortRef.current?.abort()}
                      aria-label="Stop"
                      title="Stop generating"
                      className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[var(--radius-sm)] text-xs font-medium border border-[var(--status-err)]/50 bg-[var(--status-err)]/10 text-[var(--status-err)] hover:bg-[var(--status-err)]/20 transition-colors cursor-pointer"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      <span>Stop</span>
                    </motion.button>
                  ) : (
                    <motion.button
                      type="submit"
                      disabled={!input.trim() || !isConnected}
                      whileTap={reducedMotion ? undefined : { scale: 0.9, y: -1 }}
                      aria-label="Send"
                      title="Send message"
                      className="inline-flex items-center justify-center h-7 w-7 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-35 disabled:cursor-not-allowed transition-opacity cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </motion.button>
                  )}
                </div>
              </motion.form>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
};
