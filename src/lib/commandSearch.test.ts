// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { loadRecentIds, saveRecentId, scoreMatch } from './commandSearch';

const item = (title: string, extra: Partial<{ subtitle: string; keywords: string[] }> = {}) => ({
  title,
  category: 'Navigation',
  ...extra,
});

describe('scoreMatch', () => {
  it('ranks exact > prefix > substring > tokens > subsequence > none', () => {
    const scores = [
      scoreMatch(item('gateway'), 'gateway'),
      scoreMatch(item('gateway settings'), 'gateway'),
      scoreMatch(item('open gateway'), 'gateway'),
      scoreMatch(item('open console', { keywords: ['gateway'] }), 'gateway open'),
      scoreMatch(item('go to agents'), 'gtag'),
      scoreMatch(item('themes'), 'zzz'),
    ];
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(scores[0]).toBe(100);
    expect(scores.at(-1)).toBe(0);
  });

  it('is case-insensitive and matches everything on an empty query', () => {
    expect(scoreMatch(item('Toggle Sidebar'), 'toggle')).toBe(85);
    expect(scoreMatch(item('anything'), '')).toBe(1);
  });
});

describe('recent commands', () => {
  beforeEach(() => localStorage.clear());

  it('keeps the 5 most recent ids, newest first, without duplicates', () => {
    for (const id of ['a', 'b', 'c', 'd', 'e', 'f', 'b']) saveRecentId(id);
    expect(loadRecentIds()).toEqual(['b', 'f', 'e', 'd', 'c']);
  });

  it('survives corrupt storage', () => {
    localStorage.setItem('eay_workspace_cmd_recent_v1', '{not json');
    expect(loadRecentIds()).toEqual([]);
  });
});
