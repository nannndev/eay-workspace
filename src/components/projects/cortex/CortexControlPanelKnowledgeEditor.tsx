import React from 'react';
import type { CortexKnowledgeInput, CortexKnowledgeKind } from '../../../lib/gateway';

const KINDS: CortexKnowledgeKind[] = ['convention', 'decision', 'pitfall', 'lesson', 'fact'];

export type Draft = CortexKnowledgeInput & { id?: string; proposalId?: string };

interface CortexControlPanelKnowledgeEditorProps {
  draft: Draft;
  setDraft: (draft: Draft | null) => void;
  saveDraft: () => Promise<void>;
}

export const CortexControlPanelKnowledgeEditor: React.FC<CortexControlPanelKnowledgeEditorProps> = ({
  draft,
  setDraft,
  saveDraft,
}) => (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
      onClick={() => setDraft(null)}
    >
      <form
        aria-label="Knowledge editor"
        onSubmit={(e) => {
          e.preventDefault();
          void saveDraft();
        }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg space-y-3 rounded-[14px] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 shadow-2xl"
      >
        <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
          {draft.proposalId ? 'Edit and approve' : draft.id ? 'Edit knowledge' : 'New knowledge'}
        </h3>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Knowledge kind">
          {KINDS.map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={draft.kind === k}
              onClick={() => setDraft({ ...draft, kind: k })}
              className={`px-2 py-1 rounded-[7px] text-[11.5px] border cursor-pointer ${
                draft.kind === k
                  ? 'border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
              }`}
            >
              {k}
            </button>
          ))}
        </div>
        <input
          autoFocus
          required
          maxLength={120}
          aria-label="Knowledge title"
          value={draft.title}
          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          placeholder="Title (e.g. Amounts are integer cents)"
          className="w-full px-3 py-2 text-[13px] rounded-[9px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-secondary)]"
        />
        <textarea
          required
          rows={4}
          aria-label="Knowledge body"
          value={draft.body}
          onChange={(e) => setDraft({ ...draft, body: e.target.value })}
          placeholder="The fact in 1-3 sentences, for an agent that has not read the code."
          className="w-full px-3 py-2 text-[12.5px] rounded-[9px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-secondary)]"
        />
        <input
          aria-label="Source files"
          value={(draft.sources || []).join(', ')}
          onChange={(e) =>
            setDraft({
              ...draft,
              sources: e.target.value
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
            })
          }
          placeholder="Source files, comma separated (marks the entry stale when they change)"
          className="w-full px-3 py-1.5 text-[12px] font-mono rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-secondary)]"
        />
        {!draft.proposalId && (
          <label className="inline-flex items-center gap-2 text-[12px] text-[var(--text-secondary)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={Boolean(draft.pinned)}
              onChange={(e) => setDraft({ ...draft, pinned: e.target.checked })}
              className="accent-[var(--accent-secondary)]"
            />
            Pin (listed first in the Core)
          </label>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setDraft(null)} className="px-3 py-1.5 text-[12px] text-[var(--text-secondary)]">
            Cancel
          </button>
          <button
            type="submit"
            disabled={!draft.title.trim() || !draft.body.trim()}
            className="px-3.5 py-1.5 rounded-[8px] text-[12px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40 cursor-pointer"
          >
            {draft.proposalId ? 'Approve' : 'Save'}
          </button>
        </div>
      </form>
    </div>
);
