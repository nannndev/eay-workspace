import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, CheckCircle2, ChevronDown, ChevronUp, Folder, MessageSquare, X } from 'lucide-react';
import {
  GatewayConfig,
  GatewayEvent,
  GatewayProject,
  GatewayQuestion,
  GatewayQuestionItem,
  WorkspaceSession,
} from '../../types/gateway';
import { answerQuestion, listQuestions } from '../../lib/gateway/activity';
import { InteractiveQuestionCard } from './InteractiveQuestionCard';

interface AnsweredReceipt {
  id: string;
  run_id?: string;
  agent?: string | null;
  pairs: Array<{ question: string; answer: string }>;
  ts: number;
}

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
  /** All gateway projects so floating questions can display which project asked. */
  projects?: GatewayProject[];
  onSelectSession?: (sessionId: string) => void;
  /** Matches MessageList & Composer horizontal measure in inline docked mode. */
  containerWidthClass?: string;
  /** Notifies WorkspaceView when the active session has a docked question so Composer can yield cleanly. */
  onActiveQuestionChange?: (hasActive: boolean) => void;
  onToggleComposer?: () => void;
  composerVisible?: boolean;
}

/**
 * Resiliently normalizes `q.questions` from `eay_ask_user`: some open-weights models pass
 * a stringified (or slightly truncated) JSON array or a plain string instead of a JSON array.
 */
