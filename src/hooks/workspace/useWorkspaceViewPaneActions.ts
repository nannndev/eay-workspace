import React, { useCallback, useMemo } from 'react';
import { DragEndEvent, DragOverEvent, DragStartEvent } from '@dnd-kit/core';
import { WorkspaceSession } from '../../types/gateway';
import { ProjectWorkspaceFilesController } from '../files/useProjectWorkspaceFiles';
import {
  DND_ITEM_TYPES,
  SidebarSessionDragItem,
  TreeEntryDragItem,
} from '../../lib/files/dndTypes';
import {
  DropPlacement,
  SplitPlacement,
  WorkspaceLayoutState,
  closePane,
  closeTabInPane,
  collectOpenFilePaths,
  createFileTab,
  createSessionTab,
  equalizeSplitRatios,
  findLeafPane,
  flattenLayout,
  focusPane,
  getFocusedPane,
  listLeafPanes,
  openTabInPane,
  selectTabInPane,
  splitPaneWithTab,
  swapPanes,
  updateSplitRatio,
} from '../../lib/workspace/layout/workspaceLayout';
import {
  WorkspaceDndActiveData,
  WorkspaceDndOverData,
  resolveWorkspaceDndDrop,
} from '../../lib/workspace/layout/workspaceDnd';
import { useWorkspaceViewLayout } from './useWorkspaceViewLayout';

type WorkspaceViewLayout = ReturnType<typeof useWorkspaceViewLayout>;

