import React, { useMemo, useState } from 'react';
import { Check, CheckCircle2, HelpCircle, Send, Sparkles } from 'lucide-react';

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
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.questions) ? parsed.questions : null;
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
  // Skip if the message already contains an explicit ```questions / ```followup block
  if (/```(?:questions|followup)\b/i.test(content)) return [];

  const lines = content.split(/\r?\n/);
  const items: InteractiveQuestionItem[] = [];
  const qHeaderRe = /^\s*(?:❓|\?|###?\s*)?\s*\*{0,2}Q(\d+)\s*[-–:.]\s*(.+?)\*{0,2}\s*$/i;
  const optionRe = /^\s*(?:[-*•]|\d+[.)])\s+([A-Da-d][.)]\s+.+|.+)$/;

  let i = 0;
  while (i < lines.length && items.length < 6) {
    const m = lines[i].match(qHeaderRe);
    if (!m) {
      i += 1;
      continue;
    }
    const headerText = m[2].replace(/\*\*/g, '').trim();
    const bullets: string[] = [];
    let j = i + 1;
    while (j < lines.length) {
      const next = lines[j];
      if (!next.trim()) {
        if (bullets.length > 0) break;
        j += 1;
        continue;
      }
      if (qHeaderRe.test(next)) break;
      const bm = next.match(optionRe);
      if (bm) {
        bullets.push(bm[1].replace(/\*\*/g, '').trim());
        j += 1;
      } else if (bullets.length === 0) {
        // Continuation of the question text before bullets
        j += 1;
      } else {
        break;
      }
    }

    // Decide whether bullets look like selectable choices (e.g. A) ... B) ... or "(Recommended)")
    // vs data fields to fill in (e.g. "nama kedai", "alamat lengkap", "jam buka").
    const looksLikeChoices =
      bullets.length >= 2 &&
      bullets.some((b) => /^[A-Da-d][.)]\s+/.test(b) || /\(recommended\)|\(rekomendasi\)|opsi|pilihan/i.test(b));

    if (looksLikeChoices) {
      items.push({
        question: headerText,
        options: bullets.slice(0, 6),
        multi_select: false,
      });
    } else if (bullets.length >= 2 && bullets.length <= 8) {
      // Turn each bulleted field into its own crisp input row!
      for (const field of bullets) {
        items.push({
          question: field,
          placeholder: `Isi ${field.toLowerCase()}...`,
        });
      }
    } else {
      items.push({
        question: headerText,
        placeholder: 'Ketik jawaban Anda...',
      });
    }
    i = j;
  }

  return items;
}

export const InteractiveQuestionCard: React.FC<InteractiveQuestionCardProps> = ({
  title = 'Follow-up Questions',
  subtitle,
  badge = 'Interactive',
  questions,
  submitting = false,
  submitLabel = 'Submit Answers',
  onSubmit,
  onSkip,
}) => {
  const [selected, setSelected] = useState<Record<number, string[]>>({});
  const [customText, setCustomText] = useState<Record<number, string>>({});
  const [submitted, setSubmitted] = useState(false);

  const answeredCount = useMemo(() => {
    return questions.filter((_, idx) => {
      const sel = selected[idx] || [];
      const txt = (customText[idx] || '').trim();
      return sel.length > 0 || txt.length > 0;
    }).length;
  }, [questions, selected, customText]);

  const hasAnyAnswer = answeredCount > 0;

  const toggleOption = (qIdx: number, opt: string, multi?: boolean) => {
    if (submitted || submitting) return;
    setSelected((prev) => {
      const cur = prev[qIdx] || [];
      if (multi) {
        return {
          ...prev,
          [qIdx]: cur.includes(opt) ? cur.filter((x) => x !== opt) : [...cur, opt],
        };
      }
      return {
        ...prev,
        [qIdx]: cur[0] === opt ? [] : [opt],
      };
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasAnyAnswer || submitting || submitted) return;

    const answers: Record<string, string | string[]> = {};
    const lines: string[] = [];

    questions.forEach((q, idx) => {
      const sel = selected[idx] || [];
      const txt = (customText[idx] || '').trim();
      const combined = txt ? [...sel, txt] : sel;
      if (combined.length === 0) return;

      answers[q.question] = q.multi_select ? combined : combined.join(' — ');
      lines.push(`- **${q.question}**: ${combined.join(', ')}`);
    });

    const formatted = lines.join('\n');
    setSubmitted(true);
    onSubmit(answers, formatted);
  };

  if (questions.length === 0) return null;

  if (submitted) {
    return (
      <div className="rounded-[var(--radius-base)] border border-emerald-500/35 bg-emerald-500/5 px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-emerald-300 font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Jawaban terkirim ({questions.length} pertanyaan)</span>
        </div>
        <button
          type="button"
          onClick={() => setSubmitted(false)}
          className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          Ubah
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-[var(--radius-base)] border border-[var(--accent)]/55 bg-[var(--bg-surface)] overflow-hidden shadow-xl ring-1 ring-[var(--accent)]/20 flex flex-col"
    >
      {/* Card Header */}
      <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1 rounded-[var(--radius-sm)] bg-[var(--accent)]/15 text-[var(--accent)] shrink-0">
            <HelpCircle className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                {title}
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--accent)]/15 text-[var(--accent)] shrink-0">
                {badge}
              </span>
            </div>
            {subtitle && (
              <div className="text-[11px] text-[var(--text-muted)] truncate">{subtitle}</div>
            )}
          </div>
        </div>
        <span className="text-[10.5px] font-mono text-[var(--text-muted)] shrink-0 tabular-nums">
          {answeredCount}/{questions.length} terjawab
        </span>
      </div>

      {/* Questions Body (scrollable so header & submit footer stay pinned) */}
      <div className="p-4 space-y-4 max-h-[42vh] overflow-y-auto">
        {questions.map((q, qIdx) => {
          const hasOptions = Boolean(q.options && q.options.length > 0);
          const sel = selected[qIdx] || [];
          return (
            <div key={qIdx} className="space-y-2">
              <div className="text-xs font-medium text-[var(--text-primary)] flex items-baseline gap-1.5">
                <span className="font-mono text-[11px] text-[var(--accent)] shrink-0">
                  Q{qIdx + 1}.
                </span>
                <span>{q.question}</span>
                {q.multi_select && (
                  <span className="text-[10px] font-normal text-[var(--text-muted)]">
                    (pilih beberapa)
                  </span>
                )}
              </div>

              {hasOptions && (
                <div className="flex flex-wrap gap-1.5">
                  {q.options!.map((opt, oIdx) => {
                    const isPicked = sel.includes(opt);
                    return (
                      <button
                        key={oIdx}
                        type="button"
                        onClick={() => toggleOption(qIdx, opt, q.multi_select)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-[var(--radius-sm)] border transition-all cursor-pointer text-left ${
                          isPicked
                            ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--text-primary)] font-medium shadow-xs'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded-${q.multi_select ? 'xs' : 'full'} border flex items-center justify-center shrink-0 ${
                            isPicked
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg,#fff)]'
                              : 'border-[var(--border-strong)]'
                          }`}
                        >
                          {isPicked && <Check className="w-2.5 h-2.5" />}
                        </span>
                        <span>{opt}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <input
                type="text"
                value={customText[qIdx] || ''}
                onChange={(e) =>
                  setCustomText((prev) => ({ ...prev, [qIdx]: e.target.value }))
                }
                placeholder={
                  q.placeholder ||
                  (hasOptions ? 'Atau tulis jawaban custom / catatan tambahan...' : 'Ketik jawaban...')
                }
                className="w-full px-3 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)] transition-colors"
              />
            </div>
          );
        })}
      </div>

      {/* Footer Actions */}
      <div className="px-4 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/40 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
          <Sparkles className="w-3 h-3 text-[var(--accent)]" />
          <span>Klik opsi atau isi langsung, lalu kirim</span>
        </div>
        <div className="flex items-center gap-2">
          {onSkip && (
            <button
              type="button"
              onClick={onSkip}
              disabled={submitting}
              className="px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-40"
            >
              Skip
            </button>
          )}
          <button
            type="submit"
            disabled={!hasAnyAnswer || submitting}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg,#fff)] hover:opacity-90 disabled:opacity-40 transition-opacity cursor-pointer"
          >
            <Send className="w-3 h-3" />
            <span>{submitting ? 'Mengirim...' : submitLabel}</span>
          </button>
        </div>
      </div>
    </form>
  );
};
