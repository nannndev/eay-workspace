import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ArrowUpRight,
  Bot,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Eye,
  ExternalLink,
  FileDiff,
  Files,
  FolderGit2,
  GitBranch,
  Link2,
  Loader2,
  MessageSquare,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Tag,
  Trash2,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { CustomSelect, SelectOption } from '../ui/CustomSelect';
import { MarkdownRenderer } from '../ui/MarkdownRenderer';
import { GatewayAgent, GatewaySkill, GatewayTeam } from '../../types/gateway';
import {
  ALL_TASK_STATUSES,
  AcceptanceCriterion,
  ProjectTaskDetail,
  ProjectTaskRecord,
  TASK_PRIORITY_META,
  TASK_STATUS_META,
  TaskAssigneeKind,
  TaskPriority,
  TaskStatus,
  UpdateTaskPatch,
} from '../../types/tasks';
import {
  buildTaskMarkdown,
  formatRelativeTaskTime,
} from '../../hooks/tasks/useProjectTasks';
import { getProjectChanges, getProjectFileDiff } from '../../lib/gateway/projects';
import { useGateway } from '../../hooks/gateway/useGatewayConnection';
import { gwKey } from '../../hooks/gateway/gatewayQueries';
import { TaskChecklistBar, TaskPriorityBars, TaskStatusGlyph } from './TaskPrimitives';

type DrawerTab = 'details' | 'run' | 'review';

interface TaskDetailDrawerProps {
  projectId: string;
  projectRoot?: string | null;
  task: ProjectTaskDetail | ProjectTaskRecord;
  allTasks: ProjectTaskRecord[];
  agents: GatewayAgent[];
  teams: GatewayTeam[];
  skills: GatewaySkill[];
  repoNames: string[];
  existingLabels?: string[];
  prevTaskId?: string | null;
  nextTaskId?: string | null;
  positionLabel?: string;
  onSelectTask?: (taskId: string) => void;
  onClose: () => void;
  onUpdate: (patch: UpdateTaskPatch) => Promise<void>;
  onDelete: () => Promise<void>;
  onDuplicate?: () => Promise<void>;
  onAddDependency: (blockerId: string) => Promise<void>;
  onRemoveDependency: (blockerId: string) => Promise<void>;
  onAddComment: (body: string) => Promise<void>;
  onRun: () => Promise<void>;
  onApprove: (opts?: { commit_message?: string; comment?: string }) => Promise<void>;
  onRequestChanges: (feedback: string) => Promise<void>;
  onOpenSession?: (sessionId: string) => void;
}

