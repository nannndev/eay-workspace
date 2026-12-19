import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, Search, SlidersHorizontal } from 'lucide-react';
import { GatewayAgent, GatewayModel } from '../../../types/gateway';
import { ProviderIcon } from '../../gateway/ProviderIcon';

export interface ComposerModelOption {
  id: string;
  group: string;
  label: string;
}

export function buildModelOptions(
  models: GatewayModel[],
  combos: Record<string, string[]>,
  agents: GatewayAgent[],
  search: string
): ComposerModelOption[] {
  const query = search.trim().toLowerCase();
  const autoList: ComposerModelOption[] = [
    { id: 'auto', group: 'Auto Routing', label: 'auto (Best available provider)' },
    ...Object.keys(combos).map((c) => ({
      id: `auto/${c}`,
      group: 'Combos',
      label: `auto/${c} (${combos[c].join(' -> ')})`,
    })),
  ];

  const agentList = agents.map((a) => ({
    id: `agent/${a.name}`,
    group: 'Agents',
    label: `agent/${a.name}${a.description ? ` — ${a.description}` : ''}`,
  }));

  const gatewayList = models
    .filter((m) => m.enabled !== false && m.id !== 'auto' && !m.id.startsWith('auto/'))
    .map((m) => ({
      id: m.id,
      group: m.owned_by || 'Models',
      label: m.id,
    }));

  const combined = [...autoList, ...agentList, ...gatewayList];
  if (!query) return combined;
  return combined.filter(
    (item) =>
      item.id.toLowerCase().includes(query) ||
      item.label.toLowerCase().includes(query) ||
      item.group.toLowerCase().includes(query)
  );
}

interface ComposerModelPickerProps {
  currentModel: string;
  isOpen: boolean;
  modelSearch: string;
  modelOptions: ComposerModelOption[];
  onToggle: () => void;
  onClose?: () => void;
  onSearchChange: (val: string) => void;
  onSelectModel: (modelId: string) => void;
  direction?: 'up' | 'down';
  fullWidth?: boolean;
  ariaLabel?: string;
  inheritOption?: {
    label: string;
    sublabel?: string;
  };
}

interface PickerCoords {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  resolvedDirection: 'up' | 'down';
}

