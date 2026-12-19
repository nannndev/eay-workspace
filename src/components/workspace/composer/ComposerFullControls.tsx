import React from 'react';
import {
  AtSign,
  BookMarked,
  BrainCircuit,
  Globe,
  Paperclip,
  SlidersHorizontal,
  Sparkles,
  Telescope,
  Terminal,
} from 'lucide-react';
import {
  ExecutionMode,
  GatewayMcpServer,
  GatewaySkill,
  GatewayTeam,
  ReasoningEffort,
  WorkspaceSession,
} from '../../../types/gateway';
import { WebMode, getWebMode, nextWebMode, webModePatch } from '../../../lib/workspace/webMode';
import { EXECUTION_MODE_OPTIONS } from '../../../lib/workspace/executionModes';
import { CustomSelect } from '../../ui/CustomSelect';
import { ComposerContextPopover } from './ComposerContextPopover';
import { ComposerBarMode, ComposerToolsPopover } from './ComposerToolsPopover';

interface ComposerFullControlsProps {
  session: WorkspaceSession;
  onUpdateSession: (updater: (prev: WorkspaceSession) => WorkspaceSession) => void;
  webMode: WebMode;
  webEnabled: boolean;
  teams: GatewayTeam[];
  skills: GatewaySkill[];
  mcpServers: GatewayMcpServer[];
  activeContextCount: number;
  contextMenuOpen: boolean;
  setContextMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setModelPickerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  toolsMenuOpen: boolean;
  setToolsMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setPromptLibraryOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setDismissedTrigger: React.Dispatch<React.SetStateAction<string | null>>;
  setInput: React.Dispatch<React.SetStateAction<string>>;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  barMode: ComposerBarMode;
  handleChangeBarMode: (next: ComposerBarMode) => void;
  onOpenMedia: (initialTab?: 'images' | 'tts' | 'transcribe' | 'protocols') => void;
  onOpenInspector: () => void;
  isMediumPane: boolean;
  freeSearchOnly: boolean;
  cortexAvailable: boolean;
  promptLibraryOpen: boolean;
}

/** Medium / wide pane controls: reasoning & mode selects (pro), web, Cortex, context, attach, mention and tools. */
export const ComposerFullControls: React.FC<ComposerFullControlsProps> = ({
  session,
  onUpdateSession,
  webMode,
  webEnabled,
  teams,
  skills,
  mcpServers,
  activeContextCount,
  contextMenuOpen,
  setContextMenuOpen,
  setModelPickerOpen,
  toolsMenuOpen,
  setToolsMenuOpen,
  setPromptLibraryOpen,
  setDismissedTrigger,
  setInput,
  textareaRef,
  fileInputRef,
  barMode,
  handleChangeBarMode,
  onOpenMedia,
  onOpenInspector,
  isMediumPane,
  freeSearchOnly,
  cortexAvailable,
  promptLibraryOpen,
}) => (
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
      isMediumPane ? 'h-7 w-7 p-0' : 'h-7 px-2'
    } rounded-[var(--radius-sm)] text-xs border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
      webEnabled
        ? 'bg-[var(--accent-soft)] border-[var(--accent)]/35 text-[var(--accent)] font-medium'
        : 'bg-transparent border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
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
        isMediumPane ? 'h-7 w-7 p-0' : 'h-7 px-2'
      } rounded-[var(--radius-sm)] text-xs border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
        session.cortexOff
          ? 'bg-transparent border-transparent text-[var(--text-muted)] line-through hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
          : 'bg-[var(--accent-secondary-soft)] border-[var(--accent-secondary)]/35 text-[var(--accent-secondary)] font-medium'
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
);
