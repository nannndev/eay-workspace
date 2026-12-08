import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, CheckCircle2, ChevronUp, ExternalLink, FileText, Folder, FolderOpen, FolderPlus, GitBranch, RefreshCw, X } from 'lucide-react';
import { GatewayConfig, GatewayProject, GatewayProjectFootprint } from '../../types/gateway';
import { getProjectFootprint, syncProjectFootprint, type GatewayDirListing } from '../../lib/gateway';
import { ProjectGitHubClonePane } from './ProjectGitHubClonePane';
import { ProjectIcon } from '../projects/ProjectIcon';
import { ProjectIconPicker } from '../projects/ProjectIconPicker';
import {
  ProjectIconConfig,
  mergeProjectIconIntoMetadata,
  readProjectIconFromMetadata,
} from '../../lib/projects/projectIcon';

interface ProjectModalProps {
  isOpen: boolean;
  editingProject: GatewayProject | null;
  existingProjects?: GatewayProject[];
  onOpenExistingProject?: (projectId: string) => void;
  config?: GatewayConfig;
  onClose: () => void;
  onSave: (payload: {
    id?: string;
    name: string;
    instructions: string;
    metadata: Record<string, unknown>;
    root?: string;
    create?: boolean;
  }) => Promise<void>;
  listDirs: (path?: string) => Promise<GatewayDirListing>;
}

function normalizeProjectPath(raw?: string | null): string {
  if (!raw) return '';
  return raw.trim().replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
}

