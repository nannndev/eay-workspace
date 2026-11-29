import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export type AnchoredPopoverPlacement =
  | 'bottom-start'
  | 'bottom-end'
  | 'top-start'
  | 'top-end';

export interface AnchoredPopoverProps {
  open: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  placement?: AnchoredPopoverPlacement;
  width?: number;
  maxHeight?: number;
  role?: React.AriaRole;
  ariaLabel?: string;
  className?: string;
  children: React.ReactNode;
}

interface PopoverCoords {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
}

/**
 * Viewport-clamped portal popover so menus opened inside narrow, overflow-hidden split panes
 * never get clipped by pane boundaries.
 */
export const AnchoredPopover: React.FC<AnchoredPopoverProps> = ({
  open,
  anchorRef,
  onClose,
  placement = 'bottom-end',
  width = 232,
  maxHeight = 360,
  role = 'menu',
  ariaLabel,
  className = '',
  children,
}) => {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);

  const updatePosition = useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;

    const rect = anchor.getBoundingClientRect();
    const vw = window.innerWidth || 1024;
    const vh = window.innerHeight || 768;
    const margin = 8;
    const gap = 6;
    const resolvedWidth = Math.min(width, Math.max(160, vw - margin * 2));

    const preferTop = placement.startsWith('top');
    const preferEnd = placement.endsWith('end');

    const spaceBelow = vh - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const openAbove = preferTop
      ? spaceAbove >= 140 || spaceAbove >= spaceBelow
      : spaceBelow < 160 && spaceAbove > spaceBelow;

    let left = preferEnd ? rect.right - resolvedWidth : rect.left;
    if (left + resolvedWidth > vw - margin) {
      left = vw - margin - resolvedWidth;
    }
    if (left < margin) {
      left = margin;
    }

    if (openAbove) {
      setCoords({
        bottom: Math.max(margin, vh - rect.top + gap),
        left,
        width: resolvedWidth,
      });
    } else {
      setCoords({
        top: Math.min(vh - margin - 80, rect.bottom + gap),
        left,
        width: resolvedWidth,
      });
    }
  }, [anchorRef, placement, width]);

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (menuRef.current?.contains(target)) return;
      if (anchorRef.current?.contains(target)) return;
      onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onViewportChange = (ev?: Event) => {
      if (
        ev?.type === 'scroll' &&
        ev.target instanceof Node &&
        anchorRef.current &&
        !ev.target.contains(anchorRef.current)
      ) {
        return;
      }
      updatePosition();
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [open, anchorRef, onClose, updatePosition]);

  if (!open || !coords || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={menuRef}
      role={role}
      aria-label={ariaLabel}
      style={{
        position: 'fixed',
        top: coords.top,
        bottom: coords.bottom,
        left: coords.left,
        width: coords.width,
        maxHeight,
      }}
      className={`z-[70] overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-xl ${className}`}
    >
      {children}
    </div>,
    document.body
  );
};
