import React from 'react';
import { History, Plus, Settings2, X } from 'lucide-react';
import type { AssistantThread, UiContext } from '../../lib/workspace/assistantThread';
import type { EyaGesture, EyaReaction } from '../../lib/workspace/eyaReactions';
import { PAGE_LABELS } from '../../lib/assistant/assistantPanelUtils';
import { COPILOT_NAME, EyaCharacter, EyaMood } from './EyaCharacter';

export interface AssistantPanelHeaderProps {
  eyaMood: EyaMood;
  reaction: { kind: EyaReaction; nonce: number } | null;
  gesture: { kind: EyaGesture; nonce: number } | null;
  isAscii: boolean;
  reducedMotion: boolean;
  uiContext: UiContext;
  subtitleParts: string[];
  historyOpen: boolean;
  setHistoryOpen: React.Dispatch<React.SetStateAction<boolean>>;
  threads: AssistantThread[];
  iconBtn: string;
  newChat: () => void;
  onOpenSettings: () => void;
  onClose: () => void;
  activeThemeLabel: string;
}

export const AssistantPanelHeader: React.FC<AssistantPanelHeaderProps> = ({
  eyaMood,
  reaction,
  gesture,
  isAscii,
  reducedMotion,
  uiContext,
  subtitleParts,
  historyOpen,
  setHistoryOpen,
  threads,
  iconBtn,
  newChat,
  onOpenSettings,
  onClose,
  activeThemeLabel,
}) => {
  return (
    <>
            {/* Header (h-13 matches AppTopBar hairline) */}
            <header className="h-13 px-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0 bg-[var(--bg-surface)]">
              <div className="flex items-center gap-2.5 min-w-0">
                <EyaCharacter
                  size="sm"
                  mood={eyaMood}
                  reaction={reaction?.kind ?? null}
                  reactionNonce={reaction?.nonce ?? 0}
                  gesture={gesture?.kind ?? null}
                  gestureNonce={gesture?.nonce ?? 0}
                  interactive
                  isAscii={isAscii}
                  reducedMotion={reducedMotion}
                  projectName={uiContext.projectName}
                />
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-[var(--text-primary)] leading-tight truncate">
                    {COPILOT_NAME}
                  </div>
                  <div className="text-[10.5px] font-mono text-[var(--text-muted)] leading-tight mt-0.5 truncate">
                    {subtitleParts.join(' · ')}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setHistoryOpen((v) => !v)}
                  aria-label="Conversation history"
                  aria-expanded={historyOpen}
                  title="Conversation history"
                  className={`inline-flex items-center gap-1 px-1.5 py-1.5 rounded-[var(--radius-sm)] text-xs transition-colors cursor-pointer ${
                    historyOpen
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-strong)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-transparent'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  {threads.length > 0 && (
                    <span className="text-[10px] font-mono tabular-nums">{threads.length}</span>
                  )}
                </button>
                <button
                  type="button"
                  className={iconBtn}
                  onClick={newChat}
                  aria-label="New chat"
                  title="New chat"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  className={iconBtn}
                  onClick={onOpenSettings}
                  aria-label="Assistant settings"
                  title="Assistant settings"
                >
                  <Settings2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  className={iconBtn}
                  onClick={onClose}
                  aria-label="Close assistant"
                  title="Close (Esc)"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </header>

            {/* Quiet Live UI Context Strip (unboxed metadata, zero pills) */}
            <div className="px-3.5 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/55 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] min-w-0 shrink-0">
              <span className="font-medium text-[var(--text-secondary)] shrink-0">
                {PAGE_LABELS[uiContext.page] || uiContext.page}
              </span>
              {uiContext.projectName && (
                <>
                  <span aria-hidden="true">/</span>
                  <span className="truncate text-[var(--text-secondary)]">
                    {uiContext.projectName}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="truncate font-mono text-[10.5px]">{activeThemeLabel}</span>
            </div>
    </>
  );
};
