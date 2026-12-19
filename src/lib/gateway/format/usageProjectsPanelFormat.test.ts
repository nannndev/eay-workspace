import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatResetCountdown } from './usageProjectsPanelFormat';

describe('formatResetCountdown', () => {
  afterEach(() => vi.restoreAllMocks());

  it('formats days, hours and minutes until reset', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000 * 1000);
    expect(formatResetCountdown(undefined)).toBeNull();
    expect(formatResetCountdown(1_000_000 - 5)).toBe('resetting soon');
    expect(formatResetCountdown(1_000_000 + 2 * 86400 + 3 * 3600)).toBe('resets in 2d 3h');
    expect(formatResetCountdown(1_000_000 + 3600 + 5 * 60)).toBe('resets in 1h 5m');
    expect(formatResetCountdown(1_000_000 + 7 * 60)).toBe('resets in 7m');
  });
});
