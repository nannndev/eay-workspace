import React from 'react';
import { Check, Inbox, Pencil, X } from 'lucide-react';
import type { CortexProposal } from '../../../lib/gateway';
import type { useProjectCortex } from '../../../hooks/projects/useProjectCortex';

type ProjectCortex = ReturnType<typeof useProjectCortex>;

interface CortexControlPanelReviewInboxProps {
  c: ProjectCortex;
  run: (fn: () => Promise<unknown>, ok: string, fail: string) => Promise<void>;
  proposals: CortexProposal[];
  editProposal: (p: CortexProposal) => void;
}

export const CortexControlPanelReviewInbox: React.FC<CortexControlPanelReviewInboxProps> = ({
  c,
  run,
  proposals,
  editProposal,
}) => (
    <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
      <h3 className="flex items-center gap-2 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
        <Inbox className="w-3.5 h-3.5" />
        Review inbox
        {proposals.length > 0 && (
          <>
            <span
              aria-label={`${proposals.length} proposals pending`}
              className="ml-1 rounded-full bg-[var(--accent-secondary)] px-1.5 text-[10px] font-bold text-[var(--accent-fg)]"
            >
              {proposals.length}
            </span>
            <span className="ml-auto flex items-center gap-1.5 normal-case font-normal">
              <button
                type="button"
                aria-label="Approve all proposals"
                disabled={c.approveAllProposals.isPending}
                onClick={() =>
                  run(
                    () => c.approveAllProposals.mutateAsync(),
                    `Approved all ${proposals.length} proposals.`,
                    'Batch approve failed'
                  )
                }
                className="px-2 py-0.5 rounded-[5px] text-[10.5px] font-medium text-[var(--status-ok)] border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                Approve all
              </button>
              <button
                type="button"
                aria-label="Reject all proposals"
                disabled={c.rejectAllProposals.isPending}
                onClick={() =>
                  run(
                    () => c.rejectAllProposals.mutateAsync(),
                    'Cleared review inbox.',
                    'Batch reject failed'
                  )
                }
                className="px-2 py-0.5 rounded-[5px] text-[10.5px] font-medium text-[var(--status-err)] border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                Reject all
              </button>
            </span>
          </>
        )}
      </h3>
      {proposals.length === 0 ? (
        <p className="px-3 py-3 text-[11.5px] text-[var(--text-muted)]">
          Nothing to review. Agents propose durable facts here; nothing reaches future sessions until you approve it.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--border-subtle)] max-h-64 overflow-auto">
          {proposals.map((p) => (
            <li key={p.id} className="px-3 py-2 space-y-1">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[12.5px] font-medium text-[var(--text-primary)]">
                    <span className="mr-1.5 font-mono text-[10.5px] text-[var(--text-muted)]">[{p.kind}]</span>
                    {p.title}
                  </p>
                  <p className="text-[11.5px] text-[var(--text-secondary)] whitespace-pre-wrap">{p.body}</p>
                  <p className="text-[10.5px] font-mono text-[var(--text-muted)]">
                    {p.sources.length > 0 && <>{p.sources.join(', ')} · </>}
                    {p.origin_session ? `from ${p.origin_session}` : 'from an agent'}
                    {p.duplicate_of && <> · updates “{p.duplicate_of}”</>}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Approve ${p.title}`}
                    disabled={c.approveProposal.isPending}
                    onClick={() => run(() => c.approveProposal.mutateAsync({ id: p.id }), 'Approved.', 'Approve failed')}
                    className="p-1 rounded-[6px] text-[var(--status-ok)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Edit then approve ${p.title}`}
                    onClick={() => editProposal(p)}
                    className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Reject ${p.title}`}
                    disabled={c.rejectProposal.isPending}
                    onClick={() => run(() => c.rejectProposal.mutateAsync(p.id), 'Rejected.', 'Reject failed')}
                    className="p-1 rounded-[6px] text-[var(--status-err)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
);
