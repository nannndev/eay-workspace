import React from 'react';
import { FilterX, KanbanSquare, Plus, Sparkles } from 'lucide-react';
import { useToast } from '../ui/ToastProvider';
import { SelectOption } from '../ui/CustomSelect';
import { TaskSkeletonLoader } from './TaskPrimitives';
import { GatewayProject } from '../../types/gateway';
import {
  ProjectTaskRecord,
  TaskAssigneeKind,
  TaskPriority,
  TaskSortBy,
  TaskStatus,
  TaskViewMode,
} from '../../types/tasks';
import { useProjectTasks } from '../../hooks/tasks/useProjectTasks';
import { TaskKanbanBoard } from './TaskKanbanBoard';
import { TaskListView } from './TaskListView';
import { TaskDependencyGraph } from './dependencyGraph/TaskDependencyGraph';

type ProjectTasksApi = ReturnType<typeof useProjectTasks>;
type ToastFn = ReturnType<typeof useToast>['toast'];

interface ProjectTasksViewContentProps {
  isLoading: boolean;
  viewMode: TaskViewMode;
  tasks: ProjectTaskRecord[];
  filteredTasks: ProjectTaskRecord[];
  project: GatewayProject;
  selectedTaskId: string | null;
  setSelectedTaskId: React.Dispatch<React.SetStateAction<string | null>>;
  sortBy: TaskSortBy;
  assigneeOptions: SelectOption[];
  setAiGenOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setNewTaskOpen: React.Dispatch<React.SetStateAction<boolean>>;
  resetFilters: () => void;
  moveTask: ProjectTasksApi['moveTask'];
  createTask: ProjectTasksApi['createTask'];
  updateTask: ProjectTasksApi['updateTask'];
  runTask: ProjectTasksApi['runTask'];
  deleteTask: ProjectTasksApi['deleteTask'];
  addDependency: ProjectTasksApi['addDependency'];
  removeDependency: ProjectTasksApi['removeDependency'];
  handleRunTask: (task: ProjectTaskRecord) => Promise<void>;
  handleDuplicateTask: (task: ProjectTaskRecord) => Promise<void>;
  handleDeleteTask: (task: ProjectTaskRecord) => Promise<void>;
  handleCopyKey: (task: ProjectTaskRecord) => void;
  toast: ToastFn;
}

