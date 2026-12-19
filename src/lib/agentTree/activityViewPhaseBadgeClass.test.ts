import { describe, expect, it } from 'vitest';
import { phaseBadgeClass } from './activityViewPhaseBadgeClass';

describe('phaseBadgeClass', () => {
  it('maps success, failure, waiting and tool phases to their colors', () => {
    expect(phaseBadgeClass('completed')).toContain('emerald');
    expect(phaseBadgeClass('approved')).toContain('emerald');
    expect(phaseBadgeClass('denied')).toContain('red');
    expect(phaseBadgeClass('awaiting_answer')).toContain('amber');
    expect(phaseBadgeClass('calling_tool')).toContain('sky');
  });

  it('falls back to neutral theme colors for unknown phases', () => {
    expect(phaseBadgeClass('routing')).toBe(
      'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
    );
  });
});
