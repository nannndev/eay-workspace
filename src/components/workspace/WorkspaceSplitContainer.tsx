import React, { Suspense, lazy, useCallback, useRef, useState } from 'react';
import { useDrop } from 'react-dnd';
import { useDroppable } from '@dnd-kit/core';
import {
  ArrowLeftRight,
  MessageSquarePlus,
  Move,
  PanelLeft,
  SplitSquareHorizontal,
} from 'lucide-react';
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
import {
  DND_ITEM_TYPES,
  SidebarSessionDragItem,
  TreeEntryDragItem,
} from '../../lib/files/dndTypes';
import {
  DropPlacement,
  MAX_SPLIT_RATIO,
  MIN_SPLIT_RATIO,
  SplitDirection,
  WorkspaceLayoutNode,
  WorkspaceLeafPane,
  WorkspaceSplitNode,
  clampSplitRatio,
  resolveDropPlacement,
} from '../../lib/workspace/workspaceLayout';
import {
  PaneDropZonePlacement,
  WorkspaceDndActiveData,
  WorkspaceDndOverData,
  makePaneZoneDndId,
} from '../../lib/workspace/workspaceDnd';
import { PaneTabBar } from './PaneTabBar';
import { ChatSessionPane } from './ChatSessionPane';
import { NAME_PRIVACY_CLASS } from '../../lib/ui/privacy';
import { useContainerWidth } from '../../hooks/ui/useContainerWidth';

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

const DROP_OVERLAY_POSITION: Record<PaneDropZonePlacement, string> = {
  center: 'inset-2',
  swap: 'inset-2',
  left: 'inset-y-2 left-2 w-[calc(50%-0.75rem)]',
  right: 'inset-y-2 right-2 w-[calc(50%-0.75rem)]',
  top: 'inset-x-2 top-2 h-[calc(50%-0.75rem)]',
  bottom: 'inset-x-2 bottom-2 h-[calc(50%-0.75rem)]',
};

const DROP_OVERLAY_LABEL: Record<PaneDropZonePlacement, string> = {
  center: 'Move Here',
  swap: 'Swap',
  left: 'Split Left',
  right: 'Split Right',
  top: 'Split Up',
  bottom: 'Split Down',
};

interface PaneDroppableZoneProps {
  paneId: string;
  placement: PaneDropZonePlacement;
  className: string;
  children?: React.ReactNode;
}

const PaneDroppableZone: React.FC<PaneDroppableZoneProps> = ({
  paneId,
  placement,
  className,
  children,
}) => {
  const { setNodeRef } = useDroppable({
    id: makePaneZoneDndId(paneId, placement),
    data: {
      kind: 'pane-zone',
      paneId,
      placement,
    } satisfies WorkspaceDndOverData,
  });

  return (
    <div
      ref={setNodeRef}
      data-dnd-zone={placement}
      data-dnd-pane={paneId}
      className={className}
    >
      {children}
    </div>
  );
};

interface PaneSpatialDndOverlayProps {
  pane: WorkspaceLeafPane;
  activeDndItem: WorkspaceDndActiveData;
  overDndTarget?: WorkspaceDndOverData | null;
  swapModifierActive: boolean;
}

/**
 * Mounted ONLY while a dnd-kit drag is active so idle panes stay lightweight.
 * Exposes explicit Move, Swap, and 4-way Split docking targets via dnd-kit `useDroppable`.
 */
