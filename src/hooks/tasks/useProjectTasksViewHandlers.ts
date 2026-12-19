import React from 'react';
import { ProjectTaskRecord } from '../../types/tasks';
import { ProjectGitHubDetectedRepo } from '../../lib/gateway/github';
import { useToast } from '../../components/ui/ToastProvider';
import { useProjectTasks } from './useProjectTasks';

type ProjectTasksApi = ReturnType<typeof useProjectTasks>;
type ToastFn = ReturnType<typeof useToast>['toast'];

interface UseProjectTasksViewHandlersArgs {
  runTask: ProjectTasksApi['runTask'];
  createTask: ProjectTasksApi['createTask'];
  deleteTask: ProjectTasksApi['deleteTask'];
  syncGitHub: ProjectTasksApi['syncGitHub'];
  exportFootprint: ProjectTasksApi['exportFootprint'];
  selectedTaskId: string | null;
  setSelectedTaskId: React.Dispatch<React.SetStateAction<string | null>>;
  setToolsMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  githubRepos: ProjectGitHubDetectedRepo[];
  toast: ToastFn;
}

/** Plain event handlers (no React hooks inside); recreated every render like the inline originals. */
export function useProjectTasksViewHandlers({
  runTask,
  createTask,
  deleteTask,
  syncGitHub,
  exportFootprint,
  selectedTaskId,
  setSelectedTaskId,
  setToolsMenuOpen,
  githubRepos,
  toast,
}: UseProjectTasksViewHandlersArgs) {
  const handleRunTask = async (task: ProjectTaskRecord) => {
    try {
      await runTask(task.id);
      toast(`Started agent run for ${task.key}.`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to run task', 'error');
    }
  };

  const handleDuplicateTask = async (task: ProjectTaskRecord) => {
    try {
      const created = await createTask({
        title: `${task.title} (copy)`,
        description: task.description,
        status: task.status === 'done' || task.status === 'cancelled' ? 'backlog' : task.status,
        priority: task.priority,
        labels: [...task.labels],
        skills: [...task.skills],
        assignee_kind: task.assignee_kind,
        assignee_id: task.assignee_id ?? null,
        target_repo: task.target_repo ?? null,
        acceptance_criteria: task.acceptance_criteria.map((ac, idx) => ({
          id: `ac_${Date.now()}_${idx}`,
          text: ac.text,
          done: false,
        })),
      });
      setSelectedTaskId(created.id);
      toast(`Duplicated ${task.key} as ${created.key}.`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to duplicate ticket', 'error');
    }
  };

  const handleCopyKey = (task: ProjectTaskRecord) => {
    try {
      navigator.clipboard?.writeText(task.key);
      toast(`Copied ${task.key}`, 'info');
    } catch {
      // ignore
    }
  };

  const handleDeleteTask = async (task: ProjectTaskRecord) => {
    try {
      await deleteTask(task.id);
      if (selectedTaskId === task.id) setSelectedTaskId(null);
      toast(`Deleted ${task.key}.`, 'info');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to delete ticket', 'error');
    }
  };

  const handleSyncGitHub = async (target?: { repo: string; target_repo?: string } | 'all') => {
    setToolsMenuOpen(false);
    try {
      if (target === 'all' && githubRepos.length > 1) {
        let pushed = 0;
        let pulled = 0;
        let closed = 0;
        let updated = 0;
        let deleted = 0;
        for (const r of githubRepos) {
          const res = await syncGitHub({
            direction: 'both',
            repo: r.full_name,
            target_repo: r.path !== '.' ? r.path : undefined,
          });
          pushed += res.pushed ?? 0;
          pulled += res.pulled ?? 0;
          closed += res.closed_remote ?? res.closed ?? 0;
          updated += res.updated_local ?? 0;
          deleted += res.deleted_local ?? 0;
        }
        const parts = [`+${pushed} pushed`, `+${pulled} pulled`, `${closed} closed`];
        if (updated > 0) parts.push(`${updated} updated`);
        if (deleted > 0) parts.push(`${deleted} deleted`);
        toast(`Synced ${githubRepos.length} GitHub repos: ${parts.join(', ')}.`, 'success');
        return;
      }
      const single =
        target && target !== 'all'
          ? target
          : githubRepos[0]
            ? {
                repo: githubRepos[0].full_name,
                target_repo: githubRepos[0].path !== '.' ? githubRepos[0].path : undefined,
              }
            : undefined;
      const res = await syncGitHub({
        direction: 'both',
        repo: single?.repo,
        target_repo: single?.target_repo,
      });
      const closedCount = res.closed_remote ?? res.closed ?? 0;
      const updatedCount = res.updated_local ?? 0;
      const deletedCount = res.deleted_local ?? 0;
      const parts = [
        `+${res.pushed ?? 0} pushed`,
        `+${res.pulled ?? 0} pulled`,
        `${closedCount} closed`,
      ];
      if (updatedCount > 0) parts.push(`${updatedCount} updated`);
      if (deletedCount > 0) parts.push(`${deletedCount} deleted`);
      toast(`GitHub synced (${res.repo}): ${parts.join(', ')}.`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'GitHub sync failed', 'error');
    }
  };

  const handleExportFootprint = async () => {
    setToolsMenuOpen(false);
    try {
      const res = await exportFootprint();
      toast(`Exported ${res.exported} markdown tickets to ${res.dir}/`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Export failed', 'error');
    }
  };

  return {
    handleRunTask,
    handleDuplicateTask,
    handleCopyKey,
    handleDeleteTask,
    handleSyncGitHub,
    handleExportFootprint,
  };
}
