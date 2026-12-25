import React, { useState } from 'react';
import { Eye, FolderKanban, Plus, Trash2 } from 'lucide-react';
import {
  GatewayConfig,
  GatewayProject,
  GatewayProjectDetail,
  GatewayProjectUsage,
} from '../../types/gateway';
import {
  deleteProject,
  getProjectDetail,
  getProjectUsage,
} from '../../lib/gateway';
import { NAME_PRIVACY_CLASS } from '../../lib/ui/privacy';
import { ProjectsPanelInspector } from './ProjectsPanelInspector';

interface ProjectsPanelProps {
  config: GatewayConfig;
  isConnected: boolean;
  projects: GatewayProject[];
  onRefresh: () => Promise<void>;
  onOpenProjectModal: (project: GatewayProject | null) => void;
  onNotice: (msg: string) => void;
}

export const ProjectsPanel: React.FC<ProjectsPanelProps> = ({
  config,
  isConnected,
  projects,
  onRefresh,
  onOpenProjectModal,
  onNotice,
}) => {
  const [inspectingProject, setInspectingProject] = useState<{
    detail: GatewayProjectDetail;
    usage: GatewayProjectUsage;
  } | null>(null);
  const [loadingProject, setLoadingProject] = useState(false);

  const handleInspectProject = async (project: GatewayProject) => {
    setLoadingProject(true);
    try {
      const [detail, usage] = await Promise.all([
        getProjectDetail(config, project.id),
        getProjectUsage(config, project.id, 7),
      ]);
      setInspectingProject({ detail, usage });
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Failed to load project analytics.');
    } finally {
      setLoadingProject(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Projects Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--text-primary)] m-0 flex items-center gap-2">
            <FolderKanban className="w-4 h-4 text-[var(--text-secondary)]" />
            <span>Gateway Projects ({projects.length})</span>
          </h2>
          <button
            type="button"
            onClick={() => onOpenProjectModal(null)}
            disabled={!isConnected}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Project</span>
          </button>
        </div>

        {projects.length === 0 ? (
          <div className="p-6 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-muted)]">
            No gateway projects found. Projects group keys, teams, sessions, and shared instructions under one ID (prj_...).
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {projects.map((p) => (
              <div
                key={p.id}
                className="p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className={`text-sm font-semibold text-[var(--text-primary)] truncate ${NAME_PRIVACY_CLASS}`}>
                      {p.name}
                    </div>
                    <div className="text-xs font-mono text-[var(--text-muted)]">{p.id}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={loadingProject}
                      onClick={() => handleInspectProject(p)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Usage</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenProjectModal(p)}
                      className="px-2 py-1 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteProject(config, p.id);
                        await onRefresh();
                      }}
                      className="p-1 text-[var(--text-muted)] hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                {p.instructions && (
                  <p className="text-xs text-[var(--text-secondary)] line-clamp-2 m-0">
                    {p.instructions}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Project Detail & Usage Inspector Modal */}
      {inspectingProject && (
        <ProjectsPanelInspector
          inspectingProject={inspectingProject}
          setInspectingProject={setInspectingProject}
        />
      )}
    </div>
  );
};
