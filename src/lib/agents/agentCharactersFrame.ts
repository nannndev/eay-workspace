import type { AsciiFrame } from './agentCharacters';

/** Helper to pad every row in a frame to exact uniform width so animation never jitters. */
export function f(width: number, lines: readonly string[]): AsciiFrame {
  return lines.map((line) => line.padEnd(width, ' ').slice(0, width));
}

export const s = (lines: readonly string[]) => f(13, lines);
export const c = (lines: readonly string[]) => f(9, lines);
