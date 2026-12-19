import { afterEach, describe, expect, it, vi } from 'vitest';
import { clampFlyoutTop, projectMonogram } from './sidebarMiniRailUtils';

describe('projectMonogram', () => {
  it('uses the first letters of the first two words', () => {
    expect(projectMonogram('eay workspace')).toBe('EW');
    expect(projectMonogram('my-cool_app')).toBe('MC');
  });

  it('falls back to the first two characters, then PR', () => {
    expect(projectMonogram('alpha')).toBe('AL');
    expect(projectMonogram('   ')).toBe('PR');
  });
});

describe('clampFlyoutTop', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps at least 12px from the top without a window', () => {
    expect(clampFlyoutTop(4)).toBe(12);
    expect(clampFlyoutTop(100)).toBe(100);
  });

  it('nudges up by 8px and keeps 440px of room at the bottom', () => {
    vi.stubGlobal('window', { innerHeight: 800 });
    expect(clampFlyoutTop(100)).toBe(92);
    expect(clampFlyoutTop(700)).toBe(360);
    expect(clampFlyoutTop(0)).toBe(12);
  });
});
