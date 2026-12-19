import { describe, expect, it } from 'vitest';
import { ActivityIntensity } from './sessionActivityHistory';
import { cellStyleForIntensity } from './sessionActivityHistoryPanelOptions';

describe('cellStyleForIntensity', () => {
  it('is transparent outside the range regardless of intensity', () => {
    expect(cellStyleForIntensity(4, false)).toEqual({
      backgroundColor: 'transparent',
      borderColor: 'transparent',
    });
  });

  it('uses the canvas for zero and the full accent for the max intensity', () => {
    expect(cellStyleForIntensity(0, true)).toEqual({
      backgroundColor: 'var(--bg-canvas)',
      borderColor: 'var(--border-subtle)',
    });
    expect(cellStyleForIntensity(4, true)).toEqual({
      backgroundColor: 'var(--accent)',
      borderColor: 'var(--accent)',
    });
  });

  it('mixes increasing amounts of accent for intermediate levels', () => {
    const mixes = ([1, 2, 3] as ActivityIntensity[]).map(
      (i) => Number(/accent\) (\d+)%/.exec(String(cellStyleForIntensity(i, true).backgroundColor))![1])
    );
    expect(mixes).toEqual([22, 45, 72]);
  });
});
