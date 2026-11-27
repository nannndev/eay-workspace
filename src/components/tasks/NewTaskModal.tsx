import React, { useMemo, useState } from 'react';
import { Bot, FolderGit2, GitBranch, Plus, UserMinus, Users, X } from 'lucide-react';
import { GatewayAgent, GatewayTeam } from '../../types/gateway';
import {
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
  onClose: () => void;
  onCreate: (input: CreateTaskInput) => Promise<void>;
}

export const NewTaskModal: React.FC<NewTaskModalProps> = ({
  open,
  agents,
  teams,
  repoNames,
  onClose,
  onCreate,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskStatus>(
    () => loadWorkspaceAiSettings().defaultTaskStatus
  );
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [assignee, setAssignee] = useState('none');
  const [targetRepo, setTargetRepo] = useState('');
  const [submitting, setSubmitting] = useState(false);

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

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || submitting) return;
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
      });
      setTitle('');
      setDescription('');
      onClose();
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
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-[14px] bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70">
          <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">New Task</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5">
          <input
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
            placeholder="Description, scope, or acceptance notes (optional)…"
            className="w-full px-3 py-2 text-[12.5px] rounded-[9px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
          />

          <div className="grid grid-cols-2 gap-3 text-[12px]">
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] text-[var(--text-muted)]">Status</span>
              <CustomSelect
                value={status}
                onChange={(v) => setStatus(v as TaskStatus)}
                options={statusOptions}
                size="sm"
                ariaLabel="Status"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] text-[var(--text-muted)]">Priority</span>
              <CustomSelect
                value={priority}
                onChange={(v) => setPriority(v as TaskPriority)}
                options={priorityOptions}
                size="sm"
                ariaLabel="Priority"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] text-[var(--text-muted)]">Assignee</span>
              <CustomSelect
                value={assignee}
                onChange={setAssignee}
                options={assigneeOptions}
                size="sm"
                ariaLabel="Assignee"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] text-[var(--text-muted)]">Target Repo</span>
              <CustomSelect
                value={targetRepo}
                onChange={setTargetRepo}
                options={repoOptions}
                size="sm"
                ariaLabel="Target Repo"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-[12px] text-[var(--text-secondary)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!title.trim() || submitting}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[8px] text-[12px] font-medium bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40"
          >
            <Plus className="w-3.5 h-3.5" />
            Create Task
          </button>
        </div>
      </form>
    </div>
  );
};