export const ProjectTasksViewContent: React.FC<ProjectTasksViewContentProps> = ({
  isLoading,
  viewMode,
  tasks,
  filteredTasks,
  project,
  selectedTaskId,
  setSelectedTaskId,
  sortBy,
  assigneeOptions,
  setAiGenOpen,
  setNewTaskOpen,
  resetFilters,
  moveTask,
  createTask,
  updateTask,
  runTask,
  deleteTask,
  addDependency,
  removeDependency,
  handleRunTask,
  handleDuplicateTask,
  handleDeleteTask,
  handleCopyKey,
  toast,
}) => {
  return (
    <>
      {isLoading ? (
        <TaskSkeletonLoader viewMode={viewMode} />
      ) : tasks.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
          <div className="w-11 h-11 rounded-[12px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] flex items-center justify-center mb-3.5">
            <KanbanSquare className="w-5 h-5 text-[var(--accent-secondary)]" />
          </div>
          <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
            No tickets yet for {project.name}
          </h3>
          <p className="text-[12.5px] text-[var(--text-muted)] mt-1 max-w-md">
            Break down a feature with AI vertical slices or create your first ticket manually.
            Agents can read, update, and execute unblocked frontier tickets autonomously.
          </p>
          <div className="flex items-center gap-2.5 mt-5">
            <button
              type="button"
              onClick={() => setAiGenOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[9px] text-[12.5px] font-medium border border-[var(--accent-secondary)]/50 bg-[var(--accent-secondary-soft)] text-[var(--text-primary)]"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />
              Generate with AI
            </button>
            <button
              type="button"
              onClick={() => setNewTaskOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[9px] text-[12.5px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)]"
            >
              <Plus className="w-3.5 h-3.5" />
              Create first ticket
            </button>
          </div>
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
          <FilterX className="w-7 h-7 text-[var(--text-muted)] mb-3" />
          <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
            No tickets match your current filters
          </h3>
          <p className="text-[12.5px] text-[var(--text-muted)] mt-1 max-w-sm">
            {tasks.length} ticket{tasks.length === 1 ? '' : 's'} exist in {project.name}, but none
            match the active search or filter criteria.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[8px] text-[12px] font-medium border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <FilterX className="w-3.5 h-3.5" />
            Reset all filters
          </button>
        </div>
      ) : viewMode === 'kanban' ? (
        <TaskKanbanBoard
          tasks={filteredTasks}
          selectedTaskId={selectedTaskId}
          sortBy={sortBy}
          onSelectTask={setSelectedTaskId}
          onMoveTask={(id, status, position) => moveTask(id, status, position)}
          onQuickCreate={async (status, title, priority) => {
            const created = await createTask({ title, status, priority });
            toast(`Created ${created.key}.`, 'success');
          }}
          onRunTask={handleRunTask}
          onUpdateTask={async (id, patch) => {
            await updateTask(id, patch);
          }}
          onDuplicateTask={handleDuplicateTask}
          onDeleteTask={handleDeleteTask}
          onCopyKey={handleCopyKey}
        />
      ) : viewMode === 'list' ? (
        <TaskListView
          tasks={filteredTasks}
          selectedTaskId={selectedTaskId}
          sortBy={sortBy}
          onSelectTask={setSelectedTaskId}
          onBulkStatus={async (ids, status: TaskStatus) => {
            await Promise.all(ids.map((id) => moveTask(id, status)));
            toast(`Updated ${ids.length} ticket(s).`, 'success');
          }}
          onBulkPriority={async (ids, priority: TaskPriority) => {
            await Promise.all(ids.map((id) => updateTask(id, { priority })));
            toast(`Updated priority on ${ids.length} ticket(s).`, 'success');
          }}
          assigneeOptions={assigneeOptions}
          onBulkAssign={async (ids, assignee) => {
            const [kind, ...rest] = assignee.split(':');
            const patch =
              assignee === 'unassigned'
                ? { assignee_kind: 'none' as const, assignee_id: null }
                : { assignee_kind: kind as TaskAssigneeKind, assignee_id: rest.join(':') };
            await Promise.all(ids.map((id) => updateTask(id, patch)));
            toast(`Updated the assignee of ${ids.length} ticket(s).`, 'success');
          }}
          onBulkRun={async (selected) => {
            await Promise.all(selected.map((t) => runTask(t.id)));
            toast(`Dispatched ${selected.length} agent run(s).`, 'success');
          }}
          onBulkDelete={async (ids) => {
            await Promise.all(ids.map((id) => deleteTask(id)));
            if (selectedTaskId && ids.includes(selectedTaskId)) setSelectedTaskId(null);
            toast(`Deleted ${ids.length} ticket(s).`, 'info');
          }}
          onRunTask={handleRunTask}
          onUpdateTask={async (id, patch) => {
            await updateTask(id, patch);
          }}
          onQuickCreate={async (status, title) => {
            const created = await createTask({ title, status });
            toast(`Created ${created.key}.`, 'success');
          }}
          onDuplicateTask={handleDuplicateTask}
          onDeleteTask={handleDeleteTask}
          onCopyKey={handleCopyKey}
        />
      ) : (
        <TaskDependencyGraph
          tasks={filteredTasks}
          selectedTaskId={selectedTaskId}
          onSelectTask={setSelectedTaskId}
          onRunTask={handleRunTask}
          onAddDependency={async (taskId, blockerId) => {
            try {
              await addDependency(taskId, blockerId);
              const src = tasks.find((t) => t.id === blockerId);
              const dst = tasks.find((t) => t.id === taskId);
              toast(
                `Linked dependency: ${src?.key || 'task'} blocks ${dst?.key || 'task'}.`,
                'success'
              );
            } catch (err) {
              toast(
                err instanceof Error ? err.message : 'Failed to link dependency',
                'error'
              );
            }
          }}
          onRemoveDependency={async (taskId, blockerId) => {
            try {
              await removeDependency(taskId, blockerId);
              toast('Dependency link removed.', 'info');
            } catch (err) {
              toast(
                err instanceof Error ? err.message : 'Failed to remove dependency',
                'error'
              );
            }
          }}
        />
      )}
    </>
  );
};
