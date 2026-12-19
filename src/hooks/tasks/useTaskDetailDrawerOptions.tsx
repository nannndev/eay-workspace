import { useMemo } from 'react';
import { Bot, FolderGit2, GitBranch, Link2, UserMinus, Users } from 'lucide-react';
import { SelectOption } from '../../components/ui/CustomSelect';
import { TaskPriorityBars, TaskStatusGlyph } from '../../components/tasks/TaskPrimitives';
import { GatewayAgent, GatewaySkill, GatewayTeam } from '../../types/gateway';
import {
  ALL_TASK_STATUSES,
  ProjectTaskDetail,
  ProjectTaskRecord,
  TASK_PRIORITY_META,
  TASK_STATUS_META,
  TaskPriority,
} from '../../types/tasks';

interface UseTaskDetailDrawerOptionsArgs {
  task: ProjectTaskDetail | ProjectTaskRecord;
  allTasks: ProjectTaskRecord[];
  agents: GatewayAgent[];
  teams: GatewayTeam[];
  skills: GatewaySkill[];
  repoNames: string[];
  existingLabels: string[];
  skillQuery: string;
}

/** Derived lists and select options for TaskDetailDrawer (blockers, labels, skills, pickers). */
export function useTaskDetailDrawerOptions({
  task,
  allTasks,
  agents,
  teams,
  skills,
  repoNames,
  existingLabels,
  skillQuery,
}: UseTaskDetailDrawerOptionsArgs) {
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

  const enabledSkills = useMemo(
    () => skills.filter((s) => s.enabled !== false),
    [skills]
  );

  const filteredSkills = useMemo(() => {
    const q = skillQuery.trim().toLowerCase();
    const list = q
      ? enabledSkills.filter(
          (sk) =>
            sk.name.toLowerCase().includes(q) ||
            (sk.description || '').toLowerCase().includes(q)
        )
      : enabledSkills;
    return list.slice(0, 60);
  }, [enabledSkills, skillQuery]);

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

  return {
    availableBlockers,
    taskById,
    suggestedLabels,
    enabledSkills,
    filteredSkills,
    statusOptions,
    priorityOptions,
    assigneeOptions,
    repoOptions,
    blockerOptions,
  };
}
