import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  CheckSquare,
  FolderGit2,
  GitBranch,
  Plus,
  Tag,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { GatewayAgent, GatewayTeam } from '../../types/gateway';
import {
  AcceptanceCriterion,
  CreateTaskInput,
  KANBAN_STATUSES,
  TASK_PRIORITY_META,
  TASK_STATUS_META,
  TaskAssigneeKind,
  TaskPriority,
  TaskStatus,
} from '../../types/tasks';
import { CustomSelect, SelectOption } from '../ui/CustomSelect';
import { TaskPriorityBars, TaskStatusGlyph } from './TaskPrimitives';
import { loadWorkspaceAiSettings } from '../../lib/workspace/aiSettings';

interface NewTaskModalProps {
  open: boolean;
  agents: GatewayAgent[];
  teams: GatewayTeam[];
  repoNames: string[];
  existingLabels?: string[];
  initialStatus?: TaskStatus;
  onClose: () => void;
  onCreate: (input: CreateTaskInput) => Promise<void>;
}

export const NewTaskModal: React.FC<NewTaskModalProps> = ({
  open,
  agents,
  teams,
  repoNames,
  existingLabels = [],
  initialStatus,
  onClose,
  onCreate,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskStatus>(
    () => initialStatus || loadWorkspaceAiSettings().defaultTaskStatus
  );
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [assignee, setAssignee] = useState('none');
  const [targetRepo, setTargetRepo] = useState('');
  const [labels, setLabels] = useState<string[]>([]);
  const [labelInput, setLabelInput] = useState('');
  const [criteria, setCriteria] = useState<AcceptanceCriterion[]>([]);
  const [acInput, setAcInput] = useState('');
  const [createAnother, setCreateAnother] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const titleRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      if (initialStatus) setStatus(initialStatus);
      window.setTimeout(() => titleRef.current?.focus(), 20);
    }
  }, [open, initialStatus]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const statusOptions: SelectOption[] = useMemo(
    () =>
      KANBAN_STATUSES.map((st) => ({
        value: st,
        label: TASK_STATUS_META[st].label,
        icon: <TaskStatusGlyph status={st} size={13} />,
      })),
    []
  );

  const priorityOptions: SelectOption[] = useMemo(
    () =>
      (['urgent', 'high', 'medium', 'low'] as TaskPriority[]).map((p) => ({
        value: p,
        label: TASK_PRIORITY_META[p].label,
        icon: <TaskPriorityBars priority={p} />,
      })),
    []
  );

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

  const repoOptions: SelectOption[] = useMemo(
    () => [
      {
        value: '',
        label: 'Workspace root',
        icon: <FolderGit2 className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
      },
      ...repoNames.map((r) => ({
        value: r,
        label: r,
        icon: <GitBranch className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />,
      })),
    ],
    [repoNames]
  );

  const suggestedLabels = useMemo(
    () => existingLabels.filter((l) => !labels.includes(l)).slice(0, 6),
    [existingLabels, labels]
  );

  if (!open) return null;

  const commitLabel = (raw?: string) => {
    const clean = (raw ?? labelInput)
      .trim()
      .toLowerCase()
      .replace(/^#+/, '')
      .replace(/,/g, '');
    if (clean && !labels.includes(clean)) {
      setLabels((prev) => [...prev, clean]);
    }
    if (raw === undefined) setLabelInput('');
  };

  const commitCriterion = () => {
    const text = acInput.trim();
    if (!text) return;
    setCriteria((prev) => [...prev, { id: `ac_${Date.now()}_${prev.length}`, text, done: false }]);
    setAcInput('');
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!title.trim() || submitting) return;

    const pendingLabel = labelInput.trim().toLowerCase().replace(/^#+/, '').replace(/,/g, '');
    const finalLabels =
      pendingLabel && !labels.includes(pendingLabel) ? [...labels, pendingLabel] : labels;

    const pendingAc = acInput.trim();
    const finalCriteria = pendingAc
      ? [...criteria, { id: `ac_${Date.now()}`, text: pendingAc, done: false }]
      : criteria;

    let assignee_kind: TaskAssigneeKind = 'none';
    let assignee_id: string | null = null;
    if (assignee !== 'none') {
      const [k, ...rest] = assignee.split(':');
      assignee_kind = k as TaskAssigneeKind;
      assignee_id = rest.join(':');
    }

    setSubmitting(true);
    try {
      await onCreate({
        title: title.trim(),
        description: description.trim(),
        status,
        priority,
        assignee_kind,
        assignee_id,
        target_repo: targetRepo || null,
        labels: finalLabels,
        acceptance_criteria: finalCriteria,
      });
      setTitle('');
      setDescription('');
      setLabels([]);
      setLabelInput('');
      setCriteria([]);
      setAcInput('');
      if (createAnother) {
        window.setTimeout(() => titleRef.current?.focus(), 20);
      } else {
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            e.preventDefault();
            handleSubmit();
          }
        }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-[14px] bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70">
          <div className="flex items-center gap-2">
            <TaskStatusGlyph status={status} size={14} />
            <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">New Task</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <input
            ref={titleRef}
            autoFocus
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ticket title…"
            className="w-full px-3 py-2 text-[14px] font-medium rounded-[9px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
          />

          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description, scope, or technical notes (Markdown supported)…"
            className="w-full px-3 py-2 text-[12.5px] leading-relaxed rounded-[9px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
          />

          <div className="grid grid-cols-2 gap-3 text-[12px]">
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-medium text-[var(--text-muted)]">Status</span>
              <CustomSelect
                value={status}
                onChange={(v) => setStatus(v as TaskStatus)}
                options={statusOptions}
                size="sm"
                ariaLabel="Status"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-medium text-[var(--text-muted)]">Priority</span>
              <CustomSelect
                value={priority}
                onChange={(v) => setPriority(v as TaskPriority)}
                options={priorityOptions}
                size="sm"
                ariaLabel="Priority"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-medium text-[var(--text-muted)]">Assignee</span>
              <CustomSelect
                value={assignee}
                onChange={setAssignee}
                options={assigneeOptions}
                size="sm"
                ariaLabel="Assignee"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-medium text-[var(--text-muted)]">Target Repo</span>
              <CustomSelect
                value={targetRepo}
                onChange={setTargetRepo}
                options={repoOptions}
                size="sm"
                ariaLabel="Target Repo"
              />
            </div>
          </div>

          {/* Labels */}
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)]">
              <Tag className="w-3 h-3" />
              Labels
            </span>
            <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] focus-within:border-[var(--accent-secondary)]">
              {labels.map((lbl) => (
                <span
                  key={lbl}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[5px] bg-[var(--bg-elevated)] text-[11px] font-mono text-[var(--text-secondary)]"
                >
                  #{lbl}
                  <button
                    type="button"
                    onClick={() => setLabels((prev) => prev.filter((x) => x !== lbl))}
                    className="text-[var(--text-muted)] hover:text-[var(--status-err)]"
                    aria-label={`Remove label ${lbl}`}
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </span>
              ))}
              <input
                value={labelInput}
                onChange={(e) => setLabelInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    commitLabel();
                  } else if (e.key === 'Backspace' && !labelInput && labels.length > 0) {
                    setLabels((prev) => prev.slice(0, -1));
                  }
                }}
                onBlur={() => {
                  if (labelInput.trim()) commitLabel();
                }}
                placeholder={labels.length === 0 ? 'Add labels (Enter or comma)…' : 'Add label…'}
                className="flex-1 min-w-[120px] bg-transparent text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
            </div>
            {suggestedLabels.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[10.5px] text-[var(--text-muted)]">Existing:</span>
                {suggestedLabels.map((lbl) => (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => commitLabel(lbl)}
                    className="text-[10.5px] font-mono text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                  >
                    +#{lbl}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Acceptance Criteria quick-list */}
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)]">
              <CheckSquare className="w-3 h-3" />
              Acceptance Criteria ({criteria.length})
            </span>
            {criteria.length > 0 && (
              <div className="space-y-1">
                {criteria.map((ac) => (
                  <div
                    key={ac.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-[7px] bg-[var(--bg-elevated)]/60 border border-[var(--border-subtle)] text-[12px] text-[var(--text-secondary)]"
                  >
                    <span className="truncate">{ac.text}</span>
                    <button
                      type="button"
                      onClick={() => setCriteria((prev) => prev.filter((x) => x.id !== ac.id))}
                      className="text-[var(--text-muted)] hover:text-[var(--status-err)] shrink-0"
                      aria-label={`Remove criterion ${ac.text}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-center gap-2">
              <input
                value={acInput}
                onChange={(e) => setAcInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitCriterion();
                  }
                }}
                placeholder="Add verifiable requirement and press Enter…"
                className="flex-1 px-2.5 py-1.5 text-[12px] rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
              />
              <button
                type="button"
                disabled={!acInput.trim()}
                onClick={commitCriterion}
                className="px-2.5 py-1.5 text-[11.5px] font-medium rounded-[7px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] disabled:opacity-40"
              >
                Add
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 px-5 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50">
          <label className="inline-flex items-center gap-2 text-[11.5px] text-[var(--text-secondary)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={createAnother}
              onChange={(e) => setCreateAnother(e.target.checked)}
              className="rounded border-[var(--border-strong)] accent-[var(--accent-secondary)]"
            />
            Create another
          </label>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!title.trim() || submitting}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[8px] text-[12px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
              {submitting ? 'Creating…' : 'Create Task'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
