import { describe, expect, it } from 'vitest';
import { getWebMode, hasKeyedSearchProvider, nextWebMode, webModePatch, webSearchHeader } from './webMode';

describe('web mode', () => {
  it('derives the mode with research defaulting to web and deep winning', () => {
    expect(getWebMode({ mode: 'vibe' })).toBe('off');
    expect(getWebMode({ mode: 'research' })).toBe('web');
    expect(getWebMode({ mode: 'research', webSearch: false })).toBe('off');
    expect(getWebMode({ mode: 'vibe', webSearch: true, deepResearch: true })).toBe('deep');
  });
  it('cycles off → web → deep → off and round-trips through the patch', () => {
    for (const m of ['off', 'web', 'deep'] as const) {
      expect(getWebMode({ mode: 'vibe', ...webModePatch(m) })).toBe(m);
    }
    expect([nextWebMode('off'), nextWebMode('web'), nextWebMode('deep')]).toEqual(['web', 'deep', 'off']);
    expect([webSearchHeader('off'), webSearchHeader('web'), webSearchHeader('deep')]).toEqual([undefined, 'true', 'deep']);
  });
  it('only counts connected, enabled keyed search providers', () => {
    expect(hasKeyedSearchProvider([{ id: 'jina-reader', connected: true, enabled: true }])).toBe(false);
    expect(hasKeyedSearchProvider([{ id: 'tavily', connected: false, enabled: true }])).toBe(false);
    expect(hasKeyedSearchProvider([{ id: 'brave-search', connected: true, enabled: true }])).toBe(true);
  });
});
