import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, ChevronDown, ChevronUp } from 'lucide-react';
import {
  GatewayConfig,
  GatewayEvent,
  GatewayQuestion,
  WorkspaceSession,
} from '../../types/gateway';
import { answerQuestion, listQuestions } from '../../lib/gateway/activity';
import { InteractiveQuestionCard } from './InteractiveQuestionCard';

interface FloatingQuestionPromptProps {
  config: GatewayConfig;
  connected: boolean;
  liveEvents: GatewayEvent[];
  mode?: 'inline' | 'floating';
  visible?: boolean;
  /** Run IDs owned by the active workspace session (prevents cross-session question leaks). */
  activeSessionRunIds?: Set<string>;
  /** All workspace sessions so background questions can link directly to their owner chat. */
  allSessions?: WorkspaceSession[];
  onSelectSession?: (sessionId: string) => void;
  /** Matches MessageList & Composer horizontal measure in inline docked mode. */
  containerWidthClass?: string;
  /** Notifies WorkspaceView when the active session has a docked question so Composer can yield cleanly. */
  onActiveQuestionChange?: (hasActive: boolean) => void;
  onToggleComposer?: () => void;
  composerVisible?: boolean;
}

/**
 * Watches native `eay_ask_user` pauses from eay-gateway (`/gateway/questions`).
 * - In `inline` mode inside WorkspaceView: strictly scopes to the active session's runs,
 *   docking cleanly in place of the Composer. Questions belonging to *other* sessions render
 *   as a quiet 1-line jump banner instead of overlapping the current chat.
 * - In `floating` mode (non-workspace views): shows a compact floating card bottom-right.
 */
