import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  ChevronRight,
  Folder,
  FolderOpen,
  FolderPlus,
  Loader2,
  Save,
  Trash2,
} from 'lucide-react';
import { GatewayConfig, GatewayProject } from '../../types/gateway';
import { GatewayDirListing, listGatewayDirs } from '../../lib/gateway';
import {
  ProjectIconConfig,
  mergeProjectIconIntoMetadata,
  readProjectIconFromMetadata,
} from '../../lib/projects/projectIcon';
import { ProjectIconPicker } from './ProjectIconPicker';

interface ProjectSettingsTabProps {
  config: GatewayConfig;
  project: GatewayProject;
  onUpdateProject: (payload: {
    name: string;
    root?: string;
    create?: boolean;
    metadata: Record<string, unknown>;
  }) => Promise<void>;
  onDeleteProject: () => Promise<void>;
  onNotify: (message: string, kind?: 'success' | 'error') => void;
}

export const ProjectSettingsTab: React.FC<ProjectSettingsTabProps> = ({
  config,
  project,
  onUpdateProject,
  onDeleteProject,
  onNotify,
}) => {
  const formatEditableMetadata = (meta?: Record<string, unknown>) => {
    if (!meta) return '{}';
    const { icon: _ignoredIcon, ...rest } = meta;
    return JSON.stringify(rest, null, 2);
  };

  const [name, setName] = useState(project.name);
  const [root, setRoot] = useState(project.root || '');
  const [createFolder, setCreateFolder] = useState(false);
  const [iconConfig, setIconConfig] = useState<ProjectIconConfig | null>(() =>
    readProjectIconFromMetadata(project.metadata)
  );
  const [metadataText, setMetadataText] = useState(() =>
    formatEditableMetadata(project.metadata)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Folder browser
  const [browsing, setBrowsing] = useState(false);
  const [dirListing, setDirListing] = useState<GatewayDirListing | null>(null);
  const [loadingDir, setLoadingDir] = useState(false);

  // Inline danger zone confirmation (zero window.confirm)
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteInput, setDeleteInput] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setName(project.name);
    setRoot(project.root || '');
    setCreateFolder(false);
    setIconConfig(readProjectIconFromMetadata(project.metadata));
    setMetadataText(formatEditableMetadata(project.metadata));
    setError('');
    setConfirmingDelete(false);
    setDeleteInput('');
  }, [project.id, project.name, project.root, project.metadata]);

  const browse = async (path?: string) => {
    setLoadingDir(true);
    setError('');
    try {
      const listing = await listGatewayDirs(config, path);
      setDirListing(listing);
      setBrowsing(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to browse server folders.');
    } finally {
      setLoadingDir(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Project name is required.');
      return;
    }
    let parsedMetadata: Record<string, unknown> = {};
    try {
      const parsed = metadataText.trim() ? JSON.parse(metadataText) : {};
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        setError('Metadata must be a valid JSON object.');
        return;
      }
      parsedMetadata = parsed as Record<string, unknown>;
    } catch {
      setError('Metadata must be valid JSON.');
      return;
    }

    const mergedMetadata = mergeProjectIconIntoMetadata(parsedMetadata, iconConfig);

    setSaving(true);
    setError('');
    try {
      await onUpdateProject({
        name: name.trim(),
        root: root.trim() || undefined,
        create: root.trim() ? createFolder : undefined,
        metadata: mergedMetadata,
      });
      onNotify('Project settings updated.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update project settings.';
      setError(msg);
      onNotify(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await onDeleteProject();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete project.', 'error');
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSave}
        className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[var(--border-subtle)]">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">General Settings</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Update display name, local workspace folder, and custom project metadata.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving || !name.trim()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed transition-opacity cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            Save Changes
          </button>
        </div>

        <div className="p-4 space-y-5">
          {error && (
            <div className="px-3 py-2 text-xs rounded-[var(--radius-sm)] border border-[var(--status-err)]/40 bg-[var(--status-err)]/10 text-[var(--status-err)]">
              {error}
            </div>
          )}

          {/* Project Name */}
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Project Name</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. eay-gateway"
              className="w-full max-w-md px-3 py-2 text-sm rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] focus:border-[var(--accent)] focus:outline-none text-[var(--text-primary)]"
            />
          </label>

          {/* Project Icon */}
          <div className="max-w-xl">
            <ProjectIconPicker
              project={project}
              config={config}
              value={iconConfig}
              onChange={setIconConfig}
            />
          </div>

          {/* Workspace Root Folder */}
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Workspace Root Folder
            </span>
            <p className="text-[11px] text-[var(--text-muted)]">
              Absolute folder on the gateway host. Agents and file explorer tools are confined strictly inside this path.
            </p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={root}
                onChange={(e) => setRoot(e.target.value)}
                placeholder="/Users/you/projects/my-app"
                className="flex-1 px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] focus:border-[var(--accent)] focus:outline-none text-[var(--text-primary)]"
              />
              <button
                type="button"
                onClick={() => browse(root.trim() || undefined)}
                disabled={loadingDir}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                {loadingDir ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FolderOpen className="w-3.5 h-3.5" />
                )}
                Browse
              </button>
            </div>

            {root.trim() && (
              <label className="inline-flex items-center gap-2 pt-1 text-xs text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={createFolder}
                  onChange={(e) => setCreateFolder(e.target.checked)}
                  className="accent-[var(--accent)]"
                />
                <FolderPlus className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                Create folder if it doesn&apos;t exist on disk
              </label>
            )}

            {browsing && dirListing && (
              <div className="mt-2 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] overflow-hidden">
                <div className="px-3 py-2 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 min-w-0 font-mono text-[var(--text-secondary)] truncate">
                    {dirListing.parent && (
                      <button
                        type="button"
                        onClick={() => browse(dirListing.parent || undefined)}
                        className="p-1 rounded hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                        title="Parent folder"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <span className="truncate">{dirListing.path}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setRoot(dirListing.path);
                        setBrowsing(false);
                      }}
                      className="px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
                    >
                      Select This Folder
                    </button>
                    <button
                      type="button"
                      onClick={() => setBrowsing(false)}
                      className="px-2 py-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                </div>
                <div className="max-h-48 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                  {dirListing.dirs.length === 0 ? (
                    <div className="px-3 py-4 text-xs text-[var(--text-muted)] text-center">
                      No subdirectories here.
                    </div>
                  ) : (
                    dirListing.dirs.map((dirName) => {
                      const nextPath = `${dirListing.path.replace(/\/$/, '')}/${dirName}`;
                      return (
                        <button
                          key={nextPath}
                          type="button"
                          onClick={() => browse(nextPath)}
                          className="w-full px-3 py-1.5 flex items-center justify-between gap-2 text-left text-xs hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <Folder className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                            <span className="font-mono truncate">{dirName}</span>
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Raw Metadata JSON */}
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Advanced Metadata (JSON)
            </span>
            <p className="text-[11px] text-[var(--text-muted)]">
              Custom key-value metadata stored with the project on the gateway. Per-project defaults are kept under <code className="font-mono">defaults</code>.
            </p>
            <textarea
              aria-label="Project metadata JSON"
              value={metadataText}
              onChange={(e) => setMetadataText(e.target.value)}
              rows={6}
              className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] focus:border-[var(--accent)] focus:outline-none text-[var(--text-primary)] resize-y"
            />
          </label>
        </div>
      </form>

      {/* Danger Zone */}
      <section className="rounded-[var(--radius-md)] border border-[var(--status-err)]/40 bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--status-err)] flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" />
              Danger Zone
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Remove this project record from the gateway. Local files on disk are not deleted.
            </p>
          </div>
          {!confirmingDelete && (
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--status-err)]/60 text-[var(--status-err)] hover:bg-[var(--status-err)]/10 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Project
            </button>
          )}
        </div>

        {confirmingDelete && (
          <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3">
            <p className="text-xs text-[var(--text-secondary)]">
              Type <code className="font-mono text-[var(--text-primary)]">{project.name}</code> to confirm deleting this project.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                aria-label="Confirm project name to delete"
                value={deleteInput}
                onChange={(e) => setDeleteInput(e.target.value)}
                placeholder={project.name}
                className="flex-1 min-w-[200px] max-w-sm px-3 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] focus:border-[var(--status-err)] focus:outline-none text-[var(--text-primary)]"
              />
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting || deleteInput.trim() !== project.name}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--status-err)] text-white hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed transition-opacity cursor-pointer"
              >
                {deleting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                Confirm Delete
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmingDelete(false);
                  setDeleteInput('');
                }}
                className="px-2.5 py-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
