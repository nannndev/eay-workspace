import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, Search } from 'lucide-react';
import { ProviderIcon } from '../gateway/ProviderIcon';

export interface ComposerModelOption {
  id: string;
  group: string;
  label: string;
}

interface ComposerModelPickerProps {
  currentModel: string;
  isOpen: boolean;
  modelSearch: string;
  modelOptions: ComposerModelOption[];
  onToggle: () => void;
  onSearchChange: (val: string) => void;
  onSelectModel: (modelId: string) => void;
}

export const ComposerModelPicker: React.FC<ComposerModelPickerProps> = ({
  currentModel,
  isOpen,
  modelSearch,
  modelOptions,
  onToggle,
  onSearchChange,
  onSelectModel,
}) => {
  return (
    <div className="relative">
      <button
        type="button"
        onClick={onToggle}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors max-w-[210px]"
      >
        <ProviderIcon value={currentModel} size={13} />
        <span className="truncate">{currentModel}</span>
        <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.97 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="absolute bottom-full left-0 mb-2 w-80 rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl z-40 overflow-hidden origin-bottom-left"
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
              {modelSearch.trim() && !modelOptions.some((o) => o.id === modelSearch.trim()) && (
                <button
                  type="button"
                  onClick={() => onSelectModel(modelSearch.trim())}
                  className="w-full text-left px-2.5 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] text-[var(--accent)] hover:bg-[var(--bg-hover)]"
                >
                  Use custom id: {modelSearch.trim()}
                </button>
              )}
              {modelOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectModel(opt.id)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-[var(--radius-sm)] flex items-center justify-between gap-2 text-xs transition-colors ${
                    currentModel === opt.id
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0 font-mono truncate">
                    <ProviderIcon value={opt.id} size={13} />
                    <span className="truncate">{opt.id}</span>
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)] shrink-0">
                    {opt.group}
                  </span>
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
