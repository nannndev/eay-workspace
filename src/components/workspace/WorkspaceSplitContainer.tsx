import React, { Suspense, lazy, useRef, useState } from 'react';
import { MessageSquarePlus, PanelLeft, SplitSquareHorizontal } from 'lucide-react';
import {
  CanvasArtifact,
  GatewaySessionSummary,
  WorkspaceSession,
} from '../../types/gateway';
import { AppearancePreferences } from '../../types/theme';
import { ChatStreamController } from '../../hooks/workspace/useChatStream';
import { ProjectWorkspaceFilesController } from '../../hooks/files/useProjectWorkspaceFiles';
import { detectLanguage } from '../../lib/files/codeHighlighter';
import { isSupportedCsvFile, isSupportedImageFile } from '../../lib/files/filePreviewTypes';
import { DND_ITEM_TYPES, SidebarSessionDragItem, TreeEntryDragItem } from '../../lib/files/dndTypes';
import { peekNativeDrag, useEayDrop } from '../../lib/files/nativeDrag';
import {
  DropPlacement,
  WorkspaceLayoutNode,
  WorkspaceLeafPane,
  WorkspaceSplitNode,
  resolveDropPlacement,
} from '../../lib/workspace/layout/workspaceLayout';
import { WorkspaceDndActiveData, WorkspaceDndOverData } from '../../lib/workspace/layout/workspaceDnd';
import {
  DROP_OVERLAY_LABEL,
  DROP_OVERLAY_POSITION,
} from '../../lib/workspace/layout/workspaceSplitContainerDropOverlay';
import { PaneTabBar } from './PaneTabBar';
import { ChatSessionPane } from './chat/ChatSessionPane';
import { NAME_PRIVACY_CLASS } from '../../lib/ui/privacy';
import { useContainerWidth } from '../../hooks/ui/useContainerWidth';
import { PaneSpatialDndOverlay } from './WorkspaceSplitContainerDndOverlay';
import { SplitDivider } from './WorkspaceSplitContainerDivider';

const FileEditorView = lazy(() =>
  import('../files/FileEditorView').then((m) => ({ default: m.FileEditorView }))
);

type ExternalPaneBodyDropItem = TreeEntryDragItem | SidebarSessionDragItem;

