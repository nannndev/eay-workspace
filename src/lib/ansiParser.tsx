import React from 'react';

export interface AnsiStyle {
  color?: string;
  backgroundColor?: string;
  bold?: boolean;
  dim?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
}

export interface AnsiSegment {
  text: string;
  style: AnsiStyle;
}

const STANDARD_COLORS = [
  'var(--ansi-black, #3f3f46)', // 0 black
  'var(--ansi-red, #ef4444)', // 1 red
  'var(--ansi-green, #22c55e)', // 2 green
  'var(--ansi-yellow, #eab308)', // 3 yellow
  'var(--ansi-blue, #3b82f6)', // 4 blue
  'var(--ansi-magenta, #c084fc)', // 5 magenta
  'var(--ansi-cyan, #06b6d4)', // 6 cyan
  'var(--ansi-white, #d4d4d8)', // 7 white
];

const BRIGHT_COLORS = [
  'var(--ansi-bright-black, #71717a)', // 0 bright black (gray)
  'var(--ansi-bright-red, #f87171)', // 1 bright red
  'var(--ansi-bright-green, #4ade80)', // 2 bright green
  'var(--ansi-bright-yellow, #fde047)', // 3 bright yellow
  'var(--ansi-bright-blue, #60a5fa)', // 4 bright blue
  'var(--ansi-bright-magenta, #e879f9)', // 5 bright magenta
  'var(--ansi-bright-cyan, #22d3ee)', // 6 bright cyan
  'var(--ansi-bright-white, #fafafa)', // 7 bright white
];

/** Convert xterm 256-color index (0..255) to CSS color. */
function xterm256ToHex(n: number): string {
  if (n < 0 || n > 255) return 'var(--text-primary)';
  if (n < 8) return STANDARD_COLORS[n];
  if (n < 16) return BRIGHT_COLORS[n - 8];
  if (n >= 232) {
    const v = 8 + (n - 232) * 10;
    const h = v.toString(16).padStart(2, '0');
    return `#${h}${h}${h}`;
  }
  const idx = n - 16;
  const r = Math.floor(idx / 36);
  const g = Math.floor((idx % 36) / 6);
  const b = idx % 6;
  const steps = [0, 95, 135, 175, 215, 255];
  const hex = (v: number) => steps[v].toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

// Matches ANSI CSI sequences (including SGR ...m) and OSC sequences
const ANSI_TOKEN_RE = /\x1b\[([0-9;?]*)([A-Za-z])|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g;

/** Remove all ANSI escape sequences from terminal output (useful for plain clipboard copy). */
export function stripAnsi(input: string): string {
  return input.replace(ANSI_TOKEN_RE, '');
}

/** Parse ANSI SGR color & text styling sequences into styled segments. */
export function parseAnsi(input: string): AnsiSegment[] {
  if (!input) return [];

  const segments: AnsiSegment[] = [];
  let state: AnsiStyle = {};
  let lastIndex = 0;

  ANSI_TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = ANSI_TOKEN_RE.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        text: input.slice(lastIndex, match.index),
        style: { ...state },
      });
    }
    lastIndex = ANSI_TOKEN_RE.lastIndex;

    const paramsRaw = match[1];
    const command = match[2];
    if (command !== 'm') {
      // Ignore non-SGR control codes (cursor movement, clear line, OSC, etc.)
      continue;
    }

    const codes =
      paramsRaw === '' || paramsRaw === undefined
        ? [0]
        : paramsRaw.split(';').map((p) => (p === '' ? 0 : parseInt(p, 10)));

    for (let i = 0; i < codes.length; i++) {
      const code = codes[i];
      if (Number.isNaN(code)) continue;

      if (code === 0) {
        state = {};
      } else if (code === 1) {
        state.bold = true;
      } else if (code === 2) {
        state.dim = true;
      } else if (code === 3) {
        state.italic = true;
      } else if (code === 4) {
        state.underline = true;
      } else if (code === 9) {
        state.strikethrough = true;
      } else if (code === 22) {
        state.bold = false;
        state.dim = false;
      } else if (code === 23) {
        state.italic = false;
      } else if (code === 24) {
        state.underline = false;
      } else if (code === 29) {
        state.strikethrough = false;
      } else if (code >= 30 && code <= 37) {
        state.color = STANDARD_COLORS[code - 30];
      } else if (code === 39) {
        delete state.color;
      } else if (code >= 40 && code <= 47) {
        state.backgroundColor = STANDARD_COLORS[code - 40];
      } else if (code === 49) {
        delete state.backgroundColor;
      } else if (code >= 90 && code <= 97) {
        state.color = BRIGHT_COLORS[code - 90];
      } else if (code >= 100 && code <= 107) {
        state.backgroundColor = BRIGHT_COLORS[code - 100];
      } else if ((code === 38 || code === 48) && i + 1 < codes.length) {
        const isFg = code === 38;
        const mode = codes[i + 1];
        if (mode === 5 && i + 2 < codes.length) {
          const hex = xterm256ToHex(codes[i + 2]);
          if (isFg) state.color = hex;
          else state.backgroundColor = hex;
          i += 2;
        } else if (mode === 2 && i + 4 < codes.length) {
          const r = Math.max(0, Math.min(255, codes[i + 2] || 0));
          const g = Math.max(0, Math.min(255, codes[i + 3] || 0));
          const b = Math.max(0, Math.min(255, codes[i + 4] || 0));
          const rgb = `rgb(${r}, ${g}, ${b})`;
          if (isFg) state.color = rgb;
          else state.backgroundColor = rgb;
          i += 4;
        }
      }
    }
  }

  if (lastIndex < input.length) {
    segments.push({
      text: input.slice(lastIndex),
      style: { ...state },
    });
  }

  return segments;
}

/** Render a line or block of ANSI-encoded terminal output as React spans. */
export function renderAnsiText(input: string): React.ReactNode {
  const segments = parseAnsi(input);
  if (segments.length === 0) return null;

  return segments.map((seg, idx) => {
    const s = seg.style;
    const hasStyle =
      Boolean(s.color) ||
      Boolean(s.backgroundColor) ||
      Boolean(s.bold) ||
      Boolean(s.dim) ||
      Boolean(s.italic) ||
      Boolean(s.underline) ||
      Boolean(s.strikethrough);

    if (!hasStyle) {
      return <React.Fragment key={idx}>{seg.text}</React.Fragment>;
    }

    const css: React.CSSProperties = {};
    if (s.color) css.color = s.color;
    if (s.backgroundColor) css.backgroundColor = s.backgroundColor;
    if (s.bold) css.fontWeight = 600;
    if (s.dim) css.opacity = 0.65;
    if (s.italic) css.fontStyle = 'italic';
    if (s.underline || s.strikethrough) {
      css.textDecoration = [s.underline ? 'underline' : '', s.strikethrough ? 'line-through' : '']
        .filter(Boolean)
        .join(' ');
    }

    return (
      <span key={idx} style={css}>
        {seg.text}
      </span>
    );
  });
}
