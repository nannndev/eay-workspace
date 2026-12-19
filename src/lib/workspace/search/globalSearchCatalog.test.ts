import { describe, expect, it } from 'vitest';
import { buildGlobalSearchCatalog } from './globalSearchCatalog';

describe('buildGlobalSearchCatalog', () => {
  it('dedupes listed files against remote hits and adds projects', () => {
    const items = buildGlobalSearchCatalog({
      projects: [{ id: 'p1', name: 'Web', root: '/web' }],
      activeProjectId: 'p1',
      sessions: [],
      activeSessionId: '',
      gatewaySessions: [],
      openFiles: [],
      activeProjectDirs: { src: [{ name: 'App.tsx', dir: false }, { name: 'lib', dir: true }] },
      activeFilesTitle: 'Web',
      isLocalFilesMode: false,
      remoteFileHits: [{ projectId: 'p1', projectName: 'Web', path: 'src/App.tsx', snippet: 'hit', line: 3 }],
      query: '',
    });

    expect(items.map((i) => i.id)).toEqual(['file:p1::src/App.tsx', 'project:p1']);
    expect(items[0]).toMatchObject({ title: 'App.tsx', subtitle: 'src', snippet: 'hit', matchLine: 3 });
    expect(items[1]).toMatchObject({ badge: '0 sessions', isActive: true });
  });
});