const PaneSpatialDndOverlay: React.FC<PaneSpatialDndOverlayProps> = ({
  pane,
  activeDndItem,
  overDndTarget,
  swapModifierActive,
}) => {
  const isSamePane = activeDndItem.paneId === pane.id;

  // Prevent no-op self-split when dragging the sole tab of this pane
  if (
    activeDndItem.kind === 'pane-tab' &&
    isSamePane &&
    pane.tabs.length <= 1
  ) {
    return null;
  }

  // Dragging a pane grip onto itself is a no-op
  if (activeDndItem.kind === 'pane-handle' && isSamePane) {
    return null;
  }

  const activeZone: PaneDropZonePlacement | null =
    overDndTarget?.kind === 'pane-zone' && overDndTarget.paneId === pane.id
      ? overDndTarget.placement
      : null;

  // Full-pane swap mode when dragging another pane's grip handle
  if (activeDndItem.kind === 'pane-handle') {
    const isOverSwap = activeZone === 'swap';
    return (
      <div className="absolute inset-0 z-30">
        <PaneDroppableZone
          paneId={pane.id}
          placement="swap"
          className={`absolute inset-2 rounded-[var(--radius-sm)] border-2 border-dashed flex items-center justify-center transition-all duration-100 ${
            isOverSwap
              ? 'border-[var(--accent)] bg-[var(--accent-soft)]/80 backdrop-blur-[1px]'
              : 'border-[var(--border-strong)]/70 bg-[var(--bg-canvas)]/35'
          }`}
        >
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-sm)] border text-xs font-mono font-medium shadow-sm transition-colors ${
              isOverSwap
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                : 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border-[var(--border-strong)]'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>Swap Panes</span>
          </span>
        </PaneDroppableZone>
      </div>
    );
  }

  // Tab drag: expose 4 edge split targets + cross-pane Move & Swap targets
  const showCrossPaneCenter = !isSamePane;
  const activePreviewPlacement = activeZone;
  const previewLabel =
    activePreviewPlacement === 'center' && swapModifierActive
      ? 'Swap Sessions'
      : activePreviewPlacement === 'swap'
      ? 'Swap Sessions'
      : activePreviewPlacement
      ? DROP_OVERLAY_LABEL[activePreviewPlacement]
      : null;

  return (
    <div className="absolute inset-0 z-30">
      {/* Visual spatial preview highlight */}
      {activePreviewPlacement && (
        <div
          aria-hidden="true"
          data-drop-zone-preview={activePreviewPlacement}
          className={`pointer-events-none absolute z-10 rounded-[var(--radius-sm)] border-2 border-[var(--accent)] bg-[var(--accent-soft)]/70 backdrop-blur-[1px] flex items-center justify-center transition-all duration-100 ${DROP_OVERLAY_POSITION[activePreviewPlacement]}`}
        >
          {activePreviewPlacement !== 'swap' && previewLabel && (
            <span className="px-2.5 py-1 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[11px] font-mono font-medium text-[var(--text-primary)] shadow-sm inline-flex items-center gap-1.5">
              {activePreviewPlacement === 'center' && !swapModifierActive ? (
                <Move className="w-3 h-3 text-[var(--accent)]" />
              ) : activePreviewPlacement === 'center' && swapModifierActive ? (
                <ArrowLeftRight className="w-3 h-3 text-[var(--accent)]" />
              ) : null}
              <span>{previewLabel}</span>
            </span>
          )}
        </div>
      )}

      {/* Center Move target (cross-pane) */}
      {showCrossPaneCenter && (
        <PaneDroppableZone
          paneId={pane.id}
          placement="center"
          className="absolute inset-[22%] z-20"
        />
      )}

      {/* Dedicated Swap docking badge in cross-pane center */}
      {showCrossPaneCenter && pane.tabs.length > 0 && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
          <PaneDroppableZone
            paneId={pane.id}
            placement="swap"
            className={`pointer-events-auto px-3 py-1.5 rounded-[var(--radius-sm)] border text-[11px] font-mono font-medium shadow-md inline-flex items-center gap-1.5 transition-all duration-100 ${
              activeZone === 'swap'
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] scale-105'
                : 'bg-[var(--bg-elevated)]/95 text-[var(--text-primary)] border-[var(--border-strong)] opacity-90'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>Swap</span>
          </PaneDroppableZone>
        </div>
      )}

      {/* 4 Edge Split targets */}
      <PaneDroppableZone
        paneId={pane.id}
        placement="left"
        className="absolute inset-y-0 left-0 w-[22%] z-20"
      />
      <PaneDroppableZone
        paneId={pane.id}
        placement="right"
        className="absolute inset-y-0 right-0 w-[22%] z-20"
      />
      <PaneDroppableZone
        paneId={pane.id}
        placement="top"
        className="absolute inset-x-[22%] top-0 h-[22%] z-20"
      />
      <PaneDroppableZone
        paneId={pane.id}
        placement="bottom"
        className="absolute inset-x-[22%] bottom-0 h-[22%] z-20"
      />
    </div>
  );
};

interface SplitDividerProps {
  direction: SplitDirection;
  ratio: number;
  containerRef: React.RefObject<HTMLDivElement | null>;
  onResize: (ratio: number) => void;
  onReset: () => void;
}

const SplitDivider: React.FC<SplitDividerProps> = ({
  direction,
  ratio,
  containerRef,
  onResize,
  onReset,
}) => {
  const [dragging, setDragging] = useState(false);

  const startResize = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      const container = containerRef.current;
      if (!container) return;

      setDragging(true);
      const prevCursor = document.body.style.cursor;
      const prevUserSelect = document.body.style.userSelect;
      document.body.style.cursor = direction === 'horizontal' ? 'col-resize' : 'row-resize';
      document.body.style.userSelect = 'none';

      const onMove = (ev: PointerEvent) => {
        const rect = container.getBoundingClientRect();
        const raw =
          direction === 'horizontal'
            ? (ev.clientX - rect.left) / Math.max(1, rect.width)
            : (ev.clientY - rect.top) / Math.max(1, rect.height);
        onResize(clampSplitRatio(raw));
      };

      const onUp = () => {
        setDragging(false);
        document.body.style.cursor = prevCursor;
        document.body.style.userSelect = prevUserSelect;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [containerRef, direction, onResize]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      const step = e.shiftKey ? 0.08 : 0.02;
      if (direction === 'horizontal') {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          onResize(clampSplitRatio(ratio - step));
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          onResize(clampSplitRatio(ratio + step));
          return;
        }
      } else {
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          onResize(clampSplitRatio(ratio - step));
          return;
        }
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          onResize(clampSplitRatio(ratio + step));
          return;
        }
      }
      if (e.key === 'Home') {
        e.preventDefault();
        onResize(MIN_SPLIT_RATIO);
      } else if (e.key === 'End') {
        e.preventDefault();
        onResize(MAX_SPLIT_RATIO);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onReset();
      }
    },
    [direction, ratio, onResize, onReset]
  );

  const isHorizontal = direction === 'horizontal';
  const pctFirst = Math.round(ratio * 100);
  const pctSecond = 100 - pctFirst;

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation={isHorizontal ? 'vertical' : 'horizontal'}
      aria-valuenow={pctFirst}
      aria-valuemin={Math.round(MIN_SPLIT_RATIO * 100)}
      aria-valuemax={Math.round(MAX_SPLIT_RATIO * 100)}
      aria-label="Resize split pane (arrow keys to resize, double-click to reset)"
      title="Drag or use arrow keys to resize · Double-click to reset"
      onPointerDown={startResize}
      onKeyDown={handleKeyDown}
      onDoubleClick={onReset}
      className={`group relative shrink-0 select-none z-10 flex items-center justify-center transition-colors focus:outline-none ${
        isHorizontal
          ? 'w-[5px] -mx-[2px] cursor-col-resize'
          : 'h-[5px] -my-[2px] cursor-row-resize'
      }`}
    >
      <span
        className={`block transition-all ${
          isHorizontal ? 'h-full' : 'w-full'
        } ${
          dragging
            ? isHorizontal
              ? 'w-[2px] bg-[var(--accent)]'
              : 'h-[2px] bg-[var(--accent)]'
            : isHorizontal
            ? 'w-px bg-[var(--border-subtle)] group-hover:w-[2px] group-hover:bg-[var(--accent)] group-focus-visible:w-[2px] group-focus-visible:bg-[var(--accent)]'
            : 'h-px bg-[var(--border-subtle)] group-hover:h-[2px] group-hover:bg-[var(--accent)] group-focus-visible:h-[2px] group-focus-visible:bg-[var(--accent)]'
        }`}
      />
      {dragging && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute z-40 px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[10px] font-mono tabular-nums text-[var(--text-primary)] shadow-sm whitespace-nowrap"
        >
          {pctFirst}% / {pctSecond}%
        </span>
      )}
    </div>
  );
};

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
  const [{ isOverExternalBody }, externalBodyDropRef] = useDrop(
    () => ({
      accept: [DND_ITEM_TYPES.TREE_ENTRY, DND_ITEM_TYPES.SIDEBAR_SESSION],
      canDrop: (item: ExternalPaneBodyDropItem) => {
        if (item.type === DND_ITEM_TYPES.TREE_ENTRY) {
          return !item.isDir;
        }
        return true;
      },
      hover: (_item: ExternalPaneBodyDropItem, monitor) => {
        if (!monitor.canDrop()) {
          setExternalHoverPlacement(null);
          return;
        }
        const rect = bodyRef.current?.getBoundingClientRect();
        const offset = monitor.getClientOffset();
        if (!rect || !offset) {
          setExternalHoverPlacement('center');
          return;
        }
        setExternalHoverPlacement(resolveDropPlacement(rect, offset.x, offset.y));
      },
      drop: (item: ExternalPaneBodyDropItem, monitor) => {
        if (monitor.didDrop() || !monitor.canDrop()) return;
        const rect = bodyRef.current?.getBoundingClientRect();
        const offset = monitor.getClientOffset();
        const placement: DropPlacement =
          rect && offset ? resolveDropPlacement(rect, offset.x, offset.y) : 'center';
        setExternalHoverPlacement(null);
        onDropExternalOnPaneBody(pane.id, placement, item);
      },
      collect: (monitor) => ({
        isOverExternalBody: monitor.isOver({ shallow: true }) && monitor.canDrop(),
      }),
    }),
    [pane.id, onDropExternalOnPaneBody]
  );

  const attachBodyRef = (node: HTMLDivElement | null) => {
    bodyRef.current = node;
    externalBodyDropRef(node);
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
      <div ref={attachBodyRef} className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden relative">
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
