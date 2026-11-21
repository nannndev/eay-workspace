import React from 'react';

interface ResizeHandleProps {
  orientation: 'vertical' | 'horizontal';
  isDragging: boolean;
  onMouseDown: (e: React.MouseEvent) => void;
  onDoubleClick?: () => void;
  label?: string;
}

/**
 * Interactive drag handle between resizable panels.
 * Double-click resets the panel to its default size.
 */
export const ResizeHandle: React.FC<ResizeHandleProps> = ({
  orientation,
  isDragging,
  onMouseDown,
  onDoubleClick,
  label = 'Drag to resize (double-click to reset)',
}) => {
  const isVertical = orientation === 'vertical';
  return (
    <div
      role="separator"
      aria-orientation={orientation}
      aria-label={label}
      title={label}
      onMouseDown={onMouseDown}
      onDoubleClick={onDoubleClick}
      className={`group relative shrink-0 select-none z-20 transition-colors ${
        isVertical
          ? 'w-1.5 -mx-[3px] cursor-col-resize flex items-center justify-center'
          : 'h-1.5 -my-[3px] cursor-row-resize flex items-center justify-center'
      }`}
    >
      <div
        className={`rounded-full transition-all duration-150 ${
          isVertical ? 'w-[2px] h-full' : 'h-[2px] w-full'
        } ${
          isDragging
            ? 'bg-[var(--accent)] opacity-90'
            : 'bg-transparent group-hover:bg-[var(--accent)]/60'
        }`}
      />
    </div>
  );
};
