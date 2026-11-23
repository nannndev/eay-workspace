/**
 * Strips raw tool-call JSON blobs that some upstream models (e.g. Codex / gpt-5.6)
 * occasionally leak into `output_text` outside of fenced code blocks, while preserving
 * legitimate JSON inside markdown code fences and normal prose.
 */

const TOOL_LEAK_KEYS = new Set([
  'tool_uses',
  'recipient_name',
  'old_string',
  'new_string',
]);

function isLeakedToolJsonObject(raw: string): boolean {
  if (raw.length < 10 || raw[0] !== '{' || raw[raw.length - 1] !== '}') return false;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
    const obj = parsed as Record<string, unknown>;
    const keys = Object.keys(obj);
    if (keys.length === 0) return false;

    // Explicit Codex / OpenAI tool_uses wrapper or edit_file payloads
    for (const k of keys) {
      if (TOOL_LEAK_KEYS.has(k)) return true;
    }

    // read_file / list_dir / write_file / grep payloads: { path, limit|offset|content|pattern }
    if (
      typeof obj.path === 'string' &&
      keys.every((k) =>
        ['path', 'limit', 'offset', 'content', 'pattern', 'old_string', 'new_string', 'recursive'].includes(k)
      ) &&
      keys.length >= 1
    ) {
      return keys.length >= 2 || obj.path.includes('/');
    }

    // run_command payloads: { command, cwd?, timeout_ms? }
    if (
      typeof obj.command === 'string' &&
      keys.every((k) => ['command', 'cwd', 'timeout_ms'].includes(k)) &&
      keys.length >= 2
    ) {
      return true;
    }

    return false;
  } catch {
    return false;
  }
}

/**
 * Finds balanced `{ ... }` substrings starting at `start` (respecting JSON string escapes).
 * Returns the end index (exclusive) or -1 if unbalanced.
 */
function findBalancedJsonEnd(text: string, start: number): number {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) return i + 1;
    }
  }
  return -1;
}

function stripLeakedToolJsonFromProse(segment: string): string {
  let out = '';
  let i = 0;
  let strippedAny = false;

  while (i < segment.length) {
    if (segment[i] === '{') {
      const end = findBalancedJsonEnd(segment, i);
      if (end !== -1) {
        const candidate = segment.slice(i, end);
        if (isLeakedToolJsonObject(candidate)) {
          // Ensure prose before and after the stripped blob doesn't glue together without a break
          if (out.length > 0 && !out.endsWith('\n') && end < segment.length && segment[end] !== '\n') {
            out += '\n\n';
          }
          i = end;
          strippedAny = true;
          continue;
        }
      }
    }
    out += segment[i];
    i++;
  }

  return strippedAny ? out.replace(/\n{3,}/g, '\n\n').trim() : segment;
}

export function sanitizeAssistantOutput(content: string): string {
  if (!content) return content;
  const hasJson = content.includes('{');
  const hasXmlToolCall = content.includes('<tool_call>');
  if (!hasJson && !hasXmlToolCall) return content;

  // Split by fenced code blocks (```...```) so code examples are never modified
  const parts = content.split(/(```[\s\S]*?```)/g);
  return parts
    .map((part, idx) => {
      if (idx % 2 === 1) return part;
      let cleaned = hasXmlToolCall
        ? part.replace(/<tool_call>[\s\S]*?(?:<\/tool_call>|$)/g, '')
        : part;
      if (hasJson && cleaned.includes('{')) {
        cleaned = stripLeakedToolJsonFromProse(cleaned);
      }
      return cleaned;
    })
    .join('')
    .trim();
}