export const FloatingQuestionPrompt: React.FC<FloatingQuestionPromptProps> = ({
  config,
  connected,
  liveEvents,
  mode = 'floating',
  visible = true,
  activeSessionRunIds,
  allSessions = [],
  onSelectSession,
  containerWidthClass,
  onActiveQuestionChange,
  onToggleComposer,
  composerVisible = false,
}) => {
  const [questions, setQuestions] = useState<GatewayQuestion[]>([]);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [expandedForeignId, setExpandedForeignId] = useState<string | null>(null);

  const fetchPending = useCallback(async () => {
    if (!connected) return;
    try {
      const list = await listQuestions(config);
      setQuestions(list);
    } catch {
      // Ignore transient polling failures
    }
  }, [config, connected]);

  // Trigger immediate fetch whenever an `awaiting_answer` / `answered` SSE event arrives
  const latestEvent = liveEvents[0];
  useEffect(() => {
    if (!connected) return;
    const phase = latestEvent?.phase;
    if (
      phase === 'awaiting_answer' ||
      phase === 'answered' ||
      phase === 'question_timeout'
    ) {
      void fetchPending();
    }
  }, [connected, latestEvent?.id, latestEvent?.ts, latestEvent?.phase, fetchPending]);

  // Periodic fallback sync while connected
  useEffect(() => {
    if (!connected) {
      setQuestions([]);
      return;
    }
    void fetchPending();
    const timer = window.setInterval(() => {
      void fetchPending();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [connected, fetchPending]);

  const validQuestions = useMemo(
    () => questions.filter((q) => Array.isArray(q.questions) && q.questions.length > 0),
    [questions]
  );

  const { matchedQuestion, foreignQuestions } = useMemo(() => {
    if (mode !== 'inline' || !activeSessionRunIds) {
      return {
        matchedQuestion: validQuestions[0] || null,
        foreignQuestions: [] as GatewayQuestion[],
      };
    }
    const matched =
      validQuestions.find((q) => q.run_id && activeSessionRunIds.has(q.run_id)) || null;
    const foreign = validQuestions.filter((q) => q !== matched);
    return { matchedQuestion: matched, foreignQuestions: foreign };
  }, [mode, activeSessionRunIds, validQuestions]);

  // Tell WorkspaceView whether the current session has a docked question
  useEffect(() => {
    onActiveQuestionChange?.(Boolean(visible && mode === 'inline' && matchedQuestion));
  }, [visible, mode, matchedQuestion, onActiveQuestionChange]);

  // Clear expanded foreign panel if that question disappears
  useEffect(() => {
    if (expandedForeignId && !foreignQuestions.some((q) => q.id === expandedForeignId)) {
      setExpandedForeignId(null);
    }
  }, [expandedForeignId, foreignQuestions]);

  const resolveOwnerSession = useCallback(
    (runId?: string): WorkspaceSession | null => {
      if (!runId || allSessions.length === 0) return null;
      return (
        allSessions.find((s) => s.messages.some((m) => m.runId === runId)) || null
      );
    },
    [allSessions]
  );

  const submitQuestion = async (
    q: GatewayQuestion,
    answers: Record<string, string | string[]>
  ) => {
    setSubmittingId(q.id);
    try {
      await answerQuestion(config, q.id, answers);
      setQuestions((prev) => prev.filter((item) => item.id !== q.id));
    } finally {
      setSubmittingId(null);
    }
  };

  const skipQuestion = async (q: GatewayQuestion) => {
    setSubmittingId(q.id);
    try {
      await answerQuestion(config, q.id, {
        _skipped: 'User skipped interactive prompt; proceed with sensible defaults.',
      });
      setQuestions((prev) => prev.filter((item) => item.id !== q.id));
    } finally {
      setSubmittingId(null);
    }
  };

  if (!visible) return null;

  // Case 1: Inline Workspace mode — active session has a paused question (docked in Composer slot)
  if (mode === 'inline' && matchedQuestion) {
    return (
      <AnimatePresence mode="wait">
        <motion.div
          key={matchedQuestion.id}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="shrink-0 px-5 pb-3 pt-2 z-20"
        >
          <div className={containerWidthClass || 'max-w-3xl mx-auto'}>
            <InteractiveQuestionCard
              title={
                matchedQuestion.agent
                  ? `${matchedQuestion.agent} bertanya`
                  : 'Menunggu jawabanmu'
              }
              questions={matchedQuestion.questions}
              submitting={submittingId === matchedQuestion.id}
              submitLabel="Kirim & Lanjutkan"
              autoSubmitSingle
              enableKeyboardShortcuts={!composerVisible}
              onToggleComposer={onToggleComposer}
              composerVisible={composerVisible}
              onSubmit={(answers) => void submitQuestion(matchedQuestion, answers)}
              onSkip={() => void skipQuestion(matchedQuestion)}
            />
          </div>
        </motion.div>
      </AnimatePresence>
    );
  }

  // Case 2: Inline Workspace mode — question belongs to a DIFFERENT session (quiet jump bar, never hijacks chat)
  if (mode === 'inline' && foreignQuestions.length > 0) {
    const firstForeign = foreignQuestions[0];
    const owner = resolveOwnerSession(firstForeign.run_id);
    const isExpanded = expandedForeignId === firstForeign.id;

    return (
      <div className="shrink-0 px-5 pt-1.5 z-20">
        <div className={containerWidthClass || 'max-w-3xl mx-auto space-y-2'}>
          <div className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] shrink-0"
                aria-hidden="true"
              />
              <span className="text-[var(--text-secondary)] truncate">
                {owner ? (
                  <>
                    Sesi <span className="text-[var(--text-primary)] font-medium">{owner.title}</span> sedang menunggu jawabanmu
                  </>
                ) : (
                  <>
                    {firstForeign.agent ? `${firstForeign.agent} di sesi lain` : 'Sesi lain'} sedang menunggu jawabanmu
                  </>
                )}
                {foreignQuestions.length > 1 ? ` (+${foreignQuestions.length - 1})` : ''}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {owner && onSelectSession ? (
                <button
                  type="button"
                  onClick={() => onSelectSession(owner.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Buka sesi</span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setExpandedForeignId(isExpanded ? null : firstForeign.id)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>{isExpanded ? 'Tutup' : 'Jawab di sini'}</span>
                {isExpanded ? (
                  <ChevronDown className="w-3 h-3" />
                ) : (
                  <ChevronUp className="w-3 h-3" />
                )}
              </button>
            </div>
          </div>

          {isExpanded && (
            <InteractiveQuestionCard
              title={
                owner
                  ? owner.title
                  : firstForeign.agent
                    ? `${firstForeign.agent} bertanya`
                    : 'Menunggu jawabanmu'
              }
              questions={firstForeign.questions}
              submitting={submittingId === firstForeign.id}
              submitLabel="Kirim & Lanjutkan"
              autoSubmitSingle
              onSubmit={(answers) => void submitQuestion(firstForeign, answers)}
              onSkip={() => void skipQuestion(firstForeign)}
            />
          )}
        </div>
      </div>
    );
  }

  // Case 3: Floating mode (outside Workspace tab)
  if (mode === 'floating' && matchedQuestion) {
    return (
      <AnimatePresence>
        <motion.div
          key={matchedQuestion.id}
          initial={{ opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10, scale: 0.98 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="fixed bottom-5 right-5 z-50 w-[440px] max-w-[calc(100vw-32px)]"
        >
          <InteractiveQuestionCard
            title={
              matchedQuestion.agent
                ? `${matchedQuestion.agent} bertanya`
                : 'Menunggu jawabanmu'
            }
            questions={matchedQuestion.questions}
            submitting={submittingId === matchedQuestion.id}
            submitLabel="Kirim & Lanjutkan"
            autoSubmitSingle
            onSubmit={(answers) => void submitQuestion(matchedQuestion, answers)}
            onSkip={() => void skipQuestion(matchedQuestion)}
          />
        </motion.div>
      </AnimatePresence>
    );
  }

  return null;
};
