import React from 'react';
import { Check, Plus, Search, Sparkles, X } from 'lucide-react';
import { GatewaySkill } from '../../../types/gateway';
import { ProjectTaskDetail, ProjectTaskRecord, UpdateTaskPatch } from '../../../types/tasks';

interface TaskDetailSkillsSectionProps {
  task: ProjectTaskDetail | ProjectTaskRecord;
  onUpdate: (patch: UpdateTaskPatch) => Promise<void>;
  enabledSkills: GatewaySkill[];
  filteredSkills: GatewaySkill[];
  skillsPickerOpen: boolean;
  setSkillsPickerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  skillQuery: string;
  setSkillQuery: React.Dispatch<React.SetStateAction<string>>;
}

/** Attached Skills — full searchable Gateway Skills picker. */
export const TaskDetailSkillsSection: React.FC<TaskDetailSkillsSectionProps> = ({
  task,
  onUpdate,
  enabledSkills,
  filteredSkills,
  skillsPickerOpen,
  setSkillsPickerOpen,
  skillQuery,
  setSkillQuery,
}) => {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          <Sparkles className="w-3 h-3" />
          Skills
          <span className="font-mono normal-case text-[10px] text-[var(--text-muted)]/80">
            ({task.skills.length > 0 ? `${task.skills.length} pinned` : `Auto · ${enabledSkills.length} enabled`})
          </span>
        </span>
        <div className="flex items-center gap-2">
          {task.skills.length > 0 && (
            <button
              type="button"
              onClick={() => onUpdate({ skills: [] })}
              className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
            >
              Reset to Auto
            </button>
          )}
          <button
            type="button"
            onClick={() => setSkillsPickerOpen((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[11px] font-medium border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
          >
            <Plus className="w-3 h-3" />
            {skillsPickerOpen ? 'Done' : 'Browse all'}
          </button>
        </div>
      </div>

      {/* Currently pinned skills (or Auto badge) */}
      <div className="flex flex-wrap items-center gap-1.5">
        {task.skills.length === 0 ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] text-[11.5px] bg-[var(--bg-elevated)]/70 border border-[var(--border-subtle)] text-[var(--text-secondary)]">
            <Sparkles className="w-3 h-3 text-[var(--accent-secondary)]" />
            Auto — all {enabledSkills.length} enabled gateway skills available
          </span>
        ) : (
          task.skills.map((skName) => (
            <span
              key={skName}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[11.5px] bg-[var(--accent-secondary-soft)] border border-[var(--accent-secondary)]/50 text-[var(--text-primary)] font-mono"
            >
              <Sparkles className="w-2.5 h-2.5 text-[var(--accent-secondary)]" />
              {skName}
              <button
                type="button"
                onClick={() =>
                  onUpdate({ skills: task.skills.filter((s) => s !== skName) })
                }
                className="text-[var(--text-muted)] hover:text-[var(--status-err)] ml-0.5"
                aria-label={`Remove skill ${skName}`}
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </span>
          ))
        )}
      </div>

      {/* Searchable dropdown list of all gateway skills */}
      {skillsPickerOpen && (
        <div className="rounded-[9px] border border-[var(--border-strong)] bg-[var(--bg-canvas)] overflow-hidden">
          <div className="flex items-center gap-2 px-2.5 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
            <input
              value={skillQuery}
              onChange={(e) => setSkillQuery(e.target.value)}
              placeholder={`Search ${enabledSkills.length} gateway skills…`}
              className="flex-1 bg-transparent text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              autoFocus
            />
            {skillQuery && (
              <button
                type="button"
                onClick={() => setSkillQuery('')}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
          <div className="max-h-48 overflow-y-auto divide-y divide-[var(--border-subtle)]/50">
            {filteredSkills.length === 0 ? (
              <p className="px-3 py-4 text-center text-[11.5px] text-[var(--text-muted)]">
                No skills match &ldquo;{skillQuery}&rdquo;
              </p>
            ) : (
              filteredSkills.map((sk) => {
                const active = task.skills.includes(sk.name);
                return (
                  <button
                    key={sk.name}
                    type="button"
                    onClick={() => {
                      const next = active
                        ? task.skills.filter((s) => s !== sk.name)
                        : [...task.skills, sk.name];
                      onUpdate({ skills: next });
                    }}
                    className={`w-full flex items-start justify-between gap-2 px-3 py-2 text-left transition-colors ${
                      active
                        ? 'bg-[var(--accent-secondary-soft)]/60 text-[var(--text-primary)]'
                        : 'hover:bg-[var(--bg-hover)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[12px] font-mono font-medium text-[var(--text-primary)] truncate">
                        @{sk.name}
                      </div>
                      {sk.description && (
                        <div className="text-[11px] text-[var(--text-muted)] line-clamp-1">
                          {sk.description}
                        </div>
                      )}
                    </div>
                    <span
                      className={`mt-0.5 w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-[var(--accent-secondary)] border-[var(--accent-secondary)] text-[#052e16]'
                          : 'border-[var(--border-strong)] bg-[var(--bg-surface)]'
                      }`}
                    >
                      {active && <Check className="w-3 h-3 stroke-[2.5]" />}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
