import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Check,
  Cpu,
  FileCode2,
  FolderGit2,
  GitBranch,
  Link2,
  ListTree,
  Loader2,
  MessageSquareQuote,
  SlidersHorizontal,
  Sparkles,
  UserMinus,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { GatewayAgent, GatewayModel, GatewaySkill, GatewayTeam } from '../../types/gateway';
import {
  CreateTaskInput,
  GenerateTasksPayload,
  TASK_PRIORITY_META,
  TaskAssigneeKind,
  TaskPriority,
} from '../../types/tasks';
import { useWorkspaceAiSettings } from '../../lib/workspace/aiSettings';
import { CustomSelect, SelectOption } from '../ui/CustomSelect';
import { TaskPriorityBars } from './TaskPrimitives';

interface AiTaskGeneratorModalProps {
  open: boolean;
  skills: GatewaySkill[];
  agents: GatewayAgent[];
  teams: GatewayTeam[];
  models: GatewayModel[];
  combos: Record<string, unknown>;
  repoNames: string[];
  isGenerating: boolean;
  onClose: () => void;
  onGenerate: (payload: GenerateTasksPayload) => Promise<CreateTaskInput[]>;
  onConfirmBatch: (selected: CreateTaskInput[]) => Promise<void>;
}

const STANDARD_PLANNING_SKILLS: Array<{
  name: string;
  label: string;
  sublabel: string;
  icon: React.ReactNode;
}> = [
  {
    name: 'to-tickets',
    label: 'to-tickets',
    sublabel: 'Matt Pocock · Tracer-bullet vertical slices & DAG blockers',
    icon: <ListTree className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />,
  },
  {
    name: 'to-spec',
    label: 'to-spec',
    sublabel: 'Matt Pocock · Synthesize spec & architectural decisions',
    icon: <FileCode2 className="w-3.5 h-3.5 text-[#38bdf8]" />,
  },
  {
    name: 'grill-with-docs',
    label: 'grill-with-docs',
    sublabel: 'Matt Pocock · Deep design stress-test + ADR/glossary docs',
    icon: <MessageSquareQuote className="w-3.5 h-3.5 text-[var(--status-warn)]" />,
  },
  {
    name: 'implement-spec',
    label: 'implement-spec',
    sublabel: 'Matt Pocock · Step-by-step execution tickets from a spec',
    icon: <Wrench className="w-3.5 h-3.5 text-[var(--status-ok)]" />,
  },
];

