import React, { useMemo, useRef, useState } from 'react';
import { useModels, useCombos, useAgents, useTeams, useSkills, useMcpServers } from '../../hooks/gatewayQueries';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUp,
  ChevronDown,
  FileText,
  Paperclip,
  Search,
  SlidersHorizontal,
  Sparkles,
  Square,
  Swords,
  Terminal,
  X,
} from 'lucide-react';
import {
  InferenceProtocol,
  MessageAttachment,
  ReasoningEffort,
  WorkspaceSession,
} from '../../types/gateway';
import { ProviderIcon } from '../ProviderIcon';
import { CustomSelect } from '../CustomSelect';
import { buildBattlePromptUrl } from '../../lib/battleLink';


interface ComposerProps {
  session: WorkspaceSession;
  onUpdateSession: (updater: (prev: WorkspaceSession) => WorkspaceSession) => void;
  input: string;
  setInput: React.Dispatch<React.SetStateAction<string>>;
  attachments: MessageAttachment[];
  setAttachments: React.Dispatch<React.SetStateAction<MessageAttachment[]>>;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  isStreaming: boolean;
  isScrubbing: boolean;
  scrubCount: number | null;
  setScrubCount: (n: number | null) => void;
  isTerminal: boolean;
  containerWidthClass: string;
  onSend: () => void;
  onStop: () => void;
  onOpenInspector: () => void;
  onOpenMedia: (initialTab?: 'images' | 'tts' | 'transcribe' | 'protocols') => void;
  battleUrl?: string;
  gatewayUrl?: string;
}

/** Prompt box with model picker, context menu (skills, MCP, team, guardrails), attachments and send/stop. */
export const Composer: React.FC<ComposerProps> = ({
  session,
  onUpdateSession,
  input,
  setInput,
  attachments,
  setAttachments,
  textareaRef,
  isStreaming,
  isScrubbing,
  scrubCount,
  setScrubCount,
  isTerminal,
  containerWidthClass,
  onSend,
  onStop: handleStop,
  onOpenInspector,
  onOpenMedia,
  battleUrl,
  gatewayUrl,
}) => {
  const { data: models = [] } = useModels();
  const { data: combos = {} } = useCombos();
  const { data: agents = [] } = useAgents();
  const { data: teams = [] } = useTeams();
  const { data: skills = [] } = useSkills();
  const { data: mcpServers = [] } = useMcpServers();
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [modelSearch, setModelSearch] = useState('');
  const [contextMenuOpen, setContextMenuOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  const activeContextCount =
    session.skills.length +
    session.mcpServers.length +
    (session.teamId ? 1 : 0) +
    (session.redactSecrets ? 1 : 0);

  return (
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
      <div className="rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] focus-within:border-[var(--accent)]/50 transition-colors">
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
              onSend();
            }
          }}
          rows={1}
          aria-label="Prompt"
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
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors max-w-[210px]"
              >
                <ProviderIcon value={session.model} size={13} />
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
                        <span className="inline-flex items-center gap-2 min-w-0 font-mono truncate">
                          <ProviderIcon value={opt.id} size={13} />
                          <span className="truncate">{opt.id}</span>
                        </span>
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
            <CustomSelect
              direction="up"
              value={session.reasoningEffort}
              onChange={(val) =>
                onUpdateSession((prev) => ({
                  ...prev,
                  reasoningEffort: val as ReasoningEffort,
                }))
              }
              ariaLabel="Reasoning effort"
              title="Reasoning effort (translated to Claude thinking, Codex reasoning, Gemini thinkingBudget)"
              options={[
                { value: 'off', label: 'Think: Off' },
                { value: 'minimal', label: 'Think: Minimal' },
                { value: 'low', label: 'Think: Low' },
                { value: 'medium', label: 'Think: Medium' },
                { value: 'high', label: 'Think: High' },
              ]}
            />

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
                    <CustomSelect
                      value={session.teamId || ''}
                      onChange={(val) =>
                        onUpdateSession((prev) => ({
                          ...prev,
                          teamId: val || null,
                        }))
                      }
                      options={[
                        { value: '', label: 'None (single model/agent)' },
                        ...teams.map((t) => ({
                          value: t.id,
                          label: `${t.name} (${t.members.length} agents)`,
                        })),
                      ]}
                    />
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

                  {/* Guardrails & Inference Protocol */}
                  <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                        Inference Endpoint Protocol
                      </label>
                      <CustomSelect
                        mono
                        size="sm"
                        value={session.protocol || 'chat_completions'}
                        onChange={(val) =>
                          onUpdateSession((prev) => ({
                            ...prev,
                            protocol: val as InferenceProtocol,
                          }))
                        }
                        options={[
                          {
                            value: 'chat_completions',
                            label: 'POST /v1/chat/completions',
                            sublabel: 'OpenAI Chat Completions SSE',
                          },
                          {
                            value: 'responses',
                            label: 'POST /v1/responses',
                            sublabel: 'OpenAI Responses API',
                          },
                          {
                            value: 'messages',
                            label: 'POST /v1/messages',
                            sublabel: 'Anthropic Native Messages API',
                          },
                        ]}
                      />
                    </div>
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
                    <button
                      type="button"
                      onClick={() => {
                        setContextMenuOpen(false);
                        onOpenMedia('protocols');
                      }}
                      className="w-full py-1.5 px-2.5 text-[11px] font-mono rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors text-left cursor-pointer"
                    >
                      Open /v1/embeddings &amp; Protocol Tester →
                    </button>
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
              onClick={() => onOpenMedia('images')}
              title="Media & Protocol Studio (Images, TTS, Audio Transcribe, Embeddings, /v1/messages, /v1/responses)"
              className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <Sparkles className="w-4 h-4" />
            </button>

            {/* Inspect Request JSON/Headers */}
            <button
              type="button"
              onClick={onOpenInspector}
              title="Inspect /v1/chat/completions payload & x-eay headers"
              className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <Terminal className="w-4 h-4" />
            </button>

            {/* Deep Link to eay-battle */}
            <a
              href={buildBattlePromptUrl({
                battleUrl,
                gatewayUrl,
                prompt:
                  input.trim() ||
                  [...session.messages].reverse().find((m) => m.role === 'user')?.content ||
                  '',
                model: session.model,
                mode: session.mode,
                skills: session.skills,
                temperature: session.temperature,
              })}
              target="_blank"
              rel="noopener noreferrer"
              title="Compare prompt in eay-battle"
              aria-label="Compare in eay-battle"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-[var(--radius-sm)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors no-underline"
            >
              <Swords className="w-3.5 h-3.5 text-[var(--icon-accent)]" />
              <span className="hidden sm:inline">Battle</span>
            </a>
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
                onClick={onSend}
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
  );
};
