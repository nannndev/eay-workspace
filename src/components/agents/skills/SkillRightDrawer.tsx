import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Code2,
  Download,
  ExternalLink,
  Eye,
  FileCode2,
  GitFork,
  Loader2,
  Plus,
  Star,
  Store,
  Upload,
  X,
} from 'lucide-react';
import { MarketplaceSkillDetail, MarketplaceSkillItem } from '../../../types/gateway';
import { MarkdownRenderer } from '../../ui/MarkdownRenderer';
import { MarkdownPreviewShimmer } from '../../ui/Shimmer';
import { estimateTokens, formatCompact, GitHubMark } from './skillsHelpers';

interface SkillRightDrawerProps {
  hasRightPane: boolean;
  isConnected: boolean;
  busy: boolean;
  installingId: string | null;
  previewingMarket: {
    item: MarketplaceSkillItem;
    detail: MarketplaceSkillDetail | null;
    loading: boolean;
  } | null;
  editingSkillName: string | null;
  skillName: string;
  skillDesc: string;
  skillPrompt: string;
  editorMode: 'write' | 'preview';
  previewCleanMarkdown: string;
  onClosePreview: () => void;
  onInstallMarketplaceItem: (
    item: MarketplaceSkillItem,
    cachedDetail?: MarketplaceSkillDetail | null
  ) => void;
  onLoadMarketIntoEditor: (detail: MarketplaceSkillDetail) => void;
  onSaveSkill: (e: React.FormEvent) => void;
  onUploadSkillMd: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onResetSkillForm: () => void;
  onSkillNameChange: (val: string) => void;
  onSkillDescChange: (val: string) => void;
  onSkillPromptChange: (val: string) => void;
  onEditorModeChange: (mode: 'write' | 'preview') => void;
}