/** Pane, tab and drag-and-drop handlers for WorkspaceView's split layout. */
export function useWorkspaceViewPaneActions({
  session,
  onSelectSession,
  onUpdateSessionById,
  onUpdateSession,
  onCreateSessionInProject,
  workspaceFiles,
  sessionsById,
  projectSessions,
  layoutState,
  setLayoutState,
  internalSessionSelectRef,
  pendingNewTabPlacementRef,
  prevActiveWorkspaceTabRef,
  swapModifierActive,
  setActiveDndItem,
  setOverDndTarget,
  setSwapModifierActive,
}: {
  session: WorkspaceSession;
  onSelectSession?: (sessionId: string) => void;
  onUpdateSessionById?: (
    sessionId: string,
    updater: (prev: WorkspaceSession) => WorkspaceSession
  ) => void;
  onUpdateSession: (updater: (prev: WorkspaceSession) => WorkspaceSession) => void;
  onCreateSessionInProject?: () => string | null;
  workspaceFiles?: ProjectWorkspaceFilesController;
  sessionsById: WorkspaceViewLayout['sessionsById'];
  projectSessions: WorkspaceViewLayout['projectSessions'];
  layoutState: WorkspaceLayoutState;
  setLayoutState: WorkspaceViewLayout['setLayoutState'];
  internalSessionSelectRef: WorkspaceViewLayout['internalSessionSelectRef'];
  pendingNewTabPlacementRef: WorkspaceViewLayout['pendingNewTabPlacementRef'];
  prevActiveWorkspaceTabRef: WorkspaceViewLayout['prevActiveWorkspaceTabRef'];
  swapModifierActive: boolean;
  setActiveDndItem: React.Dispatch<React.SetStateAction<WorkspaceDndActiveData | null>>;
  setOverDndTarget: React.Dispatch<React.SetStateAction<WorkspaceDndOverData | null>>;
  setSwapModifierActive: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  const syncSelectedSessionToApp = useCallback(
    (sessionId: string) => {
      if (sessionId === session.id || !onSelectSession) return;
      internalSessionSelectRef.current = sessionId;
      onSelectSession(sessionId);
    },
    [session.id, onSelectSession]
  );

  const handleUpdateSessionForId = useCallback(
    (sessionId: string, updater: (prev: WorkspaceSession) => WorkspaceSession) => {
      if (onUpdateSessionById) {
        onUpdateSessionById(sessionId, updater);
      } else if (sessionId === session.id) {
        onUpdateSession(updater);
      }
    },
    [onUpdateSessionById, onUpdateSession, session.id]
  );

  const focusedPane = useMemo(() => getFocusedPane(layoutState), [layoutState]);
  const focusedSession = useMemo(() => {
    const activeTab =
      focusedPane.tabs.find((t) => t.id === focusedPane.activeTabId) ||
      focusedPane.tabs[0] ||
      null;
    if (activeTab?.kind === 'session') {
      const found = sessionsById.get(activeTab.sessionId);
      if (found) return found;
    }
    return session;
  }, [focusedPane, sessionsById, session]);

  const handleFocusPane = useCallback(
    (paneId: string) => {
      let nextSessionId: string | null = null;
      setLayoutState((prev) => {
        const next = focusPane(prev, paneId);
        const target = findLeafPane(next.root, paneId);
        const activeTab = target?.tabs.find((t) => t.id === target.activeTabId);
        if (activeTab?.kind === 'session') {
          nextSessionId = activeTab.sessionId;
        }
        return next;
      });
      if (nextSessionId) {
        const sid = nextSessionId;
        queueMicrotask(() => syncSelectedSessionToApp(sid));
      }
    },
    [syncSelectedSessionToApp]
  );

  const handleSelectTab = useCallback(
    (paneId: string, tabId: string) => {
      let nextSessionId: string | null = null;
      let nextFilePath: string | null = null;
      setLayoutState((prev) => {
        const next = selectTabInPane(prev, paneId, tabId);
        const target = findLeafPane(next.root, paneId);
        const tab = target?.tabs.find((t) => t.id === tabId);
        if (tab?.kind === 'session') {
          nextSessionId = tab.sessionId;
        } else if (tab?.kind === 'file') {
          nextFilePath = tab.filePath;
        }
        return next;
      });
      if (nextSessionId) {
        const sid = nextSessionId;
        queueMicrotask(() => syncSelectedSessionToApp(sid));
      } else if (nextFilePath) {
        const fp = nextFilePath;
        prevActiveWorkspaceTabRef.current = fp;
        queueMicrotask(() => workspaceFiles?.selectWorkspaceTab(fp));
      }
    },
    [syncSelectedSessionToApp, workspaceFiles]
  );

  const handleCloseTab = useCallback(
    (paneId: string, tabId: string) => {
      let closedFilePath: string | null = null;
      let shouldCloseWorkspaceFile = false;
      let nextSessionId: string | null = null;
      setLayoutState((prev) => {
        const pane = findLeafPane(prev.root, paneId);
        const closing = pane?.tabs.find((t) => t.id === tabId);
        if (closing?.kind === 'file') closedFilePath = closing.filePath;

        const next = closeTabInPane(prev, paneId, tabId);

        if (closedFilePath) {
          const remainingFiles = collectOpenFilePaths(next.root);
          if (!remainingFiles.has(closedFilePath)) {
            shouldCloseWorkspaceFile = true;
          }
        }

        const nextFocused = getFocusedPane(next);
        const activeTab = nextFocused.tabs.find((t) => t.id === nextFocused.activeTabId);
        if (activeTab?.kind === 'session') {
          nextSessionId = activeTab.sessionId;
        }
        return next;
      });
      if (shouldCloseWorkspaceFile && closedFilePath) {
        const fp = closedFilePath;
        queueMicrotask(() => workspaceFiles?.closeFileTab(fp));
      }
      if (nextSessionId) {
        const sid = nextSessionId;
        queueMicrotask(() => syncSelectedSessionToApp(sid));
      }
    },
    [workspaceFiles, syncSelectedSessionToApp]
  );

  const handleClosePane = useCallback(
    (paneId: string) => {
      setLayoutState((prev) => {
        const closingPane = findLeafPane(prev.root, paneId);
        const next = closePane(prev, paneId);
        if (closingPane && next !== prev) {
          const remainingFiles = collectOpenFilePaths(next.root);
          for (const tab of closingPane.tabs) {
            if (tab.kind === 'file' && !remainingFiles.has(tab.filePath)) {
              workspaceFiles?.closeFileTab(tab.filePath);
            }
          }
        }
        const nextFocused = getFocusedPane(next);
        const activeTab = nextFocused.tabs.find((t) => t.id === nextFocused.activeTabId);
        if (activeTab?.kind === 'session') {
          syncSelectedSessionToApp(activeTab.sessionId);
        }
        return next;
      });
    },
    [workspaceFiles, syncSelectedSessionToApp]
  );

  const ensureFileLoaded = useCallback(
    (filePath: string, preferDiff = false) => {
      if (!workspaceFiles) return;
      void workspaceFiles
        .openFile(filePath, { preferDiff, activateTab: false })
        .then(() => {
          workspaceFiles.dismissPeek?.();
        });
    },
    [workspaceFiles]
  );

  const handleOpenFileInPane = useCallback(
    (paneId: string, filePath: string, preferDiff = false) => {
      ensureFileLoaded(filePath, preferDiff);
      setLayoutState((prev) => openTabInPane(prev, paneId, createFileTab(filePath)));
    },
    [ensureFileLoaded]
  );

  const handleDropTreeFileInPane = useCallback(
    (paneId: string, filePath: string, targetTabId?: string, edge?: 'before' | 'after') => {
      ensureFileLoaded(filePath, false);
      setLayoutState((prev) =>
        openTabInPane(prev, paneId, createFileTab(filePath), {
          insertAtTabId: targetTabId,
          edge,
        })
      );
    },
    [ensureFileLoaded]
  );

  const handleDropSidebarSessionInPane = useCallback(
    (paneId: string, sessionId: string, targetTabId?: string, edge?: 'before' | 'after') => {
      setLayoutState((prev) =>
        openTabInPane(prev, paneId, createSessionTab(sessionId), {
          insertAtTabId: targetTabId,
          edge,
        })
      );
      if (sessionsById.has(sessionId)) {
        syncSelectedSessionToApp(sessionId);
      }
    },
    [sessionsById, syncSelectedSessionToApp]
  );

  const handleDropExternalOnPaneBody = useCallback(
    (
      targetPaneId: string,
      placement: DropPlacement,
      item: TreeEntryDragItem | SidebarSessionDragItem
    ) => {
      if (item.type === DND_ITEM_TYPES.TREE_ENTRY && !item.isDir) {
        ensureFileLoaded(item.path, false);
        const tab = createFileTab(item.path);
        setLayoutState((prev) =>
          placement === 'center'
            ? openTabInPane(prev, targetPaneId, tab)
            : splitPaneWithTab(prev, targetPaneId, placement, tab)
        );
        return;
      }

      if (item.type === DND_ITEM_TYPES.SIDEBAR_SESSION) {
        const tab = createSessionTab(item.sessionId);
        setLayoutState((prev) =>
          placement === 'center'
            ? openTabInPane(prev, targetPaneId, tab)
            : splitPaneWithTab(prev, targetPaneId, placement, tab)
        );
        if (sessionsById.has(item.sessionId)) {
          syncSelectedSessionToApp(item.sessionId);
        }
      }
    },
    [ensureFileLoaded, sessionsById, syncSelectedSessionToApp]
  );

  const handleDndDragStart = useCallback((event: DragStartEvent) => {
    const data = event.active.data.current as WorkspaceDndActiveData | undefined;
    setActiveDndItem(data ?? null);
    setOverDndTarget(null);
    const activator = event.activatorEvent as MouseEvent | PointerEvent | KeyboardEvent | undefined;
    if (activator && 'altKey' in activator) {
      setSwapModifierActive(Boolean(activator.altKey));
    }
  }, []);

  const handleDndDragOver = useCallback((event: DragOverEvent) => {
    const overData = event.over?.data.current as WorkspaceDndOverData | undefined;
    setOverDndTarget(overData ?? null);
  }, []);

  const handleDndDragCancel = useCallback(() => {
    setActiveDndItem(null);
    setOverDndTarget(null);
    setSwapModifierActive(false);
  }, []);

  const handleDndDragEnd = useCallback(
    (event: DragEndEvent) => {
      const activeData = event.active.data.current as WorkspaceDndActiveData | undefined;
      const overData = (event.over?.data.current as WorkspaceDndOverData | undefined) ?? null;
      const useSwap = swapModifierActive;

      setActiveDndItem(null);
      setOverDndTarget(null);
      setSwapModifierActive(false);

      if (!activeData || !overData) return;

      let focusSessionId: string | undefined;
      setLayoutState((prev) => {
        const res = resolveWorkspaceDndDrop(prev, activeData, overData, {
          swapModifier: useSwap,
        });
        focusSessionId = res.focusSessionId;
        return res.nextState;
      });

      if (focusSessionId && sessionsById.has(focusSessionId)) {
        syncSelectedSessionToApp(focusSessionId);
      }
    },
    [swapModifierActive, sessionsById, syncSelectedSessionToApp]
  );

  const handleSwapPaneWithNext = useCallback((paneId: string) => {
    setLayoutState((prev) => {
      const leaves = listLeafPanes(prev.root);
      if (leaves.length < 2) return prev;
      const idx = leaves.findIndex((p) => p.id === paneId);
      if (idx === -1) return prev;
      const nextLeaf = leaves[(idx + 1) % leaves.length];
      return swapPanes(prev, paneId, nextLeaf.id);
    });
  }, []);

  const handleNewChatInPane = useCallback(
    (paneId: string) => {
      if (!onCreateSessionInProject) return;
      const newId = onCreateSessionInProject();
      if (!newId) return;
      pendingNewTabPlacementRef.current = { sessionId: newId, paneId };
      setLayoutState((prev) => openTabInPane(prev, paneId, createSessionTab(newId)));
    },
    [onCreateSessionInProject]
  );

  const handleOpenExistingSessionInPane = useCallback(
    (paneId: string, sessionId: string) => {
      setLayoutState((prev) =>
        openTabInPane(prev, paneId, createSessionTab(sessionId))
      );
      if (sessionsById.has(sessionId)) {
        syncSelectedSessionToApp(sessionId);
      }
    },
    [sessionsById, syncSelectedSessionToApp]
  );

  const handleSplitPane = useCallback(
    (paneId: string, placement: SplitPlacement) => {
      const pane = findLeafPane(layoutState.root, paneId);
      if (!pane) return;
      const activeTab =
        pane.tabs.find((t) => t.id === pane.activeTabId) || pane.tabs[0] || null;

      // Multi-tab pane: move the active tab into the new split pane
      if (pane.tabs.length > 1 && activeTab) {
        setLayoutState((prev) =>
          splitPaneWithTab(prev, paneId, placement, activeTab, {
            moveFromPaneId: paneId,
          })
        );
        return;
      }

      // Single file tab: duplicate file side-by-side (e.g., Code + Diff / Preview)
      if (activeTab?.kind === 'file') {
        setLayoutState((prev) =>
          splitPaneWithTab(prev, paneId, placement, createFileTab(activeTab.filePath))
        );
        return;
      }

      // Single chat tab: spin up a fresh chat session beside it when available
      if (onCreateSessionInProject) {
        const newId = onCreateSessionInProject();
        if (newId) {
          pendingNewTabPlacementRef.current = {
            sessionId: newId,
            paneId,
            split: placement,
          };
          setLayoutState((prev) =>
            splitPaneWithTab(prev, paneId, placement, createSessionTab(newId))
          );
          return;
        }
      }

      // Fallback: open another project session if one exists, otherwise clone current session tab
      const otherSession = projectSessions.find(
        (s) => !activeTab || activeTab.kind !== 'session' || s.id !== activeTab.sessionId
      );
      const nextTab = otherSession
        ? createSessionTab(otherSession.id)
        : activeTab || createSessionTab(session.id);

      setLayoutState((prev) => splitPaneWithTab(prev, paneId, placement, nextTab));
    },
    [layoutState.root, onCreateSessionInProject, projectSessions, session.id]
  );

  const handleResizeSplit = useCallback((splitId: string, ratio: number) => {
    setLayoutState((prev) => updateSplitRatio(prev, splitId, ratio));
  }, []);

  const handleEqualizePanes = useCallback(() => {
    setLayoutState((prev) => equalizeSplitRatios(prev));
  }, []);

  const handleFlattenLayout = useCallback(() => {
    setLayoutState((prev) => flattenLayout(prev));
  }, []);

  return {
    handleUpdateSessionForId,
    focusedPane,
    focusedSession,
    handleFocusPane,
    handleSelectTab,
    handleCloseTab,
    handleClosePane,
    handleOpenFileInPane,
    handleDropTreeFileInPane,
    handleDropSidebarSessionInPane,
    handleDropExternalOnPaneBody,
    handleDndDragStart,
    handleDndDragOver,
    handleDndDragCancel,
    handleDndDragEnd,
    handleSwapPaneWithNext,
    handleNewChatInPane,
    handleOpenExistingSessionInPane,
    handleSplitPane,
    handleResizeSplit,
    handleEqualizePanes,
    handleFlattenLayout,
  };
}
