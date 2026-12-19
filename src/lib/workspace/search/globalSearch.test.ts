// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildGlobalSearchCatalog,
  filterAndGroupGlobalSearch,
  loadRecentGlobalSearchIds,
  parseGlobalSearchInput,
  saveRecentGlobalSearchId,
  scoreGlobalSearchItem,
  splitHighlightSegments,
} from './globalSearch';
import { APP_SHORTCUTS, matchAppShortcut } from '../keyboardShortcuts';
import { GatewayProject, GatewaySessionSummary, WorkspaceSession } from '../../../types/gateway';
import { OpenEditorFile } from '../../files/fileIcons';

const MOCK_PROJECTS: GatewayProject[] = [
  { id: 'proj-web', name: 'Eay Web Studio', root: '/Users/dev/eay-web' },
  { id: 'proj-api', name: 'Gateway Core', root: '/Users/dev/eay-gateway' },
];

const MOCK_SESSIONS: WorkspaceSession[] = [
  {
    id: 'sess-1',
    title: 'Fix OAuth Redirect',
    mode: 'vibe',
    model: 'claude-sonnet',
    projectId: 'proj-web',
    teamId: null,
    skills: [],
    mcpServers: [],
    reasoningEffort: 'medium',
    redactSecrets: true,
    maxContextChars: 24000,
    temperature: 0.7,
    messages: [
      {
        id: 'm1',
        role: 'user',
        content: 'Can we check why the pkce callback state mismatches?',
        createdAt: 1000,
      },
    ],
    artifacts: [],
    activeArtifactId: null,
    createdAt: 1000,
    updatedAt: 5000,
  },
  {
    id: 'sess-2',
    title: 'Rust Router Refactor',
    mode: 'research',
    model: 'gpt-5',
    projectId: 'proj-api',
    teamId: null,
    skills: [],
    mcpServers: [],
    reasoningEffort: 'high',
    redactSecrets: true,
    maxContextChars: 24000,
    temperature: 0.5,
    messages: [],
    artifacts: [],
    activeArtifactId: null,
    createdAt: 2000,
    updatedAt: 4000,
  },
];

const MOCK_GW_SESSIONS: GatewaySessionSummary[] = [
  { id: 'gw-1', session: 'sess-1', owner: 'dev', title: 'Fix OAuth Redirect', project: 'proj-web', message_count: 1 },
  { id: 'gw-2', session: 'gw-2', owner: 'dev', title: 'Remote Deploy Audit', project: 'proj-api', message_count: 12 },
];

const MOCK_OPEN_FILES: OpenEditorFile[] = [
  {
    path: 'src/App.tsx',
    baselineContent: 'a',
    diskContent: 'a',
    draftContent: 'a + edit',
  },
];