export const TaskDetailDrawer: React.FC<TaskDetailDrawerProps> = ({
  projectId,
  projectRoot,
  task,
  allTasks,
  agents,
  teams,
  skills,
  repoNames,
  existingLabels = [],
  prevTaskId,
  nextTaskId,
  positionLabel,
  onSelectTask,
  onClose,
  onUpdate,
  onDelete,
  onDuplicate,
  onAddDependency,
  onRemoveDependency,
  onAddComment,
  onRun,
  onApprove,
  onRequestChanges,
  onOpenSession,
}) => {
  const { config, isConnected, liveEvents } = useGateway();
  const [tab, setTab] = useState<DrawerTab>(task.status === 'in_review' ? 'review' : 'details');
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description);
  const [previewDesc, setPreviewDesc] = useState(false);
  const [labelInput, setLabelInput] = useState('');
  const [newAcText, setNewAcText] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [commitMsg, setCommitMsg] = useState('');
  const [showChangesForm, setShowChangesForm] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [selectedDiffFile, setSelectedDiffFile] = useState<string | null>(null);
  const [depError, setDepError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copiedMode, setCopiedMode] = useState<'key' | 'md' | null>(null);

  useEffect(() => {
    setTitle(task.title);
    setDescription(task.description);
    setDepError(null);
    setConfirmDelete(false);
    setShowChangesForm(false);
    setSelectedDiffFile(null);
  }, [task.id, task.title, task.description]);

  // Escape closes drawer when not focused inside an editable field
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') {
          (e.target as HTMLElement).blur();
          return;
        }
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const detail = task as ProjectTaskDetail;
  const comments = detail.comments || [];
  const runs = detail.runs || [];
  const isRunning = Boolean(task.active_run_id);

  const runTotals = useMemo(() => {
    let tokens = 0;
    let cost = 0;
    for (const r of runs) {
      tokens += r.tokens || 0;
      cost += r.cost_usd || 0;
    }
    return { tokens, cost };
  }, [runs]);

  // Scoped Git changes for Review & Diff tab
  const changesQuery = useQuery({
    queryKey: [...gwKey(config, 'projectChanges'), projectId, task.target_repo || ''] as const,
    queryFn: () => getProjectChanges(config, projectId),
    enabled: isConnected && Boolean(projectRoot) && tab === 'review',
  });

  const scopedChanges = useMemo(() => {
    const all = changesQuery.data || [];
    if (!task.target_repo) return all;
    return all.filter((f) => !f.repo || f.repo === task.target_repo);
  }, [changesQuery.data, task.target_repo]);

  const diffQuery = useQuery({
    queryKey: [
      ...gwKey(config, 'projectDiff'),
      projectId,
      selectedDiffFile || '',
    ] as const,
    queryFn: () => getProjectFileDiff(config, projectId, selectedDiffFile!),
    enabled: isConnected && Boolean(projectRoot) && tab === 'review' && Boolean(selectedDiffFile),
  });

  const taskLiveEvents = useMemo(() => {
    return liveEvents
      .filter(
        (ev) =>
          ev.message?.includes(task.key) ||
          ev.message?.includes(task.id) ||
          (task.active_run_id && ev.run_id === task.active_run_id)
      )
      .slice(0, 30);
  }, [liveEvents, task.key, task.id, task.active_run_id]);

  const availableBlockers = useMemo(
    () =>
      allTasks.filter(
        (t) => t.id !== task.id && !task.blocked_by.includes(t.id) && !task.blocks.includes(t.id)
      ),
    [allTasks, task.id, task.blocked_by, task.blocks]
  );

  const taskById = useMemo(() => new Map(allTasks.map((t) => [t.id, t])), [allTasks]);

  const suggestedLabels = useMemo(
    () => existingLabels.filter((l) => !task.labels.includes(l)).slice(0, 6),
    [existingLabels, task.labels]
  );

  const statusOptions: SelectOption[] = useMemo(
    () =>
      ALL_TASK_STATUSES.map((st) => ({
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
        label: 'Unassigned (auto)',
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

  const blockerOptions: SelectOption[] = useMemo(
    () => [
      {
        value: '',
        label: '+ Add blocker…',
        icon: <Link2 className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
      },
      ...availableBlockers.map((t) => ({
        value: t.id,
        label: `${t.key} — ${t.title.slice(0, 44)}`,
        sublabel: TASK_STATUS_META[t.status].label,
        icon: <TaskStatusGlyph status={t.status} size={13} />,
      })),
    ],
    [availableBlockers]
  );

  const copyToClipboard = async (text: string, mode: 'key' | 'md') => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedMode(mode);
      window.setTimeout(() => {
        setCopiedMode((curr) => (curr === mode ? null : curr));
      }, 1600);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const saveTitleIfChanged = () => {
    const trimmed = title.trim();
    if (trimmed && trimmed !== task.title) {
      onUpdate({ title: trimmed });
    }
  };

  const saveDescIfChanged = () => {
    if (description !== task.description) {
      onUpdate({ description });
    }
  };

  const addLabel = (raw?: string) => {
    const clean = (raw ?? labelInput)
      .trim()
      .toLowerCase()
      .replace(/^#+/, '')
      .replace(/,/g, '');
    if (!clean) {
      if (raw === undefined) setLabelInput('');
      return;
    }
    if (!task.labels.includes(clean)) {
      onUpdate({ labels: [...task.labels, clean] });
    }
    if (raw === undefined) setLabelInput('');
  };

  const removeLabel = (lbl: string) => {
    onUpdate({ labels: task.labels.filter((l) => l !== lbl) });
  };

  const toggleAc = (acId: string) => {
    const next: AcceptanceCriterion[] = task.acceptance_criteria.map((a) =>
      a.id === acId ? { ...a, done: !a.done } : a
    );
    onUpdate({ acceptance_criteria: next });
  };

  const toggleAllAc = () => {
    const allDone =
      task.acceptance_criteria.length > 0 && task.acceptance_criteria.every((a) => a.done);
    onUpdate({
      acceptance_criteria: task.acceptance_criteria.map((a) => ({ ...a, done: !allDone })),
    });
  };

  const addAc = () => {
    const text = newAcText.trim();
    if (!text) return;
    const next: AcceptanceCriterion[] = [
      ...task.acceptance_criteria,
      { id: `ac_${Date.now()}`, text, done: false },
    ];
    setNewAcText('');
    onUpdate({ acceptance_criteria: next });
  };

  const removeAc = (acId: string) => {
    onUpdate({
      acceptance_criteria: task.acceptance_criteria.filter((a) => a.id !== acId),
    });
  };

  const handleAssigneeChange = (val: string) => {
    if (!val || val === 'none') {
      onUpdate({ assignee_kind: 'none', assignee_id: null });
      return;
    }
    const [kind, ...rest] = val.split(':');
    const id = rest.join(':');
    onUpdate({ assignee_kind: kind as TaskAssigneeKind, assignee_id: id });
  };

  const assigneeValue =
    task.assignee_kind === 'none' || !task.assignee_id
      ? 'none'
      : `${task.assignee_kind}:${task.assignee_id}`;

  const handleAddBlocker = async (blockerId: string) => {
    if (!blockerId) return;
    setDepError(null);
    try {
      await onAddDependency(blockerId);
    } catch (err) {
      setDepError(err instanceof Error ? err.message : 'Failed to add blocker');
    }
  };

  const handlePostComment = async () => {
    const body = commentBody.trim();
    if (!body) return;
    setBusyAction('comment');
    try {
      await onAddComment(body);
      setCommentBody('');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunClick = async () => {
    setBusyAction('run');
    try {
      await onRun();
      setTab('run');
    } finally {
      setBusyAction(null);
    }
  };

  const handleApproveClick = async () => {
    setBusyAction('approve');
    try {
      await onApprove({
        commit_message: commitMsg.trim() || undefined,
      });
      setCommitMsg('');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRequestChangesSubmit = async () => {
    const fb = feedback.trim();
    if (!fb) return;
    setBusyAction('changes');
    try {
      await onRequestChanges(fb);
      setFeedback('');
      setShowChangesForm(false);
      setTab('run');
    } finally {
      setBusyAction(null);
    }
  };

  const acDoneCount = task.acceptance_criteria.filter((a) => a.done).length;
  const acTotalCount = task.acceptance_criteria.length;

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl h-full flex flex-col bg-[var(--bg-surface)] border-l border-[var(--border-strong)] shadow-2xl"
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between gap-2 px-5 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            {onSelectTask && (prevTaskId || nextTaskId) && (
              <div className="inline-flex items-center gap-0.5 pr-1.5 border-r border-[var(--border-subtle)]">
                <button
                  type="button"
                  disabled={!prevTaskId}
                  onClick={() => prevTaskId && onSelectTask(prevTaskId)}
                  className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-30"
                  title="Previous ticket"
                  aria-label="Previous ticket"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={!nextTaskId}
                  onClick={() => nextTaskId && onSelectTask(nextTaskId)}
                  className="p-1 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-30"
                  title="Next ticket"
                  aria-label="Next ticket"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
                {positionLabel && (
                  <span className="text-[10.5px] font-mono tabular-nums text-[var(--text-muted)] px-1">
                    {positionLabel}
                  </span>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => copyToClipboard(task.key, 'key')}
              className="inline-flex items-center gap-1.5 px-1.5 py-0.5 -ml-1 rounded-[6px] hover:bg-[var(--bg-hover)] transition-colors"
              title="Click to copy ticket key"
            >
              <TaskStatusGlyph status={task.status} running={isRunning} size={14} />
              <span className="text-[12px] font-mono tabular-nums font-semibold text-[var(--text-secondary)]">
                {copiedMode === 'key' ? 'Copied' : task.key}
              </span>
            </button>

            <div className="min-w-[128px]">
              <CustomSelect
                value={task.status}
                onChange={(v) => onUpdate({ status: v as TaskStatus })}
                options={statusOptions}
                size="sm"
                ariaLabel="Task status"
              />
            </div>

            <div className="min-w-[110px]">
              <CustomSelect
                value={task.priority}
                onChange={(v) => onUpdate({ priority: v as TaskPriority })}
                options={priorityOptions}
                size="sm"
                ariaLabel="Task priority"
              />
            </div>

            {task.github_repo && task.github_issue_number && (
              <a
                href={`https://github.com/${task.github_repo}/issues/${task.github_issue_number}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                title={`Open GitHub issue #${task.github_issue_number}`}
              >
                #{task.github_issue_number}
                <ExternalLink className="w-2.5 h-2.5" />
              </a>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {!isRunning && !task.is_blocked && task.status !== 'done' && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleRunClick}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] text-[12px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 mr-0.5"
              >
                {busyAction === 'run' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3 h-3 fill-current" />
                )}
                Run
              </button>
            )}

            <button
              type="button"
              onClick={() => copyToClipboard(buildTaskMarkdown(task), 'md')}
              className="p-1.5 rounded-[7px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              title="Copy ticket as Markdown"
              aria-label="Copy ticket as Markdown"
            >
              {copiedMode === 'md' ? (
                <Check className="w-3.5 h-3.5 text-[var(--status-ok)]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>

            {onDuplicate && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={async () => {
                  setBusyAction('duplicate');
                  try {
                    await onDuplicate();
                  } finally {
                    setBusyAction(null);
                  }
                }}
                className="p-1.5 rounded-[7px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40"
                title="Duplicate ticket"
                aria-label="Duplicate ticket"
              >
                <Files className="w-3.5 h-3.5" />
              </button>
            )}

            {confirmDelete ? (
              <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[7px] bg-[rgba(239,68,68,0.12)] border border-[var(--status-err)]/40">
                <button
                  type="button"
                  onClick={onDelete}
                  className="px-1.5 py-0.5 text-[11px] font-semibold text-[var(--status-err)] hover:underline"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-1 py-0.5 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="p-1.5 rounded-[7px] text-[var(--text-muted)] hover:text-[var(--status-err)] hover:bg-[rgba(239,68,68,0.1)]"
                title="Delete task"
                aria-label="Delete task"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-[7px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              title="Close (Esc)"
              aria-label="Close drawer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Pinned Review Gate Bar when task is in_review */}
        {task.status === 'in_review' && (
          <div
            className="px-5 py-3 border-b border-[var(--border-subtle)]"
            style={{ background: 'rgba(245, 158, 11, 0.08)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TaskStatusGlyph status="in_review" size={14} />
                <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                  Review Gate — ready for approval
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowChangesForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] text-[11.5px] font-medium border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <RotateCcw className="w-3 h-3" />
                  Request Changes
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleApproveClick}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[7px] text-[11.5px] font-semibold text-[#052e16] disabled:opacity-40"
                  style={{ background: 'var(--status-ok)' }}
                >
                  {busyAction === 'approve' ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  Approve &amp; Done
                </button>
              </div>
            </div>

            {projectRoot && (
              <div className="mt-2 flex items-center gap-2">
                <input
                  value={commitMsg}
                  onChange={(e) => setCommitMsg(e.target.value)}
                  placeholder="Optional git commit message on approve…"
                  className="flex-1 px-2.5 py-1 text-[11.5px] font-mono rounded-[6px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
                />
              </div>
            )}

            {showChangesForm && (
              <div className="mt-2.5 flex flex-col gap-2">
                <textarea
                  rows={2}
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  placeholder="Describe what the agent should fix or refine…"
                  className="w-full px-2.5 py-1.5 text-[12px] rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-secondary)]"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowChangesForm(false)}
                    className="px-2.5 py-1 text-[11.5px] text-[var(--text-muted)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!feedback.trim() || busyAction !== null}
                    onClick={handleRequestChangesSubmit}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[7px] text-[11.5px] font-medium bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40"
                  >
                    <Send className="w-3 h-3" />
                    Send Feedback &amp; Re-run
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Drawer Tabs */}
        <div className="flex items-center gap-1 px-5 pt-2 border-b border-[var(--border-subtle)]">
          {(
            [
              { id: 'details', label: 'Details', icon: CheckSquare },
              {
                id: 'run',
                label: `Agent Runs${runs.length ? ` (${runs.length})` : ''}`,
                icon: Activity,
              },
              { id: 'review', label: 'Review & Diff', icon: FileDiff },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-[12px] font-medium border-b-2 transition-colors ${
                tab === id
                  ? 'border-[var(--accent-secondary)] text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {tab === 'details' && (
            <>
              {/* Editable Title */}
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={saveTitleIfChanged}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                }}
                aria-label="Task title"
                className="w-full text-[17px] font-semibold tracking-[-0.015em] bg-transparent text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--border-strong)] rounded-[6px] px-1 -mx-1"
              />

              {/* Metadata Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-[10px] bg-[var(--bg-elevated)]/60 border border-[var(--border-subtle)] text-[12px]">
                <div className="flex flex-col gap-1">
                  <span className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    Assignee
                  </span>
                  <CustomSelect
                    value={assigneeValue}
                    onChange={handleAssigneeChange}
                    options={assigneeOptions}
                    size="sm"
                    ariaLabel="Assignee"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <span className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    Target Repo
                  </span>
                  {repoNames.length > 0 ? (
                    <CustomSelect
                      value={task.target_repo || ''}
                      onChange={(v) => onUpdate({ target_repo: v || null })}
                      options={repoOptions}
                      size="sm"
                      ariaLabel="Target Repo"
                    />
                  ) : (
                    <input
                      value={task.target_repo || ''}
                      onChange={(e) => onUpdate({ target_repo: e.target.value || null })}
                      placeholder="Optional subfolder repo"
                      className="px-2.5 py-1.5 rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
                    />
                  )}
                </div>

                <label className="flex flex-col gap-1">
                  <span className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    Git Branch
                  </span>
                  <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                    <GitBranch className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                    <input
                      defaultValue={task.branch_name || ''}
                      key={`${task.id}-${task.branch_name || ''}`}
                      onBlur={(e) => {
                        const v = e.target.value.trim();
                        if (v !== (task.branch_name || '')) {
                          onUpdate({ branch_name: v || null });
                        }
                      }}
                      placeholder="feat/ticket-branch"
                      className="w-full bg-transparent text-[12px] font-mono text-[var(--text-primary)] focus:outline-none"
                    />
                  </div>
                </label>

                <div className="flex flex-col gap-1">
                  <span className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    Activity
                  </span>
                  <div className="flex items-center gap-2 h-[32px] px-2.5 rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[11.5px] font-mono tabular-nums text-[var(--text-secondary)]">
                    <Clock className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
                    <span className="truncate">
                      Updated {formatRelativeTaskTime(task.updated_at) || '—'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Labels Editor */}
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  <Tag className="w-3 h-3" />
                  Labels
                </span>
                <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] focus-within:border-[var(--accent-secondary)]">
                  {task.labels.map((lbl) => (
                    <span
                      key={lbl}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[5px] bg-[var(--bg-elevated)] text-[11px] font-mono text-[var(--text-secondary)]"
                    >
                      #{lbl}
                      <button
                        type="button"
                        onClick={() => removeLabel(lbl)}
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
                        addLabel();
                      } else if (e.key === 'Backspace' && !labelInput && task.labels.length > 0) {
                        removeLabel(task.labels[task.labels.length - 1]);
                      }
                    }}
                    onBlur={() => {
                      if (labelInput.trim()) addLabel();
                    }}
                    placeholder={
                      task.labels.length === 0 ? 'Add label (Enter or comma)…' : 'Add label…'
                    }
                    className="flex-1 min-w-[110px] bg-transparent text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                  />
                </div>
                {suggestedLabels.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <span className="text-[10.5px] text-[var(--text-muted)]">Quick add:</span>
                    {suggestedLabels.map((lbl) => (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() => addLabel(lbl)}
                        className="text-[10.5px] font-mono text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                      >
                        +#{lbl}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Attached Skills */}
              {skills.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    Attached Skills
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {skills.slice(0, 14).map((sk) => {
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
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[11px] border transition-colors ${
                            active
                              ? 'bg-[var(--accent-secondary-soft)] border-[var(--accent-secondary)] text-[var(--text-primary)]'
                              : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                          }`}
                        >
                          <Sparkles className="w-2.5 h-2.5" />
                          {sk.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Description with Markdown Preview Toggle */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    Description (Markdown)
                  </span>
                  {description.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        saveDescIfChanged();
                        setPreviewDesc((v) => !v);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                    >
                      {previewDesc ? (
                        <>
                          <Pencil className="w-3 h-3" />
                          Edit
                        </>
                      ) : (
                        <>
                          <Eye className="w-3 h-3" />
                          Preview
                        </>
                      )}
                    </button>
                  )}
                </div>
                {previewDesc && description.trim() ? (
                  <div
                    onDoubleClick={() => setPreviewDesc(false)}
                    className="px-3.5 py-2.5 rounded-[9px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[12.5px] leading-relaxed"
                    title="Double-click to edit"
                  >
                    <MarkdownRenderer content={description} />
                  </div>
                ) : (
                  <textarea
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    onBlur={saveDescIfChanged}
                    placeholder="Context, architecture notes, edge cases…"
                    className="w-full px-3 py-2.5 text-[12.5px] leading-relaxed rounded-[9px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-secondary)]"
                  />
                )}
              </div>

              {/* Acceptance Criteria */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    Acceptance Criteria
                  </span>
                  <div className="flex items-center gap-2.5">
                    {acTotalCount > 0 && (
                      <>
                        <TaskChecklistBar done={acDoneCount} total={acTotalCount} />
                        <button
                          type="button"
                          onClick={toggleAllAc}
                          className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                        >
                          {acDoneCount === acTotalCount ? 'Uncheck all' : 'Check all'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
                <div className="space-y-1.5">
                  {task.acceptance_criteria.map((ac) => (
                    <div
                      key={ac.id}
                      className="group flex items-center gap-2.5 px-2.5 py-1.5 rounded-[8px] bg-[var(--bg-elevated)]/60 border border-[var(--border-subtle)]"
                    >
                      <button
                        type="button"
                        onClick={() => toggleAc(ac.id)}
                        aria-label={`Toggle criterion ${ac.text}`}
                        className={`w-4 h-4 rounded-[4px] flex items-center justify-center border transition-colors shrink-0 ${
                          ac.done
                            ? 'bg-[var(--status-ok)] border-[var(--status-ok)] text-[#052e16]'
                            : 'border-[var(--border-strong)] bg-[var(--bg-canvas)]'
                        }`}
                      >
                        {ac.done && <Check className="w-3 h-3 stroke-[2.5]" />}
                      </button>
                      <span
                        className={`flex-1 text-[12.5px] ${
                          ac.done
                            ? 'line-through text-[var(--text-muted)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {ac.text}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeAc(ac.id)}
                        className="opacity-0 group-hover:opacity-100 p-1 text-[var(--text-muted)] hover:text-[var(--status-err)]"
                        aria-label="Remove criterion"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                  <div className="flex items-center gap-2">
                    <input
                      value={newAcText}
                      onChange={(e) => setNewAcText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') addAc();
                      }}
                      placeholder="Add acceptance criterion…"
                      className="flex-1 px-2.5 py-1.5 text-[12px] rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-secondary)]"
                    />
                    <button
                      type="button"
                      disabled={!newAcText.trim()}
                      onClick={addAc}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[7px] text-[11.5px] font-medium bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[var(--text-primary)] disabled:opacity-40"
                    >
                      <Plus className="w-3 h-3" />
                      Add
                    </button>
                  </div>
                </div>
              </div>

              {/* Dependencies (Upstream Blockers & Downstream Blocks) */}
              <div className="space-y-2.5">
                <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  Dependencies (DAG)
                </span>
                {depError && (
                  <p className="text-[11.5px] text-[var(--status-err)]">{depError}</p>
                )}
                <div className="flex flex-wrap items-center gap-1.5">
                  {task.blocked_by.map((bid) => {
                    const b = taskById.get(bid);
                    return (
                      <span
                        key={bid}
                        className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[7px] text-[11.5px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
                      >
                        <Link2 className="w-3 h-3 text-[var(--status-warn)] shrink-0" />
                        <button
                          type="button"
                          onClick={() => onSelectTask?.(bid)}
                          className="inline-flex items-center gap-1.5 hover:underline text-left"
                          title={b ? `Jump to ${b.key}` : undefined}
                        >
                          <span className="font-mono text-[var(--text-muted)]">
                            {b ? b.key : bid.slice(0, 8)}
                          </span>
                          {b && (
                            <span className="text-[var(--text-secondary)] max-w-[156px] truncate">
                              {b.title}
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveDependency(bid)}
                          className="text-[var(--text-muted)] hover:text-[var(--status-err)]"
                          aria-label={`Remove blocker ${b?.key || bid}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    );
                  })}
                  {availableBlockers.length > 0 && (
                    <div className="min-w-[180px]">
                      <CustomSelect
                        value=""
                        onChange={(v) => {
                          if (v) handleAddBlocker(v);
                        }}
                        options={blockerOptions}
                        size="sm"
                        ariaLabel="Add blocker"
                      />
                    </div>
                  )}
                </div>

                {task.blocks.length > 0 && (
                  <div className="pt-1 space-y-1">
                    <span className="text-[10.5px] text-[var(--text-muted)]">
                      Unblocks ({task.blocks.length}):
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {task.blocks.map((did) => {
                        const d = taskById.get(did);
                        return (
                          <button
                            key={did}
                            type="button"
                            onClick={() => onSelectTask?.(did)}
                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] text-[11px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                          >
                            {d && <TaskStatusGlyph status={d.status} size={11} />}
                            <span className="font-mono text-[var(--text-muted)]">
                              {d ? d.key : did.slice(0, 8)}
                            </span>
                            {d && <span className="max-w-[150px] truncate">{d.title}</span>}
                            <ArrowUpRight className="w-2.5 h-2.5 text-[var(--text-muted)]" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Comments */}
              <div className="space-y-2.5 pt-2 border-t border-[var(--border-subtle)]">
                <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  <MessageSquare className="w-3.5 h-3.5" />
                  Comments ({comments.length})
                </div>
                <div className="space-y-2">
                  {comments.map((c) => (
                    <div
                      key={c.id}
                      className="p-3 rounded-[9px] bg-[var(--bg-elevated)]/70 border border-[var(--border-subtle)]"
                    >
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="font-semibold text-[var(--text-primary)]">
                          {c.author_name}
                        </span>
                        <span className="font-mono tabular-nums text-[var(--text-muted)]">
                          {formatRelativeTaskTime(c.created_at) ||
                            new Date(c.created_at * 1000).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-[12.5px] text-[var(--text-secondary)] whitespace-pre-wrap">
                        {c.body}
                      </p>
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handlePostComment();
                      }
                    }}
                    placeholder="Leave a note or instruction for the agent…"
                    className="flex-1 px-3 py-2 text-[12.5px] rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-secondary)]"
                  />
                  <button
                    type="button"
                    disabled={!commentBody.trim() || busyAction === 'comment'}
                    onClick={handlePostComment}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[8px] text-[12px] font-medium bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[var(--text-primary)] disabled:opacity-40"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Post
                  </button>
                </div>
              </div>
            </>
          )}

          {tab === 'run' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-[10px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[var(--text-primary)]">
                    {isRunning ? 'Agent is actively executing this ticket' : 'Dedicated Ticket Run'}
                  </p>
                  <p className="text-[11.5px] text-[var(--text-muted)] truncate">
                    {task.session_id
                      ? `Session: ${task.session_id}`
                      : 'Starts an isolated project session with eay_tasks & file tools.'}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {task.session_id && onOpenSession && (
                    <button
                      type="button"
                      onClick={() => onOpenSession(task.session_id!)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] text-[11.5px] font-medium border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Open Chat
                    </button>
                  )}
                  {!isRunning && !task.is_blocked && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleRunClick}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] text-[11.5px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)]"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      Run Now
                    </button>
                  )}
                </div>
              </div>

              {/* Run History */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    Run History
                  </h4>
                  {runs.length > 0 && (
                    <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                      {runs.length} run{runs.length === 1 ? '' : 's'} ·{' '}
                      {runTotals.tokens.toLocaleString()} tok · ${runTotals.cost.toFixed(4)}
                    </span>
                  )}
                </div>
                {runs.length === 0 ? (
                  <p className="text-[12.5px] text-[var(--text-muted)] py-6 text-center rounded-[10px] border border-dashed border-[var(--border-subtle)]">
                    No agent runs yet for {task.key}.
                  </p>
                ) : (
                  runs.map((r) => (
                    <div
                      key={r.id}
                      className="p-3 rounded-[9px] bg-[var(--bg-elevated)]/70 border border-[var(--border-subtle)] space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-[11.5px]">
                        <span className="font-mono font-semibold text-[var(--text-primary)]">
                          {r.outcome}
                        </span>
                        <span className="font-mono tabular-nums text-[var(--text-muted)]">
                          {r.tokens.toLocaleString()} tok · ${r.cost_usd.toFixed(4)}
                        </span>
                      </div>
                      {r.summary && (
                        <p className="text-[12px] text-[var(--text-secondary)] whitespace-pre-wrap">
                          {r.summary}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>

              {/* Live SSE Activity Feed */}
              {taskLiveEvents.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    Live Stream Activity
                  </h4>
                  <div className="space-y-1.5 max-h-64 overflow-y-auto font-mono text-[11px]">
                    {taskLiveEvents.map((ev, idx) => (
                      <div
                        key={ev.id || idx}
                        className="px-2.5 py-1.5 rounded-[7px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-secondary)]"
                      >
                        <span className="text-[var(--accent-secondary)] mr-2">{ev.phase}</span>
                        <span>{ev.message || ''}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'review' && (
            <div className="space-y-4">
              {!projectRoot ? (
                <div className="p-6 text-center rounded-[10px] border border-dashed border-[var(--border-subtle)] text-[12.5px] text-[var(--text-muted)]">
                  Attach a local folder to this project to inspect Git diffs inside the Review Gate.
                </div>
              ) : changesQuery.isLoading ? (
                <div className="flex items-center justify-center py-10 text-[12px] text-[var(--text-muted)] gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Loading workspace changes…
                </div>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                      Changed Files ({scopedChanges.length})
                    </span>
                    {scopedChanges.length === 0 ? (
                      <p className="text-[12.5px] text-[var(--text-muted)] py-6 text-center rounded-[10px] border border-dashed border-[var(--border-subtle)]">
                        Working tree is clean.
                      </p>
                    ) : (
                      <div className="divide-y divide-[var(--border-subtle)] rounded-[9px] border border-[var(--border-subtle)] overflow-hidden">
                        {scopedChanges.map((f) => (
                          <button
                            key={f.path}
                            type="button"
                            onClick={() => setSelectedDiffFile(f.path)}
                            className={`w-full flex items-center justify-between px-3 py-2 text-left text-[12px] font-mono transition-colors ${
                              selectedDiffFile === f.path
                                ? 'bg-[var(--accent-secondary-soft)] text-[var(--text-primary)]'
                                : 'bg-[var(--bg-elevated)]/50 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                            }`}
                          >
                            <span className="truncate">{f.path}</span>
                            <span className="text-[10.5px] font-mono text-[var(--status-warn)] shrink-0 ml-2">
                              {f.status}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {selectedDiffFile && (
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-mono text-[var(--text-muted)]">
                        Diff: {selectedDiffFile}
                      </span>
                      <pre className="p-3 rounded-[9px] bg-[var(--bg-code)] border border-[var(--border-subtle)] text-[11px] font-mono overflow-x-auto max-h-96 leading-relaxed text-[var(--text-secondary)]">
                        {diffQuery.isLoading
                          ? 'Loading diff…'
                          : diffQuery.data?.diff || 'No diff available.'}
                      </pre>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
