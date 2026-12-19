import React from 'react';
import { Check, Copy, GitCommitHorizontal, X } from 'lucide-react';
import { ProjectGitCommit } from '../../../lib/gateway';

export type ExplorerChangesInspectCommit = {
  commit: ProjectGitCommit;
  patch: string;
  loading: boolean;
};

interface ExplorerChangesCommitInspectorProps {
  inspectCommit: ExplorerChangesInspectCommit;
  setInspectCommit: React.Dispatch<React.SetStateAction<ExplorerChangesInspectCommit | null>>;
  copiedPath: string | null;
  onCopyText: (text: string, feedbackPath: string) => void;
}

/** Commit diff inspector modal of the Changes tab. */
export const ExplorerChangesCommitInspector: React.FC<ExplorerChangesCommitInspectorProps> = ({
  inspectCommit,
  setInspectCommit,
  copiedPath,
  onCopyText,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[3px] p-4"
      onClick={() => setInspectCommit(null)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[82vh] flex flex-col rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] overflow-hidden shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[var(--border-subtle)]">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <GitCommitHorizontal className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <span className="font-mono text-[var(--accent)] shrink-0">
                {inspectCommit.commit.short_hash}
              </span>
              <span className="truncate">{inspectCommit.commit.subject}</span>
            </div>
            <div className="text-[10.5px] font-mono text-[var(--text-muted)] mt-0.5">
              {inspectCommit.commit.author} · {inspectCommit.commit.date_relative}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() =>
                onCopyText(inspectCommit.patch, `commit:${inspectCommit.commit.hash}`)
              }
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              {copiedPath === `commit:${inspectCommit.commit.hash}` ? (
                <Check className="w-3 h-3 text-emerald-400" />
              ) : (
                <Copy className="w-3 h-3" />
              )}
              <span>Copy</span>
            </button>
            <button
              type="button"
              onClick={() => setInspectCommit(null)}
              className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-auto p-4 bg-[var(--bg-code)] font-mono text-[11.5px] leading-relaxed">
          {inspectCommit.loading ? (
            <div className="py-8 text-center text-[var(--text-muted)]">
              Loading commit diff…
            </div>
          ) : (
            <pre className="whitespace-pre-wrap break-words m-0">
              {inspectCommit.patch.split('\n').map((line, i) => {
                const colorClass =
                  line.startsWith('+') && !line.startsWith('+++')
                    ? 'text-emerald-400'
                    : line.startsWith('-') && !line.startsWith('---')
                    ? 'text-red-400'
                    : line.startsWith('@@')
                    ? 'text-sky-400'
                    : 'text-[var(--text-secondary)]';
                return (
                  <div key={i} className={colorClass}>
                    {line || ' '}
                  </div>
                );
              })}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
};
