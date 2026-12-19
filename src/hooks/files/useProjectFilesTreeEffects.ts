import React, { useEffect } from 'react';
import type {
  ExplorerContextMenuState,
  ExplorerFsActionState,
} from '../../components/files/explorer/gitStatusVisuals';

interface UseProjectFilesTreeEffectsArgs {
  folderInputRef: React.RefObject<HTMLInputElement | null>;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  copyTimerRef: React.MutableRefObject<number | null>;
  contextMenuRef: React.RefObject<HTMLDivElement | null>;
  contextAnchorRef: React.MutableRefObject<Node | null>;
  sidebarTab: 'files' | 'search' | 'changes';
  setSidebarTab: React.Dispatch<React.SetStateAction<'files' | 'search' | 'changes'>>;
  contextMenu: ExplorerContextMenuState | null;
  setContextMenu: React.Dispatch<React.SetStateAction<ExplorerContextMenuState | null>>;
  fsAction: ExplorerFsActionState | null;
  quickLookPath: string | null;
  clearQuickLookTimers: () => void;
  dismissQuickLook: () => void;
}

/** Window/document listeners and cleanup effects of ProjectFilesTree. */
export function useProjectFilesTreeEffects({
  folderInputRef,
  searchInputRef,
  copyTimerRef,
  contextMenuRef,
  contextAnchorRef,
  sidebarTab,
  setSidebarTab,
  contextMenu,
  setContextMenu,
  fsAction,
  quickLookPath,
  clearQuickLookTimers,
  dismissQuickLook,
}: UseProjectFilesTreeEffectsArgs) {
  useEffect(() => {
    const el = folderInputRef.current;
    if (el) {
      el.setAttribute('webkitdirectory', '');
      el.setAttribute('directory', '');
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setSidebarTab('search');
        requestAnimationFrame(() => searchInputRef.current?.focus());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      clearQuickLookTimers();
    };
  }, [clearQuickLookTimers]);

  useEffect(() => {
    if (sidebarTab !== 'files' || contextMenu || fsAction) {
      dismissQuickLook();
    }
  }, [sidebarTab, contextMenu, fsAction, dismissQuickLook]);

  useEffect(() => {
    if (!quickLookPath) return;
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        dismissQuickLook();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', dismissQuickLook);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', dismissQuickLook);
    };
  }, [quickLookPath, dismissQuickLook]);

  useEffect(() => {
    if (!contextMenu) return;

    const handleMouseDown = (ev: MouseEvent) => {
      if (contextMenuRef.current && !contextMenuRef.current.contains(ev.target as Node)) {
        setContextMenu(null);
      }
    };
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setContextMenu(null);
      }
    };
    const handleResize = () => setContextMenu(null);
    const handleScroll = (ev: Event) => {
      const scrollTarget = ev.target;
      if (contextMenuRef.current && scrollTarget instanceof Node && contextMenuRef.current.contains(scrollTarget)) {
        return;
      }
      if (
        scrollTarget instanceof Node &&
        contextAnchorRef.current &&
        scrollTarget.contains(contextAnchorRef.current)
      ) {
        setContextMenu(null);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [contextMenu]);
}
