// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { GatewayConfig, GatewayProject } from '../../types/gateway';
import {
  buildTreeScopeKey,
  loadPersistedExpandedDirs,
  savePersistedExpandedDirs,
} from '../../lib/files/treeStateStorage';

const getProjectFilesMock = vi.fn();
const getProjectGitStatusMock = vi.fn();

vi.mock('../../lib/gateway', () => ({
  getProjectFiles: (...args: unknown[]) => getProjectFilesMock(...args),
  getProjectGitStatus: (...args: unknown[]) => getProjectGitStatusMock(...args),
  getProjectFileDiff: vi.fn().mockResolvedValue(null),
  writeProjectFile: vi.fn().mockResolvedValue({ saved: true }),
  fetchProjectBinaryDataUrl: vi.fn().mockResolvedValue({ dataUrl: '' }),
  createProjectDir: vi.fn().mockResolvedValue({ ok: true }),
  renameProjectEntry: vi.fn().mockResolvedValue({ ok: true }),
  deleteProjectEntry: vi.fn().mockResolvedValue({ ok: true }),
  searchProjectFiles: vi.fn().mockResolvedValue({ matches: [], truncated: false }),
  runProjectGitAction: vi.fn().mockResolvedValue({ ok: true }),
  getProjectGitBranches: vi.fn().mockResolvedValue([]),
  getProjectGitLog: vi.fn().mockResolvedValue([]),
  getProjectGitCommitDiff: vi.fn().mockResolvedValue(''),
}));

import { useProjectWorkspaceFiles } from './useProjectWorkspaceFiles';

const mockConfig: GatewayConfig = {
  baseUrl: 'http://127.0.0.1:4141',
  adminToken: 'admin',
  virtualKey: 'vk',
};

const projectA: GatewayProject = {
  id: 'proj-a',
  name: 'Alpha App',
  root: '/workspace/alpha',
};

const projectB: GatewayProject = {
  id: 'proj-b',
  name: 'Beta App',
  root: '/workspace/beta',
};

const FILE_FIXTURES: Record<string, Record<string, Array<{ name: string; dir: boolean }>>> = {
  'proj-a': {
    '': [
      { name: 'src', dir: true },
      { name: 'docs', dir: true },
      { name: 'README.md', dir: false },
    ],
    src: [{ name: 'components', dir: true }],
    'src/components': [{ name: 'App.tsx', dir: false }],
    docs: [{ name: 'guide.md', dir: false }],
  },
  'proj-b': {
    '': [
      { name: 'crates', dir: true },
      { name: 'Cargo.toml', dir: false },
    ],
    crates: [{ name: 'core', dir: true }],
    'crates/core': [{ name: 'lib.rs', dir: false }],
  },
};

