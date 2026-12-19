import { useMemo } from 'react';
import {
  ArrowUpDown,
  Bot,
  FolderGit2,
  FolderKanban,
  GitBranch,
  SlidersHorizontal,
  Tag,
  UserMinus,
  Users,
} from 'lucide-react';
import { SelectOption } from '../../components/ui/CustomSelect';
import { TaskPriorityBars } from '../../components/tasks/TaskPrimitives';
import { GatewayAgent, GatewayProject, GatewayTeam } from '../../types/gateway';
import { TaskPriority } from '../../types/tasks';

export function useProjectTasksViewFilterOptions(
  projects: GatewayProject[],
  agents: GatewayAgent[],
  teams: GatewayTeam[],
  allLabels: string[],
  repoNames: string[]
) {
  const projectOptions: SelectOption[] = useMemo(
    () =>
      projects.map((p) => ({
        value: p.id,
        label: p.name,
        sublabel: p.root || 'No folder attached',
        icon: <FolderKanban className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />,
      })),
    [projects]
  );

  const priorityFilterOptions: SelectOption[] = useMemo(
    () => [
      {
        value: 'all',
        label: 'All priorities',
        icon: <SlidersHorizontal className="w-3 h-3 text-[var(--text-muted)]" />,
      },
      ...(['urgent', 'high', 'medium', 'low'] as TaskPriority[]).map((p) => ({
        value: p,
        label: p.charAt(0).toUpperCase() + p.slice(1),
        icon: <TaskPriorityBars priority={p} />,
      })),
    ],
    []
  );

  const assigneeFilterOptions: SelectOption[] = useMemo(() => {
    const opts: SelectOption[] = [
      {
        value: 'all',
        label: 'All assignees',
        icon: <Users className="w-3 h-3 text-[var(--text-muted)]" />,
      },
      {
        value: 'unassigned',
        label: 'Unassigned',
        icon: <UserMinus className="w-3 h-3 text-[var(--text-muted)]" />,
      },
    ];
    for (const a of agents) {
      opts.push({
        value: `agent:${a.name}`,
        label: a.name,
        sublabel: 'Agent',
        icon: <Bot className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />,
      });
    }
    for (const tm of teams) {
      opts.push({
        value: `team:${tm.id}`,
        label: tm.name,
        sublabel: 'Team',
        icon: <Users className="w-3.5 h-3.5 text-[#38bdf8]" />,
      });
    }
    return opts;
  }, [agents, teams]);

  const labelFilterOptions: SelectOption[] = useMemo(
    () => [
      {
        value: 'all',
        label: 'All labels',
        icon: <Tag className="w-3 h-3 text-[var(--text-muted)]" />,
      },
      ...allLabels.map((lbl) => ({
        value: lbl,
        label: `#${lbl}`,
        icon: <Tag className="w-3 h-3 text-[var(--accent-secondary)]" />,
      })),
    ],
    [allLabels]
  );

  const repoFilterOptions: SelectOption[] = useMemo(
    () => [
      {
        value: 'all',
        label: 'All repos',
        icon: <FolderGit2 className="w-3 h-3 text-[var(--text-muted)]" />,
      },
      ...repoNames.map((r) => ({
        value: r,
        label: r,
        icon: <GitBranch className="w-3 h-3 text-[var(--accent-secondary)]" />,
      })),
    ],
    [repoNames]
  );

  const sortOptions: SelectOption[] = useMemo(
    () => [
      {
        value: 'manual',
        label: 'Manual order',
        icon: <ArrowUpDown className="w-3 h-3 text-[var(--text-muted)]" />,
      },
      {
        value: 'priority',
        label: 'Priority',
        icon: <ArrowUpDown className="w-3 h-3 text-[var(--accent-secondary)]" />,
      },
      {
        value: 'updated',
        label: 'Recently updated',
        icon: <ArrowUpDown className="w-3 h-3 text-[var(--text-muted)]" />,
      },
      {
        value: 'newest',
        label: 'Newest first',
        icon: <ArrowUpDown className="w-3 h-3 text-[var(--text-muted)]" />,
      },
      {
        value: 'key',
        label: 'Ticket key',
        icon: <ArrowUpDown className="w-3 h-3 text-[var(--text-muted)]" />,
      },
    ],
    []
  );

  return {
    projectOptions,
    priorityFilterOptions,
    assigneeFilterOptions,
    labelFilterOptions,
    repoFilterOptions,
    sortOptions,
  };
}
