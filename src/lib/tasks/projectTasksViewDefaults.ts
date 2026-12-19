import { TaskFilterState, TaskSortBy, TaskViewMode } from '../../types/tasks';

export const VIEW_STORAGE_KEY = 'eay.tasks.viewMode';
export const SORT_STORAGE_KEY = 'eay.tasks.sortBy';

export function readStoredView(): TaskViewMode {
  try {
    const v = window.localStorage.getItem(VIEW_STORAGE_KEY);
    if (v === 'kanban' || v === 'list' || v === 'graph') return v;
  } catch {
    // ignore storage failures
  }
  return 'kanban';
}

export function readStoredSort(): TaskSortBy {
  try {
    const v = window.localStorage.getItem(SORT_STORAGE_KEY);
    if (v === 'manual' || v === 'priority' || v === 'updated' || v === 'newest' || v === 'key') {
      return v;
    }
  } catch {
    // ignore storage failures
  }
  return 'manual';
}

export const DEFAULT_FILTER: TaskFilterState = {
  query: '',
  frontierOnly: false,
  quickFilter: 'all',
  assignee: 'all',
  priority: 'all',
  repo: 'all',
  label: 'all',
};
