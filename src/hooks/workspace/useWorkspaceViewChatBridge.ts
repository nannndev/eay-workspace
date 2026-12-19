import React, { useCallback } from 'react';
import { CanvasArtifact, WorkspaceSession } from '../../types/gateway';
import {
  WorkspaceLayoutState,
  createSessionTab,
  getFocusedPane,
  listLeafPanes,
  openTabInPane,
  selectTabInPane,
} from '../../lib/workspace/layout/workspaceLayout';

/** Routes artifacts, live URLs and prompts from files/canvas/terminal into the focused chat tab. */
export function useWorkspaceViewChatBridge({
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
}: {
  session: WorkspaceSession;
  focusedSession: WorkspaceSession;
  onOpenFileInCanvas?: (artifact: Omit<CanvasArtifact, 'id' | 'updatedAt'>) => void;
  onToggleCanvas: (open: boolean) => void;
  onSendFileToChat?: (payload: { prompt: string; title?: string }) => void;
  pendingPrompt?: { id: number; prompt: string } | null;
  onConsumePendingPrompt?: () => void;
  localPendingPrompt: { id: number; prompt: string } | null;
  setLocalPendingPrompt: React.Dispatch<
    React.SetStateAction<{ id: number; prompt: string } | null>
  >;
  setPendingArtifactAttachment: React.Dispatch<
    React.SetStateAction<{ id: number; artifact: CanvasArtifact } | null>
  >;
  setPendingLiveUrl: React.Dispatch<React.SetStateAction<{ id: number; url: string } | null>>;
  setLayoutState: React.Dispatch<React.SetStateAction<WorkspaceLayoutState>>;
  handleUpdateSessionForId: (
    sessionId: string,
    updater: (prev: WorkspaceSession) => WorkspaceSession
  ) => void;
}) {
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

  return {
    handleOpenArtifact,
    handlePreviewUrlInCanvas,
    focusChatTabForPrompt,
    handleSendFileToChat,
    handleSendArtifactToPrompt,
    effectivePendingPrompt,
    handleConsumePendingPrompt,
  };
}
