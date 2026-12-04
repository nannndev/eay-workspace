import type { GatewayEvent } from '../../types/gateway';

export type EyaReaction = 'nod' | 'wince' | 'celebrate' | 'curious';

export type EyaGesture = 'idea' | 'cool' | 'love' | 'music' | 'spark' | 'coffee';

export type EyaSentiment =
  | 'neutral'
  | 'positive'
  | 'approval'
  | 'curious'
  | 'warning'
  | 'error';

const GESTURE_RULES: ReadonlyArray<{ gesture: EyaGesture; pattern: RegExp }> = [
  {
    gesture: 'idea',
    pattern:
      /\b(idea|ideas|eureka|brainstorm(?:ing)?|insight|aha|lightbulb|ide|gagasan|suggest(?:ion)?|propose)\b/gi,
  },
  {
    gesture: 'cool',
    pattern:
      /\b(cool|awesome|slick|rad|swag|sunglasses|smooth|lit|keren|mantap|gokil|kece|gg)\b/gi,
  },
  {
    gesture: 'love',
    pattern:
      /\b(love|heart|adorable|cute|cozy|sweet|thanks|thank you|appreciate|makasih|terima kasih|gemes)\b/gi,
  },
  {
    gesture: 'music',
    pattern:
      /\b(music|vibe|vibes|chill|lo-?fi|beats|song|playlist|melody|lagu|musik|santai)\b/gi,
  },
  {
    gesture: 'coffee',
    pattern: /\b(coffee|latte|espresso|matcha|tea|cafe|ngopi|kopi|teh)\b/gi,
  },
  {
    gesture: 'spark',
    pattern:
      /\b(magic|magical|sparkle|wizard|brilliant|genius|amazing|wow|incredible|ajaib|luar biasa)\b/gi,
  },
];

/**
 * Detects context-sensitive visual gestures for Eya from chat text or live stream chunks.
 * When multiple keywords appear in a streaming message, selects the latest matched keyword
 * so Eya transitions naturally as the conversation evolves (e.g. lightbulb -> sunglasses).
 */
export function detectChatGesture(text: string): EyaGesture | null {
  const cleaned = text.trim();
  if (!cleaned) return null;

  let bestGesture: EyaGesture | null = null;
  let bestIndex = -1;

  for (const rule of GESTURE_RULES) {
    rule.pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = rule.pattern.exec(cleaned)) !== null) {
      if (match.index >= bestIndex) {
        bestIndex = match.index;
        bestGesture = rule.gesture;
      }
    }
  }

  return bestGesture;
}

const ERROR_PATTERN =
  /\b(error|failed|failure|exception|timed?\s*out|cannot|can't|couldn't|unable to|denied|rejected|broken|crash(?:ed)?|traceback|invalid|not found|permission denied|gagal|rusak)\b/i;

const WARNING_PATTERN =
  /\b(warning|caution|unfortunately|sorry|apologize|careful|heads up|deprecated|conflict|snag|blocked|maaf|hati-hati)\b/i;

const APPROVAL_PATTERN =
  /\b(approved|confirmed|applied|updated|switched to|enabled|disabled|saved|granted|accepted|understood|got it|sounds good|sure thing|will do|disetujui|beres|siap)\b/i;

const POSITIVE_PATTERN =
  /\b(done|completed|succeeded|success(?:ful|fully)?|passed|all set|fixed|resolved|great|awesome|nice|perfect|ready|thanks|thank you|working now|berhasil|mantap|selesai)\b/i;

const CURIOUS_PATTERN =
  /(\?\s*$|\b(would you like|do you want|which one|could you clarify|should i|want me to|let me know which|mau yang mana)\b)/i;

/**
 * Lightweight, deterministic sentiment classifier for assistant chat chunks and replies.
 * Prioritizes error & warning signals first so Eya winces reliably on stream issues,
 * then approval/positive confirmations for nods & celebrations, then clarifying questions.
 */
export function analyzeChatSentiment(text: string): EyaSentiment {
  const cleaned = text.trim();
  if (!cleaned) return 'neutral';

  if (ERROR_PATTERN.test(cleaned)) return 'error';
  if (WARNING_PATTERN.test(cleaned)) return 'warning';
  if (APPROVAL_PATTERN.test(cleaned)) return 'approval';
  if (POSITIVE_PATTERN.test(cleaned)) return 'positive';
  if (CURIOUS_PATTERN.test(cleaned)) return 'curious';
  return 'neutral';
}

/**
 * Maps a classified chat sentiment to Eya's physical visual reaction.
 */
export function reactionForSentiment(sentiment: EyaSentiment): EyaReaction | null {
  switch (sentiment) {
    case 'error':
    case 'warning':
      return 'wince';
    case 'approval':
      return 'nod';
    case 'positive':
      return 'celebrate';
    case 'curious':
      return 'curious';
    default:
      return null;
  }
}

/**
 * Inspects a live gateway stream event to detect immediate reaction cues
 * (e.g. wincing on tool/stream errors, nodding on approvals/UI actions).
 */
export function detectStreamEventReaction(
  event?: GatewayEvent | null
): EyaReaction | null {
  if (!event) return null;
  const phase = (event.phase || '').toLowerCase();
  const outputPreview =
    typeof event.meta?.output_preview === 'string' ? event.meta.output_preview : '';
  const message = typeof event.message === 'string' ? event.message : '';

  if (
    phase === 'error' ||
    phase === 'tool_error' ||
    phase === 'failed' ||
    /^(error|mcp error|unknown mcp tool|failed)/i.test(outputPreview) ||
    /^(error|failed):/i.test(message)
  ) {
    return 'wince';
  }

  if (
    phase === 'ui_action' ||
    phase === 'approved' ||
    phase === 'approval_granted' ||
    phase === 'approval_approved'
  ) {
    return 'nod';
  }

  if (phase === 'approval_denied' || phase === 'denied') {
    return 'wince';
  }

  if (phase === 'waiting_approval' || phase === 'approval_required') {
    return 'curious';
  }

  return null;
}
