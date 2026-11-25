// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import {
  PROJECT_TREE_EXPANDED_STORAGE_KEY,
  buildTreeScopeKey,
  collectDirectoriesToHydrate,
  loadPersistedExpandedDirs,
  pruneDeletedExpandedPaths,
  remapExpandedPaths,
  savePersistedExpandedDirs,
} from './treeStateStorage';

afterEach(() => {
  window.localStorage.clear();
});

describe('treeStateStorage', () => {
  it('builds distinct scope keys for gateway projects and local folders', () => {
    expect(buildTreeScopeKey({ projectId: 'p1', projectRoot: '/repo/a' })).toBe(
      'project:p1:/repo/a'
    );
    expect(buildTreeScopeKey({ localFolderName: 'my-local-dir' })).toBe('local:my-local-dir');
    expect(
      buildTreeScopeKey({ projectId: 'p1', projectRoot: '/repo/a', localFolderName: 'override' })
    ).toBe('local:override');
    expect(buildTreeScopeKey({})).toBeNull();
  });

  it('persists and restores normalized expanded folder paths isolated per workspace scope', () => {
    const scopeA = buildTreeScopeKey({ projectId: 'alpha', projectRoot: '/work/alpha' });
    const scopeB = buildTreeScopeKey({ projectId: 'beta', projectRoot: '/work/beta' });

    savePersistedExpandedDirs(scopeA, new Set(['/src/', 'src\\components\\ui/', 'docs']));
    savePersistedExpandedDirs(scopeB, new Set(['packages/core']));

    expect(Array.from(loadPersistedExpandedDirs(scopeA))).toEqual([
      'docs',
      'src',
      'src/components/ui',
    ]);
    expect(Array.from(loadPersistedExpandedDirs(scopeB))).toEqual(['packages/core']);
  });

  it('handles corrupted localStorage values gracefully', () => {
    window.localStorage.setItem(PROJECT_TREE_EXPANDED_STORAGE_KEY, '{not-valid-json');
    expect(loadPersistedExpandedDirs('project:p1:/root').size).toBe(0);

    window.localStorage.setItem(PROJECT_TREE_EXPANDED_STORAGE_KEY, JSON.stringify(['wrong-shape']));
    expect(loadPersistedExpandedDirs('project:p1:/root').size).toBe(0);
  });

  it('collects ancestor directories shallowest-first for lazy tree hydration', () => {
    const toLoad = collectDirectoriesToHydrate(new Set(['src/components/files', 'docs/api']));
    expect(toLoad).toEqual(['docs', 'src', 'docs/api', 'src/components', 'src/components/files']);
  });

  it('remaps expanded paths when a directory is renamed or moved', () => {
    const initial = new Set(['src', 'src/ui', 'src/ui/buttons', 'tests']);
    const remapped = remapExpandedPaths(initial, 'src/ui', 'src/components');
    expect(Array.from(remapped).sort()).toEqual([
      'src',
      'src/components',
      'src/components/buttons',
      'tests',
    ]);
  });

  it('prunes deleted directories and their descendants from expanded paths', () => {
    const initial = new Set(['src', 'src/legacy', 'src/legacy/v1', 'src/legacy-extra']);
    const pruned = pruneDeletedExpandedPaths(initial, 'src/legacy');
    expect(Array.from(pruned).sort()).toEqual(['src', 'src/legacy-extra']);
  });
});