function normalizeQuestionItems(raw: unknown): GatewayQuestionItem[] {
  const toItem = (entry: unknown): GatewayQuestionItem | null => {
    if (typeof entry === 'string' && entry.trim()) {
      return { question: entry.trim() };
    }
    if (entry && typeof entry === 'object') {
      const obj = entry as Record<string, unknown>;
      const q =
        (typeof obj.question === 'string' && obj.question.trim()) ||
        (typeof obj.prompt === 'string' && obj.prompt.trim()) ||
        (typeof obj.text === 'string' && obj.text.trim()) ||
        '';
      if (!q) return null;
      const options = Array.isArray(obj.options)
        ? obj.options.filter((o): o is string => typeof o === 'string' && o.trim().length > 0)
        : undefined;
      return {
        question: q,
        options,
        multi_select: Boolean(obj.multi_select),
        placeholder: typeof obj.placeholder === 'string' ? obj.placeholder : undefined,
      };
    }
    return null;
  };

  if (Array.isArray(raw)) {
    return raw.map(toItem).filter((x): x is GatewayQuestionItem => x !== null);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    const attempts = [trimmed];
    if (trimmed.startsWith('[') && !trimmed.endsWith(']')) {
      attempts.push(`${trimmed}]`, `${trimmed}}]`, `${trimmed}"}]`);
    } else if (trimmed.startsWith('{') && !trimmed.endsWith('}')) {
      attempts.push(`${trimmed}}`);
    }
    for (const candidate of attempts) {
      try {
        const parsed = JSON.parse(candidate);
        if (Array.isArray(parsed)) {
          const items = parsed.map(toItem).filter((x): x is GatewayQuestionItem => x !== null);
          if (items.length > 0) return items;
        } else {
          const one = toItem(parsed);
          if (one) return [one];
        }
      } catch {
        // try next repair candidate
      }
    }
    return [{ question: trimmed }];
  }
  const single = toItem(raw);
  return single ? [single] : [];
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
  projects = [],
  onSelectSession,
  containerWidthClass,
  onActiveQuestionChange,
  onToggleComposer,
  composerVisible = false,
}) => {
  const [questions, setQuestions] = useState<GatewayQuestion[]>([]);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [expandedForeignId, setExpandedForeignId] = useState<string | null>(null);
  const [receipts, setReceipts] = useState<AnsweredReceipt[]>([]);
  const [expandedReceiptId, setExpandedReceiptId] = useState<string | null>(null);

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
    () =>
      questions
        .map((q) => ({ ...q, questions: normalizeQuestionItems(q.questions) }))
        .filter((q) => q.questions.length > 0),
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
      const pairs = Object.entries(answers)
        .filter(([k]) => k !== '_skipped')
        .map(([question, val]) => ({
          question,
          answer: Array.isArray(val) ? val.join(', ') : String(val),
        }))
        .filter((p) => p.answer.trim().length > 0);
      if (pairs.length > 0) {
        setReceipts((prev) => [
          {
            id: q.id,
            run_id: q.run_id,
            agent: q.agent,
            pairs,
            ts: Date.now(),
          },
          ...prev.filter((r) => r.id !== q.id).slice(0, 9),
        ]);
      }
      setQuestions((prev) => prev.filter((item) => item.id !== q.id));
    } finally {
      setSubmittingId(null);
    }
  };

  const latestSessionReceipt = useMemo(() => {
    if (mode !== 'inline' || !activeSessionRunIds || activeSessionRunIds.size === 0) {
      return null;
    }
    return receipts.find((r) => r.run_id && activeSessionRunIds.has(r.run_id)) || null;
  }, [mode, activeSessionRunIds, receipts]);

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
                  ? `${matchedQuestion.agent} is asking`
                  : 'Waiting for your answer'
              }
              questions={matchedQuestion.questions}
              submitting={submittingId === matchedQuestion.id}
              submitLabel="Submit & Continue"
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
                    Session <span className="text-[var(--text-primary)] font-medium">{owner.title}</span> is waiting for your answer
                  </>
                ) : (
                  <>
                    {firstForeign.agent ? `${firstForeign.agent} in another session` : 'Another session'} is waiting for your answer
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
                  <span>Open session</span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setExpandedForeignId(isExpanded ? null : firstForeign.id)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>{isExpanded ? 'Close' : 'Answer here'}</span>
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
                    ? `${firstForeign.agent} is asking`
                    : 'Waiting for your answer'
              }
              questions={firstForeign.questions}
              submitting={submittingId === firstForeign.id}
              submitLabel="Submit & Continue"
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
    const parentRunId =
      liveEvents.find((e) => e.id === matchedQuestion.run_id && e.parent_id)?.parent_id || null;
    const ownerSession =
      allSessions.find((s) =>
        s.messages.some(
          (m) =>
            m.runId === matchedQuestion.run_id ||
            (parentRunId && m.runId === parentRunId)
        )
      ) || null;
    const ownerProject = ownerSession?.projectId
      ? projects.find((p) => p.id === ownerSession.projectId) || null
      : null;
    const handleJumpToChat = () => {
      if (ownerSession && onSelectSession) {
        onSelectSession(ownerSession.id);
      } else if (allSessions[0] && onSelectSession) {
        onSelectSession(allSessions[0].id);
      }
    };
    return (
      <AnimatePresence>
        <motion.div
          key={matchedQuestion.id}
          initial={{ opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10, scale: 0.98 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="fixed bottom-11 right-5 z-50 w-[440px] max-w-[calc(100vw-32px)] space-y-1.5"
        >
          {/* Clickable origin context bar: shows exact Project + Chat Session + 1-click Open Chat */}
          <button
            type="button"
            onClick={handleJumpToChat}
            disabled={!onSelectSession}
            className="w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)]/95 hover:bg-[var(--bg-hover)] backdrop-blur-md shadow-lg text-[11px] text-left transition-colors cursor-pointer disabled:cursor-default"
            title={
              ownerSession
                ? `Jump to chat: ${ownerSession.title}`
                : 'Open Workspace chat'
            }
          >
            <div className="flex items-center gap-1.5 min-w-0 text-[var(--text-secondary)]">
              {ownerProject && (
                <>
                  <Folder className="w-3 h-3 text-amber-400 shrink-0" />
                  <span className="font-mono font-medium text-[var(--text-primary)] shrink-0 max-w-[110px] truncate">
                    {ownerProject.name}
                  </span>
                  <span className="text-[var(--text-muted)]">/</span>
                </>
              )}
              <MessageSquare className="w-3 h-3 text-[var(--accent-secondary)] shrink-0" />
              <span className="truncate text-[var(--text-primary)]">
                {ownerSession?.title || matchedQuestion.agent || matchedQuestion.run_id}
              </span>
            </div>
            {onSelectSession && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[5px] text-[10.5px] font-medium bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] shrink-0">
                <span>{ownerSession ? 'Open Chat' : 'Workspace'}</span>
                <ArrowUpRight className="w-3 h-3" />
              </span>
            )}
          </button>

          <InteractiveQuestionCard
            title={
              matchedQuestion.agent
                ? `${matchedQuestion.agent} is asking`
                : 'Waiting for your answer'
            }
            questions={matchedQuestion.questions}
            submitting={submittingId === matchedQuestion.id}
            submitLabel="Submit & Continue"
            autoSubmitSingle
            onSubmit={(answers) => void submitQuestion(matchedQuestion, answers)}
            onSkip={() => void skipQuestion(matchedQuestion)}
          />
        </motion.div>
      </AnimatePresence>
    );
  }

  // Case 4: Inline Workspace mode — show collapsible receipt of user's submitted answers in this session
  if (mode === 'inline' && latestSessionReceipt) {
    const isOpen = expandedReceiptId === latestSessionReceipt.id;
    return (
      <div className="shrink-0 px-5 pt-1.5 z-20">
        <div className={containerWidthClass || 'max-w-3xl mx-auto'}>
          <div className="rounded-[var(--radius-sm)] border border-emerald-500/25 bg-emerald-500/5 px-3.5 py-2 text-xs">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() =>
                  setExpandedReceiptId(isOpen ? null : latestSessionReceipt.id)
                }
                className="flex items-center gap-2 min-w-0 text-left cursor-pointer flex-1"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="text-emerald-400 font-medium shrink-0">
                  Answers submitted ({latestSessionReceipt.pairs.length})
                </span>
                <span className="text-[var(--text-muted)] truncate">
                  ·{' '}
                  {latestSessionReceipt.pairs
                    .map((p) => p.answer)
                    .join(' · ')}
                </span>
              </button>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setExpandedReceiptId(isOpen ? null : latestSessionReceipt.id)
                  }
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <span>{isOpen ? 'Hide' : 'View answers'}</span>
                  {isOpen ? (
                    <ChevronDown className="w-3 h-3" />
                  ) : (
                    <ChevronUp className="w-3 h-3" />
                  )}
                </button>
                <button
                  type="button"
                  aria-label="Dismiss answer receipt"
                  onClick={() =>
                    setReceipts((prev) =>
                      prev.filter((r) => r.id !== latestSessionReceipt.id)
                    )
                  }
                  className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
            {isOpen && (
              <div className="mt-2 pt-2 border-t border-emerald-500/15 space-y-1.5">
                {latestSessionReceipt.pairs.map((p, idx) => (
                  <div
                    key={idx}
                    className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-2"
                  >
                    <span className="font-mono text-[11px] text-[var(--text-muted)] shrink-0">
                      Q{idx + 1}:
                    </span>
                    <span className="text-[var(--text-secondary)] sm:max-w-[48%] truncate">
                      {p.question}
                    </span>
                    <span className="hidden sm:inline text-[var(--text-muted)]">→</span>
                    <span className="text-[var(--text-primary)] font-medium">
                      {p.answer}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return null;
};
