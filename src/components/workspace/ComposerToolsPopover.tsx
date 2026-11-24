import React, { useEffect, useRef } from 'react';
import {
  BookMarked,
  Check,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Terminal,
} from 'lucide-react';
import { ExecutionMode, ReasoningEffort } from '../../types/gateway';

export type ComposerBarMode = 'clean' | 'pro';

const REASONING_OPTIONS: Array<{ value: ReasoningEffort; short: string; label: string }> = [
  { value: 'off', short: 'Off', label: 'Off' },
  { value: 'minimal', short: 'Min', label: 'Minimal' },
  { value: 'low', short: 'Low', label: 'Low' },
  { value: 'medium', short: 'Med', label: 'Medium' },
  { value: 'high', short: 'High', label: 'High' },
];

const EXECUTION_OPTIONS: Array<{
  value: ExecutionMode;
  label: string;
  short: string;
  sublabel: string;
}> = [
  {
    value: 'full_auto',
    label: 'Full Auto',
    short: 'Auto',
    sublabel: 'All tools run automatically',
  },
  {
    value: 'ask_writes',
    label: 'Ask on Writes',
    short: 'Ask',
    sublabel: 'Approve edits, deletes & shell commands',
  },
  {
    value: 'manual',
    label: 'Manual',
    short: 'Manual',
    sublabel: 'Approve every tool call',
  },
  {
    value: 'read_only',
    label: 'Read-Only',
    short: 'Read-Only',
    sublabel: 'Inspect files & git without editing',
  },
  {
    value: 'no_tools',
    label: 'Chat Only',
    short: 'Chat Only',
    sublabel: 'Disable all workspace tools',
  },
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
    const found = EXECUTION_OPTIONS.find((m) => m.value === executionMode);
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
  onToggle,
  onClose,
  onChangeBarMode,
  onChangeReasoning,
  onChangeExecutionMode,
  onOpenPromptLibrary,
  onOpenMedia,
  onOpenInspector,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  const overrideSummary = formatActiveOverridesSummary(reasoningEffort, executionMode);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-label="Composer tools and settings"
        title="Reasoning, execution mode, prompt library & pro tools"
        className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-[var(--radius-sm)] text-xs border transition-colors cursor-pointer whitespace-nowrap ${
          isOpen || overrideSummary
            ? 'bg-[var(--accent-soft)] border-[var(--accent)]/45 text-[var(--text-primary)]'
            : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
        }`}
      >
        <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
        <span>{overrideSummary || 'Tools'}</span>
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Composer tools and mode"
          className="absolute bottom-full left-0 mb-2 w-76 max-w-[calc(100vw-2rem)] rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl z-40 overflow-hidden"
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
            <div className="px-1.5 pb-1 text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
              Execution Policy
            </div>
            {EXECUTION_OPTIONS.map((opt) => {
              const active = executionMode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChangeExecutionMode(opt.value)}
                  className={`w-full flex items-start justify-between gap-2 px-2 py-1.5 rounded-[var(--radius-sm)] text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium leading-tight">{opt.label}</div>
                    <div className="text-[10.5px] text-[var(--text-muted)] leading-snug">
                      {opt.sublabel}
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
          </div>
        </div>
      )}
    </div>
  );
};
