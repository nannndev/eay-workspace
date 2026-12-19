import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ExternalLink,
  Eye,
  Layers,
  LayoutGrid,
  Pencil,
  Search,
  Sparkles,
  Store,
  Trash2,
  X,
  Package,
  Wrench,
} from 'lucide-react';
import { GatewaySkill } from '../../../types/gateway';
import { MarkdownRenderer } from '../../ui/MarkdownRenderer';
import { estimateTokens, GitHubMark, parseSkillMarkdown } from './skillsHelpers';

interface InstalledSkillsListProps {
  skills: GatewaySkill[];
  filteredInstalled: GatewaySkill[];
  installedSearch: string;
  onInstalledSearchChange: (val: string) => void;
  statusFilter: 'all' | 'enabled' | 'paused';
  onStatusFilterChange: (val: 'all' | 'enabled' | 'paused') => void;
  expandedSkillName: string | null;
  onToggleExpand: (name: string | null) => void;
  editingSkillName: string | null;
  skillFormOpen: boolean;
  hasRightPane: boolean;
  onBrowseMarketplace: () => void;
  onToggleSkill: (sk: GatewaySkill) => Promise<void>;
  onEditSkill: (sk: GatewaySkill) => void;
  onDeleteSkill: (sk: GatewaySkill) => Promise<void>;
}

