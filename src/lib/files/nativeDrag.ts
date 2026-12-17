import { useRef, useState } from 'react';
import type { SidebarSessionDragItem, TreeEntryDragItem, WorkspaceTabDragItem } from './dndTypes';

export type NativeDragItem = TreeEntryDragItem | WorkspaceTabDragItem | SidebarSessionDragItem;

let current: NativeDragItem | null = null;

export function beginNativeDrag(item: NativeDragItem, dt?: DataTransfer | null) {
  current = item;
  if (!dt) return;
  try {
    const label = 'path' in item ? item.path : item.sessionId;
    dt.setData('text/plain', label);
    dt.effectAllowed = 'copyMove';
  } catch {
    // jsdom drag events often have no DataTransfer. The module holds the item instead.
  }
}

export function peekNativeDrag(): NativeDragItem | null {
  return current;
}

export function endNativeDrag() {
  current = null;
}

export function dropEdge(rect: DOMRect | undefined, clientX: number): 'before' | 'after' {
  if (!rect) return 'before';
  return clientX >= rect.left + rect.width / 2 ? 'after' : 'before';
}

export function useEayDrop(opts: {
  enabled?: boolean;
  accept: (item: NativeDragItem) => boolean;
  onDrop: (item: NativeDragItem, point: { x: number; y: number }) => void;
}) {
  const [isOver, setIsOver] = useState(false);
  const optsRef = useRef(opts);
  optsRef.current = opts;

  const allowed = (item: NativeDragItem | null) => {
    if (optsRef.current.enabled === false || !item) return false;
    return optsRef.current.accept(item);
  };

  return {
    isOver,
    bind: {
      onDragEnter: (e: React.DragEvent) => {
        if (!allowed(peekNativeDrag())) return;
        e.preventDefault();
        e.stopPropagation();
        setIsOver(true);
      },
      onDragOver: (e: React.DragEvent) => {
        if (!allowed(peekNativeDrag())) {
          setIsOver(false);
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        setIsOver(true);
      },
      onDragLeave: (e: React.DragEvent) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
        setIsOver(false);
      },
      onDrop: (e: React.DragEvent) => {
        const item = peekNativeDrag();
        setIsOver(false);
        if (!allowed(item) || !item) return;
        e.preventDefault();
        e.stopPropagation();
        optsRef.current.onDrop(item, { x: e.clientX, y: e.clientY });
      },
    },
  };
}
