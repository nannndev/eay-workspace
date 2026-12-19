import React from 'react';
import { ParsedAgentPackResult } from '../../lib/agents/agentBundle';

interface AgentPackModalImportSelectionProps {
  parsedImport: { result: ParsedAgentPackResult | null; error: string | null };
  selectedImportAgents: Set<string>;
  setSelectedImportAgents: React.Dispatch<React.SetStateAction<Set<string>>>;
  selectedImportSkills: Set<string>;
  setSelectedImportSkills: React.Dispatch<React.SetStateAction<Set<string>>>;
  existingAgentNames: Set<string>;
  existingSkillNames: Set<string>;
}

/** Parsed pack summary, warnings and the selectable agent/skill lists in the import tab. */
export const AgentPackModalImportSelection: React.FC<AgentPackModalImportSelectionProps> = ({
  parsedImport,
  selectedImportAgents,
  setSelectedImportAgents,
  selectedImportSkills,
  setSelectedImportSkills,
  existingAgentNames,
  existingSkillNames,
}) => {
  if (!parsedImport.result) return null;
  return (
  <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
      <span className="font-mono text-[var(--text-secondary)]">
        Detected:{' '}
        <span className="text-[var(--accent)] font-semibold">
          {parsedImport.result.detectedFormat}
        </span>
      </span>
      <span className="text-[11px] font-mono text-[var(--text-muted)]">
        {parsedImport.result.agents.length} agent
        {parsedImport.result.agents.length === 1 ? '' : 's'} ·{' '}
        {parsedImport.result.skills.length} skill
        {parsedImport.result.skills.length === 1 ? '' : 's'} ready
      </span>
    </div>

    {parsedImport.result.warnings.length > 0 && (
      <div className="px-3 py-2 rounded-[var(--radius-sm)] bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-300 space-y-0.5">
        {parsedImport.result.warnings.map((w, i) => (
          <div key={i}>• {w}</div>
        ))}
      </div>
    )}

    {/* Selectable Agents */}
    {parsedImport.result.agents.length > 0 && (
      <div className="space-y-1.5">
        <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
          Agents ({selectedImportAgents.size}/{parsedImport.result.agents.length})
        </div>
        <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
          {parsedImport.result.agents.map((ag) => {
            const checked = selectedImportAgents.has(ag.name);
            const isUpdate = existingAgentNames.has(ag.name.toLowerCase());
            return (
              <label
                key={ag.name}
                className="flex items-start justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] cursor-pointer hover:border-[var(--border-strong)]"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setSelectedImportAgents((prev) => {
                        const next = new Set(prev);
                        if (next.has(ag.name)) next.delete(ag.name);
                        else next.add(ag.name);
                        return next;
                      })
                    }
                    className="mt-0.5 accent-[var(--accent)]"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-mono font-semibold text-[var(--text-primary)] break-all" title={ag.model}>
                      agent/{ag.name}{' '}
                      <span className="font-normal text-[var(--text-muted)]">
                        · {ag.model}
                      </span>
                    </div>
                    {ag.description && (
                      <div className="text-[11px] text-[var(--text-muted)] truncate">
                        {ag.description}
                      </div>
                    )}
                  </div>
                </div>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono shrink-0 ${
                    isUpdate
                      ? 'bg-amber-500/15 text-amber-300'
                      : 'bg-emerald-500/15 text-emerald-400'
                  }`}
                >
                  {isUpdate ? 'UPDATE' : 'NEW'}
                </span>
              </label>
            );
          })}
        </div>
      </div>
    )}

    {/* Selectable Skills */}
    {parsedImport.result.skills.length > 0 && (
      <div className="space-y-1.5">
        <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
          Skills ({selectedImportSkills.size}/{parsedImport.result.skills.length})
        </div>
        <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
          {parsedImport.result.skills.map((sk) => {
            const checked = selectedImportSkills.has(sk.name);
            const isUpdate = existingSkillNames.has(sk.name.toLowerCase());
            return (
              <label
                key={sk.name}
                className="flex items-start justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] cursor-pointer hover:border-[var(--border-strong)]"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setSelectedImportSkills((prev) => {
                        const next = new Set(prev);
                        if (next.has(sk.name)) next.delete(sk.name);
                        else next.add(sk.name);
                        return next;
                      })
                    }
                    className="mt-0.5 accent-[var(--accent)]"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-mono font-semibold text-[var(--text-primary)] truncate">
                      +{sk.name}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] truncate">
                      {sk.description || sk.prompt.slice(0, 90)}
                    </div>
                  </div>
                </div>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono shrink-0 ${
                    isUpdate
                      ? 'bg-amber-500/15 text-amber-300'
                      : 'bg-emerald-500/15 text-emerald-400'
                  }`}
                >
                  {isUpdate ? 'UPDATE' : 'NEW'}
                </span>
              </label>
            );
          })}
        </div>
      </div>
    )}
  </div>
  );
};
