import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowUp,
  BookOpen,
  Brain,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  FileCode2,
  FileText,
  Paperclip,
  Pin,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Square,
  Terminal,
  Volume2,
  Wrench,
  X,
} from 'lucide-react';
import {
  CanvasArtifact,
  GatewayAgent,
  GatewayApproval,
  GatewayConfig,
  GatewayEvent,
  GatewayHealth,
  GatewayMcpServer,
  GatewayModel,
  GatewaySkill,
  GatewayTeam,
  MessageAttachment,
  ReasoningEffort,
  WorkspaceMessage,
  WorkspaceMode,
  WorkspaceSession,
} from '../types/gateway';
import { AppearancePreferences } from '../types/theme';
import {
  answerApproval,
  buildChatRequestSpec,
  streamChatCompletion,
} from '../lib/gatewayClient';
import { extractArtifactsFromMarkdown, getModeSystemPrompt } from '../lib/workspaceStore';
import { MarkdownRenderer } from './MarkdownRenderer';
import { CanvasPanel } from './CanvasPanel';
import { MediaStudioModal } from './MediaStudioModal';
import { EayLogo } from './EayLogo';
import { SessionScrubberBar } from './SessionScrubberBar';

interface WorkspaceViewProps {
  session: WorkspaceSession;
  config: GatewayConfig;
  health: GatewayHealth;
  appearance: AppearancePreferences;
  models: GatewayModel[];
  combos: Record<string, string[]>;
  agents: GatewayAgent[];
  teams: GatewayTeam[];
  skills: GatewaySkill[];
  mcpServers: GatewayMcpServer[];
  liveEvents: GatewayEvent[];
  approvals: GatewayApproval[];
  showCanvas: boolean;
  onToggleCanvas: (open: boolean) => void;
  onUpdateSession: (updater: (prev: WorkspaceSession) => WorkspaceSession) => void;
  onOpenGatewaySettings: () => void;
  onRefreshApprovals: () => void;
  pendingPrompt?: { id: number; prompt: string } | null;
  onConsumePendingPrompt?: () => void;
}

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
}: {
  reasoning: string;
  isStreaming?: boolean;
}) {
  const [open, setOpen] = useState(Boolean(isStreaming));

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
            <div className="px-3.5 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs leading-relaxed font-mono text-[var(--text-secondary)] whitespace-pre-wrap max-h-64 overflow-y-auto">
              {reasoning}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export const WorkspaceView: React.FC<WorkspaceViewProps> = ({
  session,
  config,
  health,
  appearance,
  models,
  combos,
  agents,
  teams,
  skills,
  mcpServers,
  liveEvents,
  approvals,
  showCanvas,
  onToggleCanvas,
  onUpdateSession,
  onOpenGatewaySettings,
  onRefreshApprovals,
  pendingPrompt,
  onConsumePendingPrompt,
}) => {
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<MessageAttachment[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [modelSearch, setModelSearch] = useState('');
  const [contextMenuOpen, setContextMenuOpen] = useState(false);
  const [inspectOpen, setInspectOpen] = useState(false);
  const [mediaStudio, setMediaStudio] = useState<{
    open: boolean;
    tab: 'images' | 'tts' | 'transcribe' | 'protocols';
    text: string;
  }>({ open: false, tab: 'images', text: '' });
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedOriginCmd, setCopiedOriginCmd] = useState(false);
  const [scrubCount, setScrubCount] = useState<number | null>(null);
  const [undoBuffer, setUndoBuffer] = useState<{
    sessionId: string;
    messages: WorkspaceMessage[];
    artifacts: CanvasArtifact[];
    activeArtifactId: string | null;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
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

  // Grouped model choices
  const modelOptions = useMemo(() => {
    const query = modelSearch.trim().toLowerCase();
    const autoList: Array<{ id: string; group: string; label: string }> = [
      { id: 'auto', group: 'Auto Routing', label: 'auto (Best available provider)' },
      ...Object.keys(combos).map((c) => ({
        id: `auto/${c}`,
        group: 'Combos',
        label: `auto/${c} (${combos[c].join(' -> ')})`,
      })),
    ];

    const agentList = agents.map((a) => ({
      id: `agent/${a.name}`,
      group: 'Agents',
      label: `agent/${a.name}${a.description ? ` — ${a.description}` : ''}`,
    }));

    const gatewayList = models
      .filter((m) => m.id !== 'auto' && !m.id.startsWith('auto/'))
      .map((m) => ({
        id: m.id,
        group: m.owned_by || 'Models',
        label: m.id,
      }));

    const combined = [...autoList, ...agentList, ...gatewayList];
    if (!query) return combined;
    return combined.filter(
      (item) =>
        item.id.toLowerCase().includes(query) ||
        item.label.toLowerCase().includes(query) ||
        item.group.toLowerCase().includes(query)
    );
  }, [models, combos, agents, modelSearch]);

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

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    for (const file of files) {
      const isImage = file.type.startsWith('image/');
      const isPdf = file.type === 'application/pdf' || file.name.endsWith('.pdf');
      if (isImage || isPdf) {
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.readAsDataURL(file);
        });
        setAttachments((prev) => [
          ...prev,
          {
            id: `att_${Math.random().toString(36).slice(2, 8)}`,
            name: file.name,
            mimeType: file.type || (isPdf ? 'application/pdf' : 'image/png'),
            kind: isImage ? 'image' : 'pdf',
            dataUrl,
            size: file.size,
          },
        ]);
      } else {
        const textContent = await file.text();
        setAttachments((prev) => [
          ...prev,
          {
            id: `att_${Math.random().toString(36).slice(2, 8)}`,
            name: file.name,
            mimeType: file.type || 'text/plain',
            kind: 'text',
            textContent: textContent.slice(0, 120000),
            size: file.size,
          },
        ]);
      }
    }
    e.target.value = '';
  };

  const handleSendArtifactToPrompt = (artifact: CanvasArtifact) => {
    setAttachments((prev) => [
      ...prev.filter((a) => a.name !== artifact.title),
      {
        id: `att_${artifact.id}`,
        name: artifact.title,
        mimeType: 'text/plain',
        kind: 'text',
        textContent: artifact.content,
        size: artifact.content.length,
      },
    ]);
    textareaRef.current?.focus();
  };

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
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

    const userMsg: WorkspaceMessage = {
      id: `msg_${Date.now()}_u`,
      role: 'user',
      content: promptText,
      attachments: attachments.length > 0 ? [...attachments] : undefined,
      createdAt: Date.now(),
    };

    const runId = `run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const assistantId = `msg_${Date.now()}_a`;
    const assistantPlaceholder: WorkspaceMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      reasoning: '',
      model: session.model,
      runId,
      createdAt: Date.now(),
    };

    const isFirstMessage = baseMessages.length === 0;
    const derivedTitle =
      isFirstMessage && promptText
        ? promptText.slice(0, 44) + (promptText.length > 44 ? '...' : '')
        : session.title;

    onUpdateSession((prev) => ({
      ...prev,
      title: derivedTitle,
      messages: [...baseMessages, userMsg, assistantPlaceholder],
      updatedAt: Date.now(),
    }));

    setInput('');
    setAttachments([]);
    setIsStreaming(true);
    setActiveRunId(runId);

    const startedAt = performance.now();
    const controller = new AbortController();
    abortRef.current = controller;

    // Build messages payload with optional mode system prompt
    const sysPrompt = getModeSystemPrompt(session.mode);
    const historyMessages = [...baseMessages, userMsg].map((m) => ({
      role: m.role,
      content: m.content,
      attachments: m.attachments,
    }));
    const payloadMessages = sysPrompt
      ? [{ role: 'system' as const, content: sysPrompt }, ...historyMessages]
      : historyMessages;

    let accContent = '';
    let accReasoning = '';
    let resolvedModel = session.model;

    try {
      await streamChatCompletion({
        config,
        model: session.model,
        messages: payloadMessages,
        sessionId: session.id,
        runId,
        projectId: session.projectId,
        teamId: session.teamId,
        skills: session.skills,
        mcpServers: session.mcpServers,
        reasoningEffort: session.reasoningEffort,
        redactSecrets: session.redactSecrets,
        maxContextChars: session.maxContextChars,
        temperature: session.temperature,
        signal: controller.signal,
        onToken: ({ content, reasoning, model }) => {
          if (content) accContent += content;
          if (reasoning) accReasoning += reasoning;
          if (model) resolvedModel = model;
          onUpdateSession((prev) => ({
            ...prev,
            messages: prev.messages.map((m) =>
              m.id === assistantId
                ? { ...m, content: accContent, reasoning: accReasoning, model: resolvedModel }
                : m
            ),
          }));
        },
        onUsage: (usage) => {
          onUpdateSession((prev) => ({
            ...prev,
            messages: prev.messages.map((m) => (m.id === assistantId ? { ...m, usage } : m)),
          }));
        },
      });

      const durationMs = Math.round(performance.now() - startedAt);
      const extracted = extractArtifactsFromMarkdown(accContent);

      onUpdateSession((prev) => {
        const nextArtifacts = [...prev.artifacts];
        let nextActiveId = prev.activeArtifactId;

        if (session.mode === 'vibe' && extracted.length > 0) {
          const primary = extracted[0];
          const art: CanvasArtifact = {
            ...primary,
            id: `art_${Math.random().toString(36).slice(2, 9)}`,
            updatedAt: Date.now(),
          };
          nextArtifacts.push(art);
          nextActiveId = art.id;
        }

        return {
          ...prev,
          artifacts: nextArtifacts,
          activeArtifactId: nextActiveId,
          messages: prev.messages.map((m) =>
            m.id === assistantId ? { ...m, durationMs } : m
          ),
          updatedAt: Date.now(),
        };
      });
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        onUpdateSession((prev) => ({
          ...prev,
          messages: prev.messages.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content: accContent || 'Generation stopped.',
                  durationMs: Math.round(performance.now() - startedAt),
                }
              : m
          ),
        }));
      } else {
        const errorText = err instanceof Error ? err.message : 'Request failed';
        onUpdateSession((prev) => ({
          ...prev,
          messages: prev.messages.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  error: errorText,
                  durationMs: Math.round(performance.now() - startedAt),
                }
              : m
          ),
        }));
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  };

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

  const activeRunEvents = useMemo(() => {
    if (!activeRunId) return [];
    return liveEvents.filter((e) => e.run_id === activeRunId).slice(-6);
  }, [liveEvents, activeRunId]);

  const activeRunApprovals = useMemo(() => {
    if (!activeRunId) return approvals;
    return approvals.filter((a) => !a.run_id || a.run_id === activeRunId);
  }, [approvals, activeRunId]);

  const requestPreview = useMemo(() => {
    const sysPrompt = getModeSystemPrompt(session.mode);
    const msgs = [
      ...(sysPrompt ? [{ role: 'system' as const, content: sysPrompt }] : []),
      ...session.messages.slice(-4).map((m) => ({ role: m.role, content: m.content })),
      ...(input.trim() ? [{ role: 'user' as const, content: input.trim() }] : []),
    ];
    return buildChatRequestSpec({
      config,
      model: session.model,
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

  const activeContextCount =
    session.skills.length +
    session.mcpServers.length +
    (session.teamId ? 1 : 0) +
    (session.redactSecrets ? 1 : 0);

  const isTerminal = appearance.interfaceMode === 'terminal';
  const containerWidthClass = showCanvas
    ? 'max-w-2xl mx-auto'
    : appearance.chatWidth === 'narrow'
    ? 'max-w-2xl mx-auto'
    : appearance.chatWidth === 'wide'
    ? 'max-w-5xl mx-auto'
    : 'max-w-3xl mx-auto';

  return (
    <div className="flex-1 flex min-h-0 overflow-hidden">
      {/* Main chat / execution column */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[var(--bg-canvas)] workspace-canvas-surface">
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

        {/* Conversation Snapshot Scrubber Slider */}
        <SessionScrubberBar
          messages={session.messages}
          scrubCount={scrubCount}
          disabled={isStreaming}
          isTerminal={isTerminal}
          canUndoRevert={Boolean(undoBuffer && undoBuffer.sessionId === session.id)}
          undoMessageCount={undoBuffer?.messages.length || 0}
          onScrubChange={setScrubCount}
          onRevertToSnapshot={handleRevertToSnapshot}
          onUndoRevert={handleUndoRevert}
          onDismissUndo={() => setUndoBuffer(null)}
        />

        {/* Messages viewport */}
        <div className="flex-1 overflow-y-auto px-5 py-6">
          <div className={containerWidthClass}>
            {session.messages.length === 0 ? (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="pt-10 pb-6 space-y-8"
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <EayLogo size={36} terminal={isTerminal} />
                    <div className="text-xs font-mono text-[var(--text-muted)]">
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
                  <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)] m-0 [text-wrap:balance]">
                    {session.mode === 'vibe'
                      ? 'Build, iterate, and preview without IDE bloat.'
                      : session.mode === 'research'
                      ? 'Investigate deeply with transparent reasoning traces.'
                      : session.mode === 'writing'
                      ? 'Draft specs, briefs, and technical docs with clarity.'
                      : 'One fast workspace across every model in eay-gateway.'}
                  </h1>
                  <p className="text-sm text-[var(--text-secondary)] max-w-xl m-0 leading-relaxed">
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

                {/* Starter grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {MODE_STARTERS[session.mode].map((item, i) => (
                    <motion.button
                      key={i}
                      type="button"
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.99 }}
                      transition={{ duration: 0.14 }}
                      onClick={() => {
                        setInput(item.prompt);
                        textareaRef.current?.focus();
                      }}
                      className="text-left p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] transition-colors flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="text-sm font-medium text-[var(--text-primary)] leading-snug">
                          {item.title}
                        </div>
                        <p className="mt-1.5 text-xs text-[var(--text-muted)] line-clamp-2 m-0 leading-relaxed">
                          {item.prompt}
                        </p>
                      </div>
                      <div className="text-[11px] font-mono text-[var(--text-muted)]">
                        {item.meta}
                      </div>
                    </motion.button>
                  ))}
                </div>

                {/* Quick canvas launcher */}
                <div className="flex flex-wrap items-center gap-3 pt-2 text-xs text-[var(--text-muted)]">
                  <button
                    type="button"
                    onClick={handleRunLocalCanvasDemo}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    <span>Open Sample HTML Canvas</span>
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
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Open Research Scratchpad</span>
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

                  if (msg.role === 'user') {
                    return (
                      <motion.div
                        key={msg.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                        className={isTerminal ? 'w-full' : 'flex justify-end'}
                      >
                        <div
                          className={
                            isTerminal
                              ? 'w-full rounded-[var(--radius-base)] bg-[var(--bg-surface)] border border-[var(--border-strong)] px-4 py-3 space-y-2'
                              : 'max-w-[85%] rounded-[var(--radius-base)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] px-4 py-3 space-y-2'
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
                          {msg.content && (
                            <div
                              className={
                                isTerminal
                                  ? 'text-sm leading-relaxed font-mono text-[var(--text-primary)] whitespace-pre-wrap flex items-start gap-2'
                                  : 'text-[15px] leading-relaxed text-[var(--text-primary)] whitespace-pre-wrap'
                              }
                            >
                              {isTerminal && (
                                <span className="text-[var(--accent)] select-none shrink-0">
                                  $
                                </span>
                              )}
                              <span>{msg.content}</span>
                            </div>
                          )}
                        </div>
                      </motion.div>
                    );
                  }

                  return (
                    <motion.article
                      key={msg.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      className="space-y-2 pb-4 border-b border-[var(--border-subtle)]/70 last:border-b-0"
                    >
                      {/* Unboxed quiet metadata header */}
                      <div className="flex items-center justify-between gap-3 text-xs text-[var(--text-muted)] font-mono tabular-nums">
                        <div className="flex items-center gap-2 min-w-0 truncate">
                          <span className="text-[var(--text-secondary)] font-medium">
                            {msg.model || session.model}
                          </span>
                          {msg.durationMs ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{(msg.durationMs / 1000).toFixed(2)}s</span>
                            </>
                          ) : null}
                          {msg.usage?.total_tokens ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{msg.usage.total_tokens.toLocaleString()} tok</span>
                            </>
                          ) : null}
                        </div>

                        {!streamingThis && msg.content && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setMediaStudio({
                                  open: true,
                                  tab: 'tts',
                                  text: msg.content.slice(0, 4000),
                                })
                              }
                              title="Read aloud via /v1/audio/speech"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] text-[11px] font-sans text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                            >
                              <Volume2 className="w-3 h-3" />
                              <span>Speak</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePinMessageToCanvas(msg)}
                              title="Pin response to Canvas"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] text-[11px] font-sans text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                            >
                              <Pin className="w-3 h-3" />
                              <span>Pin</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(msg.content);
                                setCopiedId(msg.id);
                                window.setTimeout(() => setCopiedId(null), 1500);
                              }}
                              title="Copy response"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] text-[11px] font-sans text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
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

                      {/* Live gateway phase events for active run */}
                      {streamingThis && activeRunEvents.length > 0 && (
                        <div className="px-3 py-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-1 text-xs font-mono text-[var(--text-secondary)]">
                          {activeRunEvents.map((ev, ei) => (
                            <div key={ei} className="flex items-center justify-between gap-2">
                              <span className="truncate">
                                {ev.phase}
                                {ev.meta?.tool ? ` · ${ev.meta.tool}` : ''}
                                {ev.meta?.file ? ` · ${ev.meta.file}` : ''}
                                {ev.provider ? ` · ${ev.provider}` : ''}
                              </span>
                              {ev.meta?.duration_ms ? (
                                <span className="text-[var(--text-muted)] tabular-nums shrink-0">
                                  {ev.meta.duration_ms}ms
                                </span>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Collapsible reasoning block */}
                      {msg.reasoning && (
                        <ReasoningAccordion
                          reasoning={msg.reasoning}
                          isStreaming={streamingThis && !msg.content}
                        />
                      )}

                      {/* Error state */}
                      {msg.error ? (
                        <div className="p-3.5 rounded-[var(--radius-sm)] border border-red-500/30 bg-red-500/10 text-xs text-red-300 space-y-1.5">
                          <div className="font-medium">Gateway request error</div>
                          <div className="font-mono text-[11px] break-all">{msg.error}</div>
                        </div>
                      ) : msg.content ? (
                        <MarkdownRenderer
                          content={msg.content}
                          onOpenArtifact={handleOpenArtifact}
                        />
                      ) : streamingThis ? (
                        <div className="text-xs font-mono text-[var(--text-muted)]">
                          Waiting for upstream stream...
                        </div>
                      ) : null}
                    </motion.article>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>
        </div>

        {/* Lightweight Command Composer */}
        <div className="px-5 pb-4 pt-2 bg-[var(--bg-canvas)]/90 backdrop-blur-[2px]">
          <div className={containerWidthClass}>
            {isScrubbing && (
              <div className="mb-2 px-3 py-1.5 rounded-[var(--radius-sm)] border border-[var(--accent)]/40 bg-[var(--accent-soft)] flex items-center justify-between gap-2 text-[11px] font-mono text-[var(--text-primary)]">
                <span>
                  Viewing snapshot {scrubCount} / {session.messages.length} · Sending a prompt will
                  branch from this point
                </span>
                <button
                  type="button"
                  onClick={() => setScrubCount(null)}
                  className="underline hover:opacity-80 shrink-0"
                >
                  Back to latest
                </button>
              </div>
            )}
            <div className="rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] focus-within:border-[var(--accent)] transition-colors">
              {/* Terminal Mode Command Header Line */}
              {isTerminal && (
                <div className="px-4 pt-2.5 pb-0.5 flex items-center justify-between gap-2 text-[11px] font-mono text-[var(--text-muted)]">
                  <span className="truncate">
                    <span className="text-[var(--accent)]">$</span> eay-gateway --model{' '}
                    <span className="text-[var(--text-primary)]">{session.model}</span>
                    {session.teamId ? ` --team ${session.teamId}` : ''}
                  </span>
                  {!input && (
                    <span className="inline-block w-1.5 h-3 bg-[var(--accent)] animate-terminal-caret shrink-0" />
                  )}
                </div>
              )}

              {/* Attached files row */}
              {attachments.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 px-3.5 pt-3">
                  {attachments.map((att) => (
                    <div
                      key={att.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-secondary)]"
                    >
                      {att.kind === 'text' ? (
                        <FileText className="w-3 h-3" />
                      ) : (
                        <Paperclip className="w-3 h-3" />
                      )}
                      <span className="max-w-[150px] truncate">{att.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setAttachments((prev) => prev.filter((item) => item.id !== att.id))
                        }
                        aria-label={`Remove ${att.name}`}
                        className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Textarea */}
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                rows={1}
                placeholder={
                  isTerminal
                    ? 'Enter prompt or command... (Enter to execute)'
                    : session.mode === 'vibe'
                    ? 'Describe what to build, refactor, or prototype... (Enter to send)'
                    : session.mode === 'research'
                    ? 'Ask a research question, paste notes, or attach a PDF...'
                    : session.mode === 'writing'
                    ? 'Draft, outline, or refine a document...'
                    : 'Message eay-gateway...'
                }
                className="w-full resize-none bg-transparent px-4 pt-3 pb-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none leading-relaxed max-h-[180px]"
              />

              {/* Bottom Control Bar */}
              <div className="flex items-center justify-between gap-2 px-3 py-2 border-t border-[var(--border-subtle)]/70">
                <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                  {/* Model / Agent Selector */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setModelPickerOpen((v) => !v);
                        setContextMenuOpen(false);
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors max-w-[200px]"
                    >
                      <span className="truncate">{session.model}</span>
                      <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                    </button>

                    <AnimatePresence>
                      {modelPickerOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: 6, scale: 0.97 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 4, scale: 0.97 }}
                          transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                          className="absolute bottom-full left-0 mb-2 w-80 rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl z-40 overflow-hidden origin-bottom-left"
                        >
                        <div className="p-2 border-b border-[var(--border-subtle)] flex items-center gap-2">
                          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                          <input
                            type="text"
                            value={modelSearch}
                            onChange={(e) => setModelSearch(e.target.value)}
                            placeholder="Filter or type model id (e.g. cc/auto)..."
                            autoFocus
                            className="w-full bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none font-mono"
                          />
                        </div>
                        <div className="max-h-64 overflow-y-auto p-1.5 space-y-0.5">
                          {modelSearch.trim() &&
                            !modelOptions.some((o) => o.id === modelSearch.trim()) && (
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateSession((prev) => ({
                                    ...prev,
                                    model: modelSearch.trim(),
                                  }));
                                  setModelPickerOpen(false);
                                  setModelSearch('');
                                }}
                                className="w-full text-left px-2.5 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] text-[var(--accent)] hover:bg-[var(--bg-hover)]"
                              >
                                Use custom id: {modelSearch.trim()}
                              </button>
                            )}
                          {modelOptions.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                onUpdateSession((prev) => ({ ...prev, model: opt.id }));
                                setModelPickerOpen(false);
                                setModelSearch('');
                              }}
                              className={`w-full text-left px-2.5 py-1.5 rounded-[var(--radius-sm)] flex items-center justify-between gap-2 text-xs transition-colors ${
                                session.model === opt.id
                                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              <span className="font-mono truncate">{opt.id}</span>
                              <span className="text-[10px] text-[var(--text-muted)] shrink-0">
                                {opt.group}
                              </span>
                            </button>
                          ))}
                        </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Reasoning Effort selector */}
                  <select
                    value={session.reasoningEffort}
                    onChange={(e) =>
                      onUpdateSession((prev) => ({
                        ...prev,
                        reasoningEffort: e.target.value as ReasoningEffort,
                      }))
                    }
                    aria-label="Reasoning effort"
                    title="Reasoning effort (translated to Claude thinking, Codex reasoning, Gemini thinkingBudget)"
                    className="px-2 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] outline-none cursor-pointer"
                  >
                    <option value="off">Think: Off</option>
                    <option value="minimal">Think: Minimal</option>
                    <option value="low">Think: Low</option>
                    <option value="medium">Think: Medium</option>
                    <option value="high">Think: High</option>
                  </select>

                  {/* Context / Headers popover (Skills, Team, MCP, Guardrails) */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setContextMenuOpen((v) => !v);
                        setModelPickerOpen(false);
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] border transition-colors whitespace-nowrap ${
                        activeContextCount > 0
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>Context{activeContextCount > 0 ? ` (${activeContextCount})` : ''}</span>
                    </button>

                    <AnimatePresence>
                      {contextMenuOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: 6, scale: 0.97 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 4, scale: 0.97 }}
                          transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                          className="absolute bottom-full left-0 mb-2 w-80 rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl z-40 p-4 space-y-4 origin-bottom-left"
                        >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-[var(--text-primary)]">
                            Gateway Request Context
                          </span>
                          <button
                            type="button"
                            onClick={() => setContextMenuOpen(false)}
                            className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Team Roster (x-eay-team) */}
                        <div>
                          <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                            Team Roster (x-eay-team)
                          </label>
                          <select
                            value={session.teamId || ''}
                            onChange={(e) =>
                              onUpdateSession((prev) => ({
                                ...prev,
                                teamId: e.target.value || null,
                              }))
                            }
                            className="w-full px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                          >
                            <option value="">None (single model/agent)</option>
                            {teams.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name} ({t.members.length} agents)
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Skills (x-eay-skills) */}
                        <div>
                          <span className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1.5">
                            Skills (x-eay-skills)
                          </span>
                          {skills.length === 0 ? (
                            <div className="text-[11px] text-[var(--text-muted)]">
                              No gateway skills loaded.
                            </div>
                          ) : (
                            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                              {skills.map((s) => {
                                const active = session.skills.includes(s.name);
                                return (
                                  <button
                                    key={s.name}
                                    type="button"
                                    onClick={() =>
                                      onUpdateSession((prev) => ({
                                        ...prev,
                                        skills: active
                                          ? prev.skills.filter((k) => k !== s.name)
                                          : [...prev.skills, s.name],
                                      }))
                                    }
                                    className={`px-2 py-1 text-[11px] font-mono rounded-[var(--radius-sm)] border transition-colors ${
                                      active
                                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                    }`}
                                  >
                                    +{s.name}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* MCP Servers (x-eay-mcp) */}
                        <div>
                          <span className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1.5">
                            MCP Tools (x-eay-mcp)
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateSession((prev) => ({
                                  ...prev,
                                  mcpServers: prev.mcpServers.includes('*') ? [] : ['*'],
                                }))
                              }
                              className={`px-2 py-1 text-[11px] font-mono rounded-[var(--radius-sm)] border transition-colors ${
                                session.mcpServers.includes('*')
                                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                                  : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              * (All enabled)
                            </button>
                            {mcpServers.map((srv) => {
                              const active = session.mcpServers.includes(srv.name);
                              return (
                                <button
                                  key={srv.name}
                                  type="button"
                                  onClick={() =>
                                    onUpdateSession((prev) => {
                                      const filtered = prev.mcpServers.filter((x) => x !== '*');
                                      return {
                                        ...prev,
                                        mcpServers: active
                                          ? filtered.filter((x) => x !== srv.name)
                                          : [...filtered, srv.name],
                                      };
                                    })
                                  }
                                  className={`px-2 py-1 text-[11px] font-mono rounded-[var(--radius-sm)] border transition-colors ${
                                    active
                                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                  }`}
                                >
                                  {srv.name}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Guardrails */}
                        <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2.5">
                          <label className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
                            <span>Redact secrets (x-eay-redact)</span>
                            <input
                              type="checkbox"
                              checked={session.redactSecrets}
                              onChange={(e) =>
                                onUpdateSession((prev) => ({
                                  ...prev,
                                  redactSecrets: e.target.checked,
                                }))
                              }
                              className="accent-[var(--accent)]"
                            />
                          </label>
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-xs text-[var(--text-secondary)]">
                              Temperature
                            </span>
                            <input
                              type="number"
                              min={0}
                              max={2}
                              step={0.1}
                              value={session.temperature}
                              onChange={(e) =>
                                onUpdateSession((prev) => ({
                                  ...prev,
                                  temperature: Number(e.target.value),
                                }))
                              }
                              className="w-16 px-2 py-1 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] tabular-nums outline-none"
                            />
                          </div>
                        </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Attach file */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    onChange={handleFilePick}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Attach image, PDF, or code file"
                    className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>

                  {/* Media & Multi-Protocol Studio (/v1/images, /v1/audio, /v1/embeddings, /v1/messages, /v1/responses) */}
                  <button
                    type="button"
                    onClick={() => setMediaStudio({ open: true, tab: 'images', text: '' })}
                    title="Media & Protocol Studio (Images, TTS, Audio Transcribe, Embeddings, /v1/messages, /v1/responses)"
                    className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    <Sparkles className="w-4 h-4" />
                  </button>

                  {/* Inspect Request JSON/Headers */}
                  <button
                    type="button"
                    onClick={() => setInspectOpen(true)}
                    title="Inspect /v1/chat/completions payload & x-eay headers"
                    className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    <Terminal className="w-4 h-4" />
                  </button>
                </div>

                {/* Send / Stop button */}
                <div className="shrink-0">
                  {isStreaming ? (
                    <button
                      type="button"
                      onClick={handleStop}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-red-500/20 border border-red-500/40 text-red-300 hover:bg-red-500/30 transition-colors"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      <span>Stop</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSend()}
                      disabled={!input.trim() && attachments.length === 0}
                      aria-label="Send message"
                      className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-35 transition-opacity"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Split Canvas (smooth slide-in panel) */}
      <AnimatePresence initial={false}>
        {showCanvas && (
          <motion.div
            key="workspace-canvas-panel"
            initial={{ opacity: 0, x: 32 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 28 }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            className="fixed inset-0 z-30 lg:static lg:z-auto lg:w-[46%] lg:min-w-[360px] lg:max-w-[720px] flex flex-col bg-[var(--bg-surface)]"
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
      {/* Media & Multi-Protocol Studio Modal */}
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
    </div>
  );
};
