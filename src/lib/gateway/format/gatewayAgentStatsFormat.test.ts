import { describe, expect, it } from 'vitest';
import { formatCost, formatLatency, formatTokens } from './gatewayAgentStatsFormat';

describe('gatewayAgentStatsFormat', () => {
  it('formats token counts with K/M/B suffixes', () => {
    expect(formatTokens(999.6)).toBe('1000');
    expect(formatTokens(1_500)).toBe('1.5K');
    expect(formatTokens(2_340_000)).toBe('2.34M');
    expect(formatTokens(16_516_909_895)).toBe('16.52B');
  });

  it('formats latency in ms or seconds, dash for missing', () => {
    expect(formatLatency(null)).toBe('—');
    expect(formatLatency(Number.NaN)).toBe('—');
    expect(formatLatency(412.4)).toBe('412ms');
    expect(formatLatency(1530)).toBe('1.53s');
  });

  it('formats cost with extra precision below one cent', () => {
    expect(formatCost(null)).toBe('—');
    expect(formatCost(0)).toBe('$0.00');
    expect(formatCost(0.0042)).toBe('$0.0042');
    expect(formatCost(1.234)).toBe('$1.23');
    expect(formatCost(8610.478)).toBe('$8,610.48');
  });
});
