import { describe, expect, it } from 'vitest';
import { computeLineDiff, getDiffStats, parseUnifiedDiff } from './diffEngine';

describe('computeLineDiff', () => {
  it('reports no change for identical text', () => {
    const stats = getDiffStats(computeLineDiff('a\nb', 'a\nb'));
    expect(stats).toEqual({ added: 0, removed: 0, changed: false });
  });

  it('counts an edited line as one removal and one addition', () => {
    const lines = computeLineDiff('a\nb\nc', 'a\nB\nc');
    expect(getDiffStats(lines)).toMatchObject({ added: 1, removed: 1, changed: true });
    expect(lines.find((l) => l.type === 'del')?.text).toBe('b');
    expect(lines.find((l) => l.type === 'add')?.text).toBe('B');
  });

  it('numbers old and new lines independently', () => {
    const lines = computeLineDiff('a\nc', 'a\nb\nc');
    const added = lines.find((l) => l.type === 'add')!;
    expect(added).toMatchObject({ text: 'b', oldLine: null, newLine: 2 });
  });
});

describe('parseUnifiedDiff', () => {
  it('reads hunks, additions and deletions with line numbers', () => {
    const lines = parseUnifiedDiff('@@ -1,2 +1,2 @@\n a\n-b\n+B');
    expect(lines.map((l) => l.type)).toEqual(['hunk', 'equal', 'del', 'add']);
    expect(lines[2]).toMatchObject({ text: 'b', oldLine: 2 });
    expect(lines[3]).toMatchObject({ text: 'B', newLine: 2 });
  });
});
