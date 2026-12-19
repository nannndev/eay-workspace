import React from 'react';
import { Check, ChevronDown, Flame, Maximize2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { CriticalPathResult, DagReadinessSummary, TaskReadinessKind } from '../../../lib/tasks/dagLayout';
import {
  GraphNodePos,
  LAYOUT_PRESETS,
  LayoutPresetOption,
} from '../../../lib/tasks/taskDependencyGraphConstants';
import type { GraphLayoutMode } from './TaskDependencyGraph';

interface TaskDependencyGraphHudProps {
  layoutMenuRef: React.RefObject<HTMLDivElement | null>;
  layoutMenuOpen: boolean;
  setLayoutMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  activePresetMeta: LayoutPresetOption;
  isForceMode: boolean;
  setSimResetSeed: React.Dispatch<React.SetStateAction<number>>;
  layoutMode: GraphLayoutMode;
  setLayoutMode: React.Dispatch<React.SetStateAction<GraphLayoutMode>>;
  summary: DagReadinessSummary;
  readinessFocus: TaskReadinessKind | 'all';
  setReadinessFocus: React.Dispatch<React.SetStateAction<TaskReadinessKind | 'all'>>;
  criticalPath: CriticalPathResult;
  showCriticalPath: boolean;
  setShowCriticalPath: React.Dispatch<React.SetStateAction<boolean>>;
  nodes: GraphNodePos[];
  zoomBy: (factor: number) => void;
  zoomScale: number;
  fitToView: (animate?: boolean) => void;
}

export const TaskDependencyGraphHud: React.FC<TaskDependencyGraphHudProps> = ({
  layoutMenuRef,
  layoutMenuOpen,
  setLayoutMenuOpen,
  activePresetMeta,
  isForceMode,
  setSimResetSeed,
  layoutMode,
  setLayoutMode,
  summary,
  readinessFocus,
  setReadinessFocus,
  criticalPath,
  showCriticalPath,
  setShowCriticalPath,
  nodes,
  zoomBy,
  zoomScale,
  fitToView,
}) => {
  return (
    <div className="absolute top-3 left-4 right-4 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
      {/* Left: Layout Switcher + Readiness Filter Buckets */}
      <div className="pointer-events-auto inline-flex flex-wrap items-center gap-2 px-2.5 py-1.5 rounded-[10px] bg-[var(--bg-elevated)]/95 border border-[var(--border-subtle)] backdrop-blur-md shadow-sm text-[11.5px]">
        {/* D3 Layout Preset Dropdown Menu */}
        <div className="relative inline-flex items-center gap-1" ref={layoutMenuRef}>
          <button
            type="button"
            onClick={() => setLayoutMenuOpen((open) => !open)}
            aria-haspopup="menu"
            aria-expanded={layoutMenuOpen}
            aria-label={`Graph layout: ${activePresetMeta.label}`}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] text-[11.5px] font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              layoutMenuOpen
                ? 'border-[var(--accent-secondary)] bg-[var(--bg-canvas)] text-[var(--text-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
            }`}
            title="Choose deterministic or force-directed layout preset"
          >
            <activePresetMeta.icon className="w-3.5 h-3.5 text-[var(--accent-secondary)] shrink-0" />
            <span>{activePresetMeta.shortLabel}</span>
            <ChevronDown
              className={`w-3 h-3 text-[var(--text-muted)] transition-transform duration-150 ${
                layoutMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {isForceMode && (
            <button
              type="button"
              onClick={() => setSimResetSeed((s) => s + 1)}
              className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              aria-label="Reset force layout"
              title="Re-settle force layout"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}

          {layoutMenuOpen && (
            <div
              role="menu"
              aria-label="Graph layout presets"
              className="absolute left-0 top-full mt-1.5 z-40 w-[264px] rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl py-1.5"
            >
              <div className="px-3 py-1 text-[10.5px] font-medium text-[var(--text-muted)]">
                Deterministic
              </div>
              {LAYOUT_PRESETS.filter((p) => p.group === 'deterministic').map((preset) => {
                const Icon = preset.icon;
                const selected = layoutMode === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={selected}
                    onClick={() => {
                      setLayoutMode(preset.id);
                      setLayoutMenuOpen(false);
                    }}
                    className={`w-full flex items-start gap-2.5 px-3 py-2 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                        selected ? 'text-[var(--accent-secondary)]' : 'text-[var(--text-muted)]'
                      }`}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-medium text-[var(--text-primary)]">
                          {preset.label}
                        </span>
                        {selected && (
                          <Check className="w-3.5 h-3.5 text-[var(--accent-secondary)] shrink-0" />
                        )}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] leading-snug mt-0.5">
                        {preset.description} · {preset.scaleHint}
                      </div>
                    </div>
                  </button>
                );
              })}

              <div className="my-1 border-t border-[var(--border-subtle)]" />

              <div className="px-3 py-1 text-[10.5px] font-medium text-[var(--text-muted)]">
                Force-Directed Presets
              </div>
              {LAYOUT_PRESETS.filter((p) => p.group === 'force').map((preset) => {
                const Icon = preset.icon;
                const selected = layoutMode === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={selected}
                    onClick={() => {
                      setLayoutMode(preset.id);
                      setLayoutMenuOpen(false);
                    }}
                    className={`w-full flex items-start gap-2.5 px-3 py-2 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                        selected ? 'text-[var(--accent-secondary)]' : 'text-[var(--text-muted)]'
                      }`}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-medium text-[var(--text-primary)]">
                          {preset.label}
                        </span>
                        {selected && (
                          <Check className="w-3.5 h-3.5 text-[var(--accent-secondary)] shrink-0" />
                        )}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] leading-snug mt-0.5">
                        {preset.description} · {preset.scaleHint}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="h-3.5 w-px bg-[var(--border-subtle)]" />

        {/* Interactive Blocked vs Ready-to-Work Focus Counters */}
        <div className="inline-flex items-center gap-1 flex-wrap" role="group" aria-label="Highlight readiness state">
          {(
            [
              {
                id: 'ready_to_work',
                label: 'Ready to work',
                count: summary.readyToWork,
                color: 'var(--status-ok)',
              },
              {
                id: 'blocked',
                label: 'Blocked',
                count: summary.blocked,
                color: 'var(--status-warn)',
              },
              {
                id: 'in_progress',
                label: 'Running',
                count: summary.inProgress,
                color: 'var(--accent-secondary)',
              },
              {
                id: 'done',
                label: 'Done',
                count: summary.done,
                color: 'var(--text-muted)',
              },
            ] as const
          ).map((bucket) => {
            const active = readinessFocus === bucket.id;
            return (
              <button
                key={bucket.id}
                type="button"
                onClick={() =>
                  setReadinessFocus((curr) => (curr === bucket.id ? 'all' : bucket.id))
                }
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] text-[11px] transition-colors ${
                  active
                    ? 'bg-[var(--bg-canvas)] text-[var(--text-primary)] font-semibold ring-1 ring-[var(--border-strong)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                }`}
                title={`Spotlight ${bucket.label.toLowerCase()} tasks`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ background: bucket.color }}
                />
                <span>{bucket.label}</span>
                <span className="font-mono tabular-nums text-[10.5px] opacity-85">
                  {bucket.count}
                </span>
              </button>
            );
          })}
        </div>

        {criticalPath.length >= 2 && (
          <>
            <div className="h-3.5 w-px bg-[var(--border-subtle)]" />
            <button
              type="button"
              onClick={() => setShowCriticalPath((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[11px] font-medium transition-colors ${
                showCriticalPath
                  ? 'bg-[rgba(239,68,68,0.14)] text-[var(--status-err)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
              title="Highlight the longest unresolved blocking chain"
            >
              <Flame className="w-3 h-3" />
              Critical path
              <span className="font-mono tabular-nums text-[10.5px]">
                ({criticalPath.length})
              </span>
            </button>
          </>
        )}
      </div>

      {/* Right: Edge Stats & D3 Zoom Controls */}
      <div className="pointer-events-auto inline-flex items-center gap-2 px-2.5 py-1.5 rounded-[10px] bg-[var(--bg-elevated)]/95 border border-[var(--border-subtle)] backdrop-blur-md shadow-sm text-[11px]">
        <span className="font-mono tabular-nums text-[var(--text-muted)] hidden md:inline">
          {nodes.length} tasks · {summary.unresolvedEdges}/{summary.totalEdges} active blocks
        </span>
        <div className="h-3.5 w-px bg-[var(--border-subtle)] hidden md:block" />
        <div className="inline-flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => zoomBy(0.82)}
            className="p-1 rounded-[5px] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
            aria-label="Zoom out"
            title="Zoom out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="w-10 text-center font-mono tabular-nums text-[var(--text-muted)]">
            {Math.round(zoomScale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => zoomBy(1.22)}
            className="p-1 rounded-[5px] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
            aria-label="Zoom in"
            title="Zoom in"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => fitToView(true)}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[5px] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]"
            aria-label="Fit graph to view"
            title="Fit all nodes to view"
          >
            <Maximize2 className="w-3 h-3" />
            <span className="text-[10.5px]">Fit</span>
          </button>
        </div>
      </div>
    </div>
  );
};
