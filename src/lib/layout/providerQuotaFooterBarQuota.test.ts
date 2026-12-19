import { describe, expect, it } from 'vitest';
import type { GatewayAccountQuota } from '../../types/gateway';
import {
  computeQuotaRemaining,
  formatResetCountdown,
  ringColorFor,
} from './providerQuotaFooterBarQuota';

const quota = (q: Partial<GatewayAccountQuota>) => q as GatewayAccountQuota;

describe('computeQuotaRemaining', () => {
  it('uses remaining_percentage, clamped and rounded', () => {
    expect(computeQuotaRemaining(quota({ remaining_percentage: 42.6 }))).toBe(43);
    expect(computeQuotaRemaining(quota({ remaining_percentage: 140 }))).toBe(100);
  });
  it('falls back to used/total', () => {
    expect(computeQuotaRemaining(quota({ used: 25, total: 100 }))).toBe(75);
  });
  it('returns null for unlimited or unknown quotas', () => {
    expect(computeQuotaRemaining(quota({ unlimited: true, remaining_percentage: 10 }))).toBeNull();
    expect(computeQuotaRemaining(quota({}))).toBeNull();
  });
});

describe('formatResetCountdown', () => {
  it('formats seconds-based timestamps', () => {
    const inTwoHours = Date.now() / 1000 + 2 * 3600 + 30 * 60 + 5;
    expect(formatResetCountdown(inTwoHours)).toBe('2h 30m');
  });
  it('returns null without a timestamp and now for past ones', () => {
    expect(formatResetCountdown(undefined)).toBeNull();
    expect(formatResetCountdown(1)).toBe('now');
  });
});

describe('ringColorFor', () => {
  it('prioritises error, then cooling, then remaining percentage', () => {
    expect(ringColorFor({ hasError: true, cooling: true, remainingPct: 90 })).toBe('var(--status-err)');
    expect(ringColorFor({ hasError: false, cooling: true, remainingPct: 90 })).toBe('var(--status-warn)');
    expect(ringColorFor({ hasError: false, cooling: false, remainingPct: null })).toBe('var(--status-ok)');
    expect(ringColorFor({ hasError: false, cooling: false, remainingPct: 30 })).toBe('var(--status-warn)');
    expect(ringColorFor({ hasError: false, cooling: false, remainingPct: 5 })).toBe('var(--status-err)');
  });
});
