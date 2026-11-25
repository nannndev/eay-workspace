import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  PenLine,
  Send,
} from 'lucide-react';

export interface InteractiveQuestionItem {
  question: string;
  options?: string[];
  multi_select?: boolean;
  placeholder?: string;
}

interface InteractiveQuestionCardProps {
  title?: string;
  subtitle?: string;
  badge?: string;
  questions: InteractiveQuestionItem[];
  submitting?: boolean;
  submitLabel?: string;
  /** Automatically submit on click when there is 1 single-select question. */
  autoSubmitSingle?: boolean;
  /** Enable 1–9 number shortcuts & Esc skip (best for docked live prompts). */
  enableKeyboardShortcuts?: boolean;
  /** Optional toggle to show the regular chat composer while paused. */
  onToggleComposer?: () => void;
  composerVisible?: boolean;
  onSubmit: (answers: Record<string, string | string[]>, formattedMarkdown: string) => void;
  onSkip?: () => void;
}

/**
 * Parses explicit ```questions / ```followup JSON fenced blocks OR auto-detects
 * structured interview questions (`Q1 - ...`, `1. ...?` with bulleted fields/options)
 * in assistant markdown so users get a 1-click interactive answer card even without
 * calling the native `eay_ask_user` tool.
 */
export function parseQuestionsBlock(code: string): InteractiveQuestionItem[] | null {
  try {
    const parsed = JSON.parse(code.trim());
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.questions)
        ? parsed.questions
        : null;
    if (!list || list.length === 0) return null;
    const valid: InteractiveQuestionItem[] = [];
    for (const item of list) {
      if (item && typeof item.question === 'string' && item.question.trim()) {
        valid.push({
          question: item.question.trim(),
          options: Array.isArray(item.options)
            ? item.options.map((o: unknown) => String(o).trim()).filter(Boolean)
            : undefined,
          multi_select: Boolean(item.multi_select || item.is_multi_select),
          placeholder: typeof item.placeholder === 'string' ? item.placeholder : undefined,
        });
      }
    }
    return valid.length > 0 ? valid : null;
  } catch {
    return null;
  }
}

/**
 * Lightweight heuristic detector for markdown interview prompts such as:
 *   ❓ Q1 - Data asli kedai: ...
 *   - nama kedai
 *   - alamat lengkap
 * or multiple-choice prompts:
 *   Q1: Pilih gaya desain?
 *   - A) Minimalis
 *   - B) Modern Bold
 */
