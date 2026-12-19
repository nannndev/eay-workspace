export interface InteractiveQuestionItem {
  question: string;
  options?: string[];
  multi_select?: boolean;
  placeholder?: string;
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
