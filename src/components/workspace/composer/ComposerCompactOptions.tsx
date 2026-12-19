import React from 'react';
import { AtSign, Globe, Paperclip, Plus, SlidersHorizontal, Sparkles, Telescope } from 'lucide-react';
import {
  GatewayMcpServer,
  GatewaySkill,
  GatewayTeam,
  WorkspaceSession,
} from '../../../types/gateway';
import { WebMode, getWebMode, nextWebMode, webModePatch } from '../../../lib/workspace/webMode';
import { AnchoredPopover } from '../../ui/AnchoredPopover';
import { ComposerContextPopover } from './ComposerContextPopover';
import { ComposerBarMode, ComposerToolsPopover } from './ComposerToolsPopover';

interface ComposerCompactOptionsProps {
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
  compactOptionsBtnRef: React.RefObject<HTMLButtonElement | null>;
  compactOptionsOpen: boolean;
  setCompactOptionsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  compactBadgeCount: number;
}

/** Compact pane (< 360px): one "Prompt options" button plus the portaled Context & Tools dialogs. */
export const ComposerCompactOptions: React.FC<ComposerCompactOptionsProps> = ({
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
  compactOptionsBtnRef,
  compactOptionsOpen,
  setCompactOptionsOpen,
  compactBadgeCount,
}) => (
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
);
