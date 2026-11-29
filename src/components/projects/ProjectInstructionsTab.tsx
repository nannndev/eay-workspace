import React, { useEffect, useState } from 'react';
import { Bookmark, Check, FolderOpen, HardDrive, Loader2, RefreshCw, RotateCcw, Save } from 'lucide-react';
import {
  GatewayConfig,
  GatewayProject,
  GatewayProjectFootprint,
} from '../../types/gateway';
import {
  getProjectFiles,
  getProjectMemory,
  saveProjectMemory,
  syncProjectFootprint,
  writeProjectFile,
} from '../../lib/gateway';

interface ProjectInstructionsTabProps {
  config: GatewayConfig;
  project: GatewayProject;
  footprint?: GatewayProjectFootprint | null;
  onSaveInstructions: (instructions: string) => Promise<void>;
  onFootprintChanged: () => void;
  onOpenSettingsTab: () => void;
  onNotify: (message: string, kind?: 'success' | 'error') => void;
}

const TEMPLATES: Array<{ label: string; content: string }> = [
  {
    label: 'Codebase Conventions',
    content: [
      '# Project Conventions',
      '- Follow strict TypeScript types; avoid `any`.',
      '- Keep components small and modular.',
      '- Run tests and typecheck before finishing changes.',
    ].join('\n'),
  },
  {
    label: 'Architecture Notes',
    content: [
      '# Architecture',
      '- Stack: React + TypeScript + Vite + Tailwind CSS',
      '- Keep business logic in pure helper modules under `src/lib/`.',
      '- Never hardcode secrets or environment tokens in source files.',
    ].join('\n'),
  },
];

