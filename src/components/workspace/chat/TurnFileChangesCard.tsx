import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileCode2,
  FileDiff,
  FileMinus2,
  FilePlus2,
  FolderGit2,
} from 'lucide-react';
import { GatewayEvent } from '../../../types/gateway';
import { extractTurnFileChanges, TurnFileChangeStatus } from '../../../lib/workspace/turnFileChanges';

interface TurnFileChangesCardProps {
  events: GatewayEvent[];
  onOpenFile?: (path: string, preferDiff?: boolean) => void;
}

function StatusBadge({ status }: { status: TurnFileChangeStatus }) {
  switch (status) {
    case 'created':
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-emerald-500/15 text-emerald-400 shrink-0">
          <FilePlus2 className="w-2.5 h-2.5" />A
        </span>
      );
    case 'modified':
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-amber-500/15 text-amber-400 shrink-0">
          <FileDiff className="w-2.5 h-2.5" />M
        </span>
      );
    case 'deleted':
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-red-500/15 text-red-400 shrink-0">
          <FileMinus2 className="w-2.5 h-2.5" />D
        </span>
      );
    case 'renamed':
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-sky-500/15 text-sky-400 shrink-0">
          <FileCode2 className="w-2.5 h-2.5" />R
        </span>
      );
  }
}

export const TurnFileChangesCard: React.FC<TurnFileChangesCardProps> = ({
  events,
  onOpenFile,
}) => {
  const summary = useMemo(() => extractTurnFileChanges(events), [events]);
  const [open, setOpen] = useState(true);
  const [expandedDiffPath, setExpandedDiffPath] = useState<string | null>(null);

  if (summary.files.length === 0) return null;

  return (
    <div className="mt-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-[var(--bg-hover)]/40 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <FolderGit2 className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
          <span className="font-medium text-[var(--text-primary)]">
            {summary.files.length} file{summary.files.length === 1 ? '' : 's'} changed
          </span>
          <div className="flex items-center gap-1.5 text-[10px] font-mono">
            {summary.created > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400">
                {summary.created} created
              </span>
            )}
            {summary.modified > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400">
                {summary.modified} modified
              </span>
            )}
            {summary.deleted > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-red-500/10 text-red-400">
                {summary.deleted} deleted
              </span>
            )}
            {summary.renamed > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-400">
                {summary.renamed} renamed
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono tabular-nums">
          {(summary.totalAdded > 0 || summary.totalRemoved > 0) && (
            <span>
              {summary.totalAdded > 0 && (
                <span className="text-emerald-400">+{summary.totalAdded}</span>
              )}{' '}
              {summary.totalRemoved > 0 && (
                <span className="text-red-400">-{summary.totalRemoved}</span>
              )}
            </span>
          )}
          {open ? (
            <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)]" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />
          )}
        </div>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div className="border-t border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]/60">
              {summary.files.map((item) => {
                const hasDiff = item.diffs.length > 0;
                const isExpanded = expandedDiffPath === item.path;
                return (
                  <div key={item.path} className="bg-[var(--bg-canvas)]/40">
                    <div className="flex items-center justify-between gap-2 px-3 py-1.5 text-[11px] font-mono hover:bg-[var(--bg-hover)]/40 transition-colors">
                      <div className="flex items-center gap-2 min-w-0">
                        {hasDiff ? (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedDiffPath(isExpanded ? null : item.path)
                            }
                            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                            title="Toggle inline diff preview"
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-3 h-3" />
                            ) : (
                              <ChevronRight className="w-3 h-3" />
                            )}
                          </button>
                        ) : (
                          <span className="w-3 shrink-0" />
                        )}
                        <StatusBadge status={item.status} />
                        <span
                          className={`truncate ${
                            item.status === 'deleted'
                              ? 'line-through text-[var(--text-muted)]'
                              : 'text-[var(--text-primary)]'
                          }`}
                          title={item.fromPath ? `${item.fromPath} → ${item.path}` : item.path}
                        >
                          {item.fromPath ? `${item.fromPath} → ${item.path}` : item.path}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 tabular-nums">
                        {(item.added > 0 || item.removed > 0) && (
                          <span className="text-[10px]">
                            {item.added > 0 && (
                              <span className="text-emerald-400">+{item.added}</span>
                            )}{' '}
                            {item.removed > 0 && (
                              <span className="text-red-400">-{item.removed}</span>
                            )}
                          </span>
                        )}
                        {onOpenFile && item.status !== 'deleted' && (
                          <button
                            type="button"
                            onClick={() => onOpenFile(item.path, item.status === 'modified')}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors cursor-pointer"
                            title={item.status === 'modified' ? 'Open in Diff Viewer' : 'Open File'}
                          >
                            <ExternalLink className="w-2.5 h-2.5" />
                            <span>{item.status === 'modified' ? 'Diff' : 'Open'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {isExpanded && hasDiff && (
                      <div className="px-3 pb-2 pt-1 border-t border-[var(--border-subtle)]/50 bg-[var(--bg-canvas)] overflow-x-auto max-h-56 overflow-y-auto">
                        <pre className="m-0 text-[10.5px] leading-relaxed font-mono">
                          {item.diffs.join('\n---\n').split('\n').map((line, i) => (
                            <div
                              key={i}
                              className={
                                line.startsWith('+ ')
                                  ? 'text-emerald-400 bg-emerald-500/10 px-1 rounded-xs'
                                  : line.startsWith('- ')
                                    ? 'text-red-400 bg-red-500/10 px-1 rounded-xs'
                                    : 'text-[var(--text-muted)] px-1'
                              }
                            >
                              {line}
                            </div>
                          ))}
                        </pre>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