export const ComposerModelPicker: React.FC<ComposerModelPickerProps> = ({
  currentModel,
  isOpen,
  modelSearch,
  modelOptions,
  onToggle,
  onClose,
  onSearchChange,
  onSelectModel,
  direction = 'up',
  fullWidth = false,
  ariaLabel,
  inheritOption,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<PickerCoords | null>(null);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth || 1024;
    const vh = window.innerHeight || 768;
    const margin = 8;
    const gap = 6;
    const estimatedHeight = 310;

    const spaceBelow = vh - rect.bottom - margin;
    const spaceAbove = rect.top - margin;

    let resolvedDirection: 'up' | 'down' = direction;
    if (direction === 'down' && spaceBelow < estimatedHeight && spaceAbove > spaceBelow) {
      resolvedDirection = 'up';
    } else if (direction === 'up' && spaceAbove < estimatedHeight && spaceBelow > spaceAbove) {
      resolvedDirection = 'down';
    }

    const desiredWidth = fullWidth ? Math.max(rect.width, 480) : Math.max(rect.width, 480);
    const width = Math.min(desiredWidth, vw - margin * 2);
    let left = rect.left;
    if (left + width > vw - margin) {
      left = Math.max(margin, vw - margin - width);
    }
    if (left < margin) {
      left = margin;
    }

    if (resolvedDirection === 'up') {
      setCoords({
        bottom: Math.max(margin, vh - rect.top + gap),
        left,
        width,
        resolvedDirection,
      });
    } else {
      setCoords({
        top: Math.max(margin, rect.bottom + gap),
        left,
        width,
        resolvedDirection,
      });
    }
  }, [direction, fullWidth]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePosition();
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;
    const onViewportChange = () => updatePosition();
    const onDocMouseDown = (e: MouseEvent) => {
      if (!onClose) return;
      const target = e.target as Node;
      if (
        containerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) onClose();
    };

    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    document.addEventListener('mousedown', onDocMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
      document.removeEventListener('mousedown', onDocMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose, updatePosition]);

  const resolvedDirection = coords?.resolvedDirection ?? direction;
  const isInherited = Boolean(inheritOption) && !currentModel;
  const showInheritInList =
    Boolean(inheritOption) &&
    (!modelSearch.trim() ||
      inheritOption!.label.toLowerCase().includes(modelSearch.trim().toLowerCase()) ||
      'default inherit'.includes(modelSearch.trim().toLowerCase()));

  const menuNode = (
    <AnimatePresence>
      {isOpen && coords && (
        <motion.div
          ref={menuRef}
          role="listbox"
          initial={{ opacity: 0, y: resolvedDirection === 'up' ? 6 : -6, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: resolvedDirection === 'up' ? 4 : -4, scale: 0.97 }}
          transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
          style={{
            position: 'fixed',
            top: coords.top,
            bottom: coords.bottom,
            left: coords.left,
            width: coords.width,
          }}
          className={`rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl z-[120] overflow-hidden ${
            resolvedDirection === 'up' ? 'origin-bottom-left' : 'origin-top-left'
          }`}
        >
          <div className="p-2 border-b border-[var(--border-subtle)] flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
            <input
              type="text"
              value={modelSearch}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Filter or type model id (e.g. cc/auto)..."
              autoFocus
              className="w-full bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none font-mono"
            />
          </div>
          <div className="max-h-64 overflow-y-auto p-1.5 space-y-0.5">
            {showInheritInList && inheritOption && (
              <button
                type="button"
                onClick={() => onSelectModel('')}
                className={`w-full text-left px-2.5 py-1.5 rounded-[var(--radius-sm)] flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                  currentModel === ''
                    ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                  <span className="min-w-0">
                    <span className="block truncate">{inheritOption.label}</span>
                    {inheritOption.sublabel && (
                      <span className="block text-[10px] text-[var(--text-muted)] truncate">
                        {inheritOption.sublabel}
                      </span>
                    )}
                  </span>
                </span>
                {currentModel === '' && (
                  <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                )}
              </button>
            )}
            {modelSearch.trim() && !modelOptions.some((o) => o.id === modelSearch.trim()) && (
              <button
                type="button"
                onClick={() => onSelectModel(modelSearch.trim())}
                className="w-full text-left px-2.5 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] text-[var(--accent)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                Use custom id: {modelSearch.trim()}
              </button>
            )}
            {modelOptions.map((opt) => {
              const isSelected = currentModel === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  title={opt.id}
                  onClick={() => onSelectModel(opt.id)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-[var(--radius-sm)] flex items-start justify-between gap-2 text-xs transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="inline-flex items-start gap-2 min-w-0 font-mono">
                    <ProviderIcon value={opt.id} size={13} />
                    <span className="min-w-0">
                      <span className="block break-all">{opt.id}</span>
                      <span className="block text-[10px] text-[var(--text-muted)]">{opt.group}</span>
                    </span>
                  </span>
                  {isSelected && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0 mt-0.5" />}
                </button>
              );
            })}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <div ref={containerRef} className={fullWidth ? 'relative w-full' : 'relative'}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        title={isInherited ? inheritOption?.label : currentModel}
        onClick={onToggle}
        className={
          fullWidth
            ? `w-full inline-flex items-start justify-between gap-2 px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border transition-colors text-left cursor-pointer ${
                isOpen
                  ? 'border-[var(--accent)]/60 text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
              }`
            : 'inline-flex items-start gap-1.5 px-2.5 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors max-w-[min(46vw,28rem)] cursor-pointer'
        }
      >
        <span
          className={`inline-flex items-start gap-1.5 min-w-0 ${
            isInherited ? '' : 'font-mono'
          }`}
        >
          {isInherited ? (
            <>
              <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 mt-0.5" />
              <span className="break-all">{inheritOption?.label}</span>
            </>
          ) : (
            <>
              <ProviderIcon value={currentModel} size={13} />
              <span className="break-all">{currentModel}</span>
            </>
          )}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {typeof document !== 'undefined' ? createPortal(menuNode, document.body) : menuNode}
    </div>
  );
};