export const InstalledSkillsList: React.FC<InstalledSkillsListProps> = ({
  skills,
  filteredInstalled,
  installedSearch,
  onInstalledSearchChange,
  statusFilter,
  onStatusFilterChange,
  expandedSkillName,
  onToggleExpand,
  editingSkillName,
  skillFormOpen,
  hasRightPane,
  onBrowseMarketplace,
  onToggleSkill,
  onEditSkill,
  onDeleteSkill,
}) => {
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'grouped' | 'grid'>('grouped');

  const enabledCount = skills.filter((s) => s.enabled).length;
  const pausedCount = skills.length - enabledCount;

  // Extract source statistics across all installed skills
  const sourceStats = useMemo(() => {
    const counts = new Map<string, number>();
    for (const sk of skills) {
      const src = sk.source?.trim() || 'Custom / Local';
      counts.set(src, (counts.get(src) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [skills]);

  // Apply source filter on top of search & status filters
  const visibleSkills = useMemo(() => {
    if (sourceFilter === 'all') return filteredInstalled;
    return filteredInstalled.filter((sk) => {
      const src = sk.source?.trim() || 'Custom / Local';
      return src === sourceFilter;
    });
  }, [filteredInstalled, sourceFilter]);

  // Group visible skills by source for grouped view
  const groupedSkills = useMemo(() => {
    const groups = new Map<string, GatewaySkill[]>();
    for (const sk of visibleSkills) {
      const src = sk.source?.trim() || 'Custom / Local';
      if (!groups.has(src)) groups.set(src, []);
      groups.get(src)!.push(sk);
    }
    return Array.from(groups.entries()).sort((a, b) => b[1].length - a[1].length);
  }, [visibleSkills]);

  const renderSkillCard = (sk: GatewaySkill) => {
    const parsed = parseSkillMarkdown(sk.prompt);
    const isExpanded = expandedSkillName === sk.name;
    const isEditing = editingSkillName === sk.name && skillFormOpen;
    const tokens = estimateTokens(sk.prompt);
    const isGithub = sk.source && sk.source.includes('/') && !sk.source.startsWith('antigravity');

    return (
      <div
        key={sk.name}
        className={`p-4 rounded-[var(--radius-base)] border bg-[var(--bg-surface)] flex flex-col justify-between transition-all duration-150 ${
          isExpanded && !hasRightPane ? 'md:col-span-2 xl:col-span-3' : ''
        } ${
          isEditing
            ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]/30'
            : sk.enabled
            ? 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
            : 'border-[var(--border-subtle)]/60 opacity-80 hover:opacity-100 hover:border-[var(--border-strong)]'
        }`}
      >
        <div>
          {/* Card Header: Name + Status Dot + Quick Actions */}
          <div className="flex items-start justify-between gap-2.5 pb-2 border-b border-[var(--border-subtle)]/50">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap min-w-0">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    sk.enabled ? 'bg-emerald-400' : 'bg-[var(--text-muted)]/40'
                  }`}
                  title={sk.enabled ? 'Active / Enabled' : 'Paused'}
                />
                <span className="text-sm font-semibold font-mono text-[var(--text-primary)] truncate">
                  +{sk.name}
                </span>
                <span className="text-[10.5px] font-mono text-[var(--text-muted)] tabular-nums shrink-0">
                  ~{tokens.toLocaleString()} tok
                </span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onToggleExpand(isExpanded ? null : sk.name)}
                title={isExpanded ? 'Hide markdown preview' : 'Preview prompt instructions'}
                className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                  isExpanded
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <Eye className="w-3 h-3" />
                <span>{isExpanded ? 'Hide' : 'Preview'}</span>
              </button>

              <button
                type="button"
                onClick={() => void onToggleSkill(sk)}
                className={`px-2 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                  sk.enabled
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {sk.enabled ? 'Enabled' : 'Paused'}
              </button>

              <button
                type="button"
                onClick={() => onEditSkill(sk)}
                aria-label={`Edit skill ${sk.name}`}
                title="Edit skill instructions"
                className={`p-1.5 rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                  isEditing
                    ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => void onDeleteSkill(sk)}
                aria-label={`Delete skill ${sk.name}`}
                title="Delete skill"
                className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-red-400 hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Description (Uniform 2-line clamp across all cards) */}
          <p className="text-xs text-[var(--text-secondary)] line-clamp-2 leading-relaxed my-2.5 min-h-[2.5rem]">
            {sk.description || parsed.description || (
              <span className="italic text-[var(--text-muted)]">No description provided.</span>
            )}
          </p>
        </div>

        {/* Footer: Source badge + Link to GitHub repo */}
        <div className="pt-2 border-t border-[var(--border-subtle)]/50 flex items-center justify-between gap-2 text-[11px] font-mono text-[var(--text-muted)]">
          {sk.source ? (
            isGithub ? (
              <a
                href={`https://github.com/${sk.source}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors truncate"
                title={`Installed from https://github.com/${sk.source}`}
              >
                <GitHubMark className="w-3 h-3 shrink-0" />
                <span className="truncate">{sk.source}</span>
                <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-60" />
              </a>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)] truncate">
                <Package className="w-3 h-3 shrink-0 text-[var(--accent)]" />
                <span className="truncate">{sk.source}</span>
              </span>
            )
          ) : (
            <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
              <Wrench className="w-3 h-3 shrink-0" />
              <span>Custom / Local</span>
            </span>
          )}

          <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]/60">
            {sk.enabled ? 'On-Demand' : 'Disabled'}
          </span>
        </div>

        {/* Expandable Rendered Markdown Drawer */}
        <AnimatePresence initial={false}>
          {isExpanded && (
            <motion.div
              key="expanded"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden mt-3 pt-3 border-t border-[var(--border-subtle)]"
            >
              <div className="p-3.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] max-h-[380px] overflow-y-auto text-xs">
                <MarkdownRenderer content={parsed.body} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {skills.length > 0 && (
        <div className="space-y-3">
          {/* Top Bar: Search Input + Status Pills + View Mode Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={installedSearch}
                onChange={(e) => onInstalledSearchChange(e.target.value)}
                placeholder={`Search ${skills.length} installed skills by name or keyword...`}
                className="w-full pl-9 pr-8 py-2 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)] transition-colors"
              />
              {installedSearch && (
                <button
                  type="button"
                  onClick={() => onInstalledSearchChange('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {/* Status Filter */}
              <div className="inline-flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] shrink-0">
                {(
                  [
                    { id: 'all', label: `All (${skills.length})` },
                    { id: 'enabled', label: `Enabled (${enabledCount})` },
                    { id: 'paused', label: `Paused (${pausedCount})` },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onStatusFilterChange(opt.id)}
                    className={`px-2.5 py-1 text-[11px] rounded-[calc(var(--radius-sm)-2px)] transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                      statusFilter === opt.id
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium shadow-xs'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* View Mode Toggle (Grouped vs Flat Grid) */}
              <div className="inline-flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] shrink-0">
                <button
                  type="button"
                  onClick={() => setViewMode('grouped')}
                  title="Group skills by repository source"
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] rounded-[calc(var(--radius-sm)-2px)] transition-colors cursor-pointer ${
                    viewMode === 'grouped'
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Layers className="w-3 h-3" />
                  <span>Grouped</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  title="Show all skills in flat grid"
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] rounded-[calc(var(--radius-sm)-2px)] transition-colors cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <LayoutGrid className="w-3 h-3" />
                  <span>Grid</span>
                </button>
              </div>
            </div>
          </div>

          {/* Source Group Chips Filter */}
          {sourceStats.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
              <span className="text-[11px] text-[var(--text-muted)] uppercase tracking-wider font-mono mr-1 shrink-0">
                Source:
              </span>
              <button
                type="button"
                onClick={() => setSourceFilter('all')}
                className={`px-2.5 py-1 rounded-[var(--radius-sm)] border text-[11px] font-mono transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                  sourceFilter === 'all'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                }`}
              >
                All Sources ({skills.length})
              </button>
              {sourceStats.map(([src, count]) => {
                const isSelected = sourceFilter === src;
                const isGithub = src.includes('/') && !src.startsWith('antigravity');
                return (
                  <button
                    key={src}
                    type="button"
                    onClick={() => setSourceFilter(isSelected ? 'all' : src)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-sm)] border text-[11px] font-mono transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                      isSelected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {isGithub ? (
                      <GitHubMark className="w-2.5 h-2.5 shrink-0" />
                    ) : (
                      <Package className="w-2.5 h-2.5 shrink-0" />
                    )}
                    <span>{src}</span>
                    <span className="opacity-60 tabular-nums">({count})</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Empty State */}
      {skills.length === 0 ? (
        <div className="p-8 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-3">
          <Sparkles className="w-6 h-6 text-[var(--accent)] mx-auto" />
          <div>
            <div className="text-sm font-medium text-[var(--text-primary)]">
              No skill presets installed yet
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              Browse community skills from <code className="font-mono">skills.sh</code>, upload a{' '}
              <code className="font-mono">SKILL.md</code>, or write custom rules.
            </p>
          </div>
          <button
            type="button"
            onClick={onBrowseMarketplace}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
          >
            <Store className="w-3.5 h-3.5" />
            <span>Browse skills.sh Marketplace</span>
          </button>
        </div>
      ) : visibleSkills.length === 0 ? (
        <div className="p-6 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-2 text-xs text-[var(--text-muted)]">
          <div>
            No installed skills match your current search/filter
            {installedSearch ? ` “${installedSearch}”` : ''}
            {statusFilter !== 'all' ? ` (${statusFilter})` : ''}
            {sourceFilter !== 'all' ? ` [${sourceFilter}]` : ''}.
          </div>
          <button
            type="button"
            onClick={() => {
              onInstalledSearchChange('');
              onStatusFilterChange('all');
              setSourceFilter('all');
            }}
            className="text-[var(--accent)] hover:underline cursor-pointer"
          >
            Reset all filters
          </button>
        </div>
      ) : viewMode === 'grouped' ? (
        /* GROUPED VIEW */
        <div className="space-y-6">
          {groupedSkills.map(([sourceName, groupItems]) => {
            const isGithub =
              sourceName.includes('/') && !sourceName.startsWith('antigravity');
            const groupEnabled = groupItems.filter((s) => s.enabled).length;

            return (
              <div key={sourceName} className="space-y-3">
                {/* Group Header Banner */}
                <div className="flex items-center justify-between gap-3 pb-2 border-b border-[var(--border-subtle)]">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-6 h-6 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                      {isGithub ? (
                        <GitHubMark className="w-3.5 h-3.5 text-[var(--text-primary)]" />
                      ) : (
                        <Package className="w-3.5 h-3.5 text-[var(--accent)]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold font-mono text-[var(--text-primary)] truncate">
                          {sourceName}
                        </span>
                        <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                          ({groupItems.length} skills · {groupEnabled} active)
                        </span>
                        {isGithub && (
                          <a
                            href={`https://github.com/${sourceName}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors"
                          >
                            <span>github</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Grid of cards for this group */}
                <div
                  className={`grid grid-cols-1 ${
                    hasRightPane ? 'md:grid-cols-2' : 'md:grid-cols-2 xl:grid-cols-3'
                  } gap-3.5 items-stretch`}
                >
                  {groupItems.map(renderSkillCard)}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* FLAT GRID VIEW */
        <div
          className={`grid grid-cols-1 ${
            hasRightPane ? 'md:grid-cols-2' : 'md:grid-cols-2 xl:grid-cols-3'
          } gap-3.5 items-stretch`}
        >
          {visibleSkills.map(renderSkillCard)}
        </div>
      )}
    </div>
  );
};
