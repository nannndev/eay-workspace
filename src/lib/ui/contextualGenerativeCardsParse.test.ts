import { describe, expect, it } from 'vitest';
import { detectStructuredGenUiKind, parseNumericVal, safeParseJson } from './contextualGenerativeCardsParse';

describe('contextualGenerativeCardsParse', () => {
  it('maps fence languages to structured kinds', () => {
    expect(detectStructuredGenUiKind(' Matrix ')).toBe('comparison');
    expect(detectStructuredGenUiKind('kpi')).toBe('metrics');
    expect(detectStructuredGenUiKind('roadmap')).toBe('timeline');
    expect(detectStructuredGenUiKind('pros-cons')).toBe('decision');
    expect(detectStructuredGenUiKind('citations')).toBe('sources');
    expect(detectStructuredGenUiKind('next-steps')).toBe('followups');
    expect(detectStructuredGenUiKind('python')).toBeNull();
  });

  it('parses JSON safely', () => {
    expect(safeParseJson<{ a: number }>(' {"a":1} ')).toEqual({ a: 1 });
    expect(safeParseJson('{bad')).toBeNull();
  });

  it('extracts numbers, preferring the explicit value', () => {
    expect(parseNumericVal('1,234.5 ms')).toBe(1234.5);
    expect(parseNumericVal('x', 7)).toBe(7);
    expect(parseNumericVal(3)).toBe(3);
    expect(parseNumericVal('n/a')).toBeNull();
  });
});
