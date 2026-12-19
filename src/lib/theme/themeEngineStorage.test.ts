import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_APPEARANCE } from '../../types/theme';
import { loadAppearance } from './themeEngineStorage';

function stubStorage(initial: Record<string, string>) {
  const data = new Map(Object.entries(initial));
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  });
  return data;
}

afterEach(() => vi.unstubAllGlobals());

describe('themeEngineStorage', () => {
  it('falls back to defaults when nothing is stored', () => {
    stubStorage({});
    expect(loadAppearance()).toEqual(DEFAULT_APPEARANCE);
  });

  it('migrates the legacy v1 key to v2', () => {
    const data = stubStorage({
      eay_workspace_appearance_v1: JSON.stringify({ themeTransition: 'iris-grid' }),
    });
    expect(loadAppearance().themeTransition).toBe('random');
    expect(data.has('eay_workspace_appearance_v2')).toBe(true);
  });
});
