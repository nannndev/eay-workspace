import React from 'react';
import { Sparkles, X } from 'lucide-react';
import { GatewaySkill, WorkspaceSession } from '../../types/gateway';

interface ComposerSkillsStripProps {
  session: WorkspaceSession;
  enabledSkills: GatewaySkill[];
  inheritedAgentSkills: string[];
  allSkillsActive: boolean;
  onUpdateSession: (updater: (prev: WorkspaceSession) => WorkspaceSession) => void;
  onOpenContextMenu: () => void;
}

export const ComposerSkillsStrip: React.FC<ComposerSkillsStripProps> = ({
  session,
  enabledSkills,
  inheritedAgentSkills,
  allSkillsActive,
  onUpdateSession,
  onOpenContextMenu,
}) => {
  if (
    enabledSkills.length === 0 &&
    inheritedAgentSkills.length === 0 &&
    session.skills.length === 0
  ) {
    return null;
  }

  return (
    <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[11px]">
      <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] mr-0.5">
        <Sparkles className="w-3 h-3 text-[var(--accent)]" />
        <span>Skills</span>
      </span>

      {/* Inherited skills from selected agent */}
      {inheritedAgentSkills.map((sk) => (
        <span
          key={`agent-sk-${sk}`}
          title={`Inherited from ${session.model}`}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-[10.5px] bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[var(--text-secondary)]"
        >
          <span>+{sk}</span>
          <span className="text-[9px] text-[var(--text-muted)]">agent</span>
        </span>
      ))}

      {/* Auto-discoverable enabled skills + pinned skills */}
      {allSkillsActive && enabledSkills.length > 0 && (
        <span
          title="All enabled skills in the Skills tab are automatically discoverable on-demand by the agent"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-[10.5px] bg-[var(--accent-soft)] border border-[var(--accent)]/40 text-[var(--text-primary)]"
        >
          <span>Auto ({enabledSkills.length} enabled)</span>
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

      {session.skills
        .filter((sk) => sk !== '*' && sk !== 'none' && sk !== '-' && !inheritedAgentSkills.includes(sk))
        .map((sk) => (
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

      {/* Quick 1-click toggle when auto-skills were turned off */}
      {!allSkillsActive && enabledSkills.length > 0 && (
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
        className="text-[10.5px] font-mono text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors cursor-pointer px-1"
      >
        Pick / @skill…
      </button>
    </div>
  );
};