export const ProjectInstructionsTab: React.FC<ProjectInstructionsTabProps> = ({
  config,
  project,
  footprint,
  onSaveInstructions,
  onFootprintChanged,
  onOpenSettingsTab,
  onNotify,
}) => {
  const [instructions, setInstructions] = useState(project.instructions || '');
  const [savingInstructions, setSavingInstructions] = useState(false);

  const [rulesContent, setRulesContent] = useState('');
  const [initialRulesContent, setInitialRulesContent] = useState('');
  const [loadingRules, setLoadingRules] = useState(false);
  const [rulesExistsOnDisk, setRulesExistsOnDisk] = useState(false);
  const [savingRules, setSavingRules] = useState(false);
  const [syncingFootprint, setSyncingFootprint] = useState(false);

  const [memoryContent, setMemoryContent] = useState('');
  const [initialMemoryContent, setInitialMemoryContent] = useState('');
  const [loadingMemory, setLoadingMemory] = useState(false);
  const [savingMemory, setSavingMemory] = useState(false);

  useEffect(() => {
    setInstructions(project.instructions || '');
  }, [project.id, project.instructions]);

  useEffect(() => {
    let cancelled = false;
    if (!project.root) {
      setRulesContent('');
      setInitialRulesContent('');
      setRulesExistsOnDisk(false);
      return;
    }
    setLoadingRules(true);
    getProjectFiles(config, project.id, '.eay/rules.md')
      .then((res) => {
        if (cancelled) return;
        const hasFile = typeof res.content === 'string';
        const text = hasFile ? res.content || '' : '';
        setRulesContent(text);
        setInitialRulesContent(text);
        setRulesExistsOnDisk(hasFile);
      })
      .catch(() => {
        if (cancelled) return;
        setRulesContent('');
        setInitialRulesContent('');
        setRulesExistsOnDisk(false);
      })
      .finally(() => {
        if (!cancelled) setLoadingRules(false);
      });
    return () => {
      cancelled = true;
    };
  }, [config, project.id, project.root, footprint?.rules_bytes]);

  const isInstructionsDirty = instructions !== (project.instructions || '');
  const isRulesDirty = rulesContent !== initialRulesContent;
  const isMemoryDirty = memoryContent !== initialMemoryContent;

  useEffect(() => {
    let cancelled = false;
    if (!project.root) {
      setMemoryContent('');
      setInitialMemoryContent('');
      return;
    }
    setLoadingMemory(true);
    getProjectMemory(config, project.id)
      .then((res) => {
        if (cancelled) return;
        const text = res.content || '';
        setMemoryContent(text);
        setInitialMemoryContent(text);
      })
      .catch(() => {
        if (cancelled) return;
        setMemoryContent('');
        setInitialMemoryContent('');
      })
      .finally(() => {
        if (!cancelled) setLoadingMemory(false);
      });
    return () => {
      cancelled = true;
    };
  }, [config, project.id, project.root, footprint?.memory_bytes]);

  const handleSaveMemory = async () => {
    if (!project.root) return;
    setSavingMemory(true);
    try {
      await saveProjectMemory(config, project.id, memoryContent);
      setInitialMemoryContent(memoryContent);
      onFootprintChanged();
      onNotify('Saved .eay/memory.md to workspace disk.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to write .eay/memory.md.', 'error');
    } finally {
      setSavingMemory(false);
    }
  };

  const handleSaveInstructions = async () => {
    setSavingInstructions(true);
    try {
      await onSaveInstructions(instructions);
      onNotify('Shared project instructions saved.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save instructions.', 'error');
    } finally {
      setSavingInstructions(false);
    }
  };

  const handleSaveRules = async () => {
    if (!project.root) return;
    setSavingRules(true);
    try {
      await writeProjectFile(config, project.id, '.eay/rules.md', rulesContent);
      setInitialRulesContent(rulesContent);
      setRulesExistsOnDisk(true);
      onFootprintChanged();
      onNotify('Saved .eay/rules.md to workspace disk.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to write .eay/rules.md.', 'error');
    } finally {
      setSavingRules(false);
    }
  };

  const handleSyncFootprint = async () => {
    setSyncingFootprint(true);
    try {
      await syncProjectFootprint(config, project.id);
      onFootprintChanged();
      onNotify('Synced project instructions to .eay/ on disk.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to sync .eay/ folder.', 'error');
    } finally {
      setSyncingFootprint(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Shared Gateway Instructions */}
      <section className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[var(--border-subtle)]">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Shared Project Instructions
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Automatically injected into every chat and agent request scoped to this project (<code className="font-mono">x-eay-project</code>).
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isInstructionsDirty && (
              <button
                type="button"
                onClick={() => setInstructions(project.instructions || '')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            )}
            <button
              type="button"
              onClick={handleSaveInstructions}
              disabled={!isInstructionsDirty || savingInstructions}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed transition-opacity cursor-pointer"
            >
              {savingInstructions ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              Save Instructions
            </button>
          </div>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
            <div className="flex items-center gap-2">
              <span>Insert starter:</span>
              {TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() =>
                    setInstructions((prev) =>
                      prev.trim() ? `${prev.trim()}\n\n${tpl.content}` : tpl.content
                    )
                  }
                  className="px-2 py-0.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] transition-colors cursor-pointer"
                >
                  + {tpl.label}
                </button>
              ))}
            </div>
            <span className="font-mono tabular-nums">
              {instructions.length.toLocaleString()} chars
            </span>
          </div>

          <textarea
            aria-label="Shared project instructions"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            rows={10}
            placeholder="Describe repository structure, coding conventions, design constraints, test commands, or domain rules..."
            className="w-full px-3.5 py-3 text-xs font-mono leading-relaxed rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] focus:border-[var(--accent)] focus:outline-none text-[var(--text-primary)] placeholder:text-[var(--text-muted)] resize-y"
          />
        </div>
      </section>

      {/* Dual-Store Disk Footprint & .eay/rules.md */}
      <section className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[var(--border-subtle)]">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-[var(--accent)]" />
              Local Disk Footprint (.eay/)
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Mirrors project rules to <code className="font-mono">.eay/rules.md</code> and session transcripts to <code className="font-mono">.eay/sessions/</code> for git-friendly version control.
            </p>
          </div>
          {project.root && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSyncFootprint}
                disabled={syncingFootprint}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingFootprint ? 'animate-spin' : ''}`} />
                Sync to Disk
              </button>
              <button
                type="button"
                onClick={handleSaveRules}
                disabled={!isRulesDirty || savingRules}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed transition-opacity cursor-pointer"
              >
                {savingRules ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                Save .eay/rules.md
              </button>
            </div>
          )}
        </div>

        {!project.root ? (
          <div className="px-6 py-8 text-center">
            <FolderOpen className="w-6 h-6 mx-auto text-[var(--text-muted)]" />
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              No workspace root folder attached to this project.
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Attach a local folder in Settings to enable file tools, git status, and <code className="font-mono">.eay/rules.md</code> disk sync.
            </p>
            <button
              type="button"
              onClick={onOpenSettingsTab}
              className="mt-4 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              Configure Workspace Folder
            </button>
          </div>
        ) : (
          <div className="p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-[var(--text-muted)]">
              <span>root: {project.root}</span>
              <span>·</span>
              <span className="tabular-nums">
                rules.md: {footprint?.has_rules || rulesExistsOnDisk ? `${footprint?.rules_bytes ?? rulesContent.length} B` : 'not created'}
              </span>
              <span>·</span>
              <span className="tabular-nums">
                disk sessions: {footprint?.sessions_count ?? 0}
              </span>
              <span>·</span>
              <span>
                .gitignore: {footprint?.gitignore_configured ? 'configured' : 'not configured'}
              </span>
            </div>

            {loadingRules ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs font-mono text-[var(--text-muted)]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Reading .eay/rules.md…
              </div>
            ) : (
              <textarea
                aria-label=".eay/rules.md file editor"
                value={rulesContent}
                onChange={(e) => setRulesContent(e.target.value)}
                rows={8}
                placeholder="Click 'Sync to Disk' to generate .eay/rules.md from your shared instructions, or write project-local rules directly here..."
                className="w-full px-3.5 py-3 text-xs font-mono leading-relaxed rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] focus:border-[var(--accent)] focus:outline-none text-[var(--text-primary)] placeholder:text-[var(--text-muted)] resize-y"
              />
            )}
          </div>
        )}
      </section>

      {/* Persistent Project Memory (.eay/memory.md) */}
      {project.root && (
        <section className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[var(--border-subtle)]">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
                <Bookmark className="w-4 h-4 text-[var(--accent-secondary)]" />
                Project Memory (.eay/memory.md)
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Durable facts, architecture decisions, and pinned chat notes automatically injected into agent sessions (and writable via the <code className="font-mono">save_memory</code> tool).
              </p>
            </div>
            <div className="flex items-center gap-2">
              {isMemoryDirty && (
                <button
                  type="button"
                  onClick={() => setMemoryContent(initialMemoryContent)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
              )}
              <button
                type="button"
                onClick={handleSaveMemory}
                disabled={!isMemoryDirty || savingMemory}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed transition-opacity cursor-pointer"
              >
                {savingMemory ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                Save .eay/memory.md
              </button>
            </div>
          </div>

          <div className="p-4 space-y-2.5">
            <div className="flex items-center justify-between text-[11px] font-mono text-[var(--text-muted)]">
              <span>path: {project.root}/.eay/memory.md</span>
              <span className="tabular-nums">{memoryContent.length.toLocaleString()} chars</span>
            </div>
            {loadingMemory ? (
              <div className="py-6 flex items-center justify-center gap-2 text-xs font-mono text-[var(--text-muted)]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Reading .eay/memory.md…
              </div>
            ) : (
              <textarea
                aria-label=".eay/memory.md file editor"
                value={memoryContent}
                onChange={(e) => setMemoryContent(e.target.value)}
                rows={8}
                placeholder="# Project Memory&#10;&#10;- Dev server runs on port 5173&#10;- Use eay_tasks for ticket tracking..."
                className="w-full px-3.5 py-3 text-xs font-mono leading-relaxed rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] focus:border-[var(--accent)] focus:outline-none text-[var(--text-primary)] placeholder:text-[var(--text-muted)] resize-y"
              />
            )}
          </div>
        </section>
      )}
    </div>
  );
};
