import type { ProjectTaskRecord } from '../../types/tasks';

/** An agent can be started on the ticket. A failed or stopped run leaves it `in_progress`, so that counts too. */
export function canRunTask(
  task: Pick<ProjectTaskRecord, 'active_run_id' | 'is_blocked' | 'status'>
): boolean {
  return !task.active_run_id && !task.is_blocked && task.status !== 'done';
}
