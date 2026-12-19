import type { GatewaySessionSummary, WorkspaceSession } from '../../types/gateway';
import type { SessionStatusInfo } from '../../components/layout/sidebar/sidebarStatus';
import type { SidebarProjectGroupItem } from '../../components/layout/sidebar/SidebarProjectGroup';

/** Keys (project id, '' for General) of the project groups the sidebar currently shows. */
export function buildAppSidebarVisibleGroupKeys(
  groups: SidebarProjectGroupItem[],
  filterMode: 'all' | 'active' | 'hidden',
  q: string,
  sessions: WorkspaceSession[],
  externalSessions: GatewaySessionSummary[],
  sessionStatusMap: Map<string, SessionStatusInfo>
): string[] {
  const keys: string[] = [];
  for (const group of groups) {
    if (filterMode === 'hidden') {
      if (!group.isHidden) continue;
    } else if (group.isHidden) {
      continue;
    }

    const projectMatchesQuery = !q || group.name.toLowerCase().includes(q);
    const allLocalRows = sessions.filter((x) => (x.projectId ?? null) === group.id);
    const allGwRows = externalSessions.filter((x) => (x.project ?? null) === group.id);

    let localRows = allLocalRows.filter(
      (s) =>
        projectMatchesQuery ||
        s.title.toLowerCase().includes(q) ||
        s.model.toLowerCase().includes(q)
    );
    const gwRows = allGwRows.filter(
      (s) =>
        projectMatchesQuery ||
        [s.session, s.id, s.owner, s.title].some((v) =>
          (v || '').toLowerCase().includes(q)
        )
    );

    if (filterMode === 'active') {
      localRows = localRows.filter((s) => {
        const st = sessionStatusMap.get(s.id);
        return st?.kind === 'running' || st?.kind === 'approval';
      });
      if (localRows.length === 0) continue;
    }

    const count = localRows.length + (filterMode === 'active' ? 0 : gwRows.length);
    if (q && !projectMatchesQuery && count === 0) continue;
    if (group.id === null && count === 0) continue;

    keys.push(group.id ?? '');
  }
  return keys;
}
