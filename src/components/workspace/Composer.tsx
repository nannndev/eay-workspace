import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useDrop } from 'react-dnd';
import { DND_ITEM_TYPES, TreeEntryDragItem } from '../../lib/files/dndTypes';
import {
  useModels,
  useCombos,
  useAgents,
  useTeams,
  useSkills,
  useMcpServers,
  useProviders,
} from '../../hooks/gateway/gatewayQueries';
import { getWebMode, hasKeyedSearchProvider, nextWebMode, webModePatch } from '../../lib/workspace/webMode';
import {
  ArrowUp,
  AtSign,
  Columns2,
  BookMarked,
  FileText,
  Globe,
  ListOrdered,
  Telescope,
  BrainCircuit,
  Paperclip,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Square,
  Swords,
  Terminal,
  X,
  Zap,
} from 'lucide-react';
import {
  ExecutionMode,
  GatewayConfig,
  MessageAttachment,
  ReasoningEffort,
  WorkspaceSession,
} from '../../types/gateway';
import { CustomSelect } from '../ui/CustomSelect';
import { BATTLE_ENABLED, buildBattlePromptUrl } from '../../lib/workspace/battleLink';
import { ProjectWorkspaceFilesController } from '../../hooks/files/useProjectWorkspaceFiles';
import { buildTaskMarkdown, useProjectTasks } from '../../hooks/tasks/useProjectTasks';
import { useCortexStatus } from '../../hooks/projects/useProjectCortex';
import { TASK_STATUS_META } from '../../types/tasks';
import { getProjectFileIndex, getProjectFiles } from '../../lib/gateway';
import {
  PromptTemplate,
  deleteCustomPromptTemplate,
  loadAllPromptTemplates,
  saveCustomPromptTemplate,
} from '../../lib/workspace/promptLibrary';
import {
  MentionItem,
  MentionPopover,
  PromptLibraryPopover,
} from './ComposerPowerupsPopover';
import { ComposerSkillsStrip } from './ComposerSkillsStrip';
import {
  buildModelOptions,
  ComposerModelOption,
  ComposerModelPicker,
} from './ComposerModelPicker';
import { ComposerContextPopover } from './ComposerContextPopover';
import { ComposerBarMode, ComposerToolsPopover } from './ComposerToolsPopover';
import {
  EXECUTION_MODE_OPTIONS,
  getNextExecutionMode,
} from '../../lib/workspace/executionModes';
import { BusySendMode } from '../../lib/workspace/workspaceStore';
import { PaneWidthTier } from '../../hooks/ui/useContainerWidth';
import { AnchoredPopover } from '../ui/AnchoredPopover';
import { DEFAULT_WHIP_SETTINGS, StickmanWhipSettings, WhipContextMode } from '../../types/theme';

const COMPOSER_MODE_KEY = 'eay_composer_bar_mode';

function loadComposerBarMode(): ComposerBarMode {
  try {
    return localStorage.getItem(COMPOSER_MODE_KEY) === 'pro' ? 'pro' : 'clean';
  } catch {
    return 'clean';
  }
}

interface ComposerProps {
  session: WorkspaceSession;
  onUpdateSession: (updater: (prev: WorkspaceSession) => WorkspaceSession) => void;
  input: string;
  setInput: React.Dispatch<React.SetStateAction<string>>;
  attachments: MessageAttachment[];
  setAttachments: React.Dispatch<React.SetStateAction<MessageAttachment[]>>;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  isStreaming: boolean;
  busySendMode?: BusySendMode;
  onToggleBusySendMode?: () => void;
  queuedCount?: number;
  isScrubbing: boolean;
  scrubCount: number | null;
  setScrubCount: (n: number | null) => void;
  isTerminal: boolean;
  containerWidthClass: string;
  paneTier?: PaneWidthTier;
  onSend: () => void;
  onStop: () => void;
  onOpenInspector: () => void;
  onOpenMedia: (initialTab?: 'images' | 'tts' | 'transcribe' | 'protocols') => void;
  battleUrl?: string;
  gatewayUrl?: string;
  gatewayConfig?: GatewayConfig;
  workspaceFiles?: ProjectWorkspaceFilesController;
  stickmanWhipOn?: boolean;
  stickmanWhipSettings?: StickmanWhipSettings;
  stickmanContextMode?: WhipContextMode;
  stickmanPhaseLabel?: string;
  reducedMotion?: boolean;
  onDisableStickmanWhip?: () => void;
  /** Number of other split panes showing a chat; > 0 enables the "send to all panes" toggle. */
  broadcastTargetCount?: number;
  broadcastOn?: boolean;
  onToggleBroadcast?: () => void;
}

