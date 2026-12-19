import type { Dispatch, SetStateAction } from 'react';
import { GatewayConfig } from '../../types/gateway';
import {
  AcceptanceCriterion,
  ProjectTaskDetail,
  ProjectTaskRecord,
  TaskAssigneeKind,
  UpdateTaskPatch,
} from '../../types/tasks';
import { createTaskPullRequest } from '../../lib/gateway/tasks';
import { answerApproval } from '../../lib/gateway';
import { DrawerTab } from '../../lib/tasks/taskDetailDrawerTypes';
import { TaskDetailDrawerQueries } from './useTaskDetailDrawerQueries';

interface BuildTaskDetailDrawerActionsArgs {
  config: GatewayConfig;
  projectId: string;
  task: ProjectTaskDetail | ProjectTaskRecord;
  title: string;
  description: string;
  labelInput: string;
  newAcText: string;
  commentBody: string;
  commitMsg: string;
  feedback: string;
  approvalsQuery: TaskDetailDrawerQueries['approvalsQuery'];
  worktreeQuery: TaskDetailDrawerQueries['worktreeQuery'];
  setTab: Dispatch<SetStateAction<DrawerTab>>;
  setLabelInput: Dispatch<SetStateAction<string>>;
  setNewAcText: Dispatch<SetStateAction<string>>;
  setCommentBody: Dispatch<SetStateAction<string>>;
  setCommitMsg: Dispatch<SetStateAction<string>>;
  setShowChangesForm: Dispatch<SetStateAction<boolean>>;
  setFeedback: Dispatch<SetStateAction<string>>;
  setBusyAction: Dispatch<SetStateAction<string | null>>;
  setDepError: Dispatch<SetStateAction<string | null>>;
  setCopiedMode: Dispatch<SetStateAction<'key' | 'md' | null>>;
  setCreatedPr: Dispatch<SetStateAction<{ number: number; html_url: string } | null>>;
  setPrError: Dispatch<SetStateAction<string | null>>;
  onUpdate: (patch: UpdateTaskPatch) => Promise<void>;
  onAddDependency: (blockerId: string) => Promise<void>;
  onAddComment: (body: string) => Promise<void>;
  onRun: () => Promise<void>;
  onCancel?: () => Promise<void>;
  onApprove: (opts?: { commit_message?: string; comment?: string }) => Promise<void>;
  onRequestChanges: (feedback: string) => Promise<void>;
}

/** Event handlers for TaskDetailDrawer. Holds no React state of its own. */
export function buildTaskDetailDrawerActions({
  config,
  projectId,
  task,
  title,
  description,
  labelInput,
  newAcText,
  commentBody,
  commitMsg,
  feedback,
  approvalsQuery,
  worktreeQuery,
  setTab,
  setLabelInput,
  setNewAcText,
  setCommentBody,
  setCommitMsg,
  setShowChangesForm,
  setFeedback,
  setBusyAction,
  setDepError,
  setCopiedMode,
  setCreatedPr,
  setPrError,
  onUpdate,
  onAddDependency,
  onAddComment,
  onRun,
  onCancel,
  onApprove,
  onRequestChanges,
}: BuildTaskDetailDrawerActionsArgs) {
  const handleResolveApproval = async (approvalId: string, approved: boolean) => {
    setBusyAction(`apr:${approvalId}`);
    try {
      await answerApproval(config, approvalId, approved);
      await approvalsQuery.refetch();
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelClick = async () => {
    if (!onCancel) return;
    setBusyAction('cancel');
    try {
      await onCancel();
    } finally {
      setBusyAction(null);
    }
  };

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
    setPrError(null);
    try {
      await onApprove({
        commit_message: commitMsg.trim() || undefined,
      });
      setCommitMsg('');
      void worktreeQuery.refetch();
    } catch (err) {
      setPrError(err instanceof Error ? err.message : 'Approve / merge failed');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreatePrClick = async () => {
    setBusyAction('pr');
    setPrError(null);
    try {
      const pr = await createTaskPullRequest(config, projectId, task.id, {
        commit_message: commitMsg.trim() || undefined,
      });
      setCreatedPr({ number: pr.number, html_url: pr.html_url });
    } catch (err) {
      setPrError(err instanceof Error ? err.message : 'Failed to create GitHub PR');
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

  return {
    handleResolveApproval,
    handleCancelClick,
    copyToClipboard,
    saveTitleIfChanged,
    saveDescIfChanged,
    addLabel,
    removeLabel,
    toggleAc,
    toggleAllAc,
    addAc,
    removeAc,
    handleAssigneeChange,
    assigneeValue,
    handleAddBlocker,
    handlePostComment,
    handleRunClick,
    handleApproveClick,
    handleCreatePrClick,
    handleRequestChangesSubmit,
  };
}
