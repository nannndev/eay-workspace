import React, { useEffect, useMemo, useState } from 'react';
import { Check, Loader2, RotateCcw, Save, SlidersHorizontal } from 'lucide-react';
import {
  ExecutionMode,
  GatewayMcpServer,
  GatewayModel,
  GatewayProject,
  GatewaySkill,
  ReasoningEffort,
  WorkspaceMode,
} from '../../types/gateway';
import { CustomSelect } from '../ui/CustomSelect';
import {
  EXECUTION_MODE_OPTIONS,
  WORKSPACE_MODE_OPTIONS,
} from '../../lib/workspace/executionModes';
import {
  cleanProjectDefaults,
  extractProjectDefaults,
  ProjectDefaults,
  ProjectSkillsMode,
} from './projectDefaults';

interface ProjectDefaultsTabProps {
  project: GatewayProject;
  models: GatewayModel[];
  skills: GatewaySkill[];
  mcpServers: GatewayMcpServer[];
  onSaveDefaults: (defaults: ProjectDefaults) => Promise<void>;
  onNotify: (message: string, kind?: 'success' | 'error') => void;
}


const REASONING_OPTIONS: Array<{ value: ReasoningEffort | ''; label: string }> = [
  { value: '', label: 'Inherit workspace default' },
  { value: 'off', label: 'Off' },
  { value: 'minimal', label: 'Minimal' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

const EXECUTION_OPTIONS: Array<{ value: ExecutionMode | ''; label: string; hint: string }> = [
  { value: '', label: 'Inherit workspace default', hint: 'Uses current global approval policy' },
  { value: 'full_auto', label: 'Full Auto', hint: 'Run read & write tools without prompts' },
  { value: 'ask_writes', label: 'Ask on Writes', hint: 'Auto-approve reads, confirm file writes & shell' },
  { value: 'manual', label: 'Manual Approval', hint: 'Confirm every tool execution' },
  { value: 'read_only', label: 'Read Only', hint: 'Allow inspection tools only' },
  { value: 'no_tools', label: 'No Tools', hint: 'Pure text conversation without tools' },
];

const SKILLS_MODE_OPTIONS: Array<{ value: ProjectSkillsMode; label: string }> = [
  { value: 'inherit', label: 'Inherit' },
  { value: 'auto', label: 'Auto-match all' },
  { value: 'custom', label: 'Selected skills' },
  { value: 'none', label: 'Disabled' },
];

export const ProjectDefaultsTab: React.FC<ProjectDefaultsTabProps> = ({
  project,
  models,
  skills,
  mcpServers,
  onSaveDefaults,
  onNotify,
}) => {
  const initialDefaults = useMemo(() => extractProjectDefaults(project), [project]);
  const [draft, setDraft] = useState<ProjectDefaults>(initialDefaults);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(initialDefaults);
  }, [project.id, initialDefaults]);

  const isDirty = useMemo(
    () =>
      JSON.stringify(cleanProjectDefaults(draft)) !==
      JSON.stringify(cleanProjectDefaults(initialDefaults)),
    [draft, initialDefaults]
  );

  const toggleSkill = (name: string) => {
    setDraft((prev) => {
      const current = new Set(prev.skills || []);
      if (current.has(name)) current.delete(name);
      else current.add(name);
      return { ...prev, skillsMode: 'custom', skills: Array.from(current) };
    });
  };

  const toggleMcp = (name: string) => {
    setDraft((prev) => {
      const current = new Set(prev.mcpServers || []);
      if (current.has(name)) current.delete(name);
      else current.add(name);
      return { ...prev, mcpServers: Array.from(current) };
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveDefaults(cleanProjectDefaults(draft));
      onNotify('Project defaults saved. New chats in this project will use these settings.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save defaults.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const enabledModelIds = useMemo(() => {
    const ids = models.filter((m) => m.enabled !== false).map((m) => m.id);
    if (draft.model && !ids.includes(draft.model)) {
      ids.unshift(draft.model);
    }
    return ids;
  }, [models, draft.model]);

  return (
    <div className="space-y-6">
      <section className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[var(--border-subtle)]">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              New Chat Defaults
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Automatically applied whenever you start a new session inside <span className="text-[var(--text-secondary)]">{project.name}</span>.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isDirty && (
              <button
                type="button"
                onClick={() => setDraft(initialDefaults)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            )}
            <button
              type="button"
              onClick={handleSave}
              disabled={!isDirty || saving}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed transition-opacity cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              Save Defaults
            </button>
          </div>
        </div>

        <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Default Mode */}
          <div className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Workspace Mode
            </span>
            <CustomSelect
              ariaLabel="Default workspace mode"
              value={draft.mode || ''}
              onChange={(val) =>
                setDraft((prev) => ({
                  ...prev,
                  mode: (val || undefined) as WorkspaceMode | undefined,
                }))
              }
              options={[
                {
                  value: '',
                  label: 'Inherit workspace default',
                  icon: <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />,
                },
                ...WORKSPACE_MODE_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  return {
                    value: opt.value,
                    label: opt.label,
                    sublabel: opt.description,
                    icon: <Icon className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />,
                  };
                }),
              ]}
            />
          </div>

          {/* Default Model */}
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Default Model / Route
            </span>
            <select
              aria-label="Default model"
              value={draft.model || ''}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  model: e.target.value || undefined,
                }))
              }
              className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] focus:border-[var(--accent)] focus:outline-none text-[var(--text-primary)]"
            >
              <option value="">Inherit workspace default</option>
              <option value="auto">auto</option>
              {enabledModelIds
                .filter((id) => id !== 'auto')
                .map((id) => (
                  <option key={id} value={id}>
                    {id}
                  </option>
                ))}
            </select>
          </label>

          {/* Reasoning Effort */}
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Reasoning / Thinking Effort
            </span>
            <select
              aria-label="Default reasoning effort"
              value={draft.reasoningEffort || ''}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  reasoningEffort: (e.target.value || undefined) as ReasoningEffort | undefined,
                }))
              }
              className="w-full px-3 py-2 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] focus:border-[var(--accent)] focus:outline-none text-[var(--text-primary)]"
            >
              {REASONING_OPTIONS.map((opt) => (
                <option key={opt.label} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          {/* Execution / Approval Mode */}
          <div className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Tool Execution Policy
            </span>
            <CustomSelect
              ariaLabel="Default tool execution policy"
              value={draft.executionMode || ''}
              onChange={(val) =>
                setDraft((prev) => ({
                  ...prev,
                  executionMode: (val || undefined) as ExecutionMode | undefined,
                }))
              }
              options={[
                {
                  value: '',
                  label: 'Inherit workspace default',
                  sublabel: 'Uses current global approval policy',
                  icon: <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />,
                },
                ...EXECUTION_MODE_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  return {
                    value: opt.value,
                    label: opt.label,
                    sublabel: opt.description,
                    icon: <Icon className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />,
                  };
                }),
              ]}
            />
            <p className="text-[11px] text-[var(--text-muted)]">
              {EXECUTION_OPTIONS.find((o) => o.value === (draft.executionMode || ''))?.hint}
            </p>
          </div>

          {/* Live Web Search */}
          <div className="space-y-1.5 md:col-span-2">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Live Web Search
            </span>
            <div className="inline-flex rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5">
              {(
                [
                  { label: 'Inherit', value: undefined },
                  { label: 'Enabled', value: true },
                  { label: 'Disabled', value: false },
                ] as Array<{ label: string; value: boolean | undefined }>
              ).map((opt) => {
                const active = draft.webSearch === opt.value;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, webSearch: opt.value }))}
                    className={`px-3 py-1 text-xs rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium shadow-xs'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Default Skills */}
      <section className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Default Skills</h3>
            <p className="text-xs text-[var(--text-muted)]">
              Choose which gateway skills are pre-attached to new threads in this project.
            </p>
          </div>
          <div className="inline-flex rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5">
            {SKILLS_MODE_OPTIONS.map((opt) => {
              const currentMode: ProjectSkillsMode = draft.skillsMode || 'inherit';
              const active = currentMode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      skillsMode: opt.value,
                    }))
                  }
                  className={`px-2.5 py-1 text-xs rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {(draft.skillsMode || 'inherit') === 'custom' && (
          <div className="pt-2 border-t border-[var(--border-subtle)]">
            {skills.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                No gateway skills available yet. Create or install skills in the Skills section.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {skills.map((skill) => {
                  const selected = (draft.skills || []).includes(skill.name);
                  return (
                    <button
                      key={skill.name}
                      type="button"
                      onClick={() => toggleSkill(skill.name)}
                      className={`flex items-start gap-2.5 px-3 py-2 text-left rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                        selected
                          ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <span
                        className={`mt-0.5 w-3.5 h-3.5 rounded-[3px] border flex items-center justify-center shrink-0 ${
                          selected
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                            : 'border-[var(--border-strong)]'
                        }`}
                      >
                        {selected && <Check className="w-2.5 h-2.5" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs font-mono truncate">{skill.name}</span>
                        {skill.description && (
                          <span className="block text-[11px] text-[var(--text-muted)] truncate">
                            {skill.description}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Default MCP Servers */}
      <section className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">Default MCP Servers</h3>
          <p className="text-xs text-[var(--text-muted)]">
            Select MCP tool servers to enable automatically when creating chats in this project. Leave unchecked to inherit defaults.
          </p>
        </div>

        {mcpServers.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            No MCP servers configured on this gateway yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {mcpServers.map((server) => {
              const selected = (draft.mcpServers || []).includes(server.name);
              return (
                <button
                  key={server.name}
                  type="button"
                  onClick={() => toggleMcp(server.name)}
                  className={`flex items-center justify-between gap-2 px-3 py-2 text-left rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                    selected
                      ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-3.5 h-3.5 rounded-[3px] border flex items-center justify-center shrink-0 ${
                        selected
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'border-[var(--border-strong)]'
                      }`}
                    >
                      {selected && <Check className="w-2.5 h-2.5" />}
                    </span>
                    <span className="text-xs font-mono truncate">{server.name}</span>
                  </div>
                  <span className="text-[10px] font-mono text-[var(--text-muted)] shrink-0">
                    {server.transport}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