export const SkillRightDrawer: React.FC<SkillRightDrawerProps> = ({
  hasRightPane,
  isConnected,
  busy,
  installingId,
  previewingMarket,
  editingSkillName,
  skillName,
  skillDesc,
  skillPrompt,
  editorMode,
  previewCleanMarkdown,
  onClosePreview,
  onInstallMarketplaceItem,
  onLoadMarketIntoEditor,
  onSaveSkill,
  onUploadSkillMd,
  onResetSkillForm,
  onSkillNameChange,
  onSkillDescChange,
  onSkillPromptChange,
  onEditorModeChange,
}) => {
  if (!hasRightPane) return null;

  return (
    <div className="lg:col-span-5 lg:sticky lg:top-4 lg:self-start z-10 w-full">
      <AnimatePresence mode="wait">
        <motion.div
          key={
            previewingMarket
              ? `preview-${previewingMarket.item.id}`
              : `form-${editingSkillName || 'new'}`
          }
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="w-full"
        >
          {previewingMarket ? (
            <div className="p-5 rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)] flex flex-col max-h-[calc(100vh-5.5rem)] space-y-4 shadow-xl">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-[var(--accent)]">
                    <Store className="w-3 h-3" />
                    <span>skills.sh Preview</span>
                  </div>
                  <div className="text-sm font-semibold font-mono text-[var(--text-primary)] mt-0.5 truncate">
                    +{previewingMarket.detail?.name || previewingMarket.item.name}
                  </div>
                  {(previewingMarket.detail?.description ||
                    previewingMarket.item.repo_stats?.description) && (
                    <div className="text-[11px] text-[var(--text-secondary)] mt-1 leading-relaxed">
                      {previewingMarket.detail?.description ||
                        previewingMarket.item.repo_stats?.description}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-2 text-[10.5px] font-mono text-[var(--text-muted)] tabular-nums">
                    <a
                      href={
                        previewingMarket.detail?.github_url ||
                        previewingMarket.item.repo_stats?.github_url ||
                        `https://github.com/${previewingMarket.item.source}`
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--accent)]"
                    >
                      <GitHubMark className="w-2.5 h-2.5" />
                      <span>{previewingMarket.item.source}</span>
                    </a>
                    {previewingMarket.item.repo_stats &&
                      previewingMarket.item.repo_stats.stars > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-0.5 text-amber-300">
                            <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                            {formatCompact(previewingMarket.item.repo_stats.stars)}
                          </span>
                        </>
                      )}
                    {previewingMarket.item.repo_stats &&
                      previewingMarket.item.repo_stats.forks > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-0.5">
                            <GitFork className="w-2.5 h-2.5" />
                            {formatCompact(previewingMarket.item.repo_stats.forks)}
                          </span>
                        </>
                      )}
                    {previewingMarket.detail && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          ~{estimateTokens(previewingMarket.detail.prompt).toLocaleString()} tok
                        </span>
                        <span aria-hidden="true">·</span>
                        <a
                          href={previewingMarket.detail.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-0.5 text-[var(--accent)] hover:underline"
                        >
                          <span>raw SKILL.md</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      </>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClosePreview}
                  className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  aria-label="Close preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Rendered Markdown Preview with smooth internal scroll */}
              <div className="flex-1 min-h-[180px] overflow-y-auto p-3.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs">
                {previewingMarket.loading || !previewingMarket.detail ? (
                  <MarkdownPreviewShimmer />
                ) : (
                  <MarkdownRenderer content={previewingMarket.detail.prompt} />
                )}
              </div>

              <div className="flex items-center gap-2 pt-1 shrink-0">
                <button
                  type="button"
                  disabled={
                    previewingMarket.loading ||
                    !previewingMarket.detail ||
                    installingId === previewingMarket.item.id
                  }
                  onClick={() =>
                    onInstallMarketplaceItem(previewingMarket.item, previewingMarket.detail)
                  }
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 cursor-pointer"
                >
                  {installingId === previewingMarket.item.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>Install Skill</span>
                </button>
                <button
                  type="button"
                  disabled={previewingMarket.loading || !previewingMarket.detail}
                  onClick={() =>
                    previewingMarket.detail && onLoadMarketIntoEditor(previewingMarket.detail)
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
                >
                  <FileCode2 className="w-3.5 h-3.5" />
                  <span>Customize</span>
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={onSaveSkill}
              className="p-5 rounded-[var(--radius-base)] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl space-y-4"
            >
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--border-subtle)]">
                <div className="text-sm font-semibold text-[var(--text-primary)] font-mono">
                  {editingSkillName ? `Edit +${editingSkillName}` : 'Create or Import Skill'}
                </div>
                <div className="flex items-center gap-1.5">
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Load SKILL.md</span>
                    <input
                      type="file"
                      accept=".md,.txt"
                      onChange={onUploadSkillMd}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={onResetSkillForm}
                    aria-label="Close skill editor"
                    title="Close"
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">
                  Skill Name
                </label>
                <input
                  type="text"
                  value={skillName}
                  onChange={(e) =>
                    onSkillNameChange(e.target.value.replace(/[^a-zA-Z0-9_-]/g, ''))
                  }
                  placeholder="react-best-practices"
                  className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">
                  Description
                </label>
                <input
                  type="text"
                  value={skillDesc}
                  onChange={(e) => onSkillDescChange(e.target.value)}
                  placeholder="Performance and architecture guidelines"
                  className="w-full px-3 py-2 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs text-[var(--text-secondary)]">
                    Skill Prompt Instructions
                  </label>
                  <div className="inline-flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                    <button
                      type="button"
                      onClick={() => onEditorModeChange('write')}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                        editorMode === 'write'
                          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Code2 className="w-3 h-3" />
                      <span>Write</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditorModeChange('preview')}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                        editorMode === 'preview'
                          ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Eye className="w-3 h-3" />
                      <span>Preview</span>
                    </button>
                  </div>
                </div>

                {editorMode === 'write' ? (
                  <textarea
                    value={skillPrompt}
                    onChange={(e) => onSkillPromptChange(e.target.value)}
                    rows={10}
                    placeholder="Paste markdown guidelines or SKILL.md instructions..."
                    className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                ) : (
                  <div className="min-h-[220px] max-h-[360px] overflow-y-auto p-3.5 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs">
                    {previewCleanMarkdown ? (
                      <MarkdownRenderer content={previewCleanMarkdown} />
                    ) : (
                      <div className="text-[var(--text-muted)] italic py-8 text-center">
                        Nothing to preview yet. Switch to Write or import a SKILL.md.
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between mt-1 text-[10px] font-mono text-[var(--text-muted)]">
                  <span>Supports headings, lists, tables & fenced code blocks</span>
                  <span>
                    {skillPrompt.length > 0
                      ? `${skillPrompt.length.toLocaleString()} chars · ~${estimateTokens(skillPrompt).toLocaleString()} tok`
                      : '0 chars'}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy || !isConnected || !skillName.trim() || !skillPrompt.trim()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{editingSkillName ? 'Update Skill' : 'Save Skill'}</span>
              </button>
            </form>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