export interface WorkspaceSplitContainerProps {
  node: WorkspaceLayoutNode;
  focusedPaneId: string;
  totalPanes: number;
  showCanvas: boolean;
  sessionsById: Map<string, WorkspaceSession>;
  allSessions: WorkspaceSession[];
  projectSessions: WorkspaceSession[];
  gatewaySessions: GatewaySessionSummary[];
  projectName?: string | null;
  appearance: AppearancePreferences;
  onUpdateAppearance?: (patch: Partial<AppearancePreferences>) => void;
  chat: ChatStreamController;
  workspaceFiles?: ProjectWorkspaceFilesController;
  pendingPrompt?: { id: number; prompt: string } | null;
  onConsumePendingPrompt?: () => void;
  pendingArtifactAttachment?: { id: number; artifact: CanvasArtifact } | null;
  onConsumePendingArtifactAttachment?: () => void;
  activeDndItem?: WorkspaceDndActiveData | null;
  overDndTarget?: WorkspaceDndOverData | null;
  swapModifierActive?: boolean;
  onFocusPane: (paneId: string) => void;
  onSelectTab: (paneId: string, tabId: string) => void;
  onCloseTab: (paneId: string, tabId: string) => void;
  onDropExternalOnPaneBody: (
    targetPaneId: string,
    placement: DropPlacement,
    item: ExternalPaneBodyDropItem
  ) => void;
  onDropTreeFileInPane: (
    paneId: string,
    filePath: string,
    targetTabId?: string,
    edge?: 'before' | 'after'
  ) => void;
  onDropSidebarSessionInPane: (
    paneId: string,
    sessionId: string,
    targetTabId?: string,
    edge?: 'before' | 'after'
  ) => void;
  onNewChatInPane?: (paneId: string) => void;
  onOpenExistingSessionInPane: (paneId: string, sessionId: string) => void;
  onOpenFileInPane: (paneId: string, filePath: string, preferDiff?: boolean) => void;
  onSplitPaneRight: (paneId: string) => void;
  onSplitPaneDown: (paneId: string) => void;
  onSwapPaneWithNext?: (paneId: string) => void;
  onClosePane: (paneId: string) => void;
  onEqualizePanes?: () => void;
  onFlattenLayout?: () => void;
  splitLayoutVisible?: boolean;
  onToggleSplitLayout?: () => void;
  onResizeSplit: (splitId: string, ratio: number) => void;
  onUpdateSessionById: (
    sessionId: string,
    updater: (prev: WorkspaceSession) => WorkspaceSession
  ) => void;
  onSelectSession?: (sessionId: string) => void;
  onOpenGatewaySession?: (summary: GatewaySessionSummary) => void;
  onForkSession?: (
    sessionId: string,
    options?: { upToMessageId?: string | null; upToCount?: number }
  ) => void;
  onImportJsonSession?: (imported: WorkspaceSession) => void;
  onOpenGatewaySettings: () => void;
  onOpenArtifact: (art: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
  onPreviewUrlInCanvas?: (url: string) => void;
  onSendFileToChat: (payload: { prompt: string; title?: string }) => void;
  /** Session id showing in each leaf pane's active tab, for cross-pane "send to all". */
  visibleSessionIds?: string[];
}

interface SplitNodeViewProps extends Omit<WorkspaceSplitContainerProps, 'node'> {
  splitNode: WorkspaceSplitNode;
}

const SplitNodeView: React.FC<SplitNodeViewProps> = ({ splitNode, ...rest }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isHorizontal = splitNode.direction === 'horizontal';

  return (
    <div
      ref={containerRef}
      data-split-id={splitNode.id}
      data-split-direction={splitNode.direction}
      className={`flex-1 flex min-w-0 min-h-0 overflow-hidden ${
        isHorizontal ? 'flex-row' : 'flex-col'
      }`}
    >
      <div
        style={{ flexBasis: `${splitNode.ratio * 100}%`, flexGrow: 0, flexShrink: 0 }}
        className="flex min-w-0 min-h-0 overflow-hidden"
      >
        <WorkspaceSplitContainer {...rest} node={splitNode.first} />
      </div>

      <SplitDivider
        direction={splitNode.direction}
        ratio={splitNode.ratio}
        containerRef={containerRef}
        onResize={(ratio) => rest.onResizeSplit(splitNode.id, ratio)}
        onReset={() => rest.onResizeSplit(splitNode.id, 0.5)}
      />

      <div className="flex-1 flex min-w-0 min-h-0 overflow-hidden">
        <WorkspaceSplitContainer {...rest} node={splitNode.second} />
      </div>
    </div>
  );
};

interface LeafPaneViewProps extends Omit<WorkspaceSplitContainerProps, 'node'> {
  pane: WorkspaceLeafPane;
}

const LeafPaneView: React.FC<LeafPaneViewProps> = ({
  pane,
  focusedPaneId,
  totalPanes,
  showCanvas,
  sessionsById,
  allSessions,
  projectSessions,
  gatewaySessions,
  projectName,
  appearance,
  onUpdateAppearance,
  chat,
  workspaceFiles,
  pendingPrompt,
  onConsumePendingPrompt,
  pendingArtifactAttachment,
  onConsumePendingArtifactAttachment,
  activeDndItem,
  overDndTarget,
  swapModifierActive = false,
  onFocusPane,
  onSelectTab,
  onCloseTab,
  onDropExternalOnPaneBody,
  onDropTreeFileInPane,
  onDropSidebarSessionInPane,
  onNewChatInPane,
  onOpenExistingSessionInPane,
  onOpenFileInPane,
  onSplitPaneRight,
  onSplitPaneDown,
  onSwapPaneWithNext,
  onClosePane,
  onEqualizePanes,
  onFlattenLayout,
  splitLayoutVisible,
  onToggleSplitLayout,
  onUpdateSessionById,
  onSelectSession,
  onOpenGatewaySession,
  onForkSession,
  onImportJsonSession,
  onOpenGatewaySettings,
  onOpenArtifact,
  onPreviewUrlInCanvas,
  onSendFileToChat,
  visibleSessionIds,
}) => {
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const { ref: paneMeasureRef, width: paneWidth, tier: paneTier } =
    useContainerWidth<HTMLDivElement>();
  const [externalHoverPlacement, setExternalHoverPlacement] = useState<DropPlacement | null>(null);
  const isFocused = pane.id === focusedPaneId;

  const activeTab =
    pane.tabs.find((t) => t.id === pane.activeTabId) || pane.tabs[0] || null;

  // External HTML5 drops from ProjectFilesTree & SidebarProjectGroup
  const { isOver: isOverExternalBody, bind: externalBodyDropBind } = useEayDrop({
    accept: (item) => {
      if (item.type === DND_ITEM_TYPES.TREE_ENTRY) return !item.isDir;
      return item.type === DND_ITEM_TYPES.SIDEBAR_SESSION;
    },
    onDrop: (item, point) => {
      if (item.type !== DND_ITEM_TYPES.TREE_ENTRY && item.type !== DND_ITEM_TYPES.SIDEBAR_SESSION) return;
      const rect = bodyRef.current?.getBoundingClientRect();
      const placement: DropPlacement = rect ? resolveDropPlacement(rect, point.x, point.y) : 'center';
      setExternalHoverPlacement(null);
      onDropExternalOnPaneBody(pane.id, placement, item);
    },
  });

  const attachBodyRef = (node: HTMLDivElement | null) => {
    bodyRef.current = node;
  };

  const activeSession =
    activeTab?.kind === 'session' ? sessionsById.get(activeTab.sessionId) || null : null;
  const activeFile =
    activeTab?.kind === 'file'
      ? workspaceFiles?.openFiles.find((f) => f.path === activeTab.filePath) || null
      : null;

  const activeExternalPlacement = isOverExternalBody ? externalHoverPlacement : null;
  const isCompact = totalPanes > 1 || showCanvas;
  const isBeingDraggedAsPane =
    activeDndItem?.kind === 'pane-handle' && activeDndItem.paneId === pane.id;

  return (
    <div
      ref={paneMeasureRef}
      data-workspace-pane-id={pane.id}
      data-pane-focused={isFocused ? 'true' : 'false'}
      data-pane-width-tier={paneTier}
      onMouseDown={() => {
        if (!isFocused) onFocusPane(pane.id);
      }}
      className={`flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden bg-[var(--bg-canvas)] workspace-canvas-surface relative transition-opacity ${
        isBeingDraggedAsPane ? 'opacity-50' : 'opacity-100'
      } ${
        totalPanes > 1 && isFocused
          ? 'ring-1 ring-inset ring-[var(--accent)]/30'
          : ''
      }`}
    >
      <PaneTabBar
        pane={pane}
        isFocused={isFocused}
        totalPanes={totalPanes}
        sessionsById={sessionsById}
        projectSessions={projectSessions}
        isSessionStreaming={chat.isSessionStreaming}
        workspaceFiles={workspaceFiles}
        activeDndItem={activeDndItem}
        swapModifierActive={swapModifierActive}
        onSelectTab={onSelectTab}
        onCloseTab={onCloseTab}
        onDropTreeFileInPane={onDropTreeFileInPane}
        onDropSidebarSessionInPane={onDropSidebarSessionInPane}
        onNewChatInPane={onNewChatInPane}
        onOpenExistingSessionInPane={onOpenExistingSessionInPane}
        onOpenFileInPane={(targetPaneId, filePath) =>
          onOpenFileInPane(targetPaneId, filePath, false)
        }
        onSplitPaneRight={onSplitPaneRight}
        onSplitPaneDown={onSplitPaneDown}
        onSwapPaneWithNext={onSwapPaneWithNext}
        onClosePane={onClosePane}
        onEqualizePanes={onEqualizePanes}
        onFlattenLayout={onFlattenLayout}
        showSplitLayoutToggle={isFocused && activeTab?.kind !== 'session'}
        splitLayoutVisible={splitLayoutVisible}
        onToggleSplitLayout={onToggleSplitLayout}
        paneWidth={paneWidth}
      />

      {/* Pane body with dnd-kit spatial Move/Swap/Split zones + external HTML5 drop preview */}
      <div
        ref={attachBodyRef}
        {...externalBodyDropBind}
        onDragOver={(ev) => {
          externalBodyDropBind.onDragOver(ev);
          const item = peekNativeDrag();
          if (!item) return;
          if (item.type === DND_ITEM_TYPES.TREE_ENTRY && item.isDir) return;
          if (item.type !== DND_ITEM_TYPES.TREE_ENTRY && item.type !== DND_ITEM_TYPES.SIDEBAR_SESSION) return;
          const rect = bodyRef.current?.getBoundingClientRect();
          setExternalHoverPlacement(rect ? resolveDropPlacement(rect, ev.clientX, ev.clientY) : 'center');
        }}
        onDragLeave={(ev) => {
          externalBodyDropBind.onDragLeave(ev);
          setExternalHoverPlacement(null);
        }}
        className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden relative"
      >
        {activeTab?.kind === 'session' && activeSession ? (
          <ChatSessionPane
            key={activeSession.id}
            session={activeSession}
            allSessions={allSessions}
            gatewaySessions={gatewaySessions}
            projectName={projectName}
            appearance={appearance}
            onUpdateAppearance={onUpdateAppearance}
            chat={chat}
            compactLayout={isCompact}
            onUpdateSession={(updater) => onUpdateSessionById(activeSession.id, updater)}
            onSelectSession={(sid) => {
              onOpenExistingSessionInPane(pane.id, sid);
              onSelectSession?.(sid);
            }}
            onOpenGatewaySession={onOpenGatewaySession}
            onForkSession={onForkSession}
            onImportJsonSession={onImportJsonSession}
            onOpenGatewaySettings={onOpenGatewaySettings}
            pendingPrompt={isFocused ? pendingPrompt : null}
            onConsumePendingPrompt={onConsumePendingPrompt}
            pendingArtifactAttachment={isFocused ? pendingArtifactAttachment : null}
            onConsumePendingArtifactAttachment={onConsumePendingArtifactAttachment}
            workspaceFiles={workspaceFiles}
            onOpenArtifact={onOpenArtifact}
            onPreviewUrlInCanvas={onPreviewUrlInCanvas}
            onOpenFileInPane={(path, preferDiff) =>
              onOpenFileInPane(pane.id, path, preferDiff)
            }
            splitLayoutVisible={splitLayoutVisible}
            splitPaneCount={totalPanes}
            onToggleSplitLayout={isFocused ? onToggleSplitLayout : undefined}
            showGatewayBanner={false}
            paneWidth={paneWidth}
            broadcastSessions={(visibleSessionIds || [])
              .filter((id) => id !== activeSession.id)
              .map((id) => sessionsById.get(id))
              .filter((x): x is WorkspaceSession => Boolean(x))}
          />
        ) : activeTab?.kind === 'file' && workspaceFiles ? (
          activeFile ? (
            <Suspense
              fallback={
                <div className="flex-1 flex items-center justify-center text-xs font-mono text-[var(--text-muted)]">
                  Loading file…
                </div>
              }
            >
              <FileEditorView
                activeFile={activeFile}
                isSplitPane={totalPanes > 1}
                viewMode={
                  workspaceFiles.fileViewModes[activeFile.path] ||
                  (isSupportedImageFile(activeFile.path, activeFile.mimeType) ||
                  isSupportedCsvFile(activeFile.path, activeFile.mimeType) ||
                  detectLanguage(activeFile.path).previewKind === 'markdown'
                    ? 'preview'
                    : 'code')
                }
                onViewModeChange={(mode) =>
                  workspaceFiles.setFileViewMode(activeFile.path, mode)
                }
                changes={workspaceFiles.mergedChanges}
                projectName={workspaceFiles.displayTitle}
                dirs={workspaceFiles.dirs}
                onEnsureDirLoaded={workspaceFiles.ensureDirLoaded}
                onSelectFile={(path, preferDiff) =>
                  onOpenFileInPane(pane.id, path, preferDiff)
                }
                onReloadFile={(path) => void workspaceFiles.reloadFile(path)}
                onUpdateDraft={workspaceFiles.updateDraft}
                onRevertDraft={workspaceFiles.revertDraft}
                onSaveFile={workspaceFiles.saveFile}
                onSplitWithChat={() => onSplitPaneRight(pane.id)}
                onOpenInCanvas={onOpenArtifact}
                onSendToChat={onSendFileToChat}
              />
            </Suspense>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center gap-2 p-6 text-center text-xs font-mono text-[var(--text-muted)]">
              <span>Loading {activeTab.filePath}…</span>
            </div>
          )
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
            <div className="max-w-xs w-full space-y-4">
              <div className="mx-auto w-9 h-9 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center text-[var(--text-muted)]">
                <SplitSquareHorizontal className="w-4 h-4" />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-medium text-[var(--text-primary)]">
                  Empty Editor Pane
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Drag any chat tab, sidebar session, or project file here to open, swap, or split.
                </p>
              </div>
              <div className="flex flex-col gap-1.5">
                {onNewChatInPane && (
                  <button
                    type="button"
                    onClick={() => onNewChatInPane(pane.id)}
                    className="w-full h-8 px-3 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:opacity-95 transition-opacity cursor-pointer"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    <span>New Chat Session</span>
                  </button>
                )}
                {projectSessions.slice(0, 4).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onOpenExistingSessionInPane(pane.id, s.id)}
                    className="w-full h-7 px-2.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-[11.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-2 text-left transition-colors cursor-pointer"
                  >
                    <PanelLeft className="w-3 h-3 shrink-0 text-[var(--text-muted)]" />
                    <span className={`truncate ${NAME_PRIVACY_CLASS}`}>
                      {s.title || 'Untitled chat'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Active dnd-kit spatial docking HUD (Move, Swap, 4-way Split) */}
        {activeDndItem && (
          <PaneSpatialDndOverlay
            pane={pane}
            activeDndItem={activeDndItem}
            overDndTarget={overDndTarget}
            swapModifierActive={swapModifierActive}
          />
        )}

        {/* External HTML5 drag-and-drop preview (Sidebar session / ProjectFilesTree file) */}
        {activeExternalPlacement && !activeDndItem && (
          <div
            aria-hidden="true"
            data-drop-zone-preview={activeExternalPlacement}
            className={`pointer-events-none absolute z-30 rounded-[var(--radius-sm)] border-2 border-[var(--accent)] bg-[var(--accent-soft)]/70 backdrop-blur-[1px] flex items-center justify-center transition-all duration-100 ${DROP_OVERLAY_POSITION[activeExternalPlacement]}`}
          >
            <span className="px-2.5 py-1 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[11px] font-mono font-medium text-[var(--text-primary)] shadow-sm">
              {DROP_OVERLAY_LABEL[activeExternalPlacement]}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

export const WorkspaceSplitContainer: React.FC<WorkspaceSplitContainerProps> = (props) => {
  if (props.node.type === 'split') {
    return <SplitNodeView {...props} splitNode={props.node} />;
  }
  return <LeafPaneView {...props} pane={props.node} />;
};