export const AiTaskGeneratorModal: React.FC<AiTaskGeneratorModalProps> = ({
  open,
  skills,
  agents,
  teams,
  models,
  combos,
  repoNames,
  isGenerating,
  onClose,
  onGenerate,
  onConfirmBatch,
}) => {
  const { settings } = useWorkspaceAiSettings();
  const [step, setStep] = useState<'configure' | 'preview'>('configure');
  const [prompt, setPrompt] = useState('');
  const [skill, setSkill] = useState(settings.defaultTaskPlanningSkill || 'to-tickets');
  const [model, setModel] = useState(settings.taskGeneratorModel || 'auto');
  const [targetRepo, setTargetRepo] = useState('');
  const [assignee, setAssignee] = useState('none');
  const [drafts, setDrafts] = useState<CreateTaskInput[]>([]);
  const [selectedIdx, setSelectedIdx] = useState<Set<number>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (open) {
      setSkill(settings.defaultTaskPlanningSkill || 'to-tickets');
      setModel(settings.taskGeneratorModel || 'auto');
    }
  }, [open, settings.defaultTaskPlanningSkill, settings.taskGeneratorModel]);

  const modelOptions: SelectOption[] = useMemo(() => {
    const opts: SelectOption[] = [
      {
        value: 'auto',
        label: 'auto (Gateway Default)',
        sublabel: 'Active routing preset',
        icon: <Sparkles className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />,
      },
    ];
    for (const comboName of Object.keys(combos || {})) {
      opts.push({
        value: `auto/${comboName}`,
        label: `auto/${comboName}`,
        sublabel: 'Model Combo',
        icon: <SlidersHorizontal className="w-3.5 h-3.5 text-[#38bdf8]" />,
      });
    }
    for (const m of models || []) {
      if (m.enabled === false) continue;
      opts.push({
        value: m.id,
        label: m.id,
        sublabel: m.owned_by || 'Provider model',
        icon: <Cpu className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
      });
    }
    return opts;
  }, [models, combos]);

  const skillOptions: SelectOption[] = useMemo(() => {
    const standardNames = new Set(STANDARD_PLANNING_SKILLS.map((s) => s.name));
    const opts: SelectOption[] = STANDARD_PLANNING_SKILLS.map((s) => ({
      value: s.name,
      label: s.label,
      sublabel: s.sublabel,
      icon: s.icon,
    }));
    for (const s of skills) {
      if (standardNames.has(s.name)) continue;
      opts.push({
        value: s.name,
        label: s.name,
        sublabel: s.description || s.source || 'Installed workspace skill',
        icon: <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />,
      });
    }
    return opts;
  }, [skills]);

  const assigneeOptions: SelectOption[] = useMemo(() => {
    const opts: SelectOption[] = [
      {
        value: 'none',
        label: 'Unassigned',
        sublabel: 'Auto-route when executed',
        icon: <UserMinus className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
      },
    ];
    for (const a of agents) {
      opts.push({
        value: `agent:${a.name}`,
        label: a.name,
        sublabel: `Agent · ${a.model}`,
        icon: <Bot className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />,
      });
    }
    for (const tm of teams) {
      opts.push({
        value: `team:${tm.id}`,
        label: tm.name,
        sublabel: `Team · ${tm.members.length} members`,
        icon: <Users className="w-3.5 h-3.5 text-[#38bdf8]" />,
      });
    }
    return opts;
  }, [agents, teams]);

  const repoOptions: SelectOption[] = useMemo(() => {
    return [
      {
        value: '',
        label: 'Workspace root',
        sublabel: 'All repositories in project',
        icon: <FolderGit2 className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
      },
      ...repoNames.map((r) => ({
        value: r,
        label: r,
        sublabel: 'Sub-repository',
        icon: <GitBranch className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />,
      })),
    ];
  }, [repoNames]);

  const priorityOptions: SelectOption[] = useMemo(
    () =>
      (['urgent', 'high', 'medium', 'low'] as TaskPriority[]).map((p) => ({
        value: p,
        label: TASK_PRIORITY_META[p].label,
        icon: <TaskPriorityBars priority={p} />,
      })),
    []
  );

  if (!open) return null;

  const handleGenerate = async () => {
    if (!prompt.trim()) return;
    setError(null);
    let default_assignee_kind: TaskAssigneeKind | undefined;
    let default_assignee_id: string | undefined;
    if (assignee !== 'none') {
      const [k, ...rest] = assignee.split(':');
      default_assignee_kind = k as TaskAssigneeKind;
      default_assignee_id = rest.join(':');
    }
    try {
      const result = await onGenerate({
        prompt: prompt.trim(),
        skill: skill.trim() || undefined,
        model: model && model !== 'auto' ? model : undefined,
        target_repo: targetRepo || undefined,
        default_assignee_kind,
        default_assignee_id,
      });
      setDrafts(result);
      setSelectedIdx(new Set(result.map((_, idx) => idx)));
      setStep('preview');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate ticket drafts');
    }
  };

  const toggleDraft = (idx: number) => {
    setSelectedIdx((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const updateDraft = (idx: number, patch: Partial<CreateTaskInput>) => {
    setDrafts((prev) => prev.map((d, i) => (i === idx ? { ...d, ...patch } : d)));
  };

  const handleCreateSelected = async () => {
    const keptTempIds = new Set(
      drafts
        .filter((_, idx) => selectedIdx.has(idx))
        .map((d) => d.temp_id)
        .filter(Boolean) as string[]
    );
    const chosen = drafts
      .filter((_, idx) => selectedIdx.has(idx))
      .map((d) => ({
        ...d,
        blocked_by_temp_ids: (d.blocked_by_temp_ids || []).filter((id) => keptTempIds.has(id)),
      }));
    if (chosen.length === 0) return;

    setCreating(true);
    setError(null);
    try {
      await onConfirmBatch(chosen);
      setPrompt('');
      setDrafts([]);
      setStep('configure');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create tickets');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[86vh] flex flex-col rounded-[14px] bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--accent-secondary)]" />
            <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
              {step === 'configure'
                ? 'Generate Tickets with AI'
                : `Review & Approve (${selectedIdx.size} of ${drafts.length} selected)`}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="px-3 py-2 rounded-[8px] border border-[var(--status-err)]/40 bg-[rgba(239,68,68,0.1)] text-[12px] text-[var(--status-err)]">
              {error}
            </div>
          )}

          {step === 'configure' ? (
            <>
              <div className="space-y-1.5">
                <label className="text-[11.5px] font-medium text-[var(--text-secondary)]">
                  Feature brief, spec, or goal
                </label>
                <textarea
                  rows={5}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Describe the feature or paste a spec. The skill will decompose it into vertical slices with acceptance criteria and blocking dependencies…"
                  className="w-full px-3 py-2.5 text-[13px] rounded-[9px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12px]">
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-medium text-[var(--text-muted)]">
                    Planning Skill
                  </span>
                  <CustomSelect
                    value={skill}
                    onChange={setSkill}
                    options={skillOptions}
                    size="sm"
                    ariaLabel="Planning Skill"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-medium text-[var(--text-muted)]">
                    Generator Model
                  </span>
                  <CustomSelect
                    value={model}
                    onChange={setModel}
                    options={modelOptions}
                    size="sm"
                    mono
                    ariaLabel="Generator Model"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-medium text-[var(--text-muted)]">
                    Default Assignee
                  </span>
                  <CustomSelect
                    value={assignee}
                    onChange={setAssignee}
                    options={assigneeOptions}
                    size="sm"
                    ariaLabel="Default Assignee"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-medium text-[var(--text-muted)]">
                    Target Repo
                  </span>
                  <CustomSelect
                    value={targetRepo}
                    onChange={setTargetRepo}
                    options={repoOptions}
                    size="sm"
                    ariaLabel="Target Repo"
                  />
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-2.5">
              {drafts.map((draft, idx) => {
                const checked = selectedIdx.has(idx);
                return (
                  <div
                    key={draft.temp_id || idx}
                    className={`p-3.5 rounded-[10px] border transition-colors ${
                      checked
                        ? 'bg-[var(--bg-elevated)] border-[var(--border-strong)]'
                        : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] opacity-50'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => toggleDraft(idx)}
                        aria-label={`Include draft ${draft.title}`}
                        className={`mt-0.5 w-4 h-4 rounded-[4px] flex items-center justify-center border shrink-0 ${
                          checked
                            ? 'bg-[var(--accent-secondary)] border-[var(--accent-secondary)] text-black'
                            : 'border-[var(--border-strong)]'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3 stroke-[2.5]" />}
                      </button>

                      <div className="flex-1 min-w-0 space-y-2">
                        <div className="flex items-center gap-2">
                          {draft.temp_id && (
                            <span className="text-[10.5px] font-mono px-1.5 py-0.2 rounded bg-[var(--bg-canvas)] text-[var(--text-muted)]">
                              {draft.temp_id}
                            </span>
                          )}
                          <input
                            value={draft.title}
                            onChange={(e) => updateDraft(idx, { title: e.target.value })}
                            aria-label={`Draft ${idx + 1} title`}
                            className="flex-1 text-[13px] font-medium bg-transparent text-[var(--text-primary)] focus:outline-none focus:underline"
                          />
                          <div className="w-[120px] shrink-0">
                            <CustomSelect
                              value={draft.priority || 'medium'}
                              onChange={(v) => updateDraft(idx, { priority: v as TaskPriority })}
                              options={priorityOptions}
                              size="sm"
                              align="right"
                              ariaLabel={`Draft ${idx + 1} priority`}
                            />
                          </div>
                        </div>

                        {draft.description && (
                          <p className="text-[12px] text-[var(--text-secondary)] line-clamp-2">
                            {draft.description}
                          </p>
                        )}

                        {draft.blocked_by_temp_ids && draft.blocked_by_temp_ids.length > 0 && (
                          <div className="flex items-center gap-1.5 text-[11px] font-mono text-[var(--status-warn)]">
                            <Link2 className="w-3 h-3" />
                            Blocked by: {draft.blocked_by_temp_ids.join(', ')}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50">
          {step === 'preview' ? (
            <button
              type="button"
              onClick={() => setStep('configure')}
              className="inline-flex items-center gap-1.5 text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </button>
          ) : (
            <span className="text-[11.5px] text-[var(--text-muted)]">
              Powered by Matt Pocock&apos;s planning standards · drafts require approval.
            </span>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Cancel
            </button>
            {step === 'configure' ? (
              <button
                type="button"
                disabled={!prompt.trim() || isGenerating}
                onClick={handleGenerate}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[8px] text-[12px] font-medium bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40"
              >
                {isGenerating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                {isGenerating ? 'Generating…' : 'Generate Drafts'}
              </button>
            ) : (
              <button
                type="button"
                disabled={selectedIdx.size === 0 || creating}
                onClick={handleCreateSelected}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[8px] text-[12px] font-medium bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40"
              >
                {creating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Create {selectedIdx.size} Ticket{selectedIdx.size === 1 ? '' : 's'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
