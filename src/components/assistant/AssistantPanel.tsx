import React, { useEffect, useRef, useState } from 'react';
import { Bot, Check, Loader2, Plus, Send, Settings2, Square, X } from 'lucide-react';
import { useGateway } from '../../hooks/gateway/useGatewayConnection';
import { answerApproval, listAssistantThreads, saveAssistantThread, streamChatCompletion } from '../../lib/gateway';
import {
  ASSISTANT_AGENT_MODEL,
  AssistantThread,
  UiContext,
  buildAssistantMessages,
  latestAssistantThread,
  newAssistantThread,
} from '../../lib/workspace/assistantThread';
import type { GatewayApproval } from '../../types/gateway';
import { MarkdownRenderer } from '../ui/MarkdownRenderer';

interface AssistantPanelProps {
  open: boolean;
  onClose: () => void;
  uiContext: UiContext;
  approvals: GatewayApproval[];
  onApprovalAnswered: () => void;
  onOpenSettings: () => void;
}

const msgId = () => `m-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

/** Global right-side chat with the Workspace Assistant (`agent/eay-assistant`). */
export const AssistantPanel: React.FC<AssistantPanelProps> = ({ open, onClose, uiContext, approvals, onApprovalAnswered, onOpenSettings }) => {
  const { config, isConnected } = useGateway();
  const [thread, setThread] = useState<AssistantThread>(() => newAssistantThread());
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const runIdRef = useRef<string | null>(null);
  const loadedRef = useRef(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open || !isConnected || loadedRef.current) return;
    loadedRef.current = true;
    listAssistantThreads(config)
      .then((all) => {
        const latest = latestAssistantThread(all);
        if (latest) setThread(latest);
      })
      .catch(() => {});
  }, [open, isConnected, config]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' });
  }, [thread.messages.length, busy]);

  const persist = (t: AssistantThread) => void saveAssistantThread(config, t).catch(() => {});

  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    setInput('');
    setError('');
    const user = { id: msgId(), role: 'user' as const, content: text, createdAt: Date.now() };
    const reply = { id: msgId(), role: 'assistant' as const, content: '', createdAt: Date.now() };
    const withUser: AssistantThread = { ...thread, messages: [...thread.messages, user], updatedAt: Date.now() };
    setThread({ ...withUser, messages: [...withUser.messages, reply] });
    const controller = new AbortController();
    abortRef.current = controller;
    runIdRef.current = `assistant-run-${Date.now()}`;
    setBusy(true);
    let content = '';
    try {
      await streamChatCompletion({
        config,
        model: ASSISTANT_AGENT_MODEL,
        messages: buildAssistantMessages(withUser, uiContext),
        sessionId: thread.id,
        runId: runIdRef.current,
        // The agent's own skills/policy apply; no extra skill catalog in this panel.
        skills: ['none'],
        signal: controller.signal,
        onToken: (d) => {
          if (!d.content) return;
          content += d.content;
          setThread((t) => ({ ...t, messages: t.messages.map((m) => (m.id === reply.id ? { ...m, content } : m)) }));
        },
      });
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      abortRef.current = null;
      const final: AssistantThread = {
        ...withUser,
        messages: content ? [...withUser.messages, { ...reply, content }] : withUser.messages,
        updatedAt: Date.now(),
      };
      setThread(final);
      persist(final);
    }
  };

  const newChat = () => {
    abortRef.current?.abort();
    setThread(newAssistantThread());
    setError('');
  };

  // Approvals for this panel's current run (the assistant asks before changes).
  const pending = approvals.filter((a) => a.agent === 'eay-assistant' || (runIdRef.current && a.run_id === runIdRef.current));

  if (!open) return null;
  const iconBtn = 'p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]';
  return (
    <aside
      aria-label="Workspace Assistant"
      className="fixed right-0 top-0 bottom-0 z-40 w-full sm:w-[400px] flex flex-col bg-[var(--bg-surface)] border-l border-[var(--border-subtle)] shadow-2xl"
    >
      <header className="flex items-center gap-2 px-3 py-2.5 border-b border-[var(--border-subtle)]">
        <Bot className="w-4 h-4 text-[var(--accent)]" />
        <span className="text-[13px] font-semibold text-[var(--text-primary)] flex-1">Workspace Assistant</span>
        <button type="button" className={iconBtn} onClick={newChat} aria-label="New chat" title="New chat">
          <Plus className="w-4 h-4" />
        </button>
        <button type="button" className={iconBtn} onClick={onOpenSettings} aria-label="Assistant settings" title="Assistant settings">
          <Settings2 className="w-4 h-4" />
        </button>
        <button type="button" className={iconBtn} onClick={onClose} aria-label="Close assistant" title="Close">
          <X className="w-4 h-4" />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
        {thread.messages.length === 0 && (
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            Ask about your providers, models, projects or sessions, or tell me to switch theme, open a project, or change settings.
          </p>
        )}
        {thread.messages.map((m) =>
          m.role === 'user' ? (
            <div key={m.id} className="ml-8 px-3 py-2 rounded-[10px] bg-[var(--bg-elevated)] text-[13px] text-[var(--text-primary)] whitespace-pre-wrap">
              {m.content}
            </div>
          ) : (
            <div key={m.id} className="text-[13px] text-[var(--text-primary)]">
              {m.content ? <MarkdownRenderer content={m.content} /> : <Loader2 className="w-4 h-4 animate-spin text-[var(--text-muted)]" />}
            </div>
          )
        )}
        {pending.map((a) => (
          <div key={a.id} role="alert" className="p-2.5 rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] space-y-2">
            <p className="text-xs text-[var(--text-secondary)] m-0">
              Allow <code className="font-mono">{a.tool.replace('mcp__eay_control__', '')}</code>?
            </p>
            <pre className="text-[11px] font-mono text-[var(--text-muted)] whitespace-pre-wrap m-0 max-h-32 overflow-auto">
              {typeof a.arguments === 'string' ? a.arguments : JSON.stringify(a.arguments, null, 2)}
            </pre>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void answerApproval(config, a.id, true).finally(onApprovalAnswered)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-sm)] text-xs font-medium bg-[var(--accent)] text-[var(--accent-fg)]"
              >
                <Check className="w-3.5 h-3.5" /> Allow
              </button>
              <button
                type="button"
                onClick={() => void answerApproval(config, a.id, false).finally(onApprovalAnswered)}
                className="px-2.5 py-1 rounded-[var(--radius-sm)] text-xs border border-[var(--border-subtle)] text-[var(--text-secondary)]"
              >
                Deny
              </button>
            </div>
          </div>
        ))}
        {error && <p className="text-xs text-[var(--status-err)]">{error}</p>}
        <div ref={endRef} />
      </div>

      <form
        className="p-3 border-t border-[var(--border-subtle)] flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <textarea
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void send();
            }
          }}
          rows={2}
          placeholder={isConnected ? 'Ask the assistant…' : 'Gateway offline'}
          disabled={!isConnected}
          aria-label="Message the assistant"
          className="flex-1 resize-none px-2.5 py-2 text-[13px] rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)]"
        />
        {busy ? (
          <button type="button" onClick={() => abortRef.current?.abort()} className={iconBtn} aria-label="Stop">
            <Square className="w-4 h-4" />
          </button>
        ) : (
          <button type="submit" disabled={!input.trim() || !isConnected} className={iconBtn} aria-label="Send">
            <Send className="w-4 h-4" />
          </button>
        )}
      </form>
    </aside>
  );
};
