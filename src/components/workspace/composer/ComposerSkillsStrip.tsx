import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Sparkles, X } from 'lucide-react';
import { GatewaySkill, WorkspaceSession } from '../../../types/gateway';

interface ComposerSkillsStripProps {
  session: WorkspaceSession;
  enabledSkills: GatewaySkill[];
  inheritedAgentSkills: string[];
  allSkillsActive: boolean;
  onUpdateSession: (updater: (prev: WorkspaceSession) => WorkspaceSession) => void;
  onOpenContextMenu: () => void;
  /** Narrow split pane: icon-only label and a "+" picker so the strip stays on one line. */
  compact?: boolean;
}

export const ComposerSkillsStrip: React.FC<ComposerSkillsStripProps> = ({
  session,
  enabledSkills,
  inheritedAgentSkills,
  allSkillsActive,
  onUpdateSession,
  onOpenContextMenu,
  compact = false,
}) => {
  const [agentSkillsExpanded, setAgentSkillsExpanded] = useState(false);

  const pinnedSessionSkills = session.skills.filter(
    (sk) => sk !== '*' && sk !== 'none' && sk !== '-' && !inheritedAgentSkills.includes(sk)
  );

  if (
    enabledSkills.length === 0 &&
    inheritedAgentSkills.length === 0 &&
    pinnedSessionSkills.length === 0
  ) {
    return null;
  }

  const hasAgentSkills = inheritedAgentSkills.length > 0;
  // When an agent already carries its own curated skills, don't duplicate an extra "Auto (N)" pill
  // unless the user hasn't picked an agent (single-model mode).
  const showAutoPill = !hasAgentSkills && enabledSkills.length > 0;

  return (
    <div className="mb-2 space-y-1.5 text-[11px]">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] mr-0.5">
          <Sparkles className="w-3 h-3 text-[var(--accent)]" />
          {!compact && <span>Skills</span>}
        </span>

        {/* Compact collapsible summary for inherited agent skills */}
        {hasAgentSkills && (
          <button
            type="button"
            onClick={() => setAgentSkillsExpanded((v) => !v)}
            title={`Inherited from ${session.model} — click to ${agentSkillsExpanded ? 'collapse' : 'inspect'}`}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-[10.5px] bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent)]/60 transition-colors cursor-pointer"
          >
            <span>
              Agent ({inheritedAgentSkills.length})
            </span>
            {agentSkillsExpanded ? (
              <ChevronDown className="w-2.5 h-2.5 text-[var(--text-muted)]" />
            ) : (
              <ChevronRight className="w-2.5 h-2.5 text-[var(--text-muted)]" />
            )}
          </button>
        )}

        {/* Auto-discoverable enabled skills (single-model mode) */}
        {showAutoPill && allSkillsActive && (
          <span
            title="All enabled skills in the Skills tab are automatically discoverable on-demand by the agent"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-[10.5px] bg-[var(--accent-soft)] border border-[var(--accent)]/40 text-[var(--text-primary)]"
          >
            <span>{compact ? `Auto ${enabledSkills.length}` : `Auto (${enabledSkills.length} enabled)`}</span>
            <button
              type="button"
              aria-label="Disable auto skills for this session"
              onClick={() =>
                onUpdateSession((prev) => ({
                  ...prev,
                  skills: ['none', ...prev.skills.filter((k) => k !== '*' && k !== 'none')],
                }))
              }
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-2.5 h-2.5" />
            </button>
          </span>
        )}

        {/* Manually pinned session skills */}
        {pinnedSessionSkills.map((sk) => (
          <span
            key={`sess-sk-${sk}`}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-[10.5px] bg-[var(--bg-elevated)] border border-[var(--accent)]/60 text-[var(--text-primary)]"
          >
            <span>@{sk}</span>
            <button
              type="button"
              aria-label={`Remove skill ${sk}`}
              onClick={() =>
                onUpdateSession((prev) => ({
                  ...prev,
                  skills: prev.skills.filter((k) => k !== sk),
                }))
              }
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-2.5 h-2.5" />
            </button>
          </span>
        ))}

        {/* Quick 1-click toggle when auto-skills were turned off (single-model mode) */}
        {showAutoPill && !allSkillsActive && (
          <button
            type="button"
            onClick={() =>
              onUpdateSession((prev) => ({
                ...prev,
                skills: ['*', ...prev.skills.filter((k) => k !== 'none' && k !== '-' && k !== '*')],
              }))
            }
            title={`Enable auto-discovery for all ${enabledSkills.length} enabled gateway skills`}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-[10.5px] border border-dashed border-[var(--border-strong)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors cursor-pointer"
          >
            <span>+ Enable auto ({enabledSkills.length})</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenContextMenu}
          title="Pick skills (or type @ in the prompt)"
          aria-label="Pick skills"
          className="text-[10.5px] font-mono text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors cursor-pointer px-1"
        >
          {compact ? '+' : 'Pick / @skill…'}
        </button>
      </div>

      {/* Expandable read-only preview of inherited agent skills */}
      {hasAgentSkills && agentSkillsExpanded && (
        <div className="max-h-24 overflow-y-auto flex flex-wrap gap-1 p-1.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)]/80 border border-[var(--border-subtle)]">
          {inheritedAgentSkills.map((sk) => (
            <span
              key={`agent-sk-${sk}`}
              title={`Inherited from ${session.model}`}
              className="inline-flex items-center px-1.5 py-0.5 rounded font-mono text-[10px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-secondary)]"
            >
              +{sk}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
