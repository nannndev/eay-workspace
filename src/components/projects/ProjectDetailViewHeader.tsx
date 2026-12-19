import React from 'react';
import {
  ArrowLeft,
  BarChart3,
  BrainCircuit,
  FileCode2,
  FolderOpen,
  GitBranch,
  KanbanSquare,
  LayoutDashboard,
  MessageSquarePlus,
  Settings,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import type { GatewayConfig, GatewayProject } from '../../types/gateway';
import type { ProjectGitStatusResponse } from '../../lib/gateway';
import { NAME_PRIVACY_CLASS } from '../../lib/ui/privacy';
import { ProjectIcon } from './ProjectIcon';
import { ProjectIconPicker } from './ProjectIconPicker';
import {
  ProjectIconConfig,
  readProjectIconFromMetadata,
} from '../../lib/projects/projectIcon';


export type ProjectTabId =
  | 'overview'
  | 'tasks'
  | 'cortex'
  | 'github'
  | 'instructions'
  | 'defaults'
  | 'teams'
  | 'usage'
  | 'settings';

interface ProjectTabDef {
  id: ProjectTabId;
  label: string;
  icon: React.FC<{ className?: string }>;
}

/**
 * Extensible registry for per-project views.
 * Future project modules (e.g. Tasks, Environments, Releases) can be registered here
 * without changing the shell layout or routing contract.
 */
export const PROJECT_TABS: readonly ProjectTabDef[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'tasks', label: 'Tasks', icon: KanbanSquare },
  { id: 'cortex', label: 'Cortex', icon: BrainCircuit },
  { id: 'github', label: 'GitHub', icon: GitBranch },
  { id: 'instructions', label: 'Instructions & .eay', icon: FileCode2 },
  { id: 'defaults', label: 'Defaults', icon: SlidersHorizontal },
  { id: 'teams', label: 'Teams & Access', icon: Users },
  { id: 'usage', label: 'Usage', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
] as const;

interface ProjectDetailViewHeaderProps {
  project: GatewayProject;
  config: GatewayConfig;
  gitStatus?: ProjectGitStatusResponse | null;
  localSessionCount: number;
  linkedTeamCount: number;
  activeTab: ProjectTabId;
  iconPopoverOpen: boolean;
  setIconPopoverOpen: React.Dispatch<React.SetStateAction<boolean>>;
  iconPopoverRef: React.RefObject<HTMLDivElement | null>;
  onBackToWorkspace: () => void;
  onToggleFiles?: () => void;
  onNewChatInProject: (projectId: string) => void;
  handleQuickSaveIcon: (nextIcon: ProjectIconConfig | null) => Promise<void>;
  selectTab: (nextTab: string) => void;
}

export const ProjectDetailViewHeader: React.FC<ProjectDetailViewHeaderProps> = ({
  project,
  config,
  gitStatus,
  localSessionCount,
  linkedTeamCount,
  activeTab,
  iconPopoverOpen,
  setIconPopoverOpen,
  iconPopoverRef,
  onBackToWorkspace,
  onToggleFiles,
  onNewChatInProject,
  handleQuickSaveIcon,
  selectTab,
}) => (

    <header className="shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 pt-4">
      <div className="w-full">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-3.5">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onBackToWorkspace}
                className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Chat
              </button>
              <span className="text-[var(--text-muted)]">/</span>
              <span className="text-xs text-[var(--text-muted)]">Project</span>
            </div>

            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative shrink-0" ref={iconPopoverRef}>
                <button
                  type="button"
                  onClick={() => setIconPopoverOpen((prev) => !prev)}
                  aria-label="Customize project icon"
                  aria-expanded={iconPopoverOpen}
                  title="Customize project icon"
                  className={`w-8 h-8 rounded-[var(--radius-sm)] border flex items-center justify-center transition-colors cursor-pointer ${
                    iconPopoverOpen
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <ProjectIcon project={project} config={config} className="w-5 h-5" />
                </button>
                {iconPopoverOpen && (
                  <div
                    role="dialog"
                    aria-label="Customize project icon"
                    className="absolute left-0 top-full mt-2 z-40 w-[332px] max-w-[calc(100vw-2rem)] rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl p-1"
                  >
                    <ProjectIconPicker
                      compact
                      project={project}
                      config={config}
                      value={readProjectIconFromMetadata(project.metadata)}
                      onChange={(next) => void handleQuickSaveIcon(next)}
                    />
                  </div>
                )}
              </div>
              <h1 className={`text-lg font-semibold tracking-tight text-[var(--text-primary)] truncate ${NAME_PRIVACY_CLASS}`}>
                {project.name}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono text-[var(--text-muted)]">
              <span className="truncate max-w-md">{project.root || 'No workspace root'}</span>
              {gitStatus?.isGit && (
                <>
                  <span>·</span>
                  <span>{gitStatus.branch || 'HEAD'}</span>
                </>
              )}
              <span>·</span>
              <span className="tabular-nums">
                {localSessionCount} session{localSessionCount === 1 ? '' : 's'}
              </span>
              <span>·</span>
              <span className="tabular-nums">
                {linkedTeamCount} team{linkedTeamCount === 1 ? '' : 's'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {project.root && onToggleFiles && (
              <button
                type="button"
                onClick={onToggleFiles}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                Files
              </button>
            )}
            <button
              type="button"
              onClick={() => onNewChatInProject(project.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity cursor-pointer"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              New Chat
            </button>
          </div>
        </div>

        {/* Flush Tab Bar */}
        <nav
          aria-label="Project sections"
          className="flex items-center gap-1 -mb-px overflow-x-auto"
        >
          {PROJECT_TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--accent)] text-[var(--text-primary)]'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
);
