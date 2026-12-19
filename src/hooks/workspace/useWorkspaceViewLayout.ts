import React, { useEffect, useMemo, useRef, useState } from 'react';
import { WorkspaceSession } from '../../types/gateway';
import { ProjectWorkspaceFilesController } from '../files/useProjectWorkspaceFiles';
import {
  SplitPlacement,
  WorkspaceLayoutState,
  buildLayoutScopeKey,
  collectOpenFilePaths,
  createFileTab,
  createSessionTab,
  findPaneWithTab,
  getFocusedPane,
  listLeafPanes,
  openTabInPane,
  pruneWorkspaceLayout,
  savePersistedLayout,
  selectTabInPane,
  sessionTabId,
  splitPaneWithTab,
} from '../../lib/workspace/layout/workspaceLayout';
import {
  SPLIT_LAYOUT_VISIBLE_STORAGE_KEY,
  hydrateLayoutForScope,
} from '../../lib/workspace/layout/workspaceViewLayout';

/** Split/tab layout state for WorkspaceView, hydrated per project scope and kept in sync with external navigation. */
export function useWorkspaceViewLayout({
  session,
  allSessions,
  workspaceFiles,
  setSplitLayoutVisible,
}: {
  session: WorkspaceSession;
  allSessions: WorkspaceSession[];
  workspaceFiles?: ProjectWorkspaceFilesController;
  setSplitLayoutVisible: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  // Always include the active `session` prop even in minimal harnesses that omit `allSessions`
  const sessionsById = useMemo(() => {
    const map = new Map<string, WorkspaceSession>();
    for (const s of allSessions) map.set(s.id, s);
    map.set(session.id, session);
    return map;
  }, [allSessions, session]);

  const effectiveAllSessions = useMemo(
    () => Array.from(sessionsById.values()),
    [sessionsById]
  );

  const projectSessions = useMemo(() => {
    return effectiveAllSessions
      .filter((s) => s.projectId === session.projectId)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [effectiveAllSessions, session.projectId]);

  const layoutScopeKey = buildLayoutScopeKey(session.projectId);
  const hasFilesSupport = Boolean(workspaceFiles);

  const [layoutState, setLayoutState] = useState<WorkspaceLayoutState>(() => {
    const validIds = new Set<string>(allSessions.map((s) => s.id));
    validIds.add(session.id);
    return hydrateLayoutForScope(layoutScopeKey, session.id, validIds, hasFilesSupport);
  });

  // Track scope transitions so each project restores its own split & tab layout
  const prevScopeKeyRef = useRef(layoutScopeKey);
  const prevExternalSessionIdRef = useRef(session.id);
  const internalSessionSelectRef = useRef<string | null>(null);
  const pendingNewTabPlacementRef = useRef<{
    sessionId: string;
    paneId: string;
    split?: SplitPlacement;
  } | null>(null);

  useEffect(() => {
    if (prevScopeKeyRef.current === layoutScopeKey) return;
    prevScopeKeyRef.current = layoutScopeKey;
    prevExternalSessionIdRef.current = session.id;
    const validIds = new Set(sessionsById.keys());
    const hydrated = hydrateLayoutForScope(
      layoutScopeKey,
      session.id,
      validIds,
      Boolean(workspaceFiles)
    );
    const targetTabId = sessionTabId(session.id);
    const existingPane = findPaneWithTab(hydrated.root, targetTabId);
    setLayoutState(
      existingPane
        ? selectTabInPane(hydrated, existingPane.id, targetTabId)
        : openTabInPane(hydrated, hydrated.focusedPaneId, createSessionTab(session.id))
    );
  }, [layoutScopeKey, session.id, sessionsById, workspaceFiles]);

  // Persist layout state per project scope
  useEffect(() => {
    savePersistedLayout(layoutScopeKey, layoutState);
  }, [layoutScopeKey, layoutState]);

  // Hydrate any restored file tabs that aren't loaded in workspaceFiles yet
  const hydratedFilesRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!workspaceFiles || (!workspaceFiles.hasGatewayRoot && !workspaceFiles.isLocalMode)) {
      return;
    }
    const openPaths = collectOpenFilePaths(layoutState.root);
    const loadedSet = new Set(workspaceFiles.openFiles.map((f) => f.path));
    for (const filePath of openPaths) {
      const key = `${layoutScopeKey}:${filePath}`;
      if (!loadedSet.has(filePath) && !hydratedFilesRef.current.has(key)) {
        hydratedFilesRef.current.add(key);
        void workspaceFiles
          .openFile(filePath, { preferDiff: false, activateTab: false })
          .then(() => {
            workspaceFiles.dismissPeek?.();
          });
      }
    }
  }, [layoutScopeKey, layoutState.root, workspaceFiles]);

  // Sync external session navigation (Sidebar click, Global Search, Activity History, Fork, Import)
  useEffect(() => {
    if (prevExternalSessionIdRef.current === session.id) return;
    prevExternalSessionIdRef.current = session.id;

    // If this change originated from clicking a pane tab, layout is already updated
    if (internalSessionSelectRef.current === session.id) {
      internalSessionSelectRef.current = null;
      return;
    }

    // If this change came from a pane's "+ New Chat" or Split button, ensure it's placed once in the requested pane
    const pending = pendingNewTabPlacementRef.current;
    if (pending && pending.sessionId === session.id) {
      pendingNewTabPlacementRef.current = null;
      setLayoutState((prev) => {
        const targetTabId = sessionTabId(session.id);
        const alreadyPlaced = findPaneWithTab(prev.root, targetTabId);
        if (alreadyPlaced) {
          return selectTabInPane(prev, alreadyPlaced.id, targetTabId);
        }
        if (pending.split) {
          return splitPaneWithTab(
            prev,
            pending.paneId,
            pending.split,
            createSessionTab(session.id)
          );
        }
        return openTabInPane(prev, pending.paneId, createSessionTab(session.id));
      });
      return;
    }

    setLayoutState((prev) => {
      const targetTabId = sessionTabId(session.id);
      const existingPane = findPaneWithTab(prev.root, targetTabId);
      if (existingPane) {
        return selectTabInPane(prev, existingPane.id, targetTabId);
      }
      return openTabInPane(prev, prev.focusedPaneId, createSessionTab(session.id));
    });
  }, [session.id]);

  // Prune tabs belonging to deleted sessions
  useEffect(() => {
    const validIds = new Set(sessionsById.keys());
    if (pendingNewTabPlacementRef.current?.sessionId) {
      validIds.add(pendingNewTabPlacementRef.current.sessionId);
    }
    setLayoutState((prev) => {
      const pruned = pruneWorkspaceLayout(prev, validIds);
      const leaves = listLeafPanes(pruned.root);
      if (leaves.length === 1 && leaves[0].tabs.length === 0) {
        return openTabInPane(pruned, leaves[0].id, createSessionTab(session.id));
      }
      return pruned;
    });
  }, [sessionsById, session.id]);

  // Sync external file open requests (ProjectFilesTree click, QuickOpen, Global Search)
  const prevActiveWorkspaceTabRef = useRef<string>(workspaceFiles?.activeWorkspaceTab || 'chat');
  useEffect(() => {
    if (!workspaceFiles) return;
    const current = workspaceFiles.activeWorkspaceTab;
    if (current === prevActiveWorkspaceTabRef.current) return;
    prevActiveWorkspaceTabRef.current = current;

    if (current && current !== 'chat') {
      setLayoutState((prev) =>
        openTabInPane(prev, prev.focusedPaneId, createFileTab(current))
      );
    }
  }, [workspaceFiles, workspaceFiles?.activeWorkspaceTab]);

  // Sync external split-file requests (ProjectFilesTree "Split beside Chat" / Global Search Shift+Enter)
  const prevSplitFilePathRef = useRef<string | null>(workspaceFiles?.splitFilePath || null);
  useEffect(() => {
    if (!workspaceFiles) return;
    const splitPath = workspaceFiles.splitFilePath || null;
    if (splitPath === prevSplitFilePathRef.current) return;
    prevSplitFilePathRef.current = splitPath;

    if (splitPath) {
      setSplitLayoutVisible(true);
      try {
        localStorage.setItem(SPLIT_LAYOUT_VISIBLE_STORAGE_KEY, '1');
      } catch {
        // Ignore storage restrictions
      }
      setLayoutState((prev) => {
        const focused = getFocusedPane(prev);
        if (focused.tabs.length === 0) {
          return openTabInPane(prev, focused.id, createFileTab(splitPath));
        }
        return splitPaneWithTab(prev, focused.id, 'right', createFileTab(splitPath));
      });
      workspaceFiles.closeSplitFile?.();
    }
  }, [workspaceFiles, workspaceFiles?.splitFilePath]);

  return {
    sessionsById,
    effectiveAllSessions,
    projectSessions,
    layoutState,
    setLayoutState,
    internalSessionSelectRef,
    pendingNewTabPlacementRef,
    prevActiveWorkspaceTabRef,
  };
}
