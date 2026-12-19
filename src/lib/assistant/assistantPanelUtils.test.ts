import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_WIDTH,
  MAX_WIDTH,
  MIN_WIDTH,
  WIDTH_STORAGE_KEY,
  formatDuration,
  formatMessageTime,
  loadSavedWidth,
  msgId,
} from './assistantPanelUtils';

function stubStorage(value: string | null) {
  vi.stubGlobal('localStorage', { getItem: (k: string) => (k === WIDTH_STORAGE_KEY ? value : null) });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('loadSavedWidth', () => {
  it('returns a stored width inside the allowed range', () => {
    stubStorage('500');
    expect(loadSavedWidth()).toBe(500);
    stubStorage(String(MIN_WIDTH));
    expect(loadSavedWidth()).toBe(MIN_WIDTH);
    stubStorage(String(MAX_WIDTH));
    expect(loadSavedWidth()).toBe(MAX_WIDTH);
  });

  it('falls back to the default for missing, invalid or out-of-range values', () => {
    for (const v of [null, 'abc', String(MIN_WIDTH - 1), String(MAX_WIDTH + 1)]) {
      stubStorage(v);
      expect(loadSavedWidth()).toBe(DEFAULT_WIDTH);
    }
  });

  it('falls back to the default when storage throws', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('denied');
      },
    });
    expect(loadSavedWidth()).toBe(DEFAULT_WIDTH);
  });
});

describe('formatDuration', () => {
  it('hides missing or sub-100ms durations', () => {
    expect(formatDuration()).toBe('');
    expect(formatDuration(0)).toBe('');
    expect(formatDuration(99)).toBe('');
  });
  it('formats milliseconds and seconds', () => {
    expect(formatDuration(100)).toBe('100ms');
    expect(formatDuration(999)).toBe('999ms');
    expect(formatDuration(1000)).toBe('1.0s');
    expect(formatDuration(2345)).toBe('2.3s');
  });
});

describe('formatMessageTime', () => {
  it('returns empty for a zero timestamp and a time string otherwise', () => {
    expect(formatMessageTime(0)).toBe('');
    expect(formatMessageTime(Date.UTC(2024, 0, 1, 12, 30))).not.toBe('');
  });
});

describe('msgId', () => {
  it('produces prefixed, unique ids', () => {
    const a = msgId();
    expect(a).toMatch(/^m-\d+-[a-z0-9]{1,6}$/);
    expect(msgId()).not.toBe(a);
  });
});
