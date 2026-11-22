import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useModels, useCombos, useAgents, useTeams, useSkills, useMcpServers } from '../../hooks/gatewayQueries';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUp,
  AtSign,
  BookMarked,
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
  ExecutionMode,
  GatewayConfig,
  InferenceProtocol,
  MessageAttachment,
  ReasoningEffort,
  WorkspaceSession,
} from '../../types/gateway';
import { ProviderIcon } from '../ProviderIcon';
import { CustomSelect } from '../CustomSelect';
import { buildBattlePromptUrl } from '../../lib/battleLink';
import { ProjectWorkspaceFilesController } from '../../hooks/useProjectWorkspaceFiles';
import { getProjectFileIndex, getProjectFiles } from '../../lib/gatewayClient';
import {
  PromptTemplate,
  deleteCustomPromptTemplate,
  loadAllPromptTemplates,
  saveCustomPromptTemplate,
} from '../../lib/promptLibrary';
import {
  MentionItem,
  MentionPopover,
  PromptLibraryPopover,
} from './ComposerPowerupsPopover';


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
  gatewayConfig?: GatewayConfig;
  workspaceFiles?: ProjectWorkspaceFilesController;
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
  gatewayConfig,
  workspaceFiles,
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
  const [promptLibraryOpen, setPromptLibraryOpen] = useState(false);
  const [promptTemplates, setPromptTemplates] = useState<PromptTemplate[]>(() =>
    loadAllPromptTemplates()
  );
  const [popoverIndex, setPopoverIndex] = useState(0);
  const [dismissedTrigger, setDismissedTrigger] = useState<string | null>(null);
  const [indexedFiles, setIndexedFiles] = useState<string[]>([]);
  const indexedProjectRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Detect `@query` mention at end of input or `/query` slash prompt at start of input
  const mentionMatch = useMemo(() => {
    const m = input.match(/(?:^|\s)@([^\s@]*)$/);
    return m ? { full: m[0], query: m[1].toLowerCase() } : null;
  }, [input]);

  // Lazy-fetch full recursive project file index when user types `@` so nested files are searchable
  useEffect(() => {
    const pid = session.projectId || null;
    if (indexedProjectRef.current !== pid) {
      indexedProjectRef.current = pid;
      setIndexedFiles([]);
    }
    if (!mentionMatch || !pid || !gatewayConfig || !workspaceFiles?.hasGatewayRoot) return;
    const q = mentionMatch.query;
    // Fetch base index once, or re-query server when user types a specific filter
    if (!q && indexedFiles.length > 0) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void getProjectFileIndex(gatewayConfig, pid, q || undefined).then((files) => {
        if (!cancelled) {
          setIndexedFiles(files);
        }
      });
    }, q ? 100 : 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [mentionMatch, session.projectId, gatewayConfig, workspaceFiles?.hasGatewayRoot, indexedFiles.length]);

  const slashMatch = useMemo(() => {
    const m = input.match(/^\/([^\s]*)$/);
    return m ? { full: m[0], query: m[1].toLowerCase() } : null;
  }, [input]);

  const mentionItems = useMemo<MentionItem[]>(() => {
    if (!mentionMatch || dismissedTrigger === input) return [];
    const q = mentionMatch.query;
    const out: MentionItem[] = [];
    if (
      workspaceFiles &&
      workspaceFiles.mergedChanges.length > 0 &&
      ('git-diff'.includes(q) || 'changes'.includes(q) || q === '')
    ) {
      out.push({
        id: 'mention_git_diff',
        kind: 'git-diff',
        label: '@git-diff',
        sublabel: `${workspaceFiles.mergedChanges.length} changed file(s)`,
      });
    }
    const seen = new Set<string>();
    const fuzzyMatch = (rel: string): number => {
      if (!q) return 1;
      const lower = rel.toLowerCase();
      const fileName = lower.split('/').pop() || lower;
      if (fileName.includes(q)) return 4;
      if (lower.includes(q)) return 3;
      const normPath = lower.replace(/[.\-_]/g, ' ');
      const normQ = q.replace(/[.\-_]/g, ' ');
      if (normPath.includes(normQ)) return 2;
      const tokens = normQ.split(/\s+/).filter(Boolean);
      if (tokens.length > 0 && tokens.every((t) => normPath.includes(t))) return 2;
      // Ordered subsequence fuzzy match
      const compact = q.replace(/[.\-_\s/]/g, '');
      if (!compact) return 0;
      let qi = 0;
      for (let i = 0; i < lower.length && qi < compact.length; i++) {
        if (lower[i] === compact[qi]) qi++;
      }
      return qi === compact.length ? 1 : 0;
    };

    if (workspaceFiles) {
      for (const f of workspaceFiles.openFiles) {
        if (!f.isBinary && fuzzyMatch(f.path) > 0) {
          seen.add(f.path);
          out.push({
            id: `open_${f.path}`,
            kind: 'file',
            label: f.path,
            sublabel: 'open',
            path: f.path,
          });
        }
      }
    }
    // Prefer full recursive gateway index when available (includes all nested folders)
    const candidates: Array<{ rel: string; score: number }> = [];
    if (indexedFiles.length > 0) {
      for (const rel of indexedFiles) {
        if (seen.has(rel)) continue;
        const score = fuzzyMatch(rel);
        if (score > 0) {
          seen.add(rel);
          candidates.push({ rel, score });
        }
      }
    } else if (workspaceFiles) {
      for (const [dir, entries] of Object.entries(workspaceFiles.dirs)) {
        for (const entry of entries) {
          if (entry.dir) continue;
          const rel = dir ? `${dir}/${entry.name}` : entry.name;
          if (seen.has(rel)) continue;
          const score = fuzzyMatch(rel);
          if (score > 0) {
            seen.add(rel);
            candidates.push({ rel, score });
          }
        }
      }
    }
    if (q) {
      candidates.sort((a, b) => b.score - a.score || a.rel.length - b.rel.length);
    }
    for (const c of candidates.slice(0, 25)) {
      out.push({ id: `idx_${c.rel}`, kind: 'file', label: c.rel, path: c.rel });
    }
    return out.slice(0, 20);
  }, [mentionMatch, dismissedTrigger, input, workspaceFiles, indexedFiles]);

  const filteredPrompts = useMemo(() => {
    if (promptLibraryOpen) return promptTemplates;
    if (!slashMatch || dismissedTrigger === input) return [];
    const q = slashMatch.query;
    return promptTemplates.filter(
      (t) =>
        t.command.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
    );
  }, [promptLibraryOpen, slashMatch, dismissedTrigger, input, promptTemplates]);

  const showMentionPopover = mentionItems.length > 0 && !promptLibraryOpen;
  const showPromptPopover =
    promptLibraryOpen || (Boolean(slashMatch) && dismissedTrigger !== input && filteredPrompts.length > 0);

  const handleSelectMention = async (item: MentionItem) => {
    setInput((prev) => prev.replace(/(^|\s)@[^\s@]*$/, '$1'));
    setPopoverIndex(0);
    if (item.kind === 'git-diff' && workspaceFiles) {
      const patch = workspaceFiles.buildCombinedPatch();
      if (patch) {
        setAttachments((prev) => [
          ...prev.filter((a) => a.name !== 'git-diff.patch'),
          {
            id: `att_git_diff_${Date.now()}`,
            name: 'git-diff.patch',
            mimeType: 'text/x-diff',
            kind: 'text',
            textContent: patch.slice(0, 120000),
            size: patch.length,
          },
        ]);
      }
      requestAnimationFrame(() => textareaRef.current?.focus());
      return;
    }
    if (item.kind === 'file' && item.path) {
      const openHit = workspaceFiles?.openFiles.find((f) => f.path === item.path);
      let text = openHit ? openHit.draftContent : '';
      if (!text && gatewayConfig && session.projectId) {
        try {
          const res = await getProjectFiles(gatewayConfig, session.projectId, item.path);
          text = res.content || '';
        } catch {
          text = '';
        }
      }
      if (text) {
        setAttachments((prev) => [
          ...prev.filter((a) => a.name !== item.path),
          {
            id: `att_file_${Date.now()}`,
            name: item.path!,
            mimeType: 'text/plain',
            kind: 'text',
            textContent: text.slice(0, 120000),
            size: text.length,
          },
        ]);
      } else {
        setInput((prev) => `${prev}${prev.endsWith(' ') || !prev ? '' : ' '}\`${item.path}\` `);
      }
      requestAnimationFrame(() => textareaRef.current?.focus());
    }
  };

  const handleSelectPromptTemplate = (tpl: PromptTemplate) => {
    setInput(`${tpl.body}\n\n`);
    setPromptLibraryOpen(false);
    setPopoverIndex(0);
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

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

  const activeAgent = useMemo(() => {
    if (!session.model.startsWith('agent/')) return null;
    const name = session.model.slice(6);
    return agents.find((a) => a.name === name) || null;
  }, [agents, session.model]);

  const enabledSkills = useMemo(() => skills.filter((s) => s.enabled), [skills]);
  const inheritedAgentSkills = activeAgent?.skills || [];
  const allSkillsActive = session.skills.includes('*');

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

      {/* Active Skills & Context Strip (visible directly above composer for auto/single models & agents) */}
      {(enabledSkills.length > 0 || inheritedAgentSkills.length > 0 || session.skills.length > 0) && (
        <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] mr-0.5">
            <Sparkles className="w-3 h-3 text-[var(--accent)]" />
            <span>Skills</span>
          </span>

          {/* Inherited skills from selected agent */}
          {inheritedAgentSkills.map((sk) => (
            <span
              key={`agent-sk-${sk}`}
              title={`Inherited from ${session.model}`}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-[10.5px] bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[var(--text-secondary)]"
            >
              <span>+{sk}</span>
              <span className="text-[9px] text-[var(--text-muted)]">agent</span>
            </span>
          ))}

          {/* Wildcard All Enabled Skills toggle */}
          {allSkillsActive ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-[10.5px] bg-[var(--accent-soft)] border border-[var(--accent)]/40 text-[var(--text-primary)]">
              <span>* All enabled ({enabledSkills.length})</span>
              <button
                type="button"
                aria-label="Disable all skills"
                onClick={() =>
                  onUpdateSession((prev) => ({
                    ...prev,
                    skills: prev.skills.filter((k) => k !== '*'),
                  }))
                }
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </span>
          ) : (
            session.skills
              .filter((sk) => !inheritedAgentSkills.includes(sk))
              .map((sk) => (
                <span
                  key={`sess-sk-${sk}`}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-[10.5px] bg-[var(--accent-soft)] border border-[var(--accent)]/40 text-[var(--text-primary)]"
                >
                  <span>+{sk}</span>
                  <button
                    type="button"
                    aria-label={`Remove skill ${sk}`}
                    onClick={() =>
                      onUpdateSession((prev) => ({
                        ...prev,
                        skills: prev.skills.filter((k) => k !== sk),
                      }))
                    }
                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </span>
              ))
          )}

          {/* Quick 1-click toggle for single/auto models when no skills are active yet */}
          {!allSkillsActive && enabledSkills.length > 0 && (
            <button
              type="button"
              onClick={() =>
                onUpdateSession((prev) => ({
                  ...prev,
                  skills: ['*'],
                }))
              }
              title={`Activate all ${enabledSkills.length} enabled gateway skills for this chat (x-eay-skills: *)`}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-[10.5px] border border-dashed border-[var(--border-strong)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors cursor-pointer"
            >
              <span>+ Use all ({enabledSkills.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setContextMenuOpen(true);
              setModelPickerOpen(false);
            }}
            className="text-[10.5px] font-mono text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors cursor-pointer px-1"
          >
            Pick…
          </button>
        </div>
      )}
      <div className="relative rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] focus-within:border-[var(--accent)]/50 transition-colors">
        {showMentionPopover && (
          <MentionPopover
            items={mentionItems}
            activeIndex={popoverIndex % mentionItems.length}
            onSelect={(item) => void handleSelectMention(item)}
            onClose={() => setDismissedTrigger(input)}
          />
        )}
        {showPromptPopover && (
          <PromptLibraryPopover
            templates={filteredPrompts}
            activeIndex={
              filteredPrompts.length > 0 ? popoverIndex % filteredPrompts.length : 0
            }
            onSelect={handleSelectPromptTemplate}
            onCreate={(tpl) => setPromptTemplates(saveCustomPromptTemplate(tpl))}
            onDelete={(id) => setPromptTemplates(deleteCustomPromptTemplate(id))}
            onClose={() => {
              setPromptLibraryOpen(false);
              setDismissedTrigger(input);
            }}
          />
        )}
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
          onChange={(e) => {
            setInput(e.target.value);
            setPopoverIndex(0);
            if (dismissedTrigger) setDismissedTrigger(null);
          }}
          onKeyDown={(e) => {
            if (showMentionPopover) {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setPopoverIndex((i) => (i + 1) % mentionItems.length);
                return;
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                setPopoverIndex((i) => (i - 1 + mentionItems.length) % mentionItems.length);
                return;
              }
              if (e.key === 'Enter' || e.key === 'Tab') {
                e.preventDefault();
                void handleSelectMention(mentionItems[popoverIndex % mentionItems.length]);
                return;
              }
              if (e.key === 'Escape') {
                e.preventDefault();
                setDismissedTrigger(input);
                return;
              }
            }
            if (showPromptPopover && filteredPrompts.length > 0 && !promptLibraryOpen) {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setPopoverIndex((i) => (i + 1) % filteredPrompts.length);
                return;
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                setPopoverIndex((i) => (i - 1 + filteredPrompts.length) % filteredPrompts.length);
                return;
              }
              if (e.key === 'Enter' || e.key === 'Tab') {
                e.preventDefault();
                handleSelectPromptTemplate(filteredPrompts[popoverIndex % filteredPrompts.length]);
                return;
              }
              if (e.key === 'Escape') {
                e.preventDefault();
                setDismissedTrigger(input);
                return;
              }
            }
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

            {/* Execution / Tool Approval Mode selector (works for auto, single models, and agents) */}
            <CustomSelect
              direction="up"
              value={session.executionMode || 'full_auto'}
              onChange={(val) =>
                onUpdateSession((prev) => ({
                  ...prev,
                  executionMode: val as ExecutionMode,
                }))
              }
              ariaLabel="Execution mode"
              title="Tool & approval policy for this chat (x-eay-tool-mode / x-eay-approval)"
              options={[
                {
                  value: 'full_auto',
                  label: 'Mode: Full Auto',
                  sublabel: 'All tools run automatically',
                },
                {
                  value: 'ask_writes',
                  label: 'Mode: Ask on Writes',
                  sublabel: 'Approve edits, deletes & shell commands',
                },
                {
                  value: 'manual',
                  label: 'Mode: Manual',
                  sublabel: 'Approve every tool call',
                },
                {
                  value: 'read_only',
                  label: 'Mode: Read-Only',
                  sublabel: 'Inspect files & git without editing',
                },
                {
                  value: 'no_tools',
                  label: 'Mode: Chat Only',
                  sublabel: 'Disable all workspace tools',
                },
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
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSession((prev) => ({
                              ...prev,
                              skills: prev.skills.includes('*') ? [] : ['*'],
                            }))
                          }
                          className={`px-2 py-1 text-[11px] font-mono rounded-[var(--radius-sm)] border transition-colors ${
                            session.skills.includes('*')
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                              : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          * (All enabled)
                        </button>
                        {skills.map((s) => {
                          const active =
                            session.skills.includes('*') || session.skills.includes(s.name);
                          return (
                            <button
                              key={s.name}
                              type="button"
                              onClick={() =>
                                onUpdateSession((prev) => {
                                  const withoutWildcard = prev.skills.filter((k) => k !== '*');
                                  const wasExplicit = withoutWildcard.includes(s.name);
                                  return {
                                    ...prev,
                                    skills: wasExplicit
                                      ? withoutWildcard.filter((k) => k !== s.name)
                                      : [...withoutWildcard, s.name],
                                  };
                                })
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

            {/* @ Context Mention trigger */}
            {workspaceFiles && (
              <button
                type="button"
                onClick={() => {
                  setPromptLibraryOpen(false);
                  setDismissedTrigger(null);
                  setInput((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}@`);
                  requestAnimationFrame(() => textareaRef.current?.focus());
                }}
                title="Mention project file or @git-diff (type @)"
                className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <AtSign className="w-4 h-4" />
              </button>
            )}

            {/* / Prompt Library trigger */}
            <button
              type="button"
              onClick={() => setPromptLibraryOpen((v) => !v)}
              title="Slash Prompt Library (/review, /fix, /test, custom templates)"
              className={`p-1.5 rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                promptLibraryOpen
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <BookMarked className="w-4 h-4" />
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
