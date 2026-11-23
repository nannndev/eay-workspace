import React from 'react';
import { motion } from 'motion/react';
import { Check, X } from 'lucide-react';
import {
  LayoutOrientation,
  PositionedNode,
  UnifiedTreeNode,
} from '../../lib/agentTree/layout';
import { LatencySignal } from '../../lib/agentTree/signals';
import { LatencyHeartbeat } from '../gateway/LatencyHeartbeat';
import { ProviderIcon } from '../gateway/ProviderIcon';
import { NodeGlyph } from './NodeGlyph';

interface TreeNodeCardProps {
  pos: PositionedNode;
  orientation: LayoutOrientation;
  isSelected: boolean;
  isCollapsed: boolean;
  dimmedByLineage: boolean;
  matchedBySearch: boolean;
  dimmedBySearch: boolean;
  signal: LatencySignal;
  onSelect: (nodeId: string) => void;
  onApprove: (node: UnifiedTreeNode, approve: boolean) => void;
  onToggleCollapse: (nodeId: string) => void;
}

export const TreeNodeCard: React.FC<TreeNodeCardProps> = ({
  pos,
  orientation,
  isSelected,
  isCollapsed,
  dimmedByLineage,
  matchedBySearch,
  dimmedBySearch,
  signal,
  onSelect,
  onApprove,
  onToggleCollapse,
}) => {
  const { node } = pos;
  const isRoot = node.state === 'root';
  const isWorking = node.state === 'working';
  const isApproval = node.state === 'approval';
  const isIdle = node.state === 'idle';
  const totalKids = node.children.length;
  const cardOpacity = dimmedBySearch ? 0.28 : dimmedByLineage ? 0.42 : 1;

  return (
    <motion.div
      data-node-card="true"
      initial={{ opacity: 0, scale: 0.92 }}
      animate={{
        opacity: cardOpacity,
        scale: 1,
        left: pos.x,
        top: pos.y,
      }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
      style={{
        position: 'absolute',
        width: pos.width,
        height: pos.height,
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(node.id);
      }}
      className={`group rounded-[var(--radius-base)] border backdrop-blur-sm transition-colors cursor-pointer ${
        isApproval
          ? 'border-amber-500/80 bg-[var(--bg-surface)] shadow-[0_0_24px_-6px_rgba(245,158,11,0.35)]'
          : isSelected || matchedBySearch
          ? 'border-[var(--accent)] bg-[var(--bg-elevated)] shadow-[0_0_24px_-8px_var(--accent-soft)]'
          : isWorking
          ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-[0_8px_24px_-12px_rgba(0,0,0,0.65)] hover:border-[var(--accent)]/70'
          : isRoot
          ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)]'
          : isIdle
          ? 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 hover:bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
      }`}
    >
      {isWorking && (
        <div className="absolute top-0 left-0 right-0 h-[2px] rounded-t-[var(--radius-base)] overflow-hidden bg-[var(--border-subtle)]">
          <div className="h-full w-2/5 bg-[var(--accent)] animate-working-sweep" />
        </div>
      )}

      {!isRoot && (
        <span
          aria-hidden="true"
          className={`absolute w-2.5 h-2.5 rounded-full border-2 border-[var(--bg-canvas)] ${
            orientation === 'vertical'
              ? '-top-[5px] left-1/2 -translate-x-1/2'
              : '-left-[5px] top-1/2 -translate-y-1/2'
          }`}
          style={{
            backgroundColor: isApproval
              ? '#f59e0b'
              : isWorking
              ? 'var(--accent)'
              : node.state === 'completed'
              ? '#22c55e'
              : 'var(--border-strong)',
          }}
        />
      )}

      <div className="h-full px-3.5 py-3 flex flex-col justify-between gap-2 overflow-hidden">
        <div className="flex items-start justify-between gap-2.5 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-7 h-7 rounded-[var(--radius-sm)] flex items-center justify-center shrink-0 border ${
                isApproval
                  ? 'bg-amber-500/10 border-amber-500/35'
                  : isRoot || isWorking
                  ? 'bg-[var(--accent-soft)] border-[var(--accent)]/30'
                  : node.state === 'completed'
                  ? 'bg-emerald-500/10 border-emerald-500/30'
                  : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)]'
              }`}
            >
              <NodeGlyph state={node.state} phase={node.phase} />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold font-mono text-[var(--text-primary)] truncate leading-snug">
                {node.name}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] truncate leading-snug">
                {node.subtitle}
              </div>
            </div>
          </div>
          <LatencyHeartbeat
            variant="compact"
            scale={signal.scale}
            latencyMs={signal.latestMs}
            samples={signal.samples}
            status={signal.status}
            pulseTimestamp={signal.latestTs}
            className="shrink-0 mt-0.5"
          />
        </div>

        {isApproval ? (
          <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => onApprove(node, true)}
              className="flex-1 inline-flex items-center justify-center gap-1 py-1 text-[11px] font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
            >
              <Check className="w-3 h-3" />
              <span>Approve</span>
            </button>
            <button
              type="button"
              onClick={() => onApprove(node, false)}
              className="flex-1 inline-flex items-center justify-center gap-1 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-red-400 cursor-pointer"
            >
              <X className="w-3 h-3" />
              <span>Deny</span>
            </button>
          </div>
        ) : (
          <div className="text-[11px] text-[var(--text-secondary)] truncate leading-snug">
            {node.detail || node.model}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-[var(--text-muted)] tabular-nums pt-1.5 border-t border-[var(--border-subtle)]/70">
          <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
            {!isRoot && <ProviderIcon value={node.model} size={11} />}
            <span className="truncate">{node.model}</span>
          </span>
          <span
            className={`shrink-0 px-1.5 py-0.5 rounded text-[9px] font-medium ${
              isApproval
                ? 'bg-amber-500/15 text-amber-400'
                : isWorking
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : node.state === 'completed'
                ? 'bg-emerald-500/15 text-emerald-400'
                : node.state === 'failed' || node.state === 'cancelled'
                ? 'bg-red-500/15 text-red-400'
                : 'bg-[var(--bg-canvas)] text-[var(--text-muted)]'
            }`}
          >
            {isIdle
              ? 'standby'
              : isRoot
              ? node.phase
              : node.durationMs
              ? `${node.phase} · ${(node.durationMs / 1000).toFixed(1)}s`
              : node.phase}
          </span>
        </div>
      </div>

      {totalKids > 0 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleCollapse(node.id);
          }}
          title={isCollapsed ? `Expand ${totalKids} child node(s)` : 'Collapse branch'}
          className={`absolute z-10 w-5 h-5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:border-[var(--accent)] text-[10px] font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors ${
            orientation === 'vertical'
              ? '-bottom-2.5 left-1/2 -translate-x-1/2'
              : '-right-2.5 top-1/2 -translate-y-1/2'
          }`}
        >
          {isCollapsed ? `+${totalKids}` : '−'}
        </button>
      )}
    </motion.div>
  );
};
