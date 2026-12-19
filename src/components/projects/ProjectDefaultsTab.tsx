import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Brain,
  Check,
  Gauge,
  Loader2,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import {
  ExecutionMode,
  GatewayAgent,
  GatewayMcpServer,
  GatewayModel,
  GatewayProject,
  GatewaySkill,
  ReasoningEffort,
  WorkspaceMode,
} from '../../types/gateway';
import { CustomSelect } from '../ui/CustomSelect';
import {
  buildModelOptions,
  ComposerModelPicker,
} from '../workspace/composer/ComposerModelPicker';
import {
  EXECUTION_MODE_OPTIONS,
  getExecutionModeMeta,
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
  combos?: Record<string, string[]>;
  agents?: GatewayAgent[];
  skills: GatewaySkill[];
  mcpServers: GatewayMcpServer[];
  onSaveDefaults: (defaults: ProjectDefaults) => Promise<void>;
  onNotify: (message: string, kind?: 'success' | 'error') => void;
}

const REASONING_OPTIONS: Array<{
  value: ReasoningEffort | '';
  label: string;
  sublabel: string;
  icon: React.ReactNode;
}> = [
  {
    value: '',
    label: 'Inherit workspace default',
    sublabel: 'Use current global thinking effort',
    icon: <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />,
  },
  {
    value: 'off',
    label: 'Off',
    sublabel: 'Disable extended thinking for fastest responses',
    icon: <Ban className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />,
  },
  {
    value: 'minimal',
    label: 'Minimal',
    sublabel: 'Light reasoning budget for simple lookups',
    icon: <Gauge className="w-3.5 h-3.5 text-[var(--accent)] opacity-60 shrink-0" />,
  },
  {
    value: 'low',
    label: 'Low',
    sublabel: 'Quick structured reasoning for everyday tasks',
    icon: <Gauge className="w-3.5 h-3.5 text-[var(--accent)] opacity-80 shrink-0" />,
  },
  {
    value: 'medium',
    label: 'Medium',
    sublabel: 'Balanced reasoning depth and speed',
    icon: <Brain className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />,
  },
  {
    value: 'high',
    label: 'High',
    sublabel: 'Deep multi-step reasoning for complex architecture',
    icon: <Sparkles className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />,
  },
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
  combos = {},
  agents = [],
  skills,
  mcpServers,
  onSaveDefaults,
  onNotify,
}) => {
  const initialDefaults = useMemo(() => extractProjectDefaults(project), [project]);
  const [draft, setDraft] = useState<ProjectDefaults>(initialDefaults);
  const [saving, setSaving] = useState(false);
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [modelSearch, setModelSearch] = useState('');

  useEffect(() => {
    setDraft(initialDefaults);
    setModelPickerOpen(false);
    setModelSearch('');
  }, [project.id, initialDefaults]);

  const isDirty = useMemo(
    () =>
      JSON.stringify(cleanProjectDefaults(draft)) !==
      JSON.stringify(cleanProjectDefaults(initialDefaults)),
    [draft, initialDefaults]
  );

  const modelOptions = useMemo(() => {
    const base = buildModelOptions(models, combos, agents, modelSearch);
    if (
      draft.model &&
      !modelSearch.trim() &&
      !base.some((o) => o.id === draft.model)
    ) {
      return [
        { id: draft.model, group: 'Saved', label: draft.model },
        ...base,
      ];
    }
    return base;
  }, [models, combos, agents, modelSearch, draft.model]);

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

  const executionHint = draft.executionMode
    ? getExecutionModeMeta(draft.executionMode).description
    : 'Uses current global approval policy';

  return (
    <div className="space-y-6">
      <section className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[var(--border-subtle)]">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              New Chat Defaults
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Automatically applied whenever you start a new session inside{' '}
              <span className="text-[var(--text-secondary)]">{project.name}</span>.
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
                  sublabel: 'Use current global workspace mode',
                  icon: (
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                  ),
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

          {/* Default Model (reuses ComposerModelPicker) */}
          <div className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Default Model / Route
            </span>
            <ComposerModelPicker
              ariaLabel="Default model"
              fullWidth
              direction="down"
              currentModel={draft.model || ''}
              isOpen={modelPickerOpen}
              modelSearch={modelSearch}
              modelOptions={modelOptions}
              inheritOption={{
                label: 'Inherit workspace default',
                sublabel: 'Use current global model or route',
              }}
              onToggle={() => setModelPickerOpen((v) => !v)}
              onClose={() => {
                setModelPickerOpen(false);
                setModelSearch('');
              }}
              onSearchChange={setModelSearch}
              onSelectModel={(modelId) => {
                setDraft((prev) => ({
                  ...prev,
                  model: modelId || undefined,
                }));
                setModelPickerOpen(false);
                setModelSearch('');
              }}
            />
          </div>

          {/* Reasoning Effort */}
          <div className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Reasoning / Thinking Effort
            </span>
            <CustomSelect
              ariaLabel="Default reasoning effort"
              value={draft.reasoningEffort || ''}
              onChange={(val) =>
                setDraft((prev) => ({
                  ...prev,
                  reasoningEffort: (val || undefined) as ReasoningEffort | undefined,
                }))
              }
              options={REASONING_OPTIONS}
            />
          </div>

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
                  icon: (
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                  ),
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
            <p className="text-[11px] text-[var(--text-muted)]">{executionHint}</p>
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
