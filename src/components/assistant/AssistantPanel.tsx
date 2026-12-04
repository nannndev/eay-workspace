import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  Copy,
  History,
  Loader2,
  Plus,
  RotateCcw,
  Settings2,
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
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [panelWidth, setPanelWidth] = useState<number>(loadSavedWidth);
  const [resizing, setResizing] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const happyTimerRef = useRef<number | null>(null);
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

  // Extract live tool/UI-action steps for the current streaming run
  const liveRunSteps = useMemo(
    () => (busy ? extractAssistantRunSteps(liveEvents, activeRunId) : []),
    [busy, liveEvents, activeRunId]
  );
  liveStepsRef.current = liveRunSteps;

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
      nearBottomRef.current = true;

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
      setActiveRunId(nextRunId);
      setBusy(true);

      let content = '';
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
            setThread((t) => ({
              ...t,
              messages: t.messages.map((m) => (m.id === reply.id ? { ...m, content } : m)),
            }));
          },
        });
      } catch (e) {
        if (!controller.signal.aborted) {
          setError(e instanceof Error ? e.message : String(e));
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

        if (content && !controller.signal.aborted) {
          setJustCompleted(true);
          if (happyTimerRef.current !== null) window.clearTimeout(happyTimerRef.current);
          happyTimerRef.current = window.setTimeout(() => setJustCompleted(false), 3200);
        }
      }
    },
    [busy, config, isConnected, persist, uiContext]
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
                  <div className="pt-3 space-y-5">
                    <div className="space-y-3">
                      <EyaCharacter
                        size="lg"
                        mood={eyaMood}
                        interactive
                        showSpeechBubble
                        isAscii={isAscii}
                        reducedMotion={reducedMotion}
                        projectName={uiContext.projectName}
                      />
                      <div>
                        <h2 className="text-sm font-semibold tracking-tight text-[var(--text-primary)] m-0">
                          Hi, I&apos;m {COPILOT_NAME} — your workspace copilot
                        </h2>
                        <p className="text-xs text-[var(--text-muted)] leading-relaxed m-0 mt-1">
                          Ask about providers, models, projects, or sessions — or tell me to switch themes, navigate pages, and adjust gateway settings. Click me anytime!
                        </p>
                      </div>
                    </div>

                    <div className="border-t border-b border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
                      {quickPrompts.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          disabled={!isConnected || busy}
                          onClick={() => void runPrompt(item.prompt, thread)}
                          className="group w-full py-2.5 flex items-center justify-between gap-3 text-left transition-colors hover:bg-[var(--bg-hover)]/60 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer px-1 -mx-1 rounded-[var(--radius-sm)]"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors truncate">
                              {item.label}
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)] mt-0.5 truncate">
                              {item.hint}
                            </div>
                          </div>
                          <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)] group-hover:text-[var(--accent)] group-hover:translate-x-0.5 transition-all shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {thread.messages.map((m) => {
                  const isLast = m.id === lastMessageId;
                  const isStreamingThis = busy && isLast && m.role === 'assistant';
                  const steps = isStreamingThis ? liveRunSteps : m.toolSteps || [];

                  if (m.role === 'user') {
                    return (
                      <motion.div
                        key={m.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: reducedMotion ? 0.01 : 0.14 }}
                        className="group flex flex-col items-end"
                      >
                        <div className="max-w-[88%] px-3 py-2 rounded-[var(--radius-base)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[13px] text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed break-words">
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
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: reducedMotion ? 0.01 : 0.14 }}
                      className="group space-y-1.5"
                    >
                      <ToolStepsList steps={steps} active={isStreamingThis} />

                      <div className="text-[13px] text-[var(--text-primary)] leading-relaxed">
                        {m.content ? (
                          <MarkdownRenderer content={m.content} />
                        ) : (
                          <div className="inline-flex items-center gap-2 py-1 text-xs text-[var(--text-muted)]">
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" />
                            <span>{COPILOT_NAME} is thinking…</span>
                          </div>
                        )}
                      </div>

                      {!isStreamingThis && m.content && (
                        <div className="flex items-center justify-between gap-2 pt-0.5">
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
                            {m.durationMs ? <span>{formatDuration(m.durationMs)}</span> : null}
                            {m.durationMs && m.createdAt ? <span aria-hidden="true">·</span> : null}
                            {m.createdAt ? <span>{formatMessageTime(m.createdAt)}</span> : null}
                          </div>
                        </div>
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

              <form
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
                    <button
                      type="button"
                      onClick={() => abortRef.current?.abort()}
                      aria-label="Stop"
                      title="Stop generating"
                      className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[var(--radius-sm)] text-xs font-medium border border-[var(--status-err)]/50 bg-[var(--status-err)]/10 text-[var(--status-err)] hover:bg-[var(--status-err)]/20 transition-colors cursor-pointer"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      <span>Stop</span>
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={!input.trim() || !isConnected}
                      aria-label="Send"
                      title="Send message"
                      className="inline-flex items-center justify-center h-7 w-7 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-35 disabled:cursor-not-allowed transition-opacity cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </form>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
};
