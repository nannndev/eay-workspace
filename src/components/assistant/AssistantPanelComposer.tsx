import React from 'react';
import { motion } from 'motion/react';
import { ArrowUp, Square } from 'lucide-react';
import { COPILOT_NAME } from './EyaCharacter';
import { AssistantModelPicker } from './AssistantModelPicker';

export interface AssistantPanelComposerProps {
  isConnected: boolean;
  onOpenSettings: () => void;
  submitPulseNonce: number;
  reducedMotion: boolean;
  send: () => void;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  input: string;
  setInput: React.Dispatch<React.SetStateAction<string>>;
  busy: boolean;
  abortRef: React.RefObject<AbortController | null>;
}

export const AssistantPanelComposer: React.FC<AssistantPanelComposerProps> = ({
  isConnected,
  onOpenSettings,
  submitPulseNonce,
  reducedMotion,
  send,
  inputRef,
  input,
  setInput,
  busy,
  abortRef,
}) => {
  return (
    <>
            {/* Composer Footer */}
            <div className="p-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] shrink-0 space-y-2">
              {!isConnected && (
                <div className="px-2.5 py-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-center justify-between gap-2 text-xs">
                  <span className="text-[var(--text-muted)]">
                    Local gateway is offline.
                  </span>
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="text-xs font-medium text-[var(--accent)] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    Configure Gateway
                  </button>
                </div>
              )}

              <motion.form
                key={`composer-${submitPulseNonce}`}
                initial={submitPulseNonce > 0 && !reducedMotion ? { scale: 0.99 } : false}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 460, damping: 28 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  send();
                }}
                className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] focus-within:border-[var(--accent)] transition-colors"
              >
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      send();
                    }
                  }}
                  rows={1}
                  placeholder={isConnected ? `Ask ${COPILOT_NAME} anything about your workspace…` : 'Gateway offline'}
                  disabled={!isConnected}
                  aria-label="Message the assistant"
                  className="w-full resize-none px-3 pt-2.5 pb-1.5 text-[13px] bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none max-h-[140px] leading-relaxed"
                />

                <div className="px-2.5 pb-2 pt-1 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <AssistantModelPicker />
                    <span className="text-[10.5px] font-mono text-[var(--text-muted)] truncate">↵ send · ⇧↵ newline</span>
                  </div>

                  {busy ? (
                    <motion.button
                      type="button"
                      initial={reducedMotion ? false : { scale: 0.9, opacity: 0.8 }}
                      animate={{ scale: 1, opacity: 1 }}
                      onClick={() => abortRef.current?.abort()}
                      aria-label="Stop"
                      title="Stop generating"
                      className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[var(--radius-sm)] text-xs font-medium border border-[var(--status-err)]/50 bg-[var(--status-err)]/10 text-[var(--status-err)] hover:bg-[var(--status-err)]/20 transition-colors cursor-pointer"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      <span>Stop</span>
                    </motion.button>
                  ) : (
                    <motion.button
                      type="submit"
                      disabled={!input.trim() || !isConnected}
                      whileTap={reducedMotion ? undefined : { scale: 0.9, y: -1 }}
                      aria-label="Send"
                      title="Send message"
                      className="inline-flex items-center justify-center h-7 w-7 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-35 disabled:cursor-not-allowed transition-opacity cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </motion.button>
                  )}
                </div>
              </motion.form>
            </div>
    </>
  );
};
