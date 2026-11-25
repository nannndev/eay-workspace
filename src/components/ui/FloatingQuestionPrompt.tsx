import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { GatewayConfig, GatewayEvent, GatewayQuestion } from '../../types/gateway';
import { answerQuestion, listQuestions } from '../../lib/gateway/activity';
import { InteractiveQuestionCard } from './InteractiveQuestionCard';

interface FloatingQuestionPromptProps {
  config: GatewayConfig;
  connected: boolean;
  liveEvents: GatewayEvent[];
  mode?: 'inline' | 'floating';
  visible?: boolean;
}

/**
 * Watches native `eay_ask_user` pauses from eay-gateway (`/gateway/questions`)
 * and renders an interactive follow-up question card (inline above the composer
 * inside Workspace, or floating bottom-right when viewing other tabs).
 */
export const FloatingQuestionPrompt: React.FC<FloatingQuestionPromptProps> = ({
  config,
  connected,
  liveEvents,
  mode = 'floating',
  visible = true,
}) => {
  const [questions, setQuestions] = useState<GatewayQuestion[]>([]);
  const [submittingId, setSubmittingId] = useState<string | null>(null);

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

  const current = questions[0];

  return (
    <AnimatePresence>
      {visible && current && Array.isArray(current.questions) && current.questions.length > 0 && (
        <motion.div
          key={current.id}
          initial={{ opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.98 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className={
            mode === 'inline'
              ? 'w-full max-w-3xl mx-auto px-4 pb-2 shrink-0 z-20'
              : 'fixed bottom-5 right-5 z-50 w-[460px] max-w-[calc(100vw-32px)] rounded-[var(--radius-base)]'
          }
        >
          <InteractiveQuestionCard
            title={
              current.agent
                ? `${current.agent} butuh jawabanmu`
                : 'Agent butuh jawabanmu untuk lanjut'
            }
            subtitle="Run sedang di-pause — begitu kamu kirim, agent langsung lanjut otomatis"
            badge="eay_ask_user"
            questions={current.questions}
            submitting={submittingId === current.id}
            submitLabel="Kirim & Lanjutkan Run"
            onSubmit={async (answers) => {
              setSubmittingId(current.id);
              try {
                await answerQuestion(config, current.id, answers);
                setQuestions((prev) => prev.filter((q) => q.id !== current.id));
              } finally {
                setSubmittingId(null);
              }
            }}
            onSkip={async () => {
              setSubmittingId(current.id);
              try {
                await answerQuestion(config, current.id, {
                  _skipped: 'User skipped interactive prompt; proceed with sensible defaults.',
                });
                setQuestions((prev) => prev.filter((q) => q.id !== current.id));
              } finally {
                setSubmittingId(null);
              }
            }}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
};
