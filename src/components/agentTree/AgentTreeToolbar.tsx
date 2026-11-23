import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  GanttChart,
  GitBranch,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { GatewayAgent, GatewayConfig, GatewaySubagentRun } from '../../types/gateway';
import { TreeViewMode } from '../../lib/agentTree/layout';
import { TreeStatusCounts } from '../../lib/agentTree/buildLiveTree';
import { CustomSelect } from '../ui/CustomSelect';
import { ProviderIcon } from '../gateway/ProviderIcon';

interface AgentTreeToolbarProps {
  config: GatewayConfig;
  isConnected: boolean;
  agents: GatewayAgent[];
  subagentTree: GatewaySubagentRun[];
  counts: TreeStatusCounts;
  filter: 'all' | 'working' | 'idle';
  onChangeFilter: (next: 'all' | 'working' | 'idle') => void;
  viewMode: TreeViewMode;
  onChangeViewMode: (next: TreeViewMode) => void;
  searchQuery: string;
  onChangeSearchQuery: (q: string) => void;
  simulationActive: boolean;
  simPlaying: boolean;
  simStep: number;
  onToggleSimulation: () => void;
  onToggleSimPlaying: () => void;
  onStepSimulation: (delta: -1 | 1) => void;
  onReplaySimulation: () => void;
  quickSpawnOpen: boolean;
  onToggleQuickSpawn: () => void;
  onCloseQuickSpawn: () => void;
  quickSpawnRole: string;
  onChangeQuickSpawnRole: (v: string) => void;
  quickSpawnModel: string;
  onChangeQuickSpawnModel: (v: string) => void;
  quickSpawnParentId: string;
  onChangeQuickSpawnParentId: (v: string) => void;
  quickSpawnApiKey: string;
  onChangeQuickSpawnApiKey: (v: string) => void;
  spawnPrompt: string;
  onChangeSpawnPrompt: (v: string) => void;
  spawning: boolean;
  onSubmitQuickSpawn: (e: React.FormEvent) => void;
}