describe('useProjectWorkspaceFiles folder tree state persistence', () => {
  beforeEach(() => {
    window.localStorage.clear();
    getProjectFilesMock.mockReset();
    getProjectGitStatusMock.mockReset();
    getProjectGitStatusMock.mockResolvedValue({ is_git: false, changes: [] });
    getProjectFilesMock.mockImplementation(
      async (_cfg: unknown, projectId: string, path: string) => {
        const proj = FILE_FIXTURES[projectId];
        if (!proj || !(path in proj)) {
          throw new Error(`404 Not Found: ${path}`);
        }
        return { entries: proj[path] };
      }
    );
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it('persists expanded folders across a full remount (session refresh) and hydrates their directory listings', async () => {
    const first = renderHook(() =>
      useProjectWorkspaceFiles({ config: mockConfig, project: projectA })
    );

    await waitFor(() => {
      expect(first.result.current.dirs['']?.length).toBe(3);
    });

    act(() => {
      first.result.current.toggleDir('src');
      first.result.current.toggleDir('src/components');
    });

    await waitFor(() => {
      expect(first.result.current.expanded.has('src')).toBe(true);
      expect(first.result.current.expanded.has('src/components')).toBe(true);
    });

    const scopeA = buildTreeScopeKey({ projectId: projectA.id, projectRoot: projectA.root });
    expect(Array.from(loadPersistedExpandedDirs(scopeA))).toEqual(['src', 'src/components']);

    // Simulate a full page / session refresh by unmounting and mounting fresh
    first.unmount();
    getProjectFilesMock.mockClear();

    const refreshed = renderHook(() =>
      useProjectWorkspaceFiles({ config: mockConfig, project: projectA })
    );

    await waitFor(() => {
      expect(refreshed.result.current.expanded.has('src')).toBe(true);
      expect(refreshed.result.current.expanded.has('src/components')).toBe(true);
      expect(refreshed.result.current.dirs['src']?.[0]?.name).toBe('components');
      expect(refreshed.result.current.dirs['src/components']?.[0]?.name).toBe('App.tsx');
    });

    // Collapse all persists empty expanded set so refresh starts collapsed
    act(() => {
      refreshed.result.current.collapseAllDirs();
    });
    expect(loadPersistedExpandedDirs(scopeA).size).toBe(0);

    refreshed.unmount();
    const afterCollapse = renderHook(() =>
      useProjectWorkspaceFiles({ config: mockConfig, project: projectA })
    );
    await waitFor(() => {
      expect(afterCollapse.result.current.dirs['']?.length).toBe(3);
    });
    expect(afterCollapse.result.current.expanded.size).toBe(0);
  });

  it('remembers independent expanded/collapsed folder states across workspace switches', async () => {
    const { result, rerender, unmount } = renderHook(
      ({ project }: { project: GatewayProject | null }) =>
        useProjectWorkspaceFiles({ config: mockConfig, project }),
      { initialProps: { project: projectA as GatewayProject | null } }
    );

    await waitFor(() => {
      expect(result.current.dirs['']?.length).toBe(3);
    });

    act(() => {
      result.current.toggleDir('docs');
    });
    expect(result.current.expanded.has('docs')).toBe(true);

    // Switch to Project B and expand crates
    rerender({ project: projectB });
    await waitFor(() => {
      expect(result.current.dirs['']?.[0]?.name).toBe('crates');
    });
    expect(result.current.expanded.size).toBe(0);

    act(() => {
      result.current.toggleDir('crates');
    });
    expect(result.current.expanded.has('crates')).toBe(true);

    // Switch back to Project A -> 'docs' is still expanded, 'crates' is not
    rerender({ project: projectA });
    await waitFor(() => {
      expect(result.current.expanded.has('docs')).toBe(true);
      expect(result.current.expanded.has('crates')).toBe(false);
    });

    // Unmount and mount directly on Project B -> persisted 'crates' is restored
    unmount();
    const mountedOnB = renderHook(() =>
      useProjectWorkspaceFiles({ config: mockConfig, project: projectB })
    );
    await waitFor(() => {
      expect(mountedOnB.result.current.expanded.has('crates')).toBe(true);
      expect(mountedOnB.result.current.dirs['crates']?.[0]?.name).toBe('core');
    });
  });

  it('silently prunes stale persisted folders that no longer exist on disk without showing an error banner', async () => {
    const scopeA = buildTreeScopeKey({ projectId: projectA.id, projectRoot: projectA.root });
    savePersistedExpandedDirs(scopeA, new Set(['src', 'removed-folder/nested']));

    const { result } = renderHook(() =>
      useProjectWorkspaceFiles({ config: mockConfig, project: projectA })
    );

    await waitFor(() => {
      expect(result.current.dirs['src']?.[0]?.name).toBe('components');
      expect(result.current.expanded.has('removed-folder/nested')).toBe(false);
    });

    expect(result.current.expanded.has('src')).toBe(true);
    expect(result.current.error).toBe('');
    expect(result.current.gatewayFilesUnsupported).toBe(false);
    expect(Array.from(loadPersistedExpandedDirs(scopeA))).toEqual(['src']);
  });
});
