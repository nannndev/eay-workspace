import React from 'react';
import { motion } from 'motion/react';
import {
  BrainCircuit,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FolderTree,
  Layers,
  Maximize2,
  Minimize2,
  Orbit,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { GatewayProject } from '../../../types/gateway';
import {
  CORTEX_KIND_META,
  CortexGraphData,
  CortexLayoutMode,
  CortexNodeKind,
  compileCortexToMarkdown,
} from '../../../lib/projects/cortexModel';
import { FILTER_KINDS } from '../../../lib/projects/projectCortexViewKinds';

interface ProjectCortexViewHudProps {
  project: GatewayProject;
  graph: CortexGraphData;
  fullView: boolean;
  toggleFullView: () => void;
  activeView: 'network' | 'files';
  setActiveView: React.Dispatch<React.SetStateAction<'network' | 'files'>>;
  layoutMode: CortexLayoutMode;
  setLayoutMode: React.Dispatch<React.SetStateAction<CortexLayoutMode>>;
  searchQuery: string;
  setSearchQuery: React.Dispatch<React.SetStateAction<string>>;
  minStrength: number;
  setMinStrength: React.Dispatch<React.SetStateAction<number>>;
  topPanelCollapsed: boolean;
  setTopPanelCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  handleCopyText: (text: string, key: string, label: string) => Promise<void>;
  copiedKey: string | null;
  setAddModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  activeKinds: Set<CortexNodeKind> | null;
  setActiveKinds: React.Dispatch<React.SetStateAction<Set<CortexNodeKind> | null>>;
  toggleKindFilter: (kind: CortexNodeKind) => void;
  curatedMemoryCount: number;
  savingMeta: boolean;
  handleSeedStarter: () => Promise<void>;
}

/** Top Cortex mission HUD: layout lenses, search, activation filter, view actions and category filters. */
export const ProjectCortexViewHud: React.FC<ProjectCortexViewHudProps> = ({
  project,
  graph,
  fullView,
  toggleFullView,
  activeView,
  setActiveView,
  layoutMode,
  setLayoutMode,
  searchQuery,
  setSearchQuery,
  minStrength,
  setMinStrength,
  topPanelCollapsed,
  setTopPanelCollapsed,
  handleCopyText,
  copiedKey,
  setAddModalOpen,
  activeKinds,
  setActiveKinds,
  toggleKindFilter,
  curatedMemoryCount,
  savingMeta,
  handleSeedStarter,
}) => {
  return (
    <div className="shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 backdrop-blur-sm">
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-5 py-2">
        {/* Left: Project badge (in Full View) + Animated Layout Lens Tabs + Search */}
        <div className="flex items-center gap-2.5 flex-wrap">
          {fullView && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[11.5px] font-semibold text-[var(--text-primary)]">
              <BrainCircuit className="w-3.5 h-3.5 text-[var(--accent)]" />
              {project.name}
            </span>
          )}

          <div
            className="inline-flex items-center p-0.5 rounded-[9px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]"
            role="tablist"
            aria-label="Cortex layout lenses"
          >
            {(
              [
                { id: 'constellation', label: 'Constellation', icon: BrainCircuit },
                { id: 'orbit', label: 'Orbits', icon: Orbit },
                { id: 'clusters', label: 'Clusters', icon: Layers },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const isActive = activeView === 'network' && layoutMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setActiveView('network');
                    setLayoutMode(id);
                  }}
                  className={`relative inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] text-[12px] font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="cortex-lens-tab-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      className="absolute inset-0 rounded-[7px] bg-[var(--bg-elevated)] shadow-xs border border-[var(--border-subtle)]/80"
                    />
                  )}
                  <Icon className="w-3.5 h-3.5 relative z-10" />
                  <span className="relative z-10">{label}</span>
                </button>
              );
            })}
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'files'}
              onClick={() => setActiveView('files')}
              className={`relative inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] text-[12px] font-medium transition-colors cursor-pointer ${
                activeView === 'files'
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
              }`}
            >
              {activeView === 'files' && (
                <motion.span
                  layoutId="cortex-lens-tab-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute inset-0 rounded-[7px] bg-[var(--bg-elevated)] shadow-xs border border-[var(--border-subtle)]/80"
                />
              )}
              <FolderTree className="w-3.5 h-3.5 relative z-10" />
              <span className="relative z-10">Files</span>
            </button>
          </div>

          {activeView === 'network' && (
            <>

          <div className="relative min-w-[190px] w-56">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search memory, #tag, file…"
              aria-label="Search Cortex memories"
              className="w-full pl-8 pr-7 py-1 text-[12px] rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                aria-label="Clear search"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Activation Threshold Quick Toggle */}
          <div className="hidden lg:inline-flex items-center gap-1 text-[11px]">
            {(
              [
                { label: 'All', val: 0 },
                { label: 'Active', val: 0.6 },
                { label: 'Pinned', val: 0.9 },
              ] as const
            ).map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => setMinStrength(opt.val)}
                className={`px-2 py-1 rounded-[6px] transition-colors cursor-pointer ${
                  minStrength === opt.val
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
            </>
          )}
        </div>

        {/* Right: Top Panel Collapse · Full View Toggle · Copy Context · Add Memory */}
        <div className="flex items-center gap-2 flex-wrap">
          {!fullView && (
            <button
              type="button"
              onClick={() => setTopPanelCollapsed((v) => !v)}
              aria-expanded={!topPanelCollapsed}
              title={topPanelCollapsed ? 'Show Knowledge & Review Inbox panel' : 'Collapse top Knowledge panel'}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-[8px] text-[11.5px] font-medium border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            >
              {topPanelCollapsed ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" />
              )}
              <span className="hidden md:inline">{topPanelCollapsed ? 'Show Inbox' : 'Hide Inbox'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleFullView}
            aria-pressed={fullView}
            title={fullView ? 'Exit Full View (Esc)' : 'Expand Cortex canvas to full workspace view'}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] text-[12px] font-medium border transition-colors cursor-pointer ${
              fullView
                ? 'border-[var(--accent)] bg-[var(--accent)]/14 text-[var(--text-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
            }`}
          >
            {fullView ? (
              <Minimize2 className="w-3.5 h-3.5 text-[var(--accent)]" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">{fullView ? 'Exit Full View' : 'Full View'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              handleCopyText(
                compileCortexToMarkdown(project.name, graph.nodes),
                'brief',
                'Copied compiled Cortex context briefing.'
              )
            }
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] text-[12px] font-medium border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            title="Copy compiled Cortex Markdown briefing"
          >
            {copiedKey === 'brief' ? (
              <Check className="w-3.5 h-3.5 text-[var(--status-ok)]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">Copy Context</span>
          </button>

          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-[12px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Memory
          </button>
        </div>
      </div>

      {/* Sub-Strip: Category Spotlight Filters & Empty Starter Action */}
      {activeView === 'network' && (
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-1.5 border-t border-[var(--border-subtle)]/60 text-[11px]">
        <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Filter memory categories">
          {FILTER_KINDS.map((kind) => {
            const count = graph.countsByKind[kind];
            if (count === 0) return null;
            const meta = CORTEX_KIND_META[kind];
            const active = activeKinds?.has(kind) ?? false;
            return (
              <button
                key={kind}
                type="button"
                onClick={() => toggleKindFilter(kind)}
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold ring-1 ring-[var(--border-strong)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]/60'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ background: meta.color }}
                />
                <span>{meta.shortLabel}</span>
                <span className="font-mono tabular-nums text-[10.5px] text-[var(--text-muted)]">
                  {count}
                </span>
              </button>
            );
          })}

          {activeKinds && (
            <button
              type="button"
              onClick={() => setActiveKinds(null)}
              className="px-1.5 py-0.5 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Show all
            </button>
          )}
        </div>

        <div className="flex items-center gap-3">
          {curatedMemoryCount === 0 && (
            <button
              type="button"
              disabled={savingMeta}
              onClick={handleSeedStarter}
              className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--accent-secondary)] hover:underline disabled:opacity-40 cursor-pointer"
            >
              <Sparkles className="w-3 h-3" />
              Seed starter architecture memories
            </button>
          )}
          <span className="font-mono tabular-nums text-[10.5px] text-[var(--text-muted)]">
            {graph.nodes.length - 1} memories · {graph.edges.length} synapses
          </span>
        </div>
      </div>
      )}
    </div>
  );
};