export const AgentTreeToolbar: React.FC<AgentTreeToolbarProps> = ({
  config,
  isConnected,
  agents,
  subagentTree,
  counts,
  filter,
  onChangeFilter,
  viewMode,
  onChangeViewMode,
  searchQuery,
  onChangeSearchQuery,
  simulationActive,
  simPlaying,
  simStep,
  onToggleSimulation,
  onToggleSimPlaying,
  onStepSimulation,
  onReplaySimulation,
  quickSpawnOpen,
  onToggleQuickSpawn,
  onCloseQuickSpawn,
  quickSpawnRole,
  onChangeQuickSpawnRole,
  quickSpawnModel,
  onChangeQuickSpawnModel,
  quickSpawnParentId,
  onChangeQuickSpawnParentId,
  quickSpawnApiKey,
  onChangeQuickSpawnApiKey,
  spawnPrompt,
  onChangeSpawnPrompt,
  spawning,
  onSubmitQuickSpawn,
}) => {
  return (
    <div className="px-5 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-3 shrink-0">
      <div className="flex items-center gap-2.5 flex-wrap">
        {/* Status Filter */}
        <div className="flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
          {(
            [
              {
                id: 'all',
                label: `All (${counts.working + counts.approval + counts.completed + counts.idle})`,
              },
              { id: 'working', label: `Active (${counts.working + counts.approval})` },
              { id: 'idle', label: `Standby (${counts.idle})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onChangeFilter(f.id)}
              className={`px-2.5 py-1 text-xs font-medium rounded-[var(--radius-sm)] transition-colors whitespace-nowrap ${
                filter === f.id
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Graph vs Waterfall Timeline Toggle */}
        <div className="flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
          {(
            [
              { id: 'graph', label: 'Graph', icon: GitBranch },
              { id: 'timeline', label: 'Timeline', icon: GanttChart },
            ] as const
          ).map((m) => {
            const Icon = m.icon;
            const active = viewMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onChangeViewMode(m.id)}
                className={`relative inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-[var(--radius-sm)] transition-colors whitespace-nowrap ${
                  active
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="agent-tree-view-mode"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)]"
                  />
                )}
                <Icon className="relative z-10 w-3.5 h-3.5" />
                <span className="relative z-10">{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Quick Node Search */}
        <div className="relative w-44 sm:w-52">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onChangeSearchQuery(e.target.value)}
            placeholder="Search agent or model..."
            className="w-full pl-8 pr-6 py-1 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onChangeSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Right Controls: Simulation Stepper + Quick Spawn */}
      <div className="flex items-center gap-2 flex-wrap shrink-0">
        {simulationActive && (
          <div className="flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
            <button
              type="button"
              onClick={() => onStepSimulation(-1)}
              disabled={simStep <= 0}
              title="Previous simulation step"
              className="p-1 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleSimPlaying}
              title={simPlaying ? 'Pause simulation' : 'Play simulation'}
              className="p-1 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {simPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => onStepSimulation(1)}
              disabled={simStep >= 6}
              title="Next simulation step"
              className="p-1 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
              {simStep}/6
            </span>
            <button
              type="button"
              onClick={onReplaySimulation}
              title="Replay simulation"
              className="p-1 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={onToggleSimulation}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border transition-colors whitespace-nowrap ${
            simulationActive
              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Play className="w-3 h-3" />
          <span>{simulationActive ? 'Preview: On' : 'Preview Flow'}</span>
        </button>

        {/* Quick Background Worker Dispatch */}
        <div className="relative">
          <button
            type="button"
            onClick={onToggleQuickSpawn}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Spawn Worker</span>
          </button>

          <AnimatePresence>
            {quickSpawnOpen && (
              <motion.form
                initial={{ opacity: 0, y: -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.97 }}
                transition={{ duration: 0.15 }}
                onSubmit={onSubmitQuickSpawn}
                className="absolute right-0 mt-2 w-80 p-3.5 rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl z-40 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    Dispatch Background Subagent
                  </span>
                  <button
                    type="button"
                    onClick={onCloseQuickSpawn}
                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={quickSpawnRole}
                    onChange={(e) => onChangeQuickSpawnRole(e.target.value)}
                    placeholder="Role (e.g. auditor)"
                    className="px-2.5 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                  <CustomSelect
                    mono
                    align="right"
                    value={quickSpawnModel}
                    onChange={onChangeQuickSpawnModel}
                    options={[
                      { value: 'auto', label: 'auto', icon: <ProviderIcon value="auto" size={12} /> },
                      {
                        value: 'auto/coding',
                        label: 'auto/coding',
                        icon: <ProviderIcon value="auto/coding" size={12} />,
                      },
                      {
                        value: 'auto/reasoning',
                        label: 'auto/reasoning',
                        icon: <ProviderIcon value="auto/reasoning" size={12} />,
                      },
                      ...agents.map((ag) => ({
                        value: `agent/${ag.name}`,
                        label: `agent/${ag.name}`,
                        icon: <ProviderIcon value={`agent/${ag.name}`} size={12} />,
                      })),
                    ]}
                  />
                </div>
                <CustomSelect
                  mono
                  size="sm"
                  value={quickSpawnParentId}
                  onChange={onChangeQuickSpawnParentId}
                  options={[
                    { value: '', label: 'Parent: root (top-level run)' },
                    ...subagentTree.map((r) => ({
                      value: r.id,
                      label: `Parent: ${r.agent || r.role || r.id} (${r.id.slice(0, 12)})`,
                    })),
                  ]}
                />
                <input
                  type="text"
                  value={quickSpawnApiKey}
                  onChange={(e) => onChangeQuickSpawnApiKey(e.target.value)}
                  placeholder={
                    config.virtualKey.trim()
                      ? `api_key (default: ${config.virtualKey.trim().slice(0, 12)}…)`
                      : 'Optional api_key (gw-sk-… budget key)'
                  }
                  className="w-full px-2.5 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
                />
                <textarea
                  value={spawnPrompt}
                  onChange={(e) => onChangeSpawnPrompt(e.target.value)}
                  rows={3}
                  placeholder={
                    isConnected
                      ? 'Describe the background task to delegate...'
                      : 'Connect eay-gateway to dispatch live workers.'
                  }
                  className="w-full px-2.5 py-2 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="submit"
                  disabled={!isConnected || !spawnPrompt.trim() || spawning}
                  className="w-full py-1.5 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40"
                >
                  {spawning ? 'Dispatching...' : 'Launch Background Run'}
                </button>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};