export const ProjectModal: React.FC<ProjectModalProps> = ({
  isOpen,
  editingProject,
  existingProjects = [],
  onOpenExistingProject,
  config,
  onClose,
  onSave,
  listDirs,
}) => {
  const [browser, setBrowser] = useState<GatewayDirListing | null>(null);
  const [browseError, setBrowseError] = useState('');

  const browse = async (path?: string) => {
    setBrowseError('');
    try {
      setBrowser(await listDirs(path));
    } catch (err) {
      setBrowseError(err instanceof Error ? err.message : 'Cannot list folders.');
    }
  };

  const [name, setName] = useState('');
  const [instructions, setInstructions] = useState('');
  const [metadataRaw, setMetadataRaw] = useState('{}');
  const [iconConfig, setIconConfig] = useState<ProjectIconConfig | null>(null);
  const [root, setRoot] = useState('');
  const [createFolder, setCreateFolder] = useState(false);
  const [sourceTab, setSourceTab] = useState<'local' | 'github'>('local');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Footprint Dual-Store state
  const [footprint, setFootprint] = useState<GatewayProjectFootprint | null>(null);
  const [syncingFootprint, setSyncingFootprint] = useState(false);
  const [footprintMsg, setFootprintMsg] = useState('');

  const duplicateProject = useMemo(() => {
    const normalized = normalizeProjectPath(root);
    if (!normalized) return null;
    return (
      existingProjects.find(
        (p) => p.id !== editingProject?.id && normalizeProjectPath(p.root) === normalized
      ) || null
    );
  }, [root, existingProjects, editingProject?.id]);

  useEffect(() => {
    if (isOpen) {
      setName(editingProject?.name || '');
      setInstructions(editingProject?.instructions || '');
      setRoot(editingProject?.root || '');
      setCreateFolder(false);
      setSourceTab('local');
      setBrowser(null);
      setBrowseError('');
      setIconConfig(readProjectIconFromMetadata(editingProject?.metadata));
      if (editingProject?.metadata) {
        const { icon: _ignoredIcon, ...restMeta } = editingProject.metadata;
        setMetadataRaw(JSON.stringify(restMeta, null, 2));
      } else {
        setMetadataRaw('{}');
      }
      setError('');
      setFootprintMsg('');

      if (editingProject?.id && editingProject?.root && config) {
        getProjectFootprint(config, editingProject.id)
          .then(setFootprint)
          .catch(() => setFootprint(null));
      } else {
        setFootprint(null);
      }
    }
  }, [isOpen, editingProject, config]);

  const handleSyncFootprint = async () => {
    if (!config || !editingProject?.id) return;
    setSyncingFootprint(true);
    setFootprintMsg('');
    try {
      const res = await syncProjectFootprint(config, editingProject.id);
      setFootprint(res.footprint);
      setFootprintMsg(`Synced ${res.synced_sessions} session(s) to .eay/sessions/`);
    } catch (err) {
      setFootprintMsg(err instanceof Error ? err.message : 'Sync failed');
    } finally {
      setSyncingFootprint(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const finalName = name.trim() || root.trim().split(/[\\/]/).filter(Boolean).pop() || '';
    if (!finalName) {
      setError('Pick a folder or enter a project name.');
      return;
    }
    if (root.trim() && !/^(\/|~|[A-Za-z]:[\\/])/.test(root.trim())) {
      setError('Folder must be an absolute path, e.g. /Users/you/code/shop');
      return;
    }
    let metadata: Record<string, unknown> = {};
    if (metadataRaw.trim()) {
      try {
        const parsed = JSON.parse(metadataRaw);
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
          throw new Error('Metadata must be a JSON object.');
        }
        metadata = parsed;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Invalid JSON metadata.');
        return;
      }
    }

    const mergedMetadata = mergeProjectIconIntoMetadata(metadata, iconConfig);

    setSaving(true);
    try {
      await onSave({
        id: editingProject?.id,
        name: finalName,
        instructions: instructions.trim(),
        metadata: mergedMetadata,
        ...(root.trim() ? { root: root.trim(), create: createFolder } : {}),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save project.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[3px] p-4"
          onClick={onClose}
        >
          <motion.form
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] overflow-hidden shadow-2xl"
          >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2">
            {editingProject || iconConfig ? (
              <ProjectIcon
                project={editingProject}
                config={config}
                iconOverride={iconConfig}
                className="w-4 h-4 shrink-0"
              />
            ) : (
              <FolderPlus className="w-4 h-4 text-[var(--text-secondary)]" />
            )}
            <h2 className="text-sm font-semibold m-0">
              {editingProject ? 'Edit Project' : 'Open Folder as Project'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {!editingProject && config && (
            <div className="flex items-center gap-1.5 p-1 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setSourceTab('local')}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                  sourceTab === 'local'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5" />
                Local Folder
              </button>
              <button
                type="button"
                onClick={() => setSourceTab('github')}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                  sourceTab === 'github'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <GitBranch className="w-3.5 h-3.5" />
                Clone from GitHub
              </button>
            </div>
          )}

          {!editingProject && config && sourceTab === 'github' ? (
            <ProjectGitHubClonePane
              config={config}
              listDirs={listDirs}
              existingProjects={existingProjects}
              onOpenExistingProject={(id) => {
                onClose();
                onOpenExistingProject?.(id);
              }}
              onCloned={onClose}
            />
          ) : (
            <>
          <div>
            <label htmlFor="project-root" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Folder
            </label>
            <div className="flex gap-2">
              <input
                id="project-root"
                type="text"
                value={root}
                onChange={(e) => setRoot(e.target.value)}
                placeholder="/Users/you/code/shop"
                spellCheck={false}
                className="flex-1 min-w-0 px-3 py-2 text-sm font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:border-[var(--accent)] outline-none"
              />
              <button
                type="button"
                onClick={() => (browser ? setBrowser(null) : browse(root.trim() || undefined))}
                className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                {browser ? 'Close' : 'Browse'}
              </button>
            </div>
            {browseError && <p className="mt-1.5 text-xs text-red-400 m-0">{browseError}</p>}
            {browser && (
              <div className="mt-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] overflow-hidden">
                <div className="flex items-center gap-2 px-2.5 py-1.5 border-b border-[var(--border-subtle)] text-xs">
                  <button
                    type="button"
                    disabled={!browser.parent}
                    onClick={() => browser.parent && browse(browser.parent)}
                    aria-label="Parent folder"
                    className="p-1 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                  </button>
                  <span className="flex-1 min-w-0 truncate font-mono text-[var(--text-secondary)]" title={browser.path}>
                    {browser.path}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setRoot(browser.path);
                      setBrowser(null);
                    }}
                    className="shrink-0 px-2.5 py-1 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90"
                  >
                    Use this folder
                  </button>
                </div>
                <ul className="max-h-48 overflow-y-auto m-0 p-1 list-none">
                  {browser.dirs.length === 0 && (
                    <li className="px-2 py-1.5 text-xs text-[var(--text-secondary)]">No subfolders</li>
                  )}
                  {browser.dirs.map((d) => (
                    <li key={d}>
                      <button
                        type="button"
                        onClick={() => browse(`${browser.path.replace(/\/$/, '')}/${d}`)}
                        className="w-full flex items-center gap-2 px-2 py-1.5 text-xs text-left rounded-[var(--radius-sm)] text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
                      >
                        <Folder className="w-3.5 h-3.5 shrink-0 text-[var(--text-secondary)]" />
                        <span className="truncate">{d}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <label className="mt-2 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <input type="checkbox" checked={createFolder} onChange={(e) => setCreateFolder(e.target.checked)} />
              Create the folder if it does not exist
            </label>
            <p className="mt-1.5 text-[11px] text-[var(--text-tertiary,var(--text-secondary))] m-0">
              Agents in this project can list, read, search and edit files inside this folder only.
            </p>
            {duplicateProject && (
              <div className="mt-2.5 p-3 rounded-[var(--radius-sm)] border border-amber-500/40 bg-amber-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-start gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="text-xs text-[var(--text-primary)]">
                    <div className="font-medium">
                      Folder already registered as <span className="font-mono">{duplicateProject.name}</span>
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 m-0">
                      Opening the existing project keeps Cortex, memory, and chat sessions together. You can still submit below to create a separate workspace.
                    </p>
                  </div>
                </div>
                {onOpenExistingProject && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenExistingProject(duplicateProject.id);
                    }}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-sm)] bg-amber-500 text-black hover:opacity-90 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Existing</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Project Name <span className="text-[var(--text-muted)] font-normal">(optional, defaults to the folder name)</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={root.trim().split(/[\\/]/).filter(Boolean).pop() || 'e.g. eay-gateway'}
              className="w-full px-3 py-2 text-sm rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:border-[var(--accent)] outline-none"
            />
          </div>

          <ProjectIconPicker
            project={editingProject}
            config={config}
            value={iconConfig}
            onChange={setIconConfig}
          />

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Shared Instructions (injected via x-eay-project)
            </label>
            <textarea
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              rows={4}
              placeholder="Shared context, language preference, repo conventions, or research rubric applied to every agent and subagent in this project."
              className="w-full px-3 py-2 text-sm rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:border-[var(--accent)] outline-none resize-y"
            />
          </div>

          {/* Dual-Store Local Project Footprint (.eay/) */}
          {editingProject?.root && (
            <div className="p-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Folder className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    Local Footprint (Dual-Store)
                  </span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--accent)]/10 text-[var(--accent)] font-medium">
                    .eay/
                  </span>
                </div>
                <button
                  type="button"
                  disabled={syncingFootprint || !config}
                  onClick={handleSyncFootprint}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${syncingFootprint ? 'animate-spin text-[var(--accent)]' : ''}`}
                  />
                  <span>{syncingFootprint ? 'Syncing...' : 'Sync to Disk'}</span>
                </button>
              </div>

              <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed m-0">
                Turns auto-flush to <code className="font-mono text-[var(--text-primary)]">.eay/sessions/</code>.
                Rules in <code className="font-mono text-[var(--text-primary)]">.eay/rules.md</code> are injected into prompts.
              </p>

              {footprint && (
                <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] font-mono">
                  <div className="p-2 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                    <div className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider mb-0.5">
                      Rules File
                    </div>
                    <div className="text-[var(--text-primary)] flex items-center gap-1">
                      {footprint.has_rules ? (
                        <>
                          <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                          <span>.eay/rules.md ({footprint.rules_bytes} B)</span>
                        </>
                      ) : (
                        <span className="text-[var(--text-muted)]">Not scaffolded</span>
                      )}
                    </div>
                  </div>
                  <div className="p-2 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                    <div className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider mb-0.5">
                      Archived Sessions
                    </div>
                    <div className="text-[var(--text-primary)] flex items-center gap-1">
                      <FileText className="w-3 h-3 text-[var(--accent)]" />
                      <span>{footprint.sessions_count} on disk (.md &amp; .json)</span>
                    </div>
                  </div>
                </div>
              )}

              {footprintMsg && (
                <div className="text-[11px] font-mono text-[var(--accent)] flex items-center gap-1">
                  <span>✓</span>
                  <span>{footprintMsg}</span>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Metadata JSON (optional)
            </label>
            <textarea
              value={metadataRaw}
              onChange={(e) => setMetadataRaw(e.target.value)}
              rows={3}
              className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:border-[var(--accent)] outline-none"
            />
          </div>

          {error && <p className="text-xs text-red-400 m-0">{error}</p>}
            </>
          )}
        </div>

        {sourceTab === 'local' && (
        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 text-xs font-medium rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            {saving ? 'Saving...' : editingProject ? 'Update Project' : 'Create Project'}
          </button>
        </div>
        )}
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
