import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useGateway } from '../hooks/useGatewayConnection';
import { useApprovals } from '../hooks/gatewayQueries';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Check,
  Copy,
  ShieldAlert,
  Wrench,
  X,
} from 'lucide-react';
import {
  CanvasArtifact,
  MessageAttachment,
  WorkspaceMessage,
  WorkspaceSession,
} from '../types/gateway';
import { AppearancePreferences } from '../types/theme';
import {
  answerApproval,
  buildChatRequestSpec,
} from '../lib/gatewayClient';
import { getModeSystemPrompt } from '../lib/workspaceStore';
import { useChatStream } from '../hooks/useChatStream';
import { MessageList } from './workspace/MessageList';
import { Composer } from './workspace/Composer';
import { CanvasPanel } from './CanvasPanel';
import { MediaStudioModal } from './MediaStudioModal';
import { SessionScrubberBar } from './SessionScrubberBar';

interface WorkspaceViewProps {
  session: WorkspaceSession;
  appearance: AppearancePreferences;
  showCanvas: boolean;
  onToggleCanvas: (open: boolean) => void;
  onUpdateSession: (updater: (prev: WorkspaceSession) => WorkspaceSession) => void;
  onOpenGatewaySettings: () => void;
  pendingPrompt?: { id: number; prompt: string } | null;
  onConsumePendingPrompt?: () => void;
}

export const WorkspaceView: React.FC<WorkspaceViewProps> = ({
  session,
  appearance,
  showCanvas,
  onToggleCanvas,
  onUpdateSession,
  onOpenGatewaySettings,
  pendingPrompt,
  onConsumePendingPrompt,
}) => {
  const { config, health, liveEvents } = useGateway();
  const { data: approvals = [], refetch: refetchApprovals } = useApprovals();
  const onRefreshApprovals = () => void refetchApprovals();
  const chat = useChatStream(config, onUpdateSession);
  const { isStreaming, activeRunId } = chat;
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<MessageAttachment[]>([]);
  const [inspectOpen, setInspectOpen] = useState(false);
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

  const handleStop = chat.stop;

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

        <MessageList
          session={session}
          visibleMessages={visibleMessages}
          isStreaming={isStreaming}
          isScrubbing={isScrubbing}
          isTerminal={isTerminal}
          containerWidthClass={containerWidthClass}
          activeRunEvents={activeRunEvents}
          messagesEndRef={messagesEndRef}
          onPickStarter={(prompt) => {
            setInput(prompt);
            textareaRef.current?.focus();
          }}
          onOpenArtifact={handleOpenArtifact}
          onPinMessage={handlePinMessageToCanvas}
          onReadAloud={(text) => setMediaStudio({ open: true, tab: 'tts', text })}
          onRunLocalDemo={handleRunLocalCanvasDemo}
        />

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
          onOpenMedia={() => setMediaStudio({ open: true, tab: 'images', text: '' })}
        />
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
