import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Eye, Pencil, Search, Sparkles, Store, Trash2, X } from 'lucide-react';
import { GatewaySkill } from '../../types/gateway';
import { MarkdownRenderer } from '../ui/MarkdownRenderer';
import { estimateTokens, parseSkillMarkdown } from './skillsHelpers';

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
  const enabledCount = skills.filter((s) => s.enabled).length;
  const pausedCount = skills.length - enabledCount;

  return (
    <div className="space-y-3">
      {skills.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={installedSearch}
              onChange={(e) => onInstalledSearchChange(e.target.value)}
              placeholder="Filter installed skills..."
              className="w-full pl-9 pr-8 py-2 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)] transition-colors"
            />
            {installedSearch && (
              <button
                type="button"
                onClick={() => onInstalledSearchChange('')}
                aria-label="Clear installed skills filter"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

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
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {skills.length === 0 ? (
        <div className="p-8 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-3">
          <Sparkles className="w-6 h-6 text-[var(--accent)] mx-auto" />
          <div>
            <div className="text-sm font-medium text-[var(--text-primary)]">
              No skill presets installed yet
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              Browse community skills from{' '}
              <code className="font-mono">skills.sh</code>, upload a{' '}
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
      ) : filteredInstalled.length === 0 ? (
        <div className="p-6 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-2 text-xs text-[var(--text-muted)]">
          <div>
            No installed skills match
            {installedSearch ? ` “${installedSearch}”` : ''}
            {statusFilter !== 'all' ? ` (${statusFilter})` : ''}.
          </div>
          {(installedSearch || statusFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                onInstalledSearchChange('');
                onStatusFilterChange('all');
              }}
              className="text-[var(--accent)] hover:underline cursor-pointer"
            >
              Reset filters
            </button>
          )}
        </div>
      ) : (
        <div
          className={`grid grid-cols-1 ${
            hasRightPane ? '' : 'md:grid-cols-2'
          } gap-3 items-start`}
        >
          {filteredInstalled.map((sk) => {
            const parsed = parseSkillMarkdown(sk.prompt);
            const isExpanded = expandedSkillName === sk.name;
            const isEditing = editingSkillName === sk.name && skillFormOpen;
            const tokens = estimateTokens(sk.prompt);
            return (
              <div
                key={sk.name}
                className={`p-4 rounded-[var(--radius-base)] border bg-[var(--bg-surface)] space-y-2.5 transition-colors ${
                  isExpanded && !hasRightPane ? 'md:col-span-2' : ''
                } ${
                  isEditing
                    ? 'border-[var(--accent)]'
                    : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          sk.enabled ? 'bg-emerald-400' : 'bg-[var(--text-muted)]/45'
                        }`}
                      />
                      <span className="text-sm font-semibold font-mono text-[var(--text-primary)]">
                        +{sk.name}
                      </span>
                      <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                        · ~{tokens.toLocaleString()} tok
                      </span>
                    </div>
                    {(sk.description || parsed.description) && (
                      <div className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                        {sk.description || parsed.description}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleExpand(isExpanded ? null : sk.name)}
                      title={isExpanded ? 'Hide markdown preview' : 'Preview rendered markdown'}
                      className={`inline-flex items-center gap-1 px-2 py-1 text-xs rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                        isExpanded
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <Eye className="w-3 h-3" />
                      <span>{isExpanded ? 'Hide' : 'Preview'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onToggleSkill(sk)}
                      className={`px-2.5 py-1 text-xs rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                        sk.enabled
                          ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {sk.enabled ? 'Enabled' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditSkill(sk)}
                      aria-label={`Edit skill ${sk.name}`}
                      title="Edit skill"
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

                <AnimatePresence initial={false}>
                  {isExpanded ? (
                    <motion.div
                      key="expanded"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="p-3.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] max-h-[420px] overflow-y-auto text-xs">
                        <MarkdownRenderer content={parsed.body} />
                      </div>
                    </motion.div>
                  ) : (
                    <p className="text-[11px] font-mono text-[var(--text-muted)] line-clamp-2 m-0 pl-2.5 border-l border-[var(--border-subtle)] leading-relaxed">
                      {parsed.body}
                    </p>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
