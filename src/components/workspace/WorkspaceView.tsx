import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { useGateway } from '../../hooks/gateway/useGatewayConnection';
import {
  CanvasArtifact,
  GatewaySessionSummary,
  WorkspaceSession,
} from '../../types/gateway';
import { AppearancePreferences } from '../../types/theme';
import { ChatStreamController, useChatStream } from '../../hooks/workspace/useChatStream';
import { ProjectWorkspaceFilesController } from '../../hooks/files/useProjectWorkspaceFiles';
import { useResizablePanel } from '../../hooks/ui/useResizablePanel';
import { useWorkspaceViewLayout } from '../../hooks/workspace/useWorkspaceViewLayout';
import { useWorkspaceViewPaneActions } from '../../hooks/workspace/useWorkspaceViewPaneActions';
import { useWorkspaceViewChatBridge } from '../../hooks/workspace/useWorkspaceViewChatBridge';
import { countLeafPanes, listLeafPanes } from '../../lib/workspace/layout/workspaceLayout';
import { SPLIT_LAYOUT_VISIBLE_STORAGE_KEY } from '../../lib/workspace/layout/workspaceViewLayout';
import {
  WorkspaceDndActiveData,
  WorkspaceDndOverData,
  workspaceCollisionDetection,
} from '../../lib/workspace/layout/workspaceDnd';
import { WorkspaceSplitContainer } from './WorkspaceSplitContainer';
import { ChatSessionPane } from './chat/ChatSessionPane';
import { WorkspaceViewGatewayBanner } from './WorkspaceViewGatewayBanner';
import { WorkspaceViewDragPreview } from './WorkspaceViewDragPreview';
import { WorkspaceViewFocusedFile } from './WorkspaceViewFocusedFile';
import { WorkspaceViewTerminalStrip } from './WorkspaceViewTerminalStrip';
import { WorkspaceViewCanvasDock } from './WorkspaceViewCanvasDock';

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

  const {
    sessionsById,
    effectiveAllSessions,
    projectSessions,
    layoutState,
    setLayoutState,
    internalSessionSelectRef,
    pendingNewTabPlacementRef,
    prevActiveWorkspaceTabRef,
  } = useWorkspaceViewLayout({ session, allSessions, workspaceFiles, setSplitLayoutVisible });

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

  const {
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
  } = useWorkspaceViewPaneActions({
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
  });

  const {
    handleOpenArtifact,
    handlePreviewUrlInCanvas,
    focusChatTabForPrompt,
    handleSendFileToChat,
    handleSendArtifactToPrompt,
    effectivePendingPrompt,
    handleConsumePendingPrompt,
  } = useWorkspaceViewChatBridge({
    session,
    focusedSession,
    onOpenFileInCanvas,
    onToggleCanvas,
    onSendFileToChat,
    pendingPrompt,
    onConsumePendingPrompt,
    localPendingPrompt,
    setLocalPendingPrompt,
    setPendingArtifactAttachment,
    setPendingLiveUrl,
    setLayoutState,
    handleUpdateSessionForId,
  });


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
    <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Main multi-pane IDE editor area (or focused single view when hidden) + bottom Integrated Terminal */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[var(--bg-canvas)]">
          <WorkspaceViewGatewayBanner
            health={health}
            config={config}
            copiedOriginCmd={copiedOriginCmd}
            handleCopyCors={handleCopyCors}
            onOpenGatewaySettings={onOpenGatewaySettings}
          />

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
                  <WorkspaceViewDragPreview
                    activeDndItem={activeDndItem}
                    overDndTarget={overDndTarget}
                    swapModifierActive={swapModifierActive}
                    sessionsById={sessionsById}
                  />
                </DragOverlay>
              </DndContext>
            ) : focusedActiveTab?.kind === 'file' && focusedActiveFile && workspaceFiles ? (
              <WorkspaceViewFocusedFile
                focusedActiveFile={focusedActiveFile}
                workspaceFiles={workspaceFiles}
                focusedPane={focusedPane}
                totalPanes={totalPanes}
                focusChatTabForPrompt={focusChatTabForPrompt}
                handleToggleSplitLayout={handleToggleSplitLayout}
                setSplitLayoutVisible={setSplitLayoutVisible}
                handleOpenFileInPane={handleOpenFileInPane}
                handleSplitPane={handleSplitPane}
                handleOpenArtifact={handleOpenArtifact}
                handleSendFileToChat={handleSendFileToChat}
              />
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

          <WorkspaceViewTerminalStrip
            session={session}
            config={config}
            workspaceFiles={workspaceFiles}
            terminalOpen={terminalOpen}
            setTerminalOpen={setTerminalOpen}
            focusChatTabForPrompt={focusChatTabForPrompt}
            setLocalPendingPrompt={setLocalPendingPrompt}
          />
        </div>

        <WorkspaceViewCanvasDock
          showCanvas={showCanvas}
          onToggleCanvas={onToggleCanvas}
          canvasResize={canvasResize}
          focusedSession={focusedSession}
          pendingLiveUrl={pendingLiveUrl}
          setPendingLiveUrl={setPendingLiveUrl}
          handleUpdateSessionForId={handleUpdateSessionForId}
          handleOpenArtifact={handleOpenArtifact}
          handleSendArtifactToPrompt={handleSendArtifactToPrompt}
          focusChatTabForPrompt={focusChatTabForPrompt}
          setLocalPendingPrompt={setLocalPendingPrompt}
        />
      </div>
  );
};
