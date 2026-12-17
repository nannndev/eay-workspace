import React from 'react';
import { UnifiedTreeNode } from '../../lib/agentTree/layout';
import { NodeGlyph } from './NodeGlyph';

interface TreeWaterfallTimelineProps {
  rows: Array<{ node: UnifiedTreeNode; depth: number }>;
  totalHorizon: number;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  onApprove: (node: UnifiedTreeNode, approve: boolean) => void;
}

export const TreeWaterfallTimeline: React.FC<TreeWaterfallTimelineProps> = ({
  rows,
  totalHorizon,
  selectedNodeId,
  onSelectNode,
  onApprove,
}) => {
  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg-canvas)] p-5">
      <div className="max-w-6xl mx-auto rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] grid grid-cols-12 gap-3 text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
          <div className="col-span-4">Agent Hierarchy</div>
          <div className="col-span-2">Phase / Model</div>
          <div className="col-span-5">Execution Span</div>
          <div className="col-span-1 text-right">Time</div>
        </div>
        {rows.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--text-muted)]">
            No agents match the current filter.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {rows.map(({ node, depth }) => {
              const isSelected = selectedNodeId === node.id;
              const isWorking = node.state === 'working';
              const isApproval = node.state === 'approval';
              const leftPct = Math.min(
                92,
                Math.round(((node.startOffsetMs || 0) / totalHorizon) * 100)
              );
              const widthPct =
                node.state === 'idle'
                  ? 0
                  : Math.max(
                      4,
                      Math.min(
                        100 - leftPct,
                        Math.round(((node.durationMs || 600) / totalHorizon) * 100)
                      )
                    );

              const barColor = isApproval
                ? '#f59e0b'
                : isWorking
                ? 'var(--accent)'
                : node.state === 'completed'
                ? '#22c55e'
                : node.state === 'failed' || node.state === 'cancelled'
                ? '#ef4444'
                : 'var(--border-strong)';

              return (
                <div
                  key={node.id}
                  onClick={() => onSelectNode(node.id)}
                  className={`px-4 py-2.5 grid grid-cols-12 items-center gap-3 cursor-pointer transition-colors ${
                    isSelected ? 'bg-[var(--bg-elevated)]' : 'hover:bg-[var(--bg-hover)]/60'
                  }`}
                >
                  <div
                    className="col-span-4 flex items-center gap-2 min-w-0"
                    style={{ paddingLeft: `${Math.max(0, depth - 1) * 18}px` }}
                  >
                    <NodeGlyph state={node.state} phase={node.phase} />
                    <div className="min-w-0">
                      <div className="text-xs font-mono font-medium text-[var(--text-primary)] truncate">
                        {node.name}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">
                        {node.detail || node.subtitle}
                      </div>
                    </div>
                  </div>

                  <div className="col-span-2 min-w-0">
                    <div className="text-[11px] font-mono text-[var(--text-primary)] truncate">
                      {node.phase}
                    </div>
                    <div className="text-[10px] font-mono text-[var(--text-muted)] break-all" title={node.model}>
                      {node.model}
                    </div>
                  </div>

                  <div className="col-span-5 flex items-center gap-2">
                    {isApproval ? (
                      <div
                        className="flex items-center gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => onApprove(node, true)}
                          className="px-2.5 py-1 text-[11px] font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)]"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => onApprove(node, false)}
                          className="px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-red-400"
                        >
                          Deny
                        </button>
                      </div>
                    ) : node.state === 'idle' ? (
                      <span className="text-[11px] font-mono text-[var(--text-muted)]">
                        standby
                      </span>
                    ) : (
                      <div className="relative h-2.5 flex-1 rounded-full bg-[var(--bg-canvas)] overflow-hidden">
                        <div
                          className="absolute top-0 bottom-0 rounded-full transition-all duration-300"
                          style={{
                            left: `${leftPct}%`,
                            width: `${widthPct}%`,
                            backgroundColor: barColor,
                            opacity: isWorking ? 0.95 : 0.8,
                          }}
                        />
                      </div>
                    )}
                  </div>

                  <div className="col-span-1 text-right text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                    {node.durationMs ? `${(node.durationMs / 1000).toFixed(1)}s` : '—'}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