describe('globalSearch engine', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('parses scope prefix shortcuts when scope is all', () => {
    expect(parseGlobalSearchInput('~App.tsx', 'all')).toEqual({
      effectiveScope: 'files',
      effectiveQuery: 'App.tsx',
    });
    expect(parseGlobalSearchInput('#gateway', 'all')).toEqual({
      effectiveScope: 'projects',
      effectiveQuery: 'gateway',
    });
    expect(parseGlobalSearchInput('/oauth', 'all')).toEqual({
      effectiveScope: 'sessions',
      effectiveQuery: 'oauth',
    });
    // Keeps explicit scope intact without stripping characters
    expect(parseGlobalSearchInput('#readme', 'files')).toEqual({
      effectiveScope: 'files',
      effectiveQuery: '#readme',
    });
  });

  it('builds a deduped workspace catalog across files, projects, and sessions', () => {
    const catalog = buildGlobalSearchCatalog({
      projects: MOCK_PROJECTS,
      activeProjectId: 'proj-web',
      sessions: MOCK_SESSIONS,
      activeSessionId: 'sess-1',
      gatewaySessions: MOCK_GW_SESSIONS,
      openFiles: MOCK_OPEN_FILES,
      activeProjectDirs: {
        '': [{ name: 'README.md', dir: false }, { name: 'src', dir: true }],
        src: [{ name: 'App.tsx', dir: false }, { name: 'router.ts', dir: false }],
      },
      activeFilesTitle: 'Eay Web Studio',
      isLocalFilesMode: false,
      remoteFileHits: [
        {
          projectId: 'proj-web',
          projectName: 'Eay Web Studio',
          path: 'src/App.tsx',
          snippet: 'const globalSearchOpen = true;',
          line: 42,
        },
        {
          projectId: 'proj-api',
          projectName: 'Gateway Core',
          path: 'src/main.rs',
        },
      ],
      query: 'pkce',
    });

    // App.tsx is deduped across openFiles, dirs, and remoteFileHits while preserving open/dirty + snippet
    const appFile = catalog.find((i) => i.kind === 'file' && i.filePath === 'src/App.tsx');
    expect(appFile).toBeDefined();
    expect(appFile?.isOpenFile).toBe(true);
    expect(appFile?.isDirty).toBe(true);
    expect(appFile?.snippet).toContain('globalSearchOpen');
    expect(appFile?.matchLine).toBe(42);

    // Cross-project file is included with its own projectId
    const rustFile = catalog.find((i) => i.kind === 'file' && i.filePath === 'src/main.rs');
    expect(rustFile?.projectId).toBe('proj-api');
    expect(rustFile?.isCurrentProject).toBe(false);

    // Gateway session already imported locally (gw-1) is not duplicated, while gw-2 is included
    const sessionIds = catalog.filter((i) => i.kind === 'session').map((i) => i.id);
    expect(sessionIds).toContain('session:sess-1');
    expect(sessionIds).toContain('session:sess-2');
    expect(sessionIds).toContain('gw-session:gw-2');
    expect(sessionIds).not.toContain('gw-session:gw-1');

    // Message body hit attaches snippet on local session
    const oauthSession = catalog.find((i) => i.id === 'session:sess-1');
    expect(oauthSession?.snippet).toContain('pkce');
  });

  it('ranks exact, prefix, word-boundary, and fuzzy matches accurately', () => {
    const exact = scoreGlobalSearchItem(
      {
        id: 'file:1',
        kind: 'file',
        category: 'Files',
        title: 'router.ts',
        filePath: 'src/router.ts',
        keywords: ['router.ts'],
      },
      'router.ts'
    );
    const prefix = scoreGlobalSearchItem(
      {
        id: 'file:2',
        kind: 'file',
        category: 'Files',
        title: 'routerConfig.ts',
        filePath: 'src/routerConfig.ts',
        keywords: ['routerConfig.ts'],
      },
      'router'
    );
    const fuzzy = scoreGlobalSearchItem(
      {
        id: 'file:3',
        kind: 'file',
        category: 'Files',
        title: 'RemoteOuter.ts',
        filePath: 'src/RemoteOuter.ts',
        keywords: ['RemoteOuter.ts'],
      },
      'router'
    );

    expect(exact).toBeGreaterThan(prefix);
    expect(prefix).toBeGreaterThan(fuzzy);
    expect(fuzzy).toBeGreaterThan(0);
  });

  it('splits highlight segments for direct substring and subsequence matches', () => {
    const direct = splitHighlightSegments('ProjectFilesTree.tsx', 'Files');
    expect(direct).toEqual([
      { text: 'Project', match: false },
      { text: 'Files', match: true },
      { text: 'Tree.tsx', match: false },
    ]);

    const fuzzy = splitHighlightSegments('GlobalSearchModal', 'gsm');
    expect(fuzzy.filter((s) => s.match).map((s) => s.text.toLowerCase()).join('')).toBe('gsm');
  });

  it('tracks recent global search jumps and surfaces them on empty query', () => {
    saveRecentGlobalSearchId('project:proj-api');
    saveRecentGlobalSearchId('session:sess-2');
    expect(loadRecentGlobalSearchIds()).toEqual(['session:sess-2', 'project:proj-api']);

    const catalog = buildGlobalSearchCatalog({
      projects: MOCK_PROJECTS,
      activeProjectId: 'proj-web',
      sessions: MOCK_SESSIONS,
      activeSessionId: 'sess-1',
      gatewaySessions: MOCK_GW_SESSIONS,
      openFiles: MOCK_OPEN_FILES,
      activeProjectDirs: {},
      activeFilesTitle: 'Eay Web Studio',
      isLocalFilesMode: false,
      remoteFileHits: [],
      query: '',
    });

    const { grouped, counts } = filterAndGroupGlobalSearch(catalog, {
      scope: 'all',
      query: '',
      recentIds: loadRecentGlobalSearchIds(),
    });

    expect(grouped[0].label).toBe('Recent');
    expect(grouped[0].items.map((i) => i.id)).toEqual(['session:sess-2', 'project:proj-api']);
    expect(counts.projects).toBe(2);
    expect(counts.sessions).toBe(3);
  });

  it('matches Ctrl+Shift+P and Cmd+Shift+P to global-search without colliding with Ctrl+P', () => {
    const ctrlShiftP = matchAppShortcut(
      { key: 'P', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false, target: null },
      APP_SHORTCUTS
    );
    expect(ctrlShiftP?.appAction).toBe('global-search');

    const cmdShiftP = matchAppShortcut(
      { key: 'p', ctrlKey: false, metaKey: true, shiftKey: true, altKey: false, target: null },
      APP_SHORTCUTS
    );
    expect(cmdShiftP?.appAction).toBe('global-search');

    const ctrlP = matchAppShortcut(
      { key: 'p', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false, target: null },
      APP_SHORTCUTS
    );
    expect(ctrlP?.appAction).toBe('quick-open-file');
  });
});
