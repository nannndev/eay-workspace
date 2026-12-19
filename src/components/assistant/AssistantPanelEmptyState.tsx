import React from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight, Layers, Lightbulb, Palette, Server, Sparkles } from 'lucide-react';
import type { AssistantQuickPrompt, AssistantThread, UiContext } from '../../lib/workspace/assistantThread';
import type { EyaGesture, EyaReaction } from '../../lib/workspace/eyaReactions';
import { COPILOT_NAME, EyaCharacter, EyaMood } from './EyaCharacter';

export interface AssistantPanelEmptyStateProps {
  eyaMood: EyaMood;
  reaction: { kind: EyaReaction; nonce: number } | null;
  gesture: { kind: EyaGesture; nonce: number } | null;
  isAscii: boolean;
  reducedMotion: boolean;
  uiContext: UiContext;
  templateTab: 'suggested' | 'explore';
  setTemplateTab: React.Dispatch<React.SetStateAction<'suggested' | 'explore'>>;
  visibleTemplates: AssistantQuickPrompt[];
  isConnected: boolean;
  busy: boolean;
  runPrompt: (rawText: string, baseThread: AssistantThread) => Promise<void>;
  thread: AssistantThread;
}

export const AssistantPanelEmptyState: React.FC<AssistantPanelEmptyStateProps> = ({
  eyaMood,
  reaction,
  gesture,
  isAscii,
  reducedMotion,
  uiContext,
  templateTab,
  setTemplateTab,
  visibleTemplates,
  isConnected,
  busy,
  runPrompt,
  thread,
}) => {
  return (
                  <div className="pt-2 space-y-5">
                    <div className="space-y-3">
                      <div className="py-1">
                        <EyaCharacter
                          size="lg"
                          mood={eyaMood}
                          reaction={reaction?.kind ?? null}
                          reactionNonce={reaction?.nonce ?? 0}
                          gesture={gesture?.kind ?? null}
                          gestureNonce={gesture?.nonce ?? 0}
                          interactive
                          showSpeechBubble
                          isAscii={isAscii}
                          reducedMotion={reducedMotion}
                          projectName={uiContext.projectName}
                        />
                      </div>
                      <div>
                        <h2 className="text-sm font-semibold tracking-tight text-[var(--text-primary)] m-0">
                          Hi, I&apos;m {COPILOT_NAME} — your cozy workspace copilot
                        </h2>
                        <p className="text-xs text-[var(--text-muted)] leading-relaxed m-0 mt-1">
                          Ask about providers, models, projects, or sessions — or tell me to switch themes, navigate pages, and adjust gateway settings. Give me a headpat anytime!
                        </p>
                      </div>
                    </div>

                    {/* Upgraded Cozy 2-Column Template Chat Grid */}
                    <div className="space-y-2.5" data-assistant-templates="true">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Start with a template
                        </span>
                        <div
                          role="tablist"
                          aria-label="Prompt templates"
                          className="inline-flex items-center p-0.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                        >
                          <button
                            type="button"
                            role="tab"
                            aria-selected={templateTab === 'suggested'}
                            onClick={() => setTemplateTab('suggested')}
                            className={`px-2 py-0.5 text-[10.5px] font-medium rounded-[calc(var(--radius-sm)-2px)] transition-colors cursor-pointer ${
                              templateTab === 'suggested'
                                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-xs'
                                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            Suggested
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={templateTab === 'explore'}
                            onClick={() => setTemplateTab('explore')}
                            className={`px-2 py-0.5 text-[10.5px] font-medium rounded-[calc(var(--radius-sm)-2px)] transition-colors cursor-pointer ${
                              templateTab === 'explore'
                                ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-xs'
                                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            Ideas &amp; Debug
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {visibleTemplates.map((item, idx) => {
                          const CategoryIcon =
                            item.category === 'gateway'
                              ? Server
                              : item.category === 'appearance'
                              ? Palette
                              : item.category === 'capabilities'
                              ? Sparkles
                              : item.category === 'creative'
                              ? Lightbulb
                              : Layers;

                          return (
                            <motion.button
                              key={item.id}
                              type="button"
                              disabled={!isConnected || busy}
                              initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{
                                duration: reducedMotion ? 0.01 : 0.18,
                                delay: reducedMotion ? 0 : idx * 0.035,
                              }}
                              whileHover={
                                reducedMotion || !isConnected || busy ? undefined : { y: -1.5 }
                              }
                              whileTap={
                                reducedMotion || !isConnected || busy ? undefined : { scale: 0.985 }
                              }
                              onClick={() => void runPrompt(item.prompt, thread)}
                              className="group relative flex flex-col justify-between gap-2 p-2.5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 hover:bg-[var(--bg-elevated)]/85 hover:border-[var(--accent)]/55 text-left transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="w-6 h-6 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center text-[var(--accent)] shrink-0 group-hover:border-[var(--accent)]/40 transition-colors">
                                  <CategoryIcon className="w-3.5 h-3.5" />
                                </span>
                                <ArrowUpRight className="w-3.5 h-3.5 text-[var(--text-muted)] opacity-60 group-hover:opacity-100 group-hover:text-[var(--accent)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0" />
                              </div>

                              <div className="min-w-0">
                                <div className="text-[12px] font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors leading-snug line-clamp-1">
                                  {item.label}
                                </div>
                                <div className="text-[11px] text-[var(--text-muted)] leading-snug mt-0.5 line-clamp-2">
                                  {item.description}
                                </div>
                              </div>

                              <div className="text-[9.5px] font-mono uppercase tracking-wider text-[var(--text-muted)]/85">
                                {item.hint}
                              </div>
                            </motion.button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
  );
};
