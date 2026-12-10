import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  DndContext,
  DragEndEvent,
  DragOverEvent,
  DragOverlay,
  DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import {
  AlertCircle,
  Check,
  Copy,
  GitBranch,
  GripVertical,
  LayoutPanelLeft,
  MessageSquare,
  Terminal,
} from 'lucide-react';
import { useGateway } from '../../hooks/gateway/useGatewayConnection';
import {
  CanvasArtifact,
  GatewaySessionSummary,
  WorkspaceSession,
} from '../../types/gateway';
import { AppearancePreferences } from '../../types/theme';
import { ChatStreamController, useChatStream } from '../../hooks/workspace/useChatStream';
import { ProjectWorkspaceFilesController } from '../../hooks/files/useProjectWorkspaceFiles';
import { detectLanguage } from '../../lib/files/codeHighlighter';
import { isSupportedCsvFile, isSupportedImageFile } from '../../lib/files/filePreviewTypes';
import { renderFileIcon } from '../../lib/files/fileIcons';
import { useResizablePanel } from '../../hooks/ui/useResizablePanel';
import { ResizeHandle } from '../ui/ResizeHandle';
import { SafeDndProvider } from '../ui/SafeDndProvider';
import {
  DND_ITEM_TYPES,
  SidebarSessionDragItem,
  TreeEntryDragItem,
} from '../../lib/files/dndTypes';
import {
  DropPlacement,
  SplitPlacement,
  WorkspaceLayoutState,
  buildLayoutScopeKey,
  closePane,
  closeTabInPane,
  collectOpenFilePaths,
  countLeafPanes,
  createFileTab,
  createInitialLayout,
  createSessionTab,
  equalizeSplitRatios,
  findLeafPane,
  findPaneWithTab,
  flattenLayout,
  focusPane,
  getFocusedPane,
  listLeafPanes,
  loadPersistedLayout,
  openTabInPane,
  pruneWorkspaceLayout,
  savePersistedLayout,
  selectTabInPane,
  sessionTabId,
  splitPaneWithTab,
  swapPanes,
  updateSplitRatio,
} from '../../lib/workspace/workspaceLayout';
import {
  WorkspaceDndActiveData,
  WorkspaceDndOverData,
  describeActiveDropHint,
  resolveWorkspaceDndDrop,
  workspaceCollisionDetection,
} from '../../lib/workspace/workspaceDnd';
import { SESSION_MODE_META } from './PaneTabBar';
import { WorkspaceSplitContainer } from './WorkspaceSplitContainer';
import { ChatSessionPane } from './ChatSessionPane';
import { NAME_PRIVACY_CLASS } from '../../lib/ui/privacy';

const SPLIT_LAYOUT_VISIBLE_STORAGE_KEY = 'eay_workspace_split_layout_visible_v1';

const CanvasPanel = lazy(() =>
  import('./CanvasPanel').then((m) => ({ default: m.CanvasPanel }))
);
const FileEditorView = lazy(() =>
  import('../files/FileEditorView').then((m) => ({ default: m.FileEditorView }))
);
const IntegratedTerminalDrawer = lazy(() =>
  import('./IntegratedTerminalDrawer').then((m) => ({
    default: m.IntegratedTerminalDrawer,
  }))
);

