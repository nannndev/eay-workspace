import { describe, expect, it } from 'vitest';
import { bucketUsageDays, sumUsageDays } from './usageBuckets';

const day = (date: string, input: number) => ({ date, requests: 1, input, output: 1, cost: 0.5 });

describe('bucketUsageDays', () => {
  it('fills days without traffic and ends today', () => {
    const bars = bucketUsageDays([day('2026-12-20', 10), day('2026-12-24', 5)], 7, '2026-12-25');
    expect(bars.map((b) => b.to.slice(8))).toEqual(['19', '20', '21', '22', '23', '24', '25']);
    expect(bars.map((b) => b.input)).toEqual([0, 10, 0, 0, 0, 5, 0]);
  });

  it('starts all history at the first day with traffic', () => {
    expect(bucketUsageDays([day('2026-12-23', 1)], null, '2026-12-25')).toHaveLength(3);
    expect(bucketUsageDays([], null, '2026-12-25')).toHaveLength(1);
  });

  it('groups long history by week without losing tokens', () => {
    const days = [day('2026-08-01', 3), day('2026-08-02', 4), day('2026-12-25', 5)];
    const bars = bucketUsageDays(days, null, '2026-12-25');
    expect(bars).toHaveLength(21);
    expect(bars[0].from).toBe('2026-08-01');
    expect(bars[20]).toMatchObject({ from: '2026-12-19', to: '2026-12-25', input: 5 });
    expect(bars.reduce((sum, b) => sum + b.input, 0)).toBe(sumUsageDays(days).input);
  });
});
