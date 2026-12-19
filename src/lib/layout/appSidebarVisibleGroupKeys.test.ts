import { describe, expect, it } from 'vitest';
import type { GatewaySessionSummary, WorkspaceSession } from '../../types/gateway';
import type { SessionStatusInfo } from '../../components/layout/sidebar/sidebarStatus';
import type { SidebarProjectGroupItem } from '../../components/layout/sidebar/SidebarProjectGroup';
import { buildAppSidebarVisibleGroupKeys } from './appSidebarVisibleGroupKeys';

const group = (id: string | null, name: string, isHidden = false): SidebarProjectGroupItem => ({
  id,
  name,
  project: null,
  isHidden,
});
const session = (id: string, projectId: string | null, title: string) =>
  ({ id, projectId, title, model: 'm' }) as unknown as WorkspaceSession;

const groups = [group('p1', 'Alpha'), group('p2', 'Beta', true), group(null, 'General')];
const sessions = [session('s1', 'p1', 'fix bug'), session('s2', 'p2', 'hidden chat')];
const none: GatewaySessionSummary[] = [];

describe('buildAppSidebarVisibleGroupKeys', () => {
  it('shows non-hidden projects and drops an empty General group', () => {
    expect(buildAppSidebarVisibleGroupKeys(groups, 'all', '', sessions, none, new Map())).toEqual(['p1']);
  });

  it('shows only hidden projects in hidden mode', () => {
    expect(buildAppSidebarVisibleGroupKeys(groups, 'hidden', '', sessions, none, new Map())).toEqual(['p2']);
  });

  it('keeps projects with running sessions in active mode', () => {
    const statuses = new Map<string, SessionStatusInfo>([['s1', { kind: 'running' } as SessionStatusInfo]]);
    expect(buildAppSidebarVisibleGroupKeys(groups, 'active', '', sessions, none, statuses)).toEqual(['p1']);
    expect(buildAppSidebarVisibleGroupKeys(groups, 'active', '', sessions, none, new Map())).toEqual([]);
  });

  it('filters by query on project name or session title', () => {
    expect(buildAppSidebarVisibleGroupKeys(groups, 'all', 'zzz', sessions, none, new Map())).toEqual([]);
    expect(buildAppSidebarVisibleGroupKeys(groups, 'all', 'bug', sessions, none, new Map())).toEqual(['p1']);
  });
});