import { SafeDndProvider } from '../ui/SafeDndProvider';

/** Prompt box with model picker, context menu (skills, MCP, team, guardrails), attachments and send/stop. */
// SafeDndProvider: the file drop target needs a react-dnd context even when rendered standalone.
export const Composer: React.FC<ComposerProps> = (props) => (
  <SafeDndProvider>
    <ComposerInner {...props} />
  </SafeDndProvider>
);

const ComposerInner: React.FC<ComposerProps> = ({
  session,
  onUpdateSession,
  input,
  setInput,
  attachments,
  setAttachments,
  textareaRef,
  isStreaming,
  busySendMode = 'queue',
  onToggleBusySendMode,
  queuedCount = 0,
  isScrubbing,
  scrubCount,
  setScrubCount,
  isTerminal,
  containerWidthClass,
  paneTier = 'wide',
  onSend,
  onStop: handleStop,
  onOpenInspector,
  onOpenMedia,
  battleUrl,
  gatewayUrl,
  gatewayConfig,
  workspaceFiles,
  stickmanWhipOn = false,
  stickmanWhipSettings = DEFAULT_WHIP_SETTINGS,
  stickmanContextMode,
  stickmanPhaseLabel,
  reducedMotion = false,
  onDisableStickmanWhip,
  broadcastTargetCount = 0,
  broadcastOn = false,
  onToggleBroadcast,
}) => {
  const { data: models = [] } = useModels();
  const { data: combos = {} } = useCombos();
  const { data: agents = [] } = useAgents();
  const { data: teams = [] } = useTeams();
  const { data: skills = [] } = useSkills();
  const { data: mcpServers = [] } = useMcpServers();
  const { data: providers = [], isSuccess: providersLoaded } = useProviders();
  // Only warn once the list loaded, so an offline gateway does not show a false "no provider".
  const freeSearchOnly = providersLoaded && !hasKeyedSearchProvider(providers);
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [modelSearch, setModelSearch] = useState('');
  const [contextMenuOpen, setContextMenuOpen] = useState(false);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [compactOptionsOpen, setCompactOptionsOpen] = useState(false);
  const [barMode, setBarMode] = useState<ComposerBarMode>(loadComposerBarMode);
  const [promptLibraryOpen, setPromptLibraryOpen] = useState(false);
  const [promptTemplates, setPromptTemplates] = useState<PromptTemplate[]>(() =>
    loadAllPromptTemplates()
  );

  const handleChangeBarMode = (next: ComposerBarMode) => {
    setBarMode(next);
    try {
      localStorage.setItem(COMPOSER_MODE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };
  const [popoverIndex, setPopoverIndex] = useState(0);
  const [dismissedTrigger, setDismissedTrigger] = useState<string | null>(null);
  const [indexedFiles, setIndexedFiles] = useState<string[]>([]);
  const indexedProjectRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const compactOptionsBtnRef = useRef<HTMLButtonElement | null>(null);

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
    const timer = window.setTimeout(
      () => {
        void getProjectFileIndex(gatewayConfig, pid, q || undefined).then((files) => {
          if (!cancelled) {
            setIndexedFiles(files);
          }
        });
      },
      q ? 100 : 0
    );
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    mentionMatch,
    session.projectId,
    gatewayConfig,
    workspaceFiles?.hasGatewayRoot,
    indexedFiles.length,
  ]);

  const slashMatch = useMemo(() => {
    const m = input.match(/^\/([^\s]*)$/);
    return m ? { full: m[0], query: m[1].toLowerCase() } : null;
  }, [input]);

  const enabledSkills = useMemo(() => skills.filter((s) => s.enabled), [skills]);
  const { tasks: projectTasks } = useProjectTasks(session.projectId);
  // The session chip only makes sense when the project has a folder and Cortex is on for it.
  const { data: cortexStatus } = useCortexStatus(session.projectId, Boolean(workspaceFiles?.hasGatewayRoot));
  const cortexAvailable = Boolean(cortexStatus?.enabled);

  const mentionItems = useMemo<MentionItem[]>(() => {
    if (!mentionMatch || dismissedTrigger === input) return [];
    const q = mentionMatch.query;
    const out: MentionItem[] = [];

    // 0. Project Tasks (@EAY-1, @task, or title match)
    if (projectTasks.length > 0) {
      const taskMatches = projectTasks
        .filter((t) => {
          if (!q || q === 'task' || q === 'tasks') return t.status !== 'cancelled';
          return (
            t.key.toLowerCase().includes(q) ||
            t.title.toLowerCase().includes(q) ||
            t.status.toLowerCase().includes(q) ||
            t.labels.some((l) => l.toLowerCase().includes(q))
          );
        })
        .sort((a, b) => {
          const aKey = a.key.toLowerCase().startsWith(q) ? 1 : 0;
          const bKey = b.key.toLowerCase().startsWith(q) ? 1 : 0;
          return bKey - aKey || a.seq_num - b.seq_num;
        });
      for (const t of taskMatches.slice(0, q ? 8 : 5)) {
        out.push({
          id: `task_${t.id}`,
          kind: 'task',
          label: `@${t.key}`,
          sublabel: `${TASK_STATUS_META[t.status]?.label || t.status} · ${t.title.slice(0, 48)}`,
          taskId: t.id,
          taskKey: t.key,
        });
      }
    }

    // 1. Enabled Gateway Skills (@skill-name)
    const skillMatches = enabledSkills
      .filter(
        (sk) =>
          !q ||
          sk.name.toLowerCase().includes(q) ||
          (sk.description || '').toLowerCase().includes(q)
      )
      .sort((a, b) => {
        const aStarts = a.name.toLowerCase().startsWith(q) ? 1 : 0;
        const bStarts = b.name.toLowerCase().startsWith(q) ? 1 : 0;
        return bStarts - aStarts || a.name.localeCompare(b.name);
      });
    for (const sk of skillMatches.slice(0, q ? 10 : 6)) {
      out.push({
        id: `skill_${sk.name}`,
        kind: 'skill',
        label: `@${sk.name}`,
        sublabel: sk.description ? sk.description.slice(0, 72) : 'Gateway skill',
        skillName: sk.name,
      });
    }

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
  }, [mentionMatch, dismissedTrigger, input, workspaceFiles, indexedFiles, enabledSkills]);

  const skillPromptTemplates = useMemo<PromptTemplate[]>(
    () =>
      enabledSkills.map((sk) => ({
        id: `skill_tpl_${sk.name}`,
        command: `/${sk.name}`,
        title: `Skill · ${sk.name}`,
        description: sk.description || `Run with Gateway Skill ${sk.name}`,
        body: `@${sk.name}`,
        builtin: true,
      })),
    [enabledSkills]
  );

  const filteredPrompts = useMemo(() => {
    const allTemplates = [...promptTemplates, ...skillPromptTemplates];
    if (promptLibraryOpen) return allTemplates;
    if (!slashMatch || dismissedTrigger === input) return [];
    const q = slashMatch.query;
    return allTemplates.filter(
      (t) =>
        t.command.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
    );
  }, [promptLibraryOpen, slashMatch, dismissedTrigger, input, promptTemplates, skillPromptTemplates]);

  const showMentionPopover = mentionItems.length > 0 && !promptLibraryOpen;
  const showPromptPopover =
    promptLibraryOpen ||
    (Boolean(slashMatch) && dismissedTrigger !== input && filteredPrompts.length > 0);

  const handleSelectMention = async (item: MentionItem) => {
    setPopoverIndex(0);
    if (item.kind === 'task' && item.taskId && item.taskKey) {
      const task = projectTasks.find((t) => t.id === item.taskId);
      setInput((prev) => prev.replace(/(^|\s)@[^\s@]*$/, `$1@${item.taskKey} `));
      if (task) {
        const md = buildTaskMarkdown(task);
        const attName = `task-${task.key}.md`;
        setAttachments((prev) => [
          ...prev.filter((a) => a.name !== attName),
          {
            id: `att_task_${task.id}`,
            name: attName,
            mimeType: 'text/markdown',
            kind: 'text',
            textContent: md,
            size: md.length,
          },
        ]);
      }
      requestAnimationFrame(() => textareaRef.current?.focus());
      return;
    }
    if (item.kind === 'skill' && item.skillName) {
      const skName = item.skillName;
      setInput((prev) => prev.replace(/(^|\s)@[^\s@]*$/, `$1@${skName} `));
      onUpdateSession((prev) => ({
        ...prev,
        skills: prev.skills.includes(skName) ? prev.skills : [...prev.skills, skName],
      }));
      requestAnimationFrame(() => textareaRef.current?.focus());
      return;
    }
    setInput((prev) => prev.replace(/(^|\s)@[^\s@]*$/, '$1'));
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

  // Drag a file from the explorer onto the composer to attach it (same path as @file).
  const [{ isFileOver }, fileDropRef] = useDrop(
    () => ({
      accept: DND_ITEM_TYPES.TREE_ENTRY,
      canDrop: (item: TreeEntryDragItem) => !item.isDir,
      drop: (item: TreeEntryDragItem) => {
        void handleSelectMention({ id: `drop_${item.path}`, kind: 'file', label: item.name, path: item.path });
        return { handled: true };
      },
      collect: (m) => ({ isFileOver: m.isOver({ shallow: true }) && m.canDrop() }),
    }),
    [handleSelectMention]
  );

  const handleSelectPromptTemplate = (tpl: PromptTemplate) => {
    if (tpl.id.startsWith('skill_tpl_')) {
      const skName = tpl.id.slice('skill_tpl_'.length);
      onUpdateSession((prev) => ({
        ...prev,
        skills: prev.skills.includes(skName) ? prev.skills : [...prev.skills, skName],
      }));
      setInput(`@${skName} `);
    } else {
      setInput(`${tpl.body}\n\n`);
    }
    setPromptLibraryOpen(false);
    setPopoverIndex(0);
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  // Grouped model choices
  const modelOptions = useMemo<ComposerModelOption[]>(
    () => buildModelOptions(models, combos, agents, modelSearch),
    [models, combos, agents, modelSearch]
  );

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

  const inheritedAgentSkills = activeAgent?.skills || [];
  const allSkillsActive = !session.skills.includes('none') && !session.skills.includes('-');
  const isCompactPane = paneTier === 'compact';
  const isMediumPane = paneTier === 'medium';

  return (
    <div
      data-composer-tier={paneTier}
      data-whip-composer-root="true"
      className={`${
        isCompactPane ? 'px-2.5 pb-2.5 pt-1.5' : isMediumPane ? 'px-3.5 pb-3 pt-2' : 'px-5 pb-4 pt-2'
      } bg-[var(--bg-canvas)]/90 backdrop-blur-[2px] workspace-composer-wrap`}
    >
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

        {/* Active Skills & Context Strip */}
        <ComposerSkillsStrip
          session={session}
          enabledSkills={enabledSkills}
          inheritedAgentSkills={inheritedAgentSkills}
          allSkillsActive={allSkillsActive}
          onUpdateSession={onUpdateSession}
          compact={paneTier !== 'wide'}
          onOpenContextMenu={() => {
            setContextMenuOpen(true);
            setModelPickerOpen(false);
            setToolsMenuOpen(false);
          }}
        />

        <div
          ref={(node) => {
            fileDropRef(node);
          }}
          className={`relative rounded-[var(--radius-lg)] border bg-[var(--bg-surface)] focus-within:border-[var(--accent)]/50 transition-colors ${
            isFileOver
              ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/30'
              : 'border-[var(--border-strong)]'
          }`}
        >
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
              if (e.key === 'Tab' && e.shiftKey) {
                e.preventDefault();
                onUpdateSession((prev) => ({
                  ...prev,
                  executionMode: getNextExecutionMode(prev.executionMode),
                }));
                return;
              }
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                onSend();
              }
            }}
            rows={1}
            aria-label="Prompt"
            placeholder={
              isCompactPane
                ? isTerminal
                  ? 'Prompt or command...'
                  : 'Message or describe task...'
                : isTerminal
                ? 'Enter prompt or command... (Enter to execute)'
                : session.mode === 'vibe'
                ? 'Describe what to build, refactor, or prototype... (Enter to send)'
                : session.mode === 'research'
                ? 'Ask a research question, paste notes, or attach a PDF...'
                : session.mode === 'writing'
                ? 'Draft, outline, or refine a document...'
                : 'Message eay-gateway...'
            }
            className={`w-full resize-none bg-transparent ${
              isCompactPane ? 'px-3 pt-2.5 pb-1.5 text-[13px]' : 'px-4 pt-3 pb-2 text-sm'
            } text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none leading-relaxed max-h-[180px]`}
          />

          {/* Hidden file input shared across compact, medium, and wide composer bars */}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            onChange={handleFilePick}
            className="hidden"
          />

          {/* Bottom Control Bar */}
          {(() => {
            const webMode = getWebMode(session);
            const webEnabled = webMode !== 'off';
            const compactBadgeCount = activeContextCount + (webEnabled ? 1 : 0);
            const battleHref = buildBattlePromptUrl({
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
            });

            return (
              <div
                data-whip-scope="composer"
                className={`flex items-center justify-between ${
                  isCompactPane ? 'gap-1.5 px-2 py-1.5' : 'gap-2 px-3 py-2'
                } border-t border-[var(--border-subtle)]/70`}
              >
                <div
                  className={`flex items-center ${
                    isCompactPane || isMediumPane ? 'gap-1 flex-nowrap' : 'gap-1.5 flex-wrap'
                  } min-w-0 flex-1`}
                >
                  {/* Model / Agent Selector */}
                  <div
                    data-whip-target="model-picker"
                    className={isCompactPane ? 'min-w-0 max-w-[116px]' : 'shrink-0'}
                  >
                    <ComposerModelPicker
                      currentModel={session.model}
                      isOpen={modelPickerOpen}
                      modelSearch={modelSearch}
                      modelOptions={modelOptions}
                      onToggle={() => {
                        setModelPickerOpen((v) => !v);
                        setContextMenuOpen(false);
                        setToolsMenuOpen(false);
                        setCompactOptionsOpen(false);
                      }}
                      onClose={() => {
                        setModelPickerOpen(false);
                        setModelSearch('');
                      }}
                      onSearchChange={setModelSearch}
                      onSelectModel={(modelId) => {
                        onUpdateSession((prev) => ({ ...prev, model: modelId }));
                        setModelPickerOpen(false);
                        setModelSearch('');
                      }}
                    />
                  </div>

                  {/* COMPACT MODE (< 360px pane): Single consolidated Prompt Options button */}
                  {isCompactPane ? (
                    <>
                      <button
                        ref={compactOptionsBtnRef}
                        type="button"
                        data-whip-target="compact-options"
                        onClick={() => {
                          setModelPickerOpen(false);
                          setContextMenuOpen(false);
                          setToolsMenuOpen(false);
                          setCompactOptionsOpen((v) => !v);
                        }}
                        aria-label="Prompt options"
                        aria-expanded={compactOptionsOpen}
                        aria-haspopup="menu"
                        title="Web search, Context, Attach file, @Mention & Tools"
                        className={`relative h-7 px-2 rounded-[var(--radius-sm)] border inline-flex items-center gap-1 text-xs transition-colors shrink-0 cursor-pointer ${
                          compactOptionsOpen || compactBadgeCount > 0
                            ? 'bg-[var(--accent-soft)] border-[var(--accent)]/50 text-[var(--text-primary)]'
                            : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <Plus className="w-3.5 h-3.5 shrink-0" />
                        {compactBadgeCount > 0 && (
                          <span className="font-mono text-[10px] text-[var(--accent)] tabular-nums">
                            {compactBadgeCount}
                          </span>
                        )}
                      </button>

                      <AnchoredPopover
                        open={compactOptionsOpen}
                        anchorRef={compactOptionsBtnRef}
                        onClose={() => setCompactOptionsOpen(false)}
                        placement="top-start"
                        width={236}
                        ariaLabel="Prompt options"
                      >
                        <div className="p-1 space-y-0.5 text-xs">
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              onUpdateSession((prev) => ({
                                ...prev,
                                ...webModePatch(nextWebMode(getWebMode(prev))),
                              }));
                            }}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-2">
                              {webMode === 'deep' ? (
                                <Telescope className="w-3.5 h-3.5 text-[var(--accent)]" />
                              ) : (
                                <Globe
                                  className={`w-3.5 h-3.5 ${
                                    webEnabled ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                                  }`}
                                />
                              )}
                              <span>Web Search</span>
                            </span>
                            <span className="font-mono text-[10px] text-[var(--text-muted)] uppercase">
                              {webMode}
                            </span>
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setCompactOptionsOpen(false);
                              setContextMenuOpen(true);
                            }}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-2">
                              <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                              <span>Context &amp; Skills</span>
                            </span>
                            {activeContextCount > 0 && (
                              <span className="font-mono text-[10px] text-[var(--accent)] tabular-nums">
                                {activeContextCount}
                              </span>
                            )}
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setCompactOptionsOpen(false);
                              fileInputRef.current?.click();
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                          >
                            <Paperclip className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                            <span>Attach File</span>
                          </button>

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setCompactOptionsOpen(false);
                              setPromptLibraryOpen(false);
                              setDismissedTrigger(null);
                              setInput(
                                (prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}@`
                              );
                              requestAnimationFrame(() => textareaRef.current?.focus());
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                          >
                            <AtSign className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                            <span>Mention File / Skill (@)</span>
                          </button>

                          <div className="my-1 mx-1.5 border-t border-[var(--border-subtle)]" />

                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setCompactOptionsOpen(false);
                              setToolsMenuOpen(true);
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
                            <span>Reasoning, Mode &amp; Tools</span>
                          </button>
                        </div>
                      </AnchoredPopover>

                      {/* Portaled Context & Tools dialogs triggered from compact menu */}
                      <ComposerContextPopover
                        session={session}
                        teams={teams}
                        skills={skills}
                        mcpServers={mcpServers}
                        activeContextCount={activeContextCount}
                        isOpen={contextMenuOpen}
                        hideTrigger
                        externalAnchorRef={compactOptionsBtnRef}
                        onToggle={() => setContextMenuOpen((v) => !v)}
                        onClose={() => setContextMenuOpen(false)}
                        onUpdateSession={onUpdateSession}
                        onOpenProtocols={() => {
                          setContextMenuOpen(false);
                          onOpenMedia('protocols');
                        }}
                      />
                      <ComposerToolsPopover
                        isOpen={toolsMenuOpen}
                        barMode={barMode}
                        reasoningEffort={session.reasoningEffort}
                        executionMode={session.executionMode || 'full_auto'}
                        battleHref={battleHref}
                        hideTrigger
                        externalAnchorRef={compactOptionsBtnRef}
                        onToggle={() => setToolsMenuOpen((v) => !v)}
                        onClose={() => setToolsMenuOpen(false)}
                        onChangeBarMode={handleChangeBarMode}
                        onChangeReasoning={(effort) =>
                          onUpdateSession((prev) => ({ ...prev, reasoningEffort: effort }))
                        }
                        onChangeExecutionMode={(mode) =>
                          onUpdateSession((prev) => ({ ...prev, executionMode: mode }))
                        }
                        onOpenPromptLibrary={() => setPromptLibraryOpen(true)}
                        onOpenMedia={() => onOpenMedia('images')}
                        onOpenInspector={onOpenInspector}
                      />
                    </>
                  ) : (
                    <>
                      {barMode === 'pro' && !isMediumPane && (
                        <>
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

                          {/* Execution / Tool Approval Mode selector */}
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
                            title="Tool & approval policy for this chat (Shift+Tab to switch)"
                            options={EXECUTION_MODE_OPTIONS.map((opt) => {
                              const Icon = opt.icon;
                              return {
                                value: opt.value,
                                label: `Mode: ${opt.triggerLabel}`,
                                sublabel: opt.description,
                                icon: <Icon className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />,
                              };
                            })}
                          />

                          <span
                            className="h-4 w-px bg-[var(--border-subtle)] mx-0.5 shrink-0"
                            aria-hidden="true"
                          />
                        </>
                      )}

                      {/* Web search: Off → Web → Deep research */}
                      <button
                        type="button"
                        data-whip-target="web-toggle"
                        onClick={() =>
                          onUpdateSession((prev) => ({
                            ...prev,
                            ...webModePatch(nextWebMode(getWebMode(prev))),
                          }))
                        }
                        aria-pressed={webEnabled}
                        aria-label={`Web search: ${webMode === 'deep' ? 'deep research' : webMode}. Click to switch.`}
                        title={[
                          webMode === 'off'
                            ? 'Web search off. Click: Web (live search & page reading)'
                            : webMode === 'web'
                            ? 'Web search on. Click: Deep research (several queries, reads 3+ sources, cited report)'
                            : 'Deep research on: plans sub-questions, searches several times, reads 3+ sources and writes a cited report. Slower and uses more tokens. Click: off',
                          webEnabled && freeSearchOnly
                            ? '\n\n⚠ No search provider connected: using free sources (news RSS, Wikipedia), which often miss docs and technical pages. Connect Brave Search, Tavily or Serper in Gateway → Providers.'
                            : '',
                        ].join('')}
                        className={`relative inline-flex items-center justify-center gap-1 ${
                          isMediumPane ? 'h-7 w-7 p-0' : 'px-2 py-1'
                        } rounded-[var(--radius-sm)] text-xs border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          webEnabled
                            ? 'bg-[var(--accent-soft)] border-[var(--accent)]/50 text-[var(--accent)] font-medium'
                            : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        {webMode === 'deep' ? (
                          <Telescope className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Globe className="w-3.5 h-3.5 shrink-0" />
                        )}
                        {!isMediumPane && <span>{webMode === 'deep' ? 'Deep' : 'Web'}</span>}
                        {webEnabled && freeSearchOnly && (
                          <span
                            aria-hidden="true"
                            className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-amber-500"
                          />
                        )}
                      </button>

                      {/* Project Cortex for this session: on (default) / off (baseline for usage comparison) */}
                      {cortexAvailable && (
                        <button
                          type="button"
                          data-whip-target="cortex-toggle"
                          onClick={() => onUpdateSession((prev) => ({ ...prev, cortexOff: !prev.cortexOff }))}
                          aria-pressed={!session.cortexOff}
                          aria-label={`Project Cortex ${session.cortexOff ? 'off' : 'on'} for this session. Click to switch.`}
                          title={
                            session.cortexOff
                              ? 'Cortex off: the agent explores files itself (counts as the baseline in Usage). Click to turn on.'
                              : 'Cortex on: the agent starts from the compact project index. Click to run this session without it.'
                          }
                          className={`inline-flex items-center justify-center gap-1 ${
                            isMediumPane ? 'h-7 w-7 p-0' : 'px-2 py-1'
                          } rounded-[var(--radius-sm)] text-xs border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            session.cortexOff
                              ? 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-muted)] line-through hover:text-[var(--text-primary)]'
                              : 'bg-[var(--accent-secondary-soft)] border-[var(--accent-secondary)]/50 text-[var(--accent-secondary)] font-medium'
                          }`}
                        >
                          <BrainCircuit className="w-3.5 h-3.5 shrink-0" />
                          {!isMediumPane && <span>Cortex</span>}
                        </button>
                      )}

                      {/* Context / Headers popover (Skills, Team, MCP, Guardrails) */}
                      <ComposerContextPopover
                        session={session}
                        teams={teams}
                        skills={skills}
                        mcpServers={mcpServers}
                        activeContextCount={activeContextCount}
                        isOpen={contextMenuOpen}
                        compact={isMediumPane}
                        onToggle={() => {
                          setContextMenuOpen((v) => !v);
                          setModelPickerOpen(false);
                          setToolsMenuOpen(false);
                        }}
                        onClose={() => setContextMenuOpen(false)}
                        onUpdateSession={onUpdateSession}
                        onOpenProtocols={() => {
                          setContextMenuOpen(false);
                          onOpenMedia('protocols');
                        }}
                      />

                      {/* Attach file */}
                      <button
                        type="button"
                        data-whip-target="attach-btn"
                        onClick={() => fileInputRef.current?.click()}
                        aria-label="Attach file"
                        title="Attach image, PDF, or code file"
                        className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer shrink-0"
                      >
                        <Paperclip className="w-4 h-4" />
                      </button>

                      {/* @ Context & Skill Mention trigger */}
                      <button
                        type="button"
                        data-whip-target="mention-btn"
                        onClick={() => {
                          setPromptLibraryOpen(false);
                          setToolsMenuOpen(false);
                          setDismissedTrigger(null);
                          setInput((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}@`);
                          requestAnimationFrame(() => textareaRef.current?.focus());
                        }}
                        aria-label="Mention skill or project file"
                        title="Mention @skill, project file, or @git-diff (type @)"
                        className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer shrink-0"
                      >
                        <AtSign className="w-4 h-4" />
                      </button>

                      {barMode === 'clean' || isMediumPane ? (
                        <ComposerToolsPopover
                          isOpen={toolsMenuOpen}
                          barMode={barMode}
                          reasoningEffort={session.reasoningEffort}
                          executionMode={session.executionMode || 'full_auto'}
                          battleHref={battleHref}
                          compact={isMediumPane}
                          onToggle={() => {
                            setToolsMenuOpen((v) => !v);
                            setModelPickerOpen(false);
                            setContextMenuOpen(false);
                          }}
                          onClose={() => setToolsMenuOpen(false)}
                          onChangeBarMode={handleChangeBarMode}
                          onChangeReasoning={(effort) =>
                            onUpdateSession((prev) => ({ ...prev, reasoningEffort: effort }))
                          }
                          onChangeExecutionMode={(mode) =>
                            onUpdateSession((prev) => ({ ...prev, executionMode: mode }))
                          }
                          onOpenPromptLibrary={() => setPromptLibraryOpen(true)}
                          onOpenMedia={() => onOpenMedia('images')}
                          onOpenInspector={onOpenInspector}
                        />
                      ) : (
                        <>
                          <span
                            className="h-4 w-px bg-[var(--border-subtle)] mx-0.5 shrink-0"
                            aria-hidden="true"
                          />

                          {/* / Prompt Library trigger */}
                          <button
                            type="button"
                            onClick={() => setPromptLibraryOpen((v) => !v)}
                            aria-label="Prompt library"
                            title="Slash Prompt Library (/review, /fix, /test, custom templates)"
                            className={`p-1.5 rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                              promptLibraryOpen
                                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                            }`}
                          >
                            <BookMarked className="w-4 h-4" />
                          </button>

                          {/* Media & Multi-Protocol Studio */}
                          <button
                            type="button"
                            onClick={() => onOpenMedia('images')}
                            aria-label="Media and protocol studio"
                            title="Media & Protocol Studio (Images, TTS, Audio Transcribe, Embeddings, /v1/messages, /v1/responses)"
                            className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                          >
                            <Sparkles className="w-4 h-4" />
                          </button>

                          {/* Inspect Request JSON/Headers */}
                          <button
                            type="button"
                            onClick={onOpenInspector}
                            aria-label="Inspect request payload"
                            title="Inspect /v1/chat/completions payload & x-eay headers"
                            className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                          >
                            <Terminal className="w-4 h-4" />
                          </button>

                          {/* Deep Link to eay-battle */}
                          {BATTLE_ENABLED && (
                            <a
                              href={battleHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Compare prompt in eay-battle"
                              aria-label="Compare in eay-battle"
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-[var(--radius-sm)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors no-underline"
                            >
                              <Swords className="w-3.5 h-3.5 text-[var(--icon-accent)]" />
                              <span className="hidden sm:inline">Battle</span>
                            </a>
                          )}

                          <button
                            type="button"
                            onClick={() => handleChangeBarMode('clean')}
                            aria-label="Switch to Clean composer bar"
                            title="Switch to Clean composer bar"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] text-[11px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <SlidersHorizontal className="w-3 h-3" />
                            <span>Clean</span>
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>

                {/* Send / Queue / Interrupt / Stop controls */}
                <div className="shrink-0 flex items-center gap-1.5">
                  {isStreaming && onToggleBusySendMode && (
                    <button
                      type="button"
                      data-whip-target="queue-btn"
                      onClick={onToggleBusySendMode}
                      title={
                        busySendMode === 'queue'
                          ? 'While running: Queue messages (click to switch to Interrupt & Override)'
                          : 'While running: Interrupt & Override immediately (click to switch to Queue)'
                      }
                      className={`inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-mono rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                        busySendMode === 'interrupt'
                          ? 'bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25'
                          : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {busySendMode === 'interrupt' ? (
                        <Zap className="w-3 h-3" />
                      ) : (
                        <ListOrdered className="w-3 h-3" />
                      )}
                      {!isCompactPane && (
                        <span>
                          {busySendMode === 'interrupt'
                            ? 'Override'
                            : queuedCount > 0
                            ? `Queue (${queuedCount})`
                            : 'Queue'}
                        </span>
                      )}
                    </button>
                  )}

                  {isStreaming && (input.trim() || attachments.length > 0) && (
                    <button
                      type="button"
                      onClick={onSend}
                      title={
                        busySendMode === 'interrupt'
                          ? 'Stop current run and send immediately (Enter)'
                          : 'Add message to queue (Enter)'
                      }
                      aria-label={
                        busySendMode === 'interrupt'
                          ? 'Interrupt and send message'
                          : 'Queue message'
                      }
                      className={`inline-flex items-center justify-center ${
                        isCompactPane ? 'w-7 h-7' : 'w-8 h-8'
                      } rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity cursor-pointer`}
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                  )}

                  {broadcastTargetCount > 0 && onToggleBroadcast && (
                    <button
                      type="button"
                      onClick={onToggleBroadcast}
                      aria-pressed={broadcastOn}
                      title={
                        broadcastOn
                          ? `Sending to this chat + ${broadcastTargetCount} other pane(s) — click to send here only`
                          : `Send to all ${broadcastTargetCount + 1} chat panes at once`
                      }
                      className={`inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-mono rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                        broadcastOn
                          ? 'bg-[var(--accent-soft)] border-[var(--accent)]/60 text-[var(--text-primary)]'
                          : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <Columns2 className="w-3 h-3" />
                      {paneTier === 'wide' && <span>×{broadcastTargetCount + 1}</span>}
                    </button>
                  )}

                  {isStreaming ? (
                    <button
                      type="button"
                      data-whip-target="stop-btn"
                      onClick={handleStop}
                      className={`inline-flex items-center gap-1.5 ${
                        isCompactPane ? 'px-2 py-1.5' : 'px-3 py-1.5'
                      } text-xs font-medium rounded-[var(--radius-sm)] bg-red-500/20 border border-red-500/40 text-red-300 hover:bg-red-500/30 transition-colors cursor-pointer`}
                    >
                      <Square className="w-3 h-3 fill-current" />
                      {!isCompactPane && <span>Stop</span>}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onSend}
                      disabled={!input.trim() && attachments.length === 0}
                      aria-label="Send message"
                      className={`inline-flex items-center justify-center ${
                        isCompactPane ? 'w-7 h-7' : 'w-8 h-8'
                      } rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-35 transition-opacity cursor-pointer`}
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
};
