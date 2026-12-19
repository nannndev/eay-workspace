import React from 'react';
import { ArrowUpRight, Link2, X } from 'lucide-react';
import { CustomSelect, SelectOption } from '../../ui/CustomSelect';
import { ProjectTaskDetail, ProjectTaskRecord } from '../../../types/tasks';
import { TaskStatusGlyph } from '../TaskPrimitives';

interface TaskDetailDependenciesProps {
  task: ProjectTaskDetail | ProjectTaskRecord;
  taskById: Map<string, ProjectTaskRecord>;
  availableBlockers: ProjectTaskRecord[];
  blockerOptions: SelectOption[];
  depError: string | null;
  handleAddBlocker: (blockerId: string) => Promise<void>;
  onRemoveDependency: (blockerId: string) => Promise<void>;
  onSelectTask?: (taskId: string) => void;
}

/** Dependencies (Upstream Blockers & Downstream Blocks). */
export const TaskDetailDependencies: React.FC<TaskDetailDependenciesProps> = ({
  task,
  taskById,
  availableBlockers,
  blockerOptions,
  depError,
  handleAddBlocker,
  onRemoveDependency,
  onSelectTask,
}) => {
  return (
    <div className="space-y-2.5">
      <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
        Dependencies (DAG)
      </span>
      {depError && (
        <p className="text-[11.5px] text-[var(--status-err)]">{depError}</p>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        {task.blocked_by.map((bid) => {
          const b = taskById.get(bid);
          return (
            <span
              key={bid}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[7px] text-[11.5px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
            >
              <Link2 className="w-3 h-3 text-[var(--status-warn)] shrink-0" />
              <button
                type="button"
                onClick={() => onSelectTask?.(bid)}
                className="inline-flex items-center gap-1.5 hover:underline text-left"
                title={b ? `Jump to ${b.key}` : undefined}
              >
                <span className="font-mono text-[var(--text-muted)]">
                  {b ? b.key : bid.slice(0, 8)}
                </span>
                {b && (
                  <span className="text-[var(--text-secondary)] max-w-[156px] truncate">
                    {b.title}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => onRemoveDependency(bid)}
                className="text-[var(--text-muted)] hover:text-[var(--status-err)]"
                aria-label={`Remove blocker ${b?.key || bid}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          );
        })}
        {availableBlockers.length > 0 && (
          <div className="min-w-[180px]">
            <CustomSelect
              value=""
              onChange={(v) => {
                if (v) handleAddBlocker(v);
              }}
              options={blockerOptions}
              size="sm"
              ariaLabel="Add blocker"
            />
          </div>
        )}
      </div>

      {task.blocks.length > 0 && (
        <div className="pt-1 space-y-1">
          <span className="text-[10.5px] text-[var(--text-muted)]">
            Unblocks ({task.blocks.length}):
          </span>
          <div className="flex flex-wrap gap-1.5">
            {task.blocks.map((did) => {
              const d = taskById.get(did);
              return (
                <button
                  key={did}
                  type="button"
                  onClick={() => onSelectTask?.(did)}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] text-[11px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                >
                  {d && <TaskStatusGlyph status={d.status} size={11} />}
                  <span className="font-mono text-[var(--text-muted)]">
                    {d ? d.key : did.slice(0, 8)}
                  </span>
                  {d && <span className="max-w-[150px] truncate">{d.title}</span>}
                  <ArrowUpRight className="w-2.5 h-2.5 text-[var(--text-muted)]" />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
