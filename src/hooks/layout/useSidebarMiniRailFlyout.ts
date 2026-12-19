import { useEffect, useMemo, useRef, useState } from 'react';
import type { GatewaySessionSummary, WorkspaceSession } from '../../types/gateway';
import type { SessionStatusInfo } from '../../components/layout/sidebar/sidebarStatus';
import type { SidebarProjectGroupItem } from '../../components/layout/sidebar/SidebarProjectGroup';
import { clampFlyoutTop } from '../../lib/layout/sidebarMiniRailUtils';

export type FlyoutTarget =
  | { kind: 'all'; top: number }
  | { kind: 'project'; projectId: string | null; top: number };

interface UseSidebarMiniRailFlyoutArgs {
  groups: SidebarProjectGroupItem[];
  sessions: WorkspaceSession[];
  gatewaySessions: GatewaySessionSummary[];
  sessionStatusMap: Map<string, SessionStatusInfo>;
}

/** Hover-flyout state for the collapsed sidebar rail: open/close timers, outside-click, filtered groups. */
export function useSidebarMiniRailFlyout({
  groups,
  sessions,
  gatewaySessions,
  sessionStatusMap,
}: UseSidebarMiniRailFlyoutArgs) {
  const [flyout, setFlyout] = useState<FlyoutTarget | null>(null);
  const [flyoutQuery, setFlyoutQuery] = useState('');
  const closeTimerRef = useRef<number | null>(null);
  const flyoutRef = useRef<HTMLDivElement | null>(null);

  const visibleGroups = useMemo(() => {
    return groups.filter((g) => {
      if (g.isHidden) return false;
      if (g.id === null) {
        const count =
          sessions.filter((s) => (s.projectId ?? null) === null).length +
          gatewaySessions.filter((s) => (s.project ?? null) === null).length;
        return count > 0;
      }
      return true;
    });
  }, [groups, sessions, gatewaySessions]);

  const cancelClose = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const scheduleClose = () => {
    cancelClose();
    closeTimerRef.current = window.setTimeout(() => {
      setFlyout(null);
      setFlyoutQuery('');
    }, 170);
  };

  const closeNow = () => {
    cancelClose();
    setFlyout(null);
    setFlyoutQuery('');
  };

  useEffect(() => {
    return () => cancelClose();
  }, []);

  useEffect(() => {
    if (!flyout) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeNow();
    };
    const onMouseDown = (e: MouseEvent) => {
      if (flyoutRef.current && !flyoutRef.current.contains(e.target as Node)) {
        const target = e.target as HTMLElement | null;
        if (!target?.closest('[data-mini-rail-trigger="true"]')) {
          closeNow();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [flyout]);

  const openAllFlyout = (el: HTMLElement) => {
    cancelClose();
    const rect = el.getBoundingClientRect();
    setFlyout({ kind: 'all', top: clampFlyoutTop(rect.top) });
  };

  const openProjectFlyout = (projectId: string | null, el: HTMLElement) => {
    cancelClose();
    const rect = el.getBoundingClientRect();
    setFlyoutQuery('');
    setFlyout({ kind: 'project', projectId, top: clampFlyoutTop(rect.top) });
  };

  const getGroupStatus = (groupId: string | null): SessionStatusInfo => {
    let rolled: SessionStatusInfo = { kind: 'idle' };
    for (const s of sessions) {
      if ((s.projectId ?? null) !== groupId) continue;
      const st = sessionStatusMap.get(s.id);
      if (st?.kind === 'approval') return st;
      if (st?.kind === 'running') rolled = st;
    }
    return rolled;
  };

  const q = flyoutQuery.trim().toLowerCase();

  const flyoutGroups = useMemo(() => {
    if (!flyout) return [];
    const base =
      flyout.kind === 'project'
        ? visibleGroups.filter((g) => g.id === flyout.projectId)
        : visibleGroups;

    return base
      .map((group) => {
        const projectMatches = !q || group.name.toLowerCase().includes(q);
        const localRows = sessions.filter((s) => {
          if ((s.projectId ?? null) !== group.id) return false;
          if (!q || projectMatches) return true;
          return (
            s.title.toLowerCase().includes(q) || s.model.toLowerCase().includes(q)
          );
        });
        const gwRows = gatewaySessions.filter((s) => {
          if ((s.project ?? null) !== group.id) return false;
          if (!q || projectMatches) return true;
          return [s.title, s.session, s.id, s.owner].some((v) =>
            (v || '').toLowerCase().includes(q)
          );
        });
        return { group, localRows, gwRows, projectMatches };
      })
      .filter(({ localRows, gwRows, projectMatches }) => {
        if (!q) return true;
        const count = localRows.length + gwRows.length;
        return projectMatches || count > 0;
      });
  }, [flyout, visibleGroups, q, sessions, gatewaySessions]);

  const focusedProjectGroup =
    flyout?.kind === 'project'
      ? visibleGroups.find((g) => g.id === flyout.projectId) || null
      : null;

  return {
    flyout,
    setFlyout,
    flyoutQuery,
    setFlyoutQuery,
    flyoutRef,
    visibleGroups,
    cancelClose,
    scheduleClose,
    closeNow,
    openAllFlyout,
    openProjectFlyout,
    getGroupStatus,
    flyoutGroups,
    focusedProjectGroup,
  };
}
