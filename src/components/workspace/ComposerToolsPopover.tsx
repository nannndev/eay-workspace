import React, { useRef } from 'react';
import {
  BookMarked,
  Check,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Terminal,
} from 'lucide-react';
import { ExecutionMode, ReasoningEffort } from '../../types/gateway';
import {
  EXECUTION_MODE_OPTIONS,
  getExecutionModeMeta,
} from '../../lib/workspace/executionModes';
import { AnchoredPopover } from '../ui/AnchoredPopover';
import { BATTLE_ENABLED } from '../../lib/workspace/battleLink';

export type ComposerBarMode = 'clean' | 'pro';

const REASONING_OPTIONS: Array<{ value: ReasoningEffort; short: string; label: string }> = [
  { value: 'off', short: 'Off', label: 'Off' },
  { value: 'minimal', short: 'Min', label: 'Minimal' },
  { value: 'low', short: 'Low', label: 'Low' },
  { value: 'medium', short: 'Med', label: 'Medium' },
  { value: 'high', short: 'High', label: 'High' },
];

export function formatActiveOverridesSummary(
  reasoningEffort: ReasoningEffort,
  executionMode: ExecutionMode
): string | null {
  const parts: string[] = [];
  if (reasoningEffort !== 'medium') {
    const found = REASONING_OPTIONS.find((r) => r.value === reasoningEffort);
    if (found) parts.push(`Think ${found.short}`);
  }
  if (executionMode !== 'full_auto') {
    const found = EXECUTION_MODE_OPTIONS.find((m) => m.value === executionMode);
    if (found) parts.push(found.short);
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

interface ComposerToolsPopoverProps {
  isOpen: boolean;
  barMode: ComposerBarMode;
  reasoningEffort: ReasoningEffort;
  executionMode: ExecutionMode;
  battleHref: string;
  compact?: boolean;
  hideTrigger?: boolean;
  externalAnchorRef?: React.RefObject<HTMLElement | null>;
  onToggle: () => void;
  onClose: () => void;
  onChangeBarMode: (mode: ComposerBarMode) => void;
  onChangeReasoning: (effort: ReasoningEffort) => void;
  onChangeExecutionMode: (mode: ExecutionMode) => void;
  onOpenPromptLibrary: () => void;
  onOpenMedia: () => void;
  onOpenInspector: () => void;
}

export const ComposerToolsPopover: React.FC<ComposerToolsPopoverProps> = ({
  isOpen,
  barMode,
  reasoningEffort,
  executionMode,
  battleHref,
  compact = false,
  hideTrigger = false,
  externalAnchorRef,
  onToggle,
  onClose,
  onChangeBarMode,
  onChangeReasoning,
  onChangeExecutionMode,
  onOpenPromptLibrary,
  onOpenMedia,
  onOpenInspector,
}) => {
  const internalBtnRef = useRef<HTMLButtonElement | null>(null);
  const effectiveAnchorRef = externalAnchorRef || internalBtnRef;

  const overrideSummary = formatActiveOverridesSummary(reasoningEffort, executionMode);
  const activeModeMeta = getExecutionModeMeta(executionMode);
  const ActiveModeIcon = executionMode !== 'full_auto' ? activeModeMeta.icon : SlidersHorizontal;

  return (
    <div className="relative shrink-0">
      {!hideTrigger && (
        <button
          ref={internalBtnRef}
          type="button"
          data-whip-target="tools-btn"
          onClick={onToggle}
          aria-expanded={isOpen}
          aria-label="Composer tools and settings"
          title="Reasoning, execution mode (Shift+Tab), prompt library & pro tools"
          className={`inline-flex items-center justify-center gap-1.5 ${
            compact ? 'h-7 w-7 p-0' : 'px-2 py-1'
          } rounded-[var(--radius-sm)] text-xs border transition-colors cursor-pointer whitespace-nowrap ${
            isOpen || overrideSummary
              ? 'bg-[var(--accent-soft)] border-[var(--accent)]/45 text-[var(--text-primary)]'
              : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
          }`}
        >
          <ActiveModeIcon className="w-3.5 h-3.5 shrink-0" />
          {!compact && <span>{overrideSummary || 'Tools'}</span>}
        </button>
      )}

      <AnchoredPopover
        open={isOpen}
        anchorRef={effectiveAnchorRef}
        onClose={onClose}
        placement="top-start"
        width={304}
        maxHeight={460}
        role="dialog"
        ariaLabel="Composer tools and mode"
        className="bg-[var(--bg-surface)] p-0"
      >
          {/* Toolbar density mode switcher */}
          <div className="px-3 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium text-[var(--text-primary)]">Toolbar Mode</div>
              <div className="text-[10px] text-[var(--text-muted)]">
                {barMode === 'clean' ? 'Focused bar, extras here' : 'All controls shown inline'}
              </div>
            </div>
            <div className="inline-flex items-center p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => onChangeBarMode('clean')}
                className={`px-2 py-0.5 text-[11px] rounded-[calc(var(--radius-sm)-2px)] transition-colors cursor-pointer ${
                  barMode === 'clean'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                Clean
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeBarMode('pro');
                  onClose();
                }}
                className={`px-2 py-0.5 text-[11px] rounded-[calc(var(--radius-sm)-2px)] transition-colors cursor-pointer ${
                  barMode === 'pro'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                Pro
              </button>
            </div>
          </div>

          {/* Reasoning Effort */}
          <div className="px-3 py-2.5 border-b border-[var(--border-subtle)] space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
              <span>Reasoning Effort</span>
              <span className="text-[var(--text-secondary)]">
                {REASONING_OPTIONS.find((r) => r.value === reasoningEffort)?.label || 'Medium'}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
              {REASONING_OPTIONS.map((opt) => {
                const active = reasoningEffort === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onChangeReasoning(opt.value)}
                    className={`py-1 text-[11px] rounded-[calc(var(--radius-sm)-2px)] transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium border border-[var(--border-strong)]/60'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.short}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Execution / Approval Mode */}
          <div className="px-2 py-2 border-b border-[var(--border-subtle)] space-y-0.5">
            <div className="px-1.5 pb-1.5 flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
              <span>Modes</span>
              <span className="normal-case tracking-normal inline-flex items-center gap-1 text-[10px]">
                <kbd className="px-1 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[9.5px]">
                  ⇧
                </kbd>
                <span>+</span>
                <kbd className="px-1 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[9.5px]">
                  tab
                </kbd>
                <span>to switch</span>
              </span>
            </div>
            {EXECUTION_MODE_OPTIONS.map((opt) => {
              const active = executionMode === opt.value;
              const Icon = opt.icon;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChangeExecutionMode(opt.value)}
                  className={`w-full flex items-start justify-between gap-2.5 px-2 py-1.5 rounded-[var(--radius-sm)] text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] ring-1 ring-[var(--accent)]/35'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-medium leading-tight">{opt.label}</div>
                      <div className="text-[10.5px] text-[var(--text-muted)] leading-snug mt-0.5">
                        {opt.description}
                      </div>
                    </div>
                  </div>
                  {active && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0 mt-0.5" />}
                </button>
              );
            })}
          </div>

          {/* Power Actions */}
          <div className="p-1.5 space-y-0.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPromptLibrary();
              }}
              className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-[var(--radius-sm)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <BookMarked className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                <span>Prompt Library</span>
              </span>
              <kbd className="text-[10px] font-mono text-[var(--text-muted)]">/</kbd>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenMedia();
              }}
              className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-[var(--radius-sm)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                <span>Media &amp; Protocol Studio</span>
              </span>
              <span className="text-[10px] font-mono text-[var(--text-muted)]">Images · TTS</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenInspector();
              }}
              className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-[var(--radius-sm)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Terminal className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                <span>Inspect Request JSON</span>
              </span>
              <span className="text-[10px] font-mono text-[var(--text-muted)]">x-eay</span>
            </button>

            {BATTLE_ENABLED && (
              <a
                href={battleHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={onClose}
                className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-[var(--radius-sm)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors no-underline"
              >
                <span className="inline-flex items-center gap-2">
                  <Swords className="w-3.5 h-3.5 text-[var(--icon-accent)]" />
                  <span>Compare in Battle</span>
                </span>
                <span className="text-[10px] font-mono text-[var(--text-muted)]">eay-battle</span>
              </a>
            )}
          </div>
      </AnchoredPopover>
    </div>
  );
};
