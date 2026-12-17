import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  sublabel?: string;
  icon?: React.ReactNode;
}

interface CustomSelectProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  disabled?: boolean;
  ariaLabel?: string;
  title?: string;
  mono?: boolean;
  size?: 'sm' | 'md';
  align?: 'left' | 'right';
  direction?: 'down' | 'up';
  className?: string;
}

interface MenuCoords {
  top?: number;
  bottom?: number;
  left: number;
  minWidth: number;
  maxWidth: number;
  resolvedDirection: 'up' | 'down';
}

export const CustomSelect: React.FC<CustomSelectProps> = ({
  id,
  value,
  onChange,
  options,
  disabled = false,
  ariaLabel,
  title,
  mono = false,
  size = 'md',
  align = 'left',
  direction = 'down',
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth || 1024;
    const vh = window.innerHeight || 768;
    const margin = 8;
    const gap = 6;
    const estimatedHeight = Math.min(252, Math.max(84, options.length * 42 + 12));

    const spaceBelow = vh - rect.bottom - margin;
    const spaceAbove = rect.top - margin;

    let resolvedDirection: 'up' | 'down' = direction;
    if (direction === 'down' && spaceBelow < estimatedHeight && spaceAbove > spaceBelow) {
      resolvedDirection = 'up';
    } else if (direction === 'up' && spaceAbove < estimatedHeight && spaceBelow > spaceAbove) {
      resolvedDirection = 'down';
    }

    const maxWidth = Math.min(560, Math.max(rect.width, vw - margin * 2));
    const minWidth = Math.min(maxWidth, Math.max(rect.width, 160));

    let left = align === 'right' ? rect.right - minWidth : rect.left;
    if (left + minWidth > vw - margin) {
      left = Math.max(margin, vw - margin - minWidth);
    }
    if (left < margin) {
      left = margin;
    }

    if (resolvedDirection === 'up') {
      setCoords({
        bottom: Math.max(margin, vh - rect.top + gap),
        left,
        minWidth,
        maxWidth,
        resolvedDirection,
      });
    } else {
      setCoords({
        top: Math.max(margin, rect.bottom + gap),
        left,
        minWidth,
        maxWidth,
        resolvedDirection,
      });
    }
  }, [align, direction, options.length]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onDocMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onViewportChange = (ev?: Event) => {
      if (
        ev?.type === 'scroll' &&
        ev.target instanceof Node &&
        containerRef.current &&
        !ev.target.contains(containerRef.current)
      ) {
        return;
      }
      updatePosition();
    };

    document.addEventListener('mousedown', onDocMouseDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [open, updatePosition]);

  const selectedOption = options.find((o) => o.value === value) || options[0];

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      const idx = Math.max(
        0,
        options.findIndex((o) => o.value === value)
      );
      const nextIdx =
        e.key === 'ArrowDown'
          ? (idx + 1) % options.length
          : (idx - 1 + options.length) % options.length;
      if (options[nextIdx]) onChange(options[nextIdx].value);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setOpen((v) => !v);
    }
  };

  const resolvedDirection = coords?.resolvedDirection ?? direction;

  const menuNode = (
    <AnimatePresence>
      {open && coords && (
        <motion.div
          ref={menuRef}
          role="listbox"
          initial={{ opacity: 0, y: resolvedDirection === 'up' ? 4 : -4, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: resolvedDirection === 'up' ? 4 : -4, scale: 0.98 }}
          transition={{ duration: 0.12 }}
          style={{
            position: 'fixed',
            top: coords.top,
            bottom: coords.bottom,
            left: coords.left,
            minWidth: coords.minWidth,
            maxWidth: coords.maxWidth,
          }}
          className="z-[120] py-1 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl max-h-64 overflow-y-auto"
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full px-2.5 py-1.5 text-left flex items-center justify-between gap-2.5 text-xs transition-colors cursor-pointer ${
                  mono ? 'font-mono' : ''
                } ${
                  isSelected
                    ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <div className="flex items-start gap-2 min-w-0">
                  {opt.icon}
                  <div className="min-w-0">
                    <div className="break-all" title={opt.label}>{opt.label}</div>
                    {opt.sublabel && (
                      <div className="text-[10px] text-[var(--text-muted)] break-all" title={opt.sublabel}>
                        {opt.sublabel}
                      </div>
                    )}
                  </div>
                </div>
                {isSelected && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
              </button>
            );
          })}
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={title || selectedOption?.label || value}
        onClick={() => !disabled && setOpen((v) => !v)}
        onKeyDown={handleKeyDown}
        className={`w-full inline-flex items-center justify-between gap-2 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border transition-colors text-left cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
          size === 'sm' ? 'px-2.5 py-1' : 'px-2.5 py-1.5'
        } ${mono ? 'font-mono' : ''} ${
          open
            ? 'border-[var(--accent)]/60 text-[var(--text-primary)]'
            : 'border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
        }`}
      >
        <span className="inline-flex items-start gap-1.5 min-w-0">
          {selectedOption?.icon}
          <span className="break-all">{selectedOption?.label ?? value}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {typeof document !== 'undefined' ? createPortal(menuNode, document.body) : menuNode}
    </div>
  );
};
