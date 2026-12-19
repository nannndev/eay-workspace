import React from 'react';
import { GatewaySkill } from '../../../types/gateway';

interface AgentProfileFormSkillsSectionProps {
  skills: GatewaySkill[];
  agentSkills: string[];
  setAgentSkills: React.Dispatch<React.SetStateAction<string[]>>;
  onManageSkills: () => void;
}

/** Attached skills picker of the agent form. */
export const AgentProfileFormSkillsSection: React.FC<AgentProfileFormSkillsSectionProps> = ({
  skills,
  agentSkills,
  setAgentSkills,
  onManageSkills,
}) => (
  <div>
    <div className="flex items-center justify-between mb-1.5">
      <span className="text-[11px] text-[var(--text-secondary)]">
        Attached Skills (<code className="font-mono">x-eay-skills</code>)
      </span>
      <div className="flex items-center gap-2">
        {skills.length > 0 && (
          <button
            type="button"
            onClick={() =>
              setAgentSkills((prev) =>
                prev.length === skills.length ? [] : skills.map((s) => s.name)
              )
            }
            className="text-[10px] font-mono text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {agentSkills.length === skills.length ? 'Clear all' : 'Select all'}
          </button>
        )}
        <button
          type="button"
          onClick={onManageSkills}
          className="text-[10px] font-mono text-[var(--accent)] hover:underline cursor-pointer"
        >
          + Manage Skills
        </button>
      </div>
    </div>
    {skills.length === 0 ? (
      <div className="px-3 py-2 rounded-[var(--radius-sm)] border border-dashed border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)] flex items-center justify-between">
        <span>No skill presets created yet.</span>
        <button
          type="button"
          onClick={onManageSkills}
          className="text-[var(--accent)] font-mono hover:underline cursor-pointer"
        >
          Create or import SKILL.md →
        </button>
      </div>
    ) : (
      <div className="flex flex-wrap gap-1.5">
        {skills.map((sk) => {
          const selected = agentSkills.includes(sk.name);
          return (
            <button
              key={sk.name}
              type="button"
              title={sk.description || sk.prompt.slice(0, 120)}
              onClick={() =>
                setAgentSkills((prev) =>
                  selected ? prev.filter((x) => x !== sk.name) : [...prev, sk.name]
                )
              }
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                selected
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>+{sk.name}</span>
              {!sk.enabled && <span className="text-[9px] text-[var(--text-muted)]">(paused)</span>}
            </button>
          );
        })}
      </div>
    )}
  </div>
);
