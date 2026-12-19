import React from 'react';
import { AlertTriangle, CheckCheck, Pencil, Pin, Trash2 } from 'lucide-react';
import type { CortexKnowledgeEntry } from '../../../lib/gateway';
import type { useProjectCortex } from '../../../hooks/projects/useProjectCortex';

type ProjectCortex = ReturnType<typeof useProjectCortex>;

interface CortexControlPanelKnowledgeListProps {
  c: ProjectCortex;
  run: (fn: () => Promise<unknown>, ok: string, fail: string) => Promise<void>;
  knowledge: CortexKnowledgeEntry[];
  editEntry: (k: CortexKnowledgeEntry) => void;
}

export const CortexControlPanelKnowledgeList: React.FC<CortexControlPanelKnowledgeListProps> = ({
  c,
  run,
  knowledge,
  editEntry,
}) => (
    <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
      <h3 className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
        Knowledge ({knowledge.length})
      </h3>
      {knowledge.length === 0 ? (
        <p className="px-3 py-3 text-[11.5px] text-[var(--text-muted)]">
          No approved knowledge yet. Add conventions, decisions and pitfalls agents should know; Rebuild imports
          .eay/memory.md once.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--border-subtle)] max-h-64 overflow-auto">
          {knowledge.map((k) => (
            <li key={k.id} className="flex items-start justify-between gap-2 px-3 py-2">
              <div className="min-w-0">
                <p className="text-[12.5px] font-medium text-[var(--text-primary)]">
                  <span className="mr-1.5 font-mono text-[10.5px] text-[var(--text-muted)]">[{k.kind}]</span>
                  {k.pinned && <Pin aria-label="pinned" className="mr-1 inline w-3 h-3 text-[var(--accent-secondary)]" />}
                  {k.title}
                  {k.stale && (
                    <span
                      className="ml-1.5 inline-flex items-center gap-0.5 text-[10.5px] text-[var(--status-warn)]"
                      title="A source file changed since this was written; agents are told to verify it."
                    >
                      <AlertTriangle className="w-3 h-3" />
                      stale
                    </span>
                  )}
                </p>
                <p className="text-[11.5px] text-[var(--text-secondary)] line-clamp-2">{k.body}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {k.stale && (
                  <button
                    type="button"
                    aria-label={`Verify ${k.title}`}
                    title="Confirm this entry is still accurate and refresh its source file hashes"
                    disabled={c.verifyKnowledge.isPending}
                    onClick={() =>
                      run(
                        () => c.verifyKnowledge.mutateAsync(k.id),
                        'Knowledge verified against latest files.',
                        'Verify failed'
                      )
                    }
                    className="p-1 rounded-[6px] text-[var(--status-ok)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  aria-label={`Edit ${k.title}`}
                  onClick={() => editEntry(k)}
                  className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${k.title}`}
                  onClick={() => run(() => c.deleteKnowledge.mutateAsync(k.id), 'Deleted.', 'Delete failed')}
                  className="p-1 rounded-[6px] text-[var(--status-err)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
);
