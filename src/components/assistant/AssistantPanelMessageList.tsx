import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, Check, Copy, Loader2, RotateCcw, Wrench, Zap } from 'lucide-react';
import type { AssistantThread, AssistantToolStep } from '../../lib/workspace/assistantThread';
import { formatDuration, formatMessageTime } from '../../lib/assistant/assistantPanelUtils';
import { MarkdownRenderer } from '../ui/MarkdownRenderer';
import { COPILOT_NAME } from './EyaCharacter';

const ToolStepsList: React.FC<{ steps: AssistantToolStep[]; active: boolean }> = ({ steps, active }) => {
  if (steps.length === 0) return null;
  return (
    <div className="mb-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 divide-y divide-[var(--border-subtle)]/70">
      {steps.map((step) => (
        <div
          key={step.id}
          className="px-2.5 py-1.5 flex items-center gap-2 text-[11px] font-mono"
        >
          {step.status === 'running' && active ? (
            <Loader2 className="w-3 h-3 text-[var(--accent)] animate-spin shrink-0" />
          ) : step.status === 'error' ? (
            <AlertCircle className="w-3 h-3 text-[var(--status-err)] shrink-0" />
          ) : step.kind === 'ui_action' ? (
            <Zap className="w-3 h-3 text-[var(--accent)] shrink-0" />
          ) : (
            <Wrench className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
          )}
          <span className="text-[var(--text-primary)] truncate">{step.label}</span>
          {step.detail && (
            <span className="text-[var(--text-muted)] truncate ml-auto max-w-[48%]">
              {step.detail}
            </span>
          )}
        </div>
      ))}
    </div>
  );
};

export interface AssistantPanelMessageListProps {
  thread: AssistantThread;
  lastMessageId: string | undefined;
  busy: boolean;
  justAnsweredId: string | null;
  liveRunSteps: AssistantToolStep[];
  reducedMotion: boolean;
  activeToolLabel: string | undefined;
  handleCopyMessage: (id: string, text: string) => void;
  copiedId: string | null;
  isConnected: boolean;
  retryLastTurn: () => void;
}

export const AssistantPanelMessageList: React.FC<AssistantPanelMessageListProps> = ({
  thread,
  lastMessageId,
  busy,
  justAnsweredId,
  liveRunSteps,
  reducedMotion,
  activeToolLabel,
  handleCopyMessage,
  copiedId,
  isConnected,
  retryLastTurn,
}) => {
  return (
    <>
                {thread.messages.map((m) => {
                  const isLast = m.id === lastMessageId;
                  const isStreamingThis = busy && isLast && m.role === 'assistant';
                  const isJustAnswered = justAnsweredId === m.id && !isStreamingThis;
                  const steps = isStreamingThis ? liveRunSteps : m.toolSteps || [];

                  if (m.role === 'user') {
                    return (
                      <motion.div
                        key={m.id}
                        initial={
                          reducedMotion ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.96 }
                        }
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={
                          reducedMotion
                            ? { duration: 0.01 }
                            : { type: 'spring', stiffness: 420, damping: 28 }
                        }
                        className="group flex flex-col items-end"
                      >
                        <div className="max-w-[88%] px-3 py-2 rounded-[var(--radius-base)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[13px] text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed break-words shadow-xs">
                          {m.content}
                        </div>
                        {m.createdAt > 0 && (
                          <span className="mt-1 px-1 text-[10px] font-mono tabular-nums text-[var(--text-muted)] opacity-0 group-hover:opacity-100 transition-opacity">
                            {formatMessageTime(m.createdAt)}
                          </span>
                        )}
                      </motion.div>
                    );
                  }

                  return (
                    <motion.div
                      key={m.id}
                      data-eya-answered={isJustAnswered ? 'true' : undefined}
                      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={
                        reducedMotion
                          ? { duration: 0.01 }
                          : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }
                      }
                      className={`group space-y-1.5 rounded-[var(--radius-base)] transition-colors ${
                        isJustAnswered && !reducedMotion
                          ? 'eya-answer-reveal px-2.5 py-2 -mx-2.5'
                          : ''
                      }`}
                    >
                      <ToolStepsList steps={steps} active={isStreamingThis} />

                      <div className="text-[13px] text-[var(--text-primary)] leading-relaxed">
                        <AnimatePresence mode="wait" initial={false}>
                          {m.content ? (
                            <motion.div
                              key="reply-content"
                              initial={reducedMotion ? false : { opacity: 0, y: 4 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ duration: reducedMotion ? 0.01 : 0.18 }}
                            >
                              <MarkdownRenderer content={m.content} />
                              {isStreamingThis && !reducedMotion && (
                                <span
                                  aria-hidden="true"
                                  className="inline-block w-1.5 h-3.5 ml-1 align-middle rounded-full bg-[var(--accent)] eya-orb-glow"
                                />
                              )}
                            </motion.div>
                          ) : (
                            <motion.div
                              key="reply-thinking"
                              initial={reducedMotion ? false : { opacity: 0, y: 6, scale: 0.97 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={reducedMotion ? undefined : { opacity: 0, y: -4 }}
                              transition={{ duration: reducedMotion ? 0.01 : 0.16 }}
                              className="inline-flex items-center gap-2.5 px-3 py-2 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 text-xs text-[var(--text-muted)]"
                            >
                              <span className="inline-flex items-center gap-1" aria-hidden="true">
                                <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] eya-thinking-dot" />
                                <span
                                  className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] eya-thinking-dot"
                                  style={{ animationDelay: '160ms' }}
                                />
                                <span
                                  className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] eya-thinking-dot"
                                  style={{ animationDelay: '320ms' }}
                                />
                              </span>
                              <span>
                                {activeToolLabel
                                  ? `${COPILOT_NAME} is running ${activeToolLabel}…`
                                  : `${COPILOT_NAME} is thinking…`}
                              </span>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>

                      {!isStreamingThis && m.content && (
                        <motion.div
                          initial={reducedMotion ? false : { opacity: 0, y: 3 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: reducedMotion ? 0.01 : 0.2 }}
                          className="flex items-center justify-between gap-2 pt-0.5"
                        >
                          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={() => handleCopyMessage(m.id, m.content)}
                              aria-label="Copy response"
                              title="Copy response"
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                            >
                              {copiedId === m.id ? (
                                <>
                                  <Check className="w-3 h-3 text-[var(--accent)]" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                            {isLast && isConnected && (
                              <button
                                type="button"
                                onClick={retryLastTurn}
                                aria-label="Retry response"
                                title="Retry response"
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Retry</span>
                              </button>
                            )}
                          </div>

                          <div className="text-[10px] font-mono tabular-nums text-[var(--text-muted)] flex items-center gap-1.5">
                            {isJustAnswered && (
                              <motion.span
                                initial={reducedMotion ? false : { opacity: 0, scale: 0.85 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={{ type: 'spring', stiffness: 440, damping: 24 }}
                                className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400 font-medium"
                              >
                                <Check className="w-2.5 h-2.5" />
                                <span>Answered</span>
                              </motion.span>
                            )}
                            {isJustAnswered && (m.durationMs || m.createdAt) ? (
                              <span aria-hidden="true">·</span>
                            ) : null}
                            {m.durationMs ? <span>{formatDuration(m.durationMs)}</span> : null}
                            {m.durationMs && m.createdAt ? <span aria-hidden="true">·</span> : null}
                            {m.createdAt ? <span>{formatMessageTime(m.createdAt)}</span> : null}
                          </div>
                        </motion.div>
                      )}
                    </motion.div>
                  );
                })}
    </>
  );
};
