import React from 'react';
import { BrainCircuit, Plus, X } from 'lucide-react';
import { CORTEX_KIND_META, CortexCustomMemory } from '../../../lib/projects/cortexModel';
import { EDITABLE_KINDS } from '../../../lib/projects/projectCortexViewKinds';

interface ProjectCortexViewAddMemoryModalProps {
  setAddModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  handleCreateMemory: (e: React.FormEvent) => Promise<void>;
  newKind: CortexCustomMemory['kind'];
  setNewKind: React.Dispatch<React.SetStateAction<CortexCustomMemory['kind']>>;
  newTitle: string;
  setNewTitle: React.Dispatch<React.SetStateAction<string>>;
  newContent: string;
  setNewContent: React.Dispatch<React.SetStateAction<string>>;
  newTagsInput: string;
  setNewTagsInput: React.Dispatch<React.SetStateAction<string>>;
  newPinned: boolean;
  setNewPinned: React.Dispatch<React.SetStateAction<boolean>>;
  savingMeta: boolean;
}

/** "Capture Cortex Memory" modal for creating a new curated memory. */
export const ProjectCortexViewAddMemoryModal: React.FC<ProjectCortexViewAddMemoryModalProps> = ({
  setAddModalOpen,
  handleCreateMemory,
  newKind,
  setNewKind,
  newTitle,
  setNewTitle,
  newContent,
  setNewContent,
  newTagsInput,
  setNewTagsInput,
  newPinned,
  setNewPinned,
  savingMeta,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
      onClick={() => setAddModalOpen(false)}
    >
      <form
        onSubmit={handleCreateMemory}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-[14px] bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70">
          <div className="flex items-center gap-2">
            <BrainCircuit className="w-4 h-4 text-[var(--accent-secondary)]" />
            <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
              Capture Cortex Memory
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setAddModalOpen(false)}
            className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5">
          <div className="grid grid-cols-4 gap-1.5">
            {EDITABLE_KINDS.map((k) => {
              const meta = CORTEX_KIND_META[k];
              const active = newKind === k;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setNewKind(k)}
                  className={`flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-[7px] text-[11.5px] font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ background: meta.color }}
                  />
                  {meta.shortLabel}
                </button>
              );
            })}
          </div>

          <input
            autoFocus
            required
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Memory title (e.g. Auth uses PKCE + HttpOnly cookies)…"
            className="w-full px-3 py-2 text-[13.5px] font-medium rounded-[9px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
          />

          <textarea
            rows={4}
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            placeholder="Details, rationale, file references, or guardrails agents should remember…"
            className="w-full px-3 py-2 text-[12.5px] leading-relaxed rounded-[9px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
          />

          <input
            value={newTagsInput}
            onChange={(e) => setNewTagsInput(e.target.value)}
            placeholder="Tags separated by comma or space (e.g. auth, api, security)…"
            className="w-full px-3 py-1.5 text-[12px] font-mono rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
          />

          <label className="inline-flex items-center gap-2 text-[12px] text-[var(--text-secondary)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={newPinned}
              onChange={(e) => setNewPinned(e.target.checked)}
              className="rounded border-[var(--border-strong)] accent-[var(--accent-secondary)]"
            />
            Pin to inner orbit (always injected into agent context)
          </label>
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50">
          <button
            type="button"
            onClick={() => setAddModalOpen(false)}
            className="px-3 py-1.5 text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!newTitle.trim() || savingMeta}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[8px] text-[12px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Save Memory
          </button>
        </div>
      </form>
    </div>
  );
};
