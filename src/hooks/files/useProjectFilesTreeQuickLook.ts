import React, { useCallback } from 'react';
import type {
  FileQuickLookData,
  ProjectWorkspaceFilesController,
} from './useProjectWorkspaceFiles';
import type {
  ExplorerContextMenuState,
  ExplorerFsActionState,
} from '../../components/files/explorer/gitStatusVisuals';

const QUICK_LOOK_OPEN_DELAY_MS = 480;
const QUICK_LOOK_SWITCH_DELAY_MS = 180;
const QUICK_LOOK_CLOSE_DELAY_MS = 160;

interface UseProjectFilesTreeQuickLookArgs {
  contextMenu: ExplorerContextMenuState | null;
  fsAction: ExplorerFsActionState | null;
  readFilePreview: ProjectWorkspaceFilesController['readFilePreview'];
  openFiles: ProjectWorkspaceFilesController['openFiles'];
  quickLookOpenTimerRef: React.MutableRefObject<number | null>;
  quickLookCloseTimerRef: React.MutableRefObject<number | null>;
  quickLookReqIdRef: React.MutableRefObject<number>;
  quickLookPathRef: React.MutableRefObject<string | null>;
  setQuickLookPath: React.Dispatch<React.SetStateAction<string | null>>;
  setQuickLookAnchor: React.Dispatch<
    React.SetStateAction<{
      top: number;
      left: number;
      right: number;
      height: number;
    } | null>
  >;
  setQuickLookData: React.Dispatch<React.SetStateAction<FileQuickLookData | null>>;
  setQuickLookLoading: React.Dispatch<React.SetStateAction<boolean>>;
}

/** Quick-Look hover preview timers and handlers of ProjectFilesTree (state stays in the component). */
export function useProjectFilesTreeQuickLook({
  contextMenu,
  fsAction,
  readFilePreview,
  openFiles,
  quickLookOpenTimerRef,
  quickLookCloseTimerRef,
  quickLookReqIdRef,
  quickLookPathRef,
  setQuickLookPath,
  setQuickLookAnchor,
  setQuickLookData,
  setQuickLookLoading,
}: UseProjectFilesTreeQuickLookArgs) {
  const clearQuickLookTimers = useCallback(() => {
    if (quickLookOpenTimerRef.current !== null) {
      window.clearTimeout(quickLookOpenTimerRef.current);
      quickLookOpenTimerRef.current = null;
    }
    if (quickLookCloseTimerRef.current !== null) {
      window.clearTimeout(quickLookCloseTimerRef.current);
      quickLookCloseTimerRef.current = null;
    }
  }, []);

  const dismissQuickLook = useCallback(() => {
    clearQuickLookTimers();
    quickLookReqIdRef.current += 1;
    quickLookPathRef.current = null;
    setQuickLookPath(null);
    setQuickLookAnchor(null);
    setQuickLookData(null);
    setQuickLookLoading(false);
  }, [clearQuickLookTimers]);

  const cancelCloseQuickLook = useCallback(() => {
    if (quickLookCloseTimerRef.current !== null) {
      window.clearTimeout(quickLookCloseTimerRef.current);
      quickLookCloseTimerRef.current = null;
    }
  }, []);

  const scheduleCloseQuickLook = useCallback(() => {
    if (quickLookOpenTimerRef.current !== null) {
      window.clearTimeout(quickLookOpenTimerRef.current);
      quickLookOpenTimerRef.current = null;
    }
    if (!quickLookPathRef.current) return;
    cancelCloseQuickLook();
    quickLookCloseTimerRef.current = window.setTimeout(() => {
      quickLookCloseTimerRef.current = null;
      dismissQuickLook();
    }, QUICK_LOOK_CLOSE_DELAY_MS);
  }, [cancelCloseQuickLook, dismissQuickLook]);

  const handleFileHoverStart = useCallback(
    (path: string, rect: DOMRect) => {
      if (contextMenu || fsAction) return;
      cancelCloseQuickLook();
      if (quickLookOpenTimerRef.current !== null) {
        window.clearTimeout(quickLookOpenTimerRef.current);
        quickLookOpenTimerRef.current = null;
      }

      const snapshot = {
        top: rect.top,
        left: rect.left,
        right: rect.right,
        height: rect.height,
      };

      if (quickLookPathRef.current === path) {
        setQuickLookAnchor(snapshot);
        return;
      }

      const delay = quickLookPathRef.current
        ? QUICK_LOOK_SWITCH_DELAY_MS
        : QUICK_LOOK_OPEN_DELAY_MS;

      quickLookOpenTimerRef.current = window.setTimeout(() => {
        quickLookOpenTimerRef.current = null;
        quickLookPathRef.current = path;
        setQuickLookPath(path);
        setQuickLookAnchor(snapshot);

        const reqId = ++quickLookReqIdRef.current;

        if (readFilePreview) {
          setQuickLookLoading(true);
          void readFilePreview(path)
            .then((result) => {
              if (quickLookReqIdRef.current !== reqId) return;
              setQuickLookData(result);
              setQuickLookLoading(false);
            })
            .catch((err) => {
              if (quickLookReqIdRef.current !== reqId) return;
              setQuickLookData({
                path,
                content: '',
                isBinary: false,
                error: err instanceof Error ? err.message : 'Unable to preview file',
              });
              setQuickLookLoading(false);
            });
          return;
        }

        const existing = openFiles.find((f) => f.path === path);
        if (existing) {
          setQuickLookData({
            path,
            content: existing.draftContent,
            dataUrl: existing.dataUrl,
            mimeType: existing.mimeType,
            isBinary: Boolean(existing.isBinary),
            size: existing.size,
            error: existing.error,
          });
        } else {
          setQuickLookData(null);
        }
        setQuickLookLoading(false);
      }, delay);
    },
    [contextMenu, fsAction, cancelCloseQuickLook, readFilePreview, openFiles]
  );

  return {
    clearQuickLookTimers,
    dismissQuickLook,
    cancelCloseQuickLook,
    scheduleCloseQuickLook,
    handleFileHoverStart,
  };
}