export interface WorkspaceViewProps {
  session: WorkspaceSession;
  allSessions?: WorkspaceSession[];
  gatewaySessions?: GatewaySessionSummary[];
  projectName?: string | null;
  appearance: AppearancePreferences;
  onUpdateAppearance?: (patch: Partial<AppearancePreferences>) => void;
  showCanvas: boolean;
  onToggleCanvas: (open: boolean) => void;
  onUpdateSession: (updater: (prev: WorkspaceSession) => WorkspaceSession) => void;
  onUpdateSessionById?: (
    sessionId: string,
    updater: (prev: WorkspaceSession) => WorkspaceSession
  ) => void;
  onSelectSession?: (sessionId: string) => void;
  onCreateSessionInProject?: () => string | null;
  onOpenGatewaySession?: (summary: GatewaySessionSummary) => void;
  onForkSession?: (options?: {
    upToMessageId?: string | null;
    upToCount?: number;
    sourceSessionId?: string;
  }) => void;
  onImportJsonSession?: (imported: WorkspaceSession) => void;
  chatStream?: ChatStreamController;
  onOpenGatewaySettings: () => void;
  pendingPrompt?: { id: number; prompt: string } | null;
  onConsumePendingPrompt?: () => void;
  workspaceFiles?: ProjectWorkspaceFilesController;
  onOpenFileInCanvas?: (artifact: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
  onSendFileToChat?: (payload: { prompt: string; title?: string }) => void;
}

function hydrateLayoutForScope(
  scopeKey: string,
  activeSessionId: string,
  validSessionIds: Set<string>,
  hasFilesSupport: boolean
): WorkspaceLayoutState {
  const persisted = loadPersistedLayout(scopeKey);
  if (persisted) {
    let next = pruneWorkspaceLayout(
      persisted,
      validSessionIds,
      hasFilesSupport ? null : new Set<string>()
    );
    const activeTabId = sessionTabId(activeSessionId);
    const existingPane = findPaneWithTab(next.root, activeTabId);
    if (existingPane) {
      next = selectTabInPane(next, existingPane.id, activeTabId);
    } else {
      next = openTabInPane(next, next.focusedPaneId, createSessionTab(activeSessionId));
    }
    return next;
  }
  return createInitialLayout(activeSessionId);
}

export const WorkspaceView: React.FC<WorkspaceViewProps> = ({
  session,
  allSessions = [],
  gatewaySessions = [],
  projectName,
  appearance,
  onUpdateAppearance,
  showCanvas,
  onToggleCanvas,
  onUpdateSession,
  onUpdateSessionById,
  onSelectSession,
  onCreateSessionInProject,
  onOpenGatewaySession,
  onForkSession,
  onImportJsonSession,
  chatStream,
  onOpenGatewaySettings,
  pendingPrompt,
  onConsumePendingPrompt,
  workspaceFiles,
  onOpenFileInCanvas,
  onSendFileToChat,
}) => {
  const { config, health } = useGateway();
  const localChat = useChatStream(config, onUpdateSession, onUpdateSessionById);
  const chat = chatStream || localChat;

  const [copiedOriginCmd, setCopiedOriginCmd] = useState(false);
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [splitLayoutVisible, setSplitLayoutVisible] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SPLIT_LAYOUT_VISIBLE_STORAGE_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const handleToggleSplitLayout = useCallback(() => {
    setSplitLayoutVisible((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SPLIT_LAYOUT_VISIBLE_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  }, []);
  const [localPendingPrompt, setLocalPendingPrompt] = useState<{
    id: number;
    prompt: string;
  } | null>(null);
  const [pendingArtifactAttachment, setPendingArtifactAttachment] = useState<{
    id: number;
    artifact: CanvasArtifact;
  } | null>(null);
  const [pendingLiveUrl, setPendingLiveUrl] = useState<{
    id: number;
    url: string;
  } | null>(null);

  // dnd-kit drag state for smooth intra-workspace tab reordering, cross-pane move, swap, and split
  const [activeDndItem, setActiveDndItem] = useState<WorkspaceDndActiveData | null>(null);
  const [overDndTarget, setOverDndTarget] = useState<WorkspaceDndOverData | null>(null);
  const [swapModifierActive, setSwapModifierActive] = useState(false);

  const dndSensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Track Alt key while dragging so users can hold Alt to swap sessions directly onto any tab/pane
  useEffect(() => {
    if (!activeDndItem) {
      setSwapModifierActive(false);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      setSwapModifierActive(e.altKey);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
    };
  }, [activeDndItem]);

  const canvasResize = useResizablePanel({
    storageKey: 'canvas',
    defaultSize: 520,
    min: 320,
    max: 860,
    edge: 'left',
  });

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

  // Toggle integrated terminal drawer with Ctrl+`
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === '`') {
        e.preventDefault();
        setTerminalOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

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

  const handleOpenArtifact = useCallback(
    (art: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => {
      if (onOpenFileInCanvas) {
        onOpenFileInCanvas(art);
        return;
      }
      const newId = `art_${Math.random().toString(36).slice(2, 9)}`;
      handleUpdateSessionForId(focusedSession.id, (prev) => {
        const existing = prev.artifacts.find(
          (a) => a.title === art.title && a.content === art.content
        );
        if (existing) {
          return { ...prev, activeArtifactId: existing.id };
        }
        const existingByTitle = prev.artifacts.find(
          (a) => a.title.toLowerCase() === art.title.toLowerCase()
        );
        if (existingByTitle) {
          const now = Date.now();
          return {
            ...prev,
            artifacts: prev.artifacts.map((a) =>
              a.id === existingByTitle.id ? { ...a, ...art, updatedAt: now } : a
            ),
            activeArtifactId: existingByTitle.id,
          };
        }
        const next: CanvasArtifact = {
          ...art,
          id: newId,
          updatedAt: Date.now(),
        };
        return {
          ...prev,
          artifacts: [...prev.artifacts, next],
          activeArtifactId: next.id,
        };
      });
      onToggleCanvas(true);
    },
    [onOpenFileInCanvas, handleUpdateSessionForId, focusedSession.id, onToggleCanvas]
  );

  const handlePreviewUrlInCanvas = useCallback(
    (url: string) => {
      setPendingLiveUrl({ id: Date.now(), url });
      onToggleCanvas(true);
    },
    [onToggleCanvas]
  );

  const focusChatTabForPrompt = useCallback(() => {
    setLayoutState((prev) => {
      const focused = getFocusedPane(prev);
      const activeTab = focused.tabs.find((t) => t.id === focused.activeTabId);
      if (activeTab?.kind === 'session') return prev;

      const sessionInFocused = focused.tabs.find((t) => t.kind === 'session');
      if (sessionInFocused) {
        return selectTabInPane(prev, focused.id, sessionInFocused.id);
      }

      const anyPaneWithSession = listLeafPanes(prev.root).find((p) =>
        p.tabs.some((t) => t.kind === 'session')
      );
      if (anyPaneWithSession) {
        const sessTab = anyPaneWithSession.tabs.find((t) => t.kind === 'session')!;
        return selectTabInPane(prev, anyPaneWithSession.id, sessTab.id);
      }

      return openTabInPane(prev, focused.id, createSessionTab(session.id));
    });
  }, [session.id]);

  const handleSendFileToChat = useCallback(
    (payload: { prompt: string; title?: string }) => {
      focusChatTabForPrompt();
      if (onSendFileToChat) {
        onSendFileToChat(payload);
      } else {
        setLocalPendingPrompt({ id: Date.now(), prompt: payload.prompt });
      }
    },
    [focusChatTabForPrompt, onSendFileToChat]
  );

  const handleSendArtifactToPrompt = useCallback(
    (artifact: CanvasArtifact) => {
      focusChatTabForPrompt();
      setPendingArtifactAttachment({ id: Date.now(), artifact });
    },
    [focusChatTabForPrompt]
  );

  const effectivePendingPrompt = pendingPrompt || localPendingPrompt;
  const handleConsumePendingPrompt = useCallback(() => {
    if (pendingPrompt) onConsumePendingPrompt?.();
    if (localPendingPrompt) setLocalPendingPrompt(null);
  }, [pendingPrompt, localPendingPrompt, onConsumePendingPrompt]);

  const totalPanes = countLeafPanes(layoutState.root);
  const visibleSessionIds = useMemo(
    () =>
      Array.from(
        new Set(
          listLeafPanes(layoutState.root).flatMap((p) => {
            const t = p.tabs.find((x) => x.id === p.activeTabId) || p.tabs[0];
            return t?.kind === 'session' ? [t.sessionId] : [];
          })
        )
      ),
    [layoutState.root]
  );
  const focusedActiveTab =
    focusedPane.tabs.find((t) => t.id === focusedPane.activeTabId) ||
    focusedPane.tabs[0] ||
    null;
  const focusedActiveFile =
    focusedActiveTab?.kind === 'file'
      ? workspaceFiles?.openFiles.find((f) => f.path === focusedActiveTab.filePath) || null
      : null;

  const corsCommand = `eay-gateway --console-origin ${window.location.origin}`;
  const handleCopyCors = () => {
    void navigator.clipboard?.writeText(corsCommand).catch(() => {});
    setCopiedOriginCmd(true);
    window.setTimeout(() => setCopiedOriginCmd(false), 1800);
  };

  return (
    <SafeDndProvider>
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Main multi-pane IDE editor area (or focused single view when hidden) + bottom Integrated Terminal */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[var(--bg-canvas)]">
          {/* Shared Gateway disconnected / CORS banner rendered ONCE across all split panes */}
          {health.status !== 'ok' && (
            <div
              data-workspace-gateway-banner="true"
              className="shrink-0 px-3.5 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0 flex-1 text-[var(--text-secondary)]">
                <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="truncate">
                  {health.status === 'cors_blocked'
                    ? `Gateway blocked browser origin ${window.location.origin}.`
                    : health.status === 'unauthorized'
                      ? `Gateway is online at ${config.baseUrl}, but requires an Admin Token (401).`
                      : `Gateway unreachable at ${config.baseUrl}. Start eay-gateway locally to stream responses.`}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {health.status !== 'unauthorized' && (
                  <button
                    type="button"
                    onClick={handleCopyCors}
                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono text-[11px] text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {copiedOriginCmd ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3 text-[var(--text-muted)]" />
                    )}
                    <span className="hidden sm:inline">
                      {copiedOriginCmd ? 'Copied launch cmd' : 'Copy --console-origin cmd'}
                    </span>
                    <span className="sm:hidden">{copiedOriginCmd ? 'Copied' : 'Copy cmd'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenGatewaySettings}
                  className="px-2 py-0.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap cursor-pointer"
                >
                  {health.status === 'unauthorized' ? 'Enter Admin Token' : 'Configure'}
                </button>
              </div>
            </div>
          )}

          <div
            data-split-layout-manager={splitLayoutVisible ? 'visible' : 'hidden'}
            className="flex-1 flex min-w-0 min-h-0 overflow-hidden"
          >
            {splitLayoutVisible ? (
              <DndContext
                sensors={dndSensors}
                collisionDetection={workspaceCollisionDetection}
                onDragStart={handleDndDragStart}
                onDragOver={handleDndDragOver}
                onDragEnd={handleDndDragEnd}
                onDragCancel={handleDndDragCancel}
              >
                <WorkspaceSplitContainer
                  node={layoutState.root}
                  focusedPaneId={layoutState.focusedPaneId}
                  totalPanes={totalPanes}
                  showCanvas={showCanvas}
                  sessionsById={sessionsById}
                  allSessions={effectiveAllSessions}
                  projectSessions={projectSessions}
                  gatewaySessions={gatewaySessions}
                  projectName={projectName}
                  appearance={appearance}
                  onUpdateAppearance={onUpdateAppearance}
                  chat={chat}
                  workspaceFiles={workspaceFiles}
                  pendingPrompt={effectivePendingPrompt}
                  onConsumePendingPrompt={handleConsumePendingPrompt}
                  pendingArtifactAttachment={pendingArtifactAttachment}
                  onConsumePendingArtifactAttachment={() => setPendingArtifactAttachment(null)}
                  activeDndItem={activeDndItem}
                  overDndTarget={overDndTarget}
                  swapModifierActive={swapModifierActive}
                  onFocusPane={handleFocusPane}
                  onSelectTab={handleSelectTab}
                  onCloseTab={handleCloseTab}
                  onDropExternalOnPaneBody={handleDropExternalOnPaneBody}
                  onDropTreeFileInPane={handleDropTreeFileInPane}
                  onDropSidebarSessionInPane={handleDropSidebarSessionInPane}
                  onNewChatInPane={onCreateSessionInProject ? handleNewChatInPane : undefined}
                  onOpenExistingSessionInPane={handleOpenExistingSessionInPane}
                  onOpenFileInPane={handleOpenFileInPane}
                  onSplitPaneRight={(paneId) => handleSplitPane(paneId, 'right')}
                  onSplitPaneDown={(paneId) => handleSplitPane(paneId, 'bottom')}
                  onSwapPaneWithNext={handleSwapPaneWithNext}
                  onClosePane={handleClosePane}
                  onEqualizePanes={handleEqualizePanes}
                  onFlattenLayout={handleFlattenLayout}
                  splitLayoutVisible={splitLayoutVisible}
                  onToggleSplitLayout={handleToggleSplitLayout}
                  onResizeSplit={handleResizeSplit}
                  onUpdateSessionById={handleUpdateSessionForId}
                  onSelectSession={onSelectSession}
                  onOpenGatewaySession={onOpenGatewaySession}
                  onForkSession={
                    onForkSession
                      ? (sourceSessionId, opts) =>
                          onForkSession({ ...opts, sourceSessionId })
                      : undefined
                  }
                  onImportJsonSession={onImportJsonSession}
                  onOpenGatewaySettings={onOpenGatewaySettings}
                  onOpenArtifact={handleOpenArtifact}
                  onPreviewUrlInCanvas={handlePreviewUrlInCanvas}
                  onSendFileToChat={handleSendFileToChat}
                  visibleSessionIds={visibleSessionIds}
                />

                <DragOverlay dropAnimation={null} zIndex={60}>
                  {activeDndItem ? (() => {
                    const actionHint = describeActiveDropHint(
                      activeDndItem,
                      overDndTarget,
                      swapModifierActive
                    );
                    if (activeDndItem.kind === 'pane-handle') {
                      const activeSess =
                        activeDndItem.activeTab?.kind === 'session'
                          ? sessionsById.get(activeDndItem.activeTab.sessionId)
                          : undefined;
                      const label =
                        activeDndItem.activeTab?.kind === 'session'
                          ? activeSess?.title || 'Chat'
                          : activeDndItem.activeTab?.kind === 'file'
                          ? activeDndItem.activeTab.filePath.split('/').pop() ||
                            activeDndItem.activeTab.filePath
                          : 'Pane';
                      return (
                        <div className="pointer-events-none h-8 px-2.5 rounded-[var(--radius-sm)] border border-[var(--accent)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-xl inline-flex items-center gap-2 text-xs font-medium">
                          <GripVertical className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                          <span className={`truncate max-w-[180px] ${NAME_PRIVACY_CLASS}`}>
                            {label}
                          </span>
                          {activeDndItem.tabCount > 1 && (
                            <span className="text-[10px] font-mono text-[var(--text-muted)]">
                              +{activeDndItem.tabCount - 1}
                            </span>
                          )}
                          {actionHint && (
                            <span className="ml-1 px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--accent-soft)] text-[var(--accent)] text-[10px] font-mono">
                              {actionHint}
                            </span>
                          )}
                        </div>
                      );
                    }

                    const tab = activeDndItem.tab;
                    const sess = tab.kind === 'session' ? sessionsById.get(tab.sessionId) : undefined;
                    const modeMeta =
                      sess && sess.mode
                        ? SESSION_MODE_META[sess.mode] || SESSION_MODE_META.general
                        : SESSION_MODE_META.general;
                    const ModeIcon = modeMeta.icon;
                    const label =
                      tab.kind === 'session'
                        ? sess?.title || 'Chat'
                        : tab.filePath.split('/').pop() || tab.filePath;

                    return (
                      <div className="pointer-events-none h-7 px-2.5 rounded-[var(--radius-sm)] border border-[var(--accent)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-xl inline-flex items-center gap-1.5 text-[11.5px] font-medium">
                        {tab.kind === 'session' ? (
                          sess?.parentSessionId ? (
                            <GitBranch className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" />
                          ) : (
                            <ModeIcon
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: modeMeta.color }}
                            />
                          )
                        ) : (
                          renderFileIcon(tab.filePath, 'w-3.5 h-3.5 shrink-0')
                        )}
                        <span
                          className={`truncate max-w-[180px] ${
                            tab.kind === 'session' ? NAME_PRIVACY_CLASS : ''
                          }`}
                        >
                          {label}
                        </span>
                        {actionHint && (
                          <span className="ml-1 px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--accent-soft)] text-[var(--accent)] text-[10px] font-mono">
                            {actionHint}
                          </span>
                        )}
                      </div>
                    );
                  })() : null}
                </DragOverlay>
              </DndContext>
            ) : focusedActiveTab?.kind === 'file' && focusedActiveFile && workspaceFiles ? (
              <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden bg-[var(--bg-canvas)]">
                <div className="shrink-0 h-9 px-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 text-[11.5px]">
                  <div className="flex items-center gap-2 min-w-0">
                    {renderFileIcon(focusedActiveFile.path, 'w-3.5 h-3.5 shrink-0')}
                    <span className="font-mono text-[var(--text-primary)] truncate">
                      {focusedActiveFile.path}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={focusChatTabForPrompt}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <MessageSquare className="w-3 h-3 text-[var(--accent)]" />
                      <span>Chat</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleSplitLayout}
                      aria-pressed={false}
                      aria-label="Toggle multi-pane split layout"
                      title="Show multi-pane split layout manager"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[11px] font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <LayoutPanelLeft className="w-3 h-3 text-[var(--text-muted)]" />
                      <span>Split Layout</span>
                      {totalPanes > 1 && (
                        <span className="text-[9.5px] text-[var(--accent)] tabular-nums">
                          {totalPanes}
                        </span>
                      )}
                    </button>
                  </div>
                </div>
                <Suspense
                  fallback={
                    <div className="flex-1 flex items-center justify-center text-xs font-mono text-[var(--text-muted)]">
                      Loading file…
                    </div>
                  }
                >
                  <FileEditorView
                    activeFile={focusedActiveFile}
                    isSplitPane={false}
                    viewMode={
                      workspaceFiles.fileViewModes[focusedActiveFile.path] ||
                      (isSupportedImageFile(focusedActiveFile.path, focusedActiveFile.mimeType) ||
                      isSupportedCsvFile(focusedActiveFile.path, focusedActiveFile.mimeType) ||
                      detectLanguage(focusedActiveFile.path).previewKind === 'markdown'
                        ? 'preview'
                        : 'code')
                    }
                    onViewModeChange={(mode) =>
                      workspaceFiles.setFileViewMode(focusedActiveFile.path, mode)
                    }
                    changes={workspaceFiles.mergedChanges}
                    projectName={workspaceFiles.displayTitle}
                    dirs={workspaceFiles.dirs}
                    onEnsureDirLoaded={workspaceFiles.ensureDirLoaded}
                    onSelectFile={(path, preferDiff) =>
                      handleOpenFileInPane(focusedPane.id, path, preferDiff)
                    }
                    onReloadFile={(path) => void workspaceFiles.reloadFile(path)}
                    onUpdateDraft={workspaceFiles.updateDraft}
                    onRevertDraft={workspaceFiles.revertDraft}
                    onSaveFile={workspaceFiles.saveFile}
                    onSplitWithChat={() => {
                      setSplitLayoutVisible(true);
                      handleSplitPane(focusedPane.id, 'right');
                    }}
                    onOpenInCanvas={handleOpenArtifact}
                    onSendToChat={handleSendFileToChat}
                  />
                </Suspense>
              </div>
            ) : (
              <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden bg-[var(--bg-canvas)] workspace-canvas-surface">
                <ChatSessionPane
                  key={focusedSession.id}
                  session={focusedSession}
                  allSessions={effectiveAllSessions}
                  gatewaySessions={gatewaySessions}
                  projectName={projectName}
                  appearance={appearance}
                  onUpdateAppearance={onUpdateAppearance}
                  chat={chat}
                  compactLayout={showCanvas}
                  onUpdateSession={(updater) =>
                    handleUpdateSessionForId(focusedSession.id, updater)
                  }
                  onSelectSession={(sid) => {
                    handleOpenExistingSessionInPane(focusedPane.id, sid);
                    onSelectSession?.(sid);
                  }}
                  onOpenGatewaySession={onOpenGatewaySession}
                  onForkSession={
                    onForkSession
                      ? (sourceSessionId, opts) =>
                          onForkSession({ ...opts, sourceSessionId })
                      : undefined
                  }
                  onImportJsonSession={onImportJsonSession}
                  onOpenGatewaySettings={onOpenGatewaySettings}
                  pendingPrompt={effectivePendingPrompt}
                  onConsumePendingPrompt={handleConsumePendingPrompt}
                  pendingArtifactAttachment={pendingArtifactAttachment}
                  onConsumePendingArtifactAttachment={() => setPendingArtifactAttachment(null)}
                  workspaceFiles={workspaceFiles}
                  onOpenArtifact={handleOpenArtifact}
                  onPreviewUrlInCanvas={handlePreviewUrlInCanvas}
                  onOpenFileInPane={(path, preferDiff) =>
                    handleOpenFileInPane(focusedPane.id, path, preferDiff)
                  }
                  splitLayoutVisible={false}
                  splitPaneCount={totalPanes}
                  onToggleSplitLayout={handleToggleSplitLayout}
                  showGatewayBanner={false}
                />
              </div>
            )}
          </div>

          {/* Bottom Integrated Terminal Toggle Strip & Drawer */}
          {session.projectId && (
            <>
              {!terminalOpen ? (
                <div className="shrink-0 h-7 px-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between text-[11px]">
                  <button
                    type="button"
                    onClick={() => setTerminalOpen(true)}
                    title="Open Integrated Terminal (Ctrl+`)"
                    className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-mono transition-colors cursor-pointer"
                  >
                    <Terminal className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Terminal</span>
                    <kbd className="px-1 py-0.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[9.5px] text-[var(--text-muted)]">
                      Ctrl+`
                    </kbd>
                  </button>
                  {workspaceFiles?.gitMeta?.branch && (
                    <span className="font-mono text-[10.5px] text-[var(--text-muted)] truncate">
                      {workspaceFiles.gitMeta.branch}
                      {workspaceFiles.mergedChanges.length > 0
                        ? ` · ${workspaceFiles.mergedChanges.length} change${
                            workspaceFiles.mergedChanges.length === 1 ? '' : 's'
                          }`
                        : ' · clean'}
                    </span>
                  )}
                </div>
              ) : (
                <Suspense
                  fallback={
                    <div className="h-[260px] shrink-0 border-t border-[var(--border-strong)] bg-[var(--bg-code)] flex items-center justify-center text-xs font-mono text-[var(--text-muted)]">
                      Loading Terminal…
                    </div>
                  }
                >
                  <IntegratedTerminalDrawer
                    config={config}
                    projectId={session.projectId}
                    projectName={workspaceFiles?.displayTitle}
                    hasGatewayRoot={workspaceFiles?.hasGatewayRoot}
                    onClose={() => setTerminalOpen(false)}
                    onSendToChat={(prompt) => {
                      focusChatTabForPrompt();
                      setLocalPendingPrompt({ id: Date.now(), prompt });
                    }}
                    onCommandComplete={() => {
                      workspaceFiles?.refreshAll();
                    }}
                  />
                </Suspense>
              )}
            </>
          )}
        </div>

        {/* Optional Docked AI Canvas Scratchpad */}
        {showCanvas && (
          <div className="hidden lg:flex">
            <ResizeHandle
              orientation="vertical"
              isDragging={canvasResize.isDragging}
              {...canvasResize.handleProps}
              label="Resize canvas panel (double-click to reset)"
            />
          </div>
        )}
        <AnimatePresence initial={false}>
          {showCanvas ? (
            <motion.div
              key="workspace-canvas-panel"
              initial={{ opacity: 0, x: 32 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 28 }}
              transition={
                canvasResize.isDragging
                  ? { duration: 0 }
                  : { type: 'spring', stiffness: 360, damping: 32 }
              }
              style={{ width: canvasResize.size }}
              className="fixed inset-0 z-30 lg:static lg:z-auto lg:shrink-0 flex flex-col bg-[var(--bg-surface)] max-w-full"
            >
              <Suspense
                fallback={
                  <div className="flex-1 flex items-center justify-center text-xs font-mono text-[var(--text-muted)]">
                    Loading Canvas…
                  </div>
                }
              >
                <CanvasPanel
                  mode={focusedSession.mode}
                  artifacts={focusedSession.artifacts}
                  activeArtifactId={focusedSession.activeArtifactId}
                  pendingLiveUrl={pendingLiveUrl}
                  onConsumePendingLiveUrl={() => setPendingLiveUrl(null)}
                  onSelectArtifact={(id) =>
                    handleUpdateSessionForId(focusedSession.id, (prev) => ({
                      ...prev,
                      activeArtifactId: id,
                    }))
                  }
                  onCreateArtifact={handleOpenArtifact}
                  onUpdateArtifact={(id, patch) =>
                    handleUpdateSessionForId(focusedSession.id, (prev) => ({
                      ...prev,
                      artifacts: prev.artifacts.map((a) =>
                        a.id === id ? { ...a, ...patch, updatedAt: Date.now() } : a
                      ),
                    }))
                  }
                  onDeleteArtifact={(id) =>
                    handleUpdateSessionForId(focusedSession.id, (prev) => {
                      const next = prev.artifacts.filter((a) => a.id !== id);
                      return {
                        ...prev,
                        artifacts: next,
                        activeArtifactId:
                          prev.activeArtifactId === id
                            ? next[0]?.id || null
                            : prev.activeArtifactId,
                      };
                    })
                  }
                  onSendArtifactToPrompt={handleSendArtifactToPrompt}
                  onSendPromptToChat={(prompt) => {
                    focusChatTabForPrompt();
                    setLocalPendingPrompt({ id: Date.now(), prompt });
                  }}
                  onClose={() => onToggleCanvas(false)}
                />
              </Suspense>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </SafeDndProvider>
  );
};