export function extractMarkdownQuestions(content: string): InteractiveQuestionItem[] {
  if (!content || content.length < 30) return [];
  if (/```(?:questions|followup)\b/i.test(content)) return [];

  const lines = content.split(/\r?\n/);
  const items: InteractiveQuestionItem[] = [];
  const qHeaderRe = /^\s*(?:❓|\?|###?\s*)?\s*\*{0,2}Q(\d+)\s*[-–:.]\s*(.+?)\*{0,2}\s*$/i;
  const optionRe = /^\s*(?:[-*•]|\d+[.)])\s+(.+)$/;
  const recLineRe = /^\s*(?:➡️|->|=>|💡|Rekomendasi\s*:)\s*(.+)$/i;

  let i = 0;
  while (i < lines.length && items.length < 6) {
    const m = lines[i].match(qHeaderRe);
    if (!m) {
      i += 1;
      continue;
    }
    const headerText = m[2].replace(/\*\*/g, '').trim();
    const bullets: string[] = [];
    let recommendation: string | null = null;
    let j = i + 1;
    while (j < lines.length) {
      const next = lines[j];
      if (!next.trim()) {
        j += 1;
        continue;
      }
      if (qHeaderRe.test(next)) break;
      const rm = next.match(recLineRe);
      if (rm) {
        recommendation = rm[1].replace(/\*\*/g, '').trim();
        j += 1;
        continue;
      }
      const bm = next.match(optionRe);
      if (bm) {
        bullets.push(bm[1].replace(/\*\*/g, '').trim());
        j += 1;
      } else {
        j += 1;
      }
    }

    // Also extract quoted inline options from header like: "kedai", "kafe", "coffee shop", atau "warung kopi"?
    const quotedChoices = Array.from(headerText.matchAll(/[""]([^""]{2,40})[""]/g)).map((qm) =>
      qm[1].trim()
    );

    const looksLikeChoices =
      bullets.length >= 2 &&
      bullets.some(
        (b) =>
          /^(?:\([A-Da-d1-9]\)|[A-Da-d][.)])\s+/.test(b) ||
          /\(recommended\)|\(rekomendasi\)|opsi|pilihan/i.test(b)
      );

    if (looksLikeChoices) {
      const opts = bullets.slice(0, 6);
      if (recommendation && !opts.some((o) => o === recommendation)) {
        opts.unshift(`Recommended: ${recommendation}`);
      }
      items.push({
        question: headerText,
        options: opts,
        multi_select: false,
      });
    } else if (bullets.length === 0 && (quotedChoices.length >= 2 || recommendation)) {
      const opts: string[] = [];
      if (recommendation) {
        opts.push(`Recommended: ${recommendation}`);
      }
      for (const qc of quotedChoices) {
        if (!opts.includes(qc)) opts.push(qc);
      }
      items.push({
        question: headerText,
        options: opts.length > 0 ? opts.slice(0, 6) : undefined,
        placeholder: 'Type your answer...',
      });
    } else if (bullets.length >= 2 && bullets.length <= 8) {
      for (const field of bullets) {
        items.push({
          question: field,
          placeholder: `Enter ${field.toLowerCase()}...`,
        });
      }
    } else {
      items.push({
        question: headerText,
        options: recommendation ? [`Recommended: ${recommendation}`] : undefined,
        placeholder: 'Type your answer...',
      });
    }
    i = j;
  }

  return items;
}

const TECHNICAL_BADGES = new Set(['eay_ask_user', 'auto-detected', 'interactive']);

export const InteractiveQuestionCard: React.FC<InteractiveQuestionCardProps> = ({
  title = 'Waiting for your answer',
  subtitle,
  badge,
  questions,
  submitting = false,
  submitLabel = 'Submit Answers',
  autoSubmitSingle = false,
  enableKeyboardShortcuts = false,
  onToggleComposer,
  composerVisible = false,
  onSubmit,
  onSkip,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [selected, setSelected] = useState<Record<number, string[]>>({});
  const [customText, setCustomText] = useState<Record<number, string>>({});
  const [customOpen, setCustomOpen] = useState<Record<number, boolean>>({});
  const [submitted, setSubmitted] = useState(false);

  const customInputRef = useRef<HTMLInputElement | null>(null);

  // Keep step index clamped if question count changes
  const safeStepIdx = Math.min(stepIdx, Math.max(0, questions.length - 1));
  const currentQ = questions[safeStepIdx];
  const isMultiQuestion = questions.length > 1;
  const hasOptions = Boolean(currentQ?.options && currentQ.options.length > 0);
  const isSingleQuickPick =
    autoSubmitSingle && !isMultiQuestion && hasOptions && !currentQ?.multi_select;

  const isQuestionAnswered = useCallback(
    (idx: number, selMap = selected, txtMap = customText) => {
      const sel = selMap[idx] || [];
      const txt = (txtMap[idx] || '').trim();
      return sel.length > 0 || txt.length > 0;
    },
    [selected, customText]
  );

  const answeredCount = useMemo(
    () => questions.filter((_, idx) => isQuestionAnswered(idx)).length,
    [questions, isQuestionAnswered]
  );

  const hasAnyAnswer = answeredCount > 0;

  const buildPayloadAndSubmit = useCallback(
    (selMap: Record<number, string[]>, txtMap: Record<number, string>) => {
      if (submitting || submitted) return;
      const answers: Record<string, string | string[]> = {};
      const lines: string[] = [];

      questions.forEach((q, idx) => {
        const sel = selMap[idx] || [];
        const txt = (txtMap[idx] || '').trim();
        const combined = txt ? [...sel, txt] : sel;
        if (combined.length === 0) return;

        answers[q.question] = q.multi_select ? combined : combined.join(' — ');
        lines.push(`- **${q.question}**: ${combined.join(', ')}`);
      });

      if (lines.length === 0) return;
      setSubmitted(true);
      onSubmit(answers, lines.join('\n'));
    },
    [questions, submitting, submitted, onSubmit]
  );

  const handleOptionSelect = useCallback(
    (qIdx: number, opt: string, multi?: boolean) => {
      if (submitted || submitting) return;

      const cur = selected[qIdx] || [];
      const nextForQ = multi
        ? cur.includes(opt)
          ? cur.filter((x) => x !== opt)
          : [...cur, opt]
        : cur[0] === opt && !isSingleQuickPick
          ? []
          : [opt];

      const nextSelected = { ...selected, [qIdx]: nextForQ };
      setSelected(nextSelected);

      // 1-click instant submit when there's only 1 single-select question and no open custom text draft
      if (isSingleQuickPick && !(customText[qIdx] || '').trim()) {
        buildPayloadAndSubmit(nextSelected, customText);
        return;
      }

      // Multi-question stepper: auto-advance to the next unanswered step on single-select
      if (isMultiQuestion && !multi && nextForQ.length > 0) {
        const nextUnanswered = questions.findIndex(
          (_, idx) => idx > qIdx && !isQuestionAnswered(idx, nextSelected, customText)
        );
        if (nextUnanswered !== -1) {
          setStepIdx(nextUnanswered);
        } else if (qIdx < questions.length - 1) {
          setStepIdx(qIdx + 1);
        }
      }
    },
    [
      submitted,
      submitting,
      selected,
      customText,
      isSingleQuickPick,
      isMultiQuestion,
      questions,
      isQuestionAnswered,
      buildPayloadAndSubmit,
    ]
  );

  // Keyboard shortcuts (1-9 for options, ArrowLeft/Right for steps, Esc to skip)
  useEffect(() => {
    if (!enableKeyboardShortcuts || submitted || submitting || !currentQ) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (isEditable) {
        if (e.key === 'Escape' && hasOptions && customOpen[safeStepIdx]) {
          e.preventDefault();
          setCustomOpen((prev) => ({ ...prev, [safeStepIdx]: false }));
        }
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (hasOptions && /^[1-9]$/.test(e.key)) {
        const optIdx = Number(e.key) - 1;
        const opt = currentQ.options?.[optIdx];
        if (opt) {
          e.preventDefault();
          handleOptionSelect(safeStepIdx, opt, currentQ.multi_select);
        }
        return;
      }

      if (isMultiQuestion && e.key === 'ArrowLeft' && safeStepIdx > 0) {
        e.preventDefault();
        setStepIdx(safeStepIdx - 1);
        return;
      }

      if (isMultiQuestion && e.key === 'ArrowRight' && safeStepIdx < questions.length - 1) {
        e.preventDefault();
        setStepIdx(safeStepIdx + 1);
        return;
      }

      if (e.key === 'Enter' && hasAnyAnswer) {
        e.preventDefault();
        buildPayloadAndSubmit(selected, customText);
        return;
      }

      if (e.key === 'Escape' && onSkip) {
        e.preventDefault();
        onSkip();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    enableKeyboardShortcuts,
    submitted,
    submitting,
    currentQ,
    hasOptions,
    customOpen,
    safeStepIdx,
    isMultiQuestion,
    questions.length,
    hasAnyAnswer,
    selected,
    customText,
    handleOptionSelect,
    buildPayloadAndSubmit,
    onSkip,
  ]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasAnyAnswer || submitting || submitted) return;
    buildPayloadAndSubmit(selected, customText);
  };

  if (questions.length === 0 || !currentQ) return null;

  if (submitted) {
    return (
      <div className="rounded-[var(--radius-base)] border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 space-y-2">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-emerald-400 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>
              Answers submitted ({answeredCount} {answeredCount === 1 ? 'question' : 'questions'})
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSubmitted(false)}
            className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            Edit
          </button>
        </div>
        <div className="space-y-1.5 pt-1 border-t border-emerald-500/15 text-xs">
          {questions.map((q, idx) => {
            const selList = selected[idx] || [];
            const txt = (customText[idx] || '').trim();
            const combined = txt ? [...selList, txt] : selList;
            if (combined.length === 0) return null;
            return (
              <div key={idx} className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-2">
                <span className="text-[var(--text-muted)] font-mono text-[11px] shrink-0">
                  Q{idx + 1}:
                </span>
                <span className="text-[var(--text-secondary)] truncate sm:max-w-[45%]">
                  {q.question}
                </span>
                <span className="text-[var(--text-muted)] hidden sm:inline">→</span>
                <span className="text-[var(--text-primary)] font-medium">
                  {combined.join(', ')}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const sel = selected[safeStepIdx] || [];
  const showCustomInput = !hasOptions || Boolean(customOpen[safeStepIdx]) || Boolean(customText[safeStepIdx]);
  const cleanBadge =
    badge && !TECHNICAL_BADGES.has(badge.trim().toLowerCase()) ? badge.trim() : null;

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] overflow-hidden shadow-lg flex flex-col"
    >
      {/* Compact Header — unboxed metadata, zero pill clutter */}
      <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] shrink-0"
            aria-hidden="true"
          />
          <span className="text-xs font-medium text-[var(--text-primary)] truncate">
            {title}
          </span>
          {cleanBadge && (
            <>
              <span className="text-[var(--text-muted)]" aria-hidden="true">
                ·
              </span>
              <span className="text-[11px] text-[var(--text-muted)] truncate">{cleanBadge}</span>
            </>
          )}
          {subtitle && !isMultiQuestion && (
            <>
              <span className="hidden sm:inline text-[var(--text-muted)]" aria-hidden="true">
                ·
              </span>
              <span className="hidden sm:inline text-[11px] text-[var(--text-muted)] truncate">
                {subtitle}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isMultiQuestion && (
            <div className="flex items-center gap-1 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
              <button
                type="button"
                disabled={safeStepIdx === 0}
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                aria-label="Previous question"
                className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-1">
                {safeStepIdx + 1}/{questions.length}
              </span>
              <button
                type="button"
                disabled={safeStepIdx >= questions.length - 1}
                onClick={() => setStepIdx((i) => Math.min(questions.length - 1, i + 1))}
                aria-label="Next question"
                className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {onSkip && (
            <button
              type="button"
              onClick={onSkip}
              disabled={submitting}
              className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              Skip
            </button>
          )}
        </div>
      </div>

      {/* Multi-question Stepper Strip */}
      {isMultiQuestion && (
        <div className="px-4 py-1.5 border-b border-[var(--border-subtle)]/70 flex items-center gap-1.5 overflow-x-auto bg-[var(--bg-canvas)]/40">
          {questions.map((q, idx) => {
            const done = isQuestionAnswered(idx);
            const active = idx === safeStepIdx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => setStepIdx(idx)}
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[var(--radius-sm)] text-[11px] font-mono tabular-nums transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                    : done
                      ? 'text-emerald-400 hover:bg-[var(--bg-hover)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                }`}
                title={q.question}
              >
                {done ? <Check className="w-2.5 h-2.5 shrink-0" /> : null}
                <span>Q{idx + 1}</span>
              </button>
            );
          })}
          <span className="ml-auto text-[10.5px] font-mono text-[var(--text-muted)] tabular-nums shrink-0">
            {answeredCount}/{questions.length} answered
          </span>
        </div>
      )}

      {/* Focused Question Body */}
      <div className="px-4 py-3.5 space-y-3">
        <div className="text-[13.5px] font-medium text-[var(--text-primary)] leading-snug flex items-baseline gap-2">
          <span>{currentQ.question}</span>
          {currentQ.multi_select && (
            <span className="text-[11px] font-normal text-[var(--text-muted)] shrink-0">
              (select all that apply)
            </span>
          )}
        </div>

        {/* Clean Single-Column Option List with 1-N Keycap Shortcuts */}
        {hasOptions && (
          <div className="space-y-1.5">
            {currentQ.options!.map((opt, oIdx) => {
              const isPicked = sel.includes(opt);
              return (
                <button
                  key={oIdx}
                  type="button"
                  disabled={submitting}
                  onClick={() => handleOptionSelect(safeStepIdx, opt, currentQ.multi_select)}
                  className={`group w-full flex items-center justify-between gap-3 px-3 py-2 rounded-[var(--radius-sm)] border text-left transition-colors cursor-pointer disabled:opacity-50 ${
                    isPicked
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-5 h-5 rounded-[4px] border font-mono text-[10.5px] tabular-nums flex items-center justify-center shrink-0 transition-colors ${
                        isPicked
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg,#fff)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] group-hover:border-[var(--border-strong)] group-hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {isPicked ? <Check className="w-3 h-3" /> : oIdx + 1}
                    </span>
                    <span className="text-[13px] leading-snug">{opt}</span>
                  </div>
                  {isSingleQuickPick && (
                    <ArrowRight className="w-3.5 h-3.5 text-[var(--text-muted)] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Custom Answer: Collapsed subtle trigger when options exist, expanded input on click */}
        {hasOptions && !showCustomInput ? (
          <button
            type="button"
            onClick={() => {
              setCustomOpen((prev) => ({ ...prev, [safeStepIdx]: true }));
              requestAnimationFrame(() => customInputRef.current?.focus());
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[var(--radius-sm)] border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer text-left"
          >
            <PenLine className="w-3.5 h-3.5 shrink-0" />
            <span>Write a custom answer or additional note…</span>
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <input
              ref={customInputRef}
              type="text"
              value={customText[safeStepIdx] || ''}
              onChange={(e) =>
                setCustomText((prev) => ({ ...prev, [safeStepIdx]: e.target.value }))
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  if (isMultiQuestion && safeStepIdx < questions.length - 1) {
                    e.preventDefault();
                    setStepIdx(safeStepIdx + 1);
                  }
                }
              }}
              placeholder={
                currentQ.placeholder ||
                (hasOptions ? 'Write a custom answer or note…' : 'Type your answer…')
              }
              className="flex-1 min-w-0 px-3 py-2 text-[13px] rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)] transition-colors"
            />
            {!isMultiQuestion && !currentQ.multi_select && (
              <button
                type="submit"
                disabled={!hasAnyAnswer || submitting}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg,#fff)] hover:opacity-90 disabled:opacity-40 transition-opacity cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Send className="w-3 h-3" />
                <span>{submitting ? 'Sending…' : 'Send'}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Minimal Footer — only shows primary CTA when needed (multi-question, multi-select, or non-autoSubmit) */}
      {(isMultiQuestion ||
        currentQ.multi_select ||
        !isSingleQuickPick ||
        onToggleComposer ||
        enableKeyboardShortcuts) && (
        <div className="px-4 py-2 border-t border-[var(--border-subtle)]/70 flex items-center justify-between gap-3 text-[11px] text-[var(--text-muted)]">
          <div className="flex items-center gap-2 min-w-0 truncate">
            {enableKeyboardShortcuts && hasOptions ? (
              <span className="font-mono text-[10.5px] truncate">
                {isSingleQuickPick
                  ? `Press 1–${currentQ.options!.length} to submit · Esc skip`
                  : `Press 1–${currentQ.options!.length} to select · Enter submit`}
              </span>
            ) : (
              <span className="truncate">
                {isSingleQuickPick
                  ? 'Click an option to continue immediately'
                  : 'Press Enter to submit'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onToggleComposer && (
              <button
                type="button"
                onClick={onToggleComposer}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-sm)] text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer whitespace-nowrap"
              >
                <MessageSquare className="w-3 h-3" />
                <span>{composerVisible ? 'Hide chat' : 'Type in chat'}</span>
              </button>
            )}
            {(isMultiQuestion || currentQ.multi_select || (!isSingleQuickPick && hasOptions)) && (
              <button
                type="submit"
                disabled={!hasAnyAnswer || submitting}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg,#fff)] hover:opacity-90 disabled:opacity-40 transition-opacity cursor-pointer whitespace-nowrap"
              >
                <Send className="w-3 h-3" />
                <span>{submitting ? 'Sending…' : submitLabel}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </form>
  );
};
