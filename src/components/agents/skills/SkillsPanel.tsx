import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, HardDriveDownload, Plus, Sparkles, Store, Upload } from 'lucide-react';
import {
  GatewayConfig,
  GatewaySkill,
  MarketplaceSkillDetail,
  MarketplaceSkillItem,
} from '../../../types/gateway';
import {
  deleteSkill,
  fetchMarketplaceSkill,
  MarketplaceLeaderboardView,
  searchMarketplaceSkills,
  toggleSkill,
  upsertSkill,
} from '../../../lib/gateway';
import { parseSkillMarkdown } from './skillsHelpers';
import { InstalledSkillsList } from './InstalledSkillsList';
import { SkillsMarketplaceBrowser } from './SkillsMarketplaceBrowser';
import { SkillRightDrawer } from './SkillRightDrawer';
import { LocalSkillsImportModal } from './LocalSkillsImportModal';

interface SkillsPanelProps {
  config: GatewayConfig;
  isConnected: boolean;
  skills: GatewaySkill[];
  onRefresh: () => Promise<void>;
  onStatus: (msg: string) => void;
}

const PAGE_SIZE = 20;

export const SkillsPanel: React.FC<SkillsPanelProps> = ({
  config,
  isConnected,
  skills,
  onRefresh,
  onStatus,
}) => {
  const [leftTab, setLeftTab] = useState<'installed' | 'marketplace'>('installed');
  const [installedSearch, setInstalledSearch] = useState('');
  const [installedStatusFilter, setInstalledStatusFilter] = useState<'all' | 'enabled' | 'paused'>('all');
  const [expandedSkillName, setExpandedSkillName] = useState<string | null>(null);
  const [localImportOpen, setLocalImportOpen] = useState(false);

  // Editor state (collapsed by default — opens on "+ New Skill", "Edit", "Import SKILL.md", or "Customize")
  const [skillFormOpen, setSkillFormOpen] = useState(false);
  const [editingSkillName, setEditingSkillName] = useState<string | null>(null);
  const [skillName, setSkillName] = useState('');
  const [skillDesc, setSkillDesc] = useState('');
  const [skillPrompt, setSkillPrompt] = useState('');
  const [editorMode, setEditorMode] = useState<'write' | 'preview'>('write');
  const [busy, setBusy] = useState(false);

  // Marketplace state (mirrors skills.sh: All Time / Trending (24h) / Hot + Official + Topics + Search)
  const [marketView, setMarketView] = useState<MarketplaceLeaderboardView>('all-time');
  const [marketOfficialOnly, setMarketOfficialOnly] = useState(false);
  const [marketDisplayMode, setMarketDisplayMode] = useState<'leaderboard' | 'cards'>('leaderboard');
  const [marketQuery, setMarketQuery] = useState('');
  const [marketInput, setMarketInput] = useState('');
  const [marketResults, setMarketResults] = useState<MarketplaceSkillItem[]>([]);
  const [marketTotal, setMarketTotal] = useState(0);
  const [marketHasMore, setMarketHasMore] = useState(false);
  const [marketLoading, setMarketLoading] = useState(false);
  const [marketLoadingMore, setMarketLoadingMore] = useState(false);
  const [marketError, setMarketError] = useState('');
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [justSyncedIds, setJustSyncedIds] = useState<Set<string>>(() => new Set());
  const [previewingMarket, setPreviewingMarket] = useState<{
    item: MarketplaceSkillItem;
    detail: MarketplaceSkillDetail | null;
    loading: boolean;
  } | null>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const marketInitializedRef = useRef(false);

  const installedNames = useMemo(
    () => new Set(skills.map((s) => s.name.toLowerCase())),
    [skills]
  );

  const filteredInstalled = useMemo(() => {
    const q = installedSearch.trim().toLowerCase();
    return skills.filter((sk) => {
      if (installedStatusFilter === 'enabled' && !sk.enabled) return false;
      if (installedStatusFilter === 'paused' && sk.enabled) return false;
      if (!q) return true;
      return (
        sk.name.toLowerCase().includes(q) ||
        (sk.description || '').toLowerCase().includes(q) ||
        sk.prompt.toLowerCase().includes(q)
      );
    });
  }, [skills, installedSearch, installedStatusFilter]);

  const runMarketplaceSearch = useCallback(
    async (
      q: string,
      opts?: { view?: MarketplaceLeaderboardView; official?: boolean }
    ) => {
      if (!isConnected) return;
      const effectiveView = opts?.view ?? marketView;
      const effectiveOfficial = opts?.official ?? marketOfficialOnly;
      setMarketLoading(true);
      setMarketError('');
      try {
        const res = await searchMarketplaceSkills(config, q, PAGE_SIZE, 0, {
          view: effectiveView,
          official: effectiveOfficial,
        });
        setMarketResults(res.skills);
        setMarketTotal(res.total);
        setMarketHasMore(res.has_more);
      } catch (err) {
        setMarketError(
          err instanceof Error ? err.message : 'Failed to load skills.sh marketplace.'
        );
      } finally {
        setMarketLoading(false);
      }
    },
    [config, isConnected, marketOfficialOnly, marketView]
  );

  const loadMoreMarketplace = useCallback(async () => {
    if (!isConnected || marketLoading || marketLoadingMore || !marketHasMore) return;
    setMarketLoadingMore(true);
    try {
      const nextOffset = marketResults.length;
      const res = await searchMarketplaceSkills(config, marketQuery, PAGE_SIZE, nextOffset, {
        view: marketView,
        official: marketOfficialOnly,
      });
      setMarketResults((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        const appended = res.skills.filter((x) => !seen.has(x.id));
        return [...prev, ...appended];
      });
      setMarketTotal(res.total);
      setMarketHasMore(res.has_more);
    } catch (err) {
      setMarketError(
        err instanceof Error ? err.message : 'Failed to load more skills.'
      );
    } finally {
      setMarketLoadingMore(false);
    }
  }, [
    config,
    isConnected,
    marketHasMore,
    marketLoading,
    marketLoadingMore,
    marketOfficialOnly,
    marketQuery,
    marketResults.length,
    marketView,
  ]);

  useEffect(() => {
    if (leftTab === 'marketplace' && isConnected && !marketInitializedRef.current) {
      marketInitializedRef.current = true;
      void runMarketplaceSearch(marketQuery, { view: marketView, official: marketOfficialOnly });
    }
  }, [leftTab, isConnected, marketOfficialOnly, marketQuery, marketView, runMarketplaceSearch]);

  // Infinite scroll observer
  useEffect(() => {
    if (leftTab !== 'marketplace' || !marketHasMore || marketLoading || marketLoadingMore) {
      return;
    }
    const el = loadMoreSentinelRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void loadMoreMarketplace();
        }
      },
      { rootMargin: '260px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [leftTab, marketHasMore, marketLoading, marketLoadingMore, loadMoreMarketplace]);

  const resetSkillForm = () => {
    setSkillFormOpen(false);
    setEditingSkillName(null);
    setSkillName('');
    setSkillDesc('');
    setSkillPrompt('');
    setEditorMode('write');
    setPreviewingMarket(null);
  };

  const openNewSkillForm = () => {
    setPreviewingMarket(null);
    setEditingSkillName(null);
    setSkillName('');
    setSkillDesc('');
    setSkillPrompt('');
    setEditorMode('write');
    setSkillFormOpen(true);
  };

  const loadSkillIntoForm = (sk: GatewaySkill) => {
    setPreviewingMarket(null);
    setEditingSkillName(sk.name);
    setSkillName(sk.name);
    setSkillDesc(sk.description || '');
    setSkillPrompt(sk.prompt || '');
    setSkillFormOpen(true);
  };

  const handleSaveSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skillName.trim() || !skillPrompt.trim()) return;
    setBusy(true);
    onStatus('');
    try {
      const existing = skills.find((s) => s.name === skillName.trim());
      await upsertSkill(config, {
        name: skillName.trim(),
        description: skillDesc.trim() || undefined,
        prompt: skillPrompt.trim(),
        source: existing?.source,
      });
      const wasEditing = editingSkillName;
      resetSkillForm();
      await onRefresh();
      onStatus(wasEditing ? `Updated skill +${wasEditing}.` : 'Skill preset saved.');
    } catch (err) {
      onStatus(err instanceof Error ? err.message : 'Failed to save skill.');
    } finally {
      setBusy(false);
    }
  };

  const handleUploadSkillMd = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseSkillMarkdown(text);
    const fallbackName = file.name
      .replace(/\.md$/i, '')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '-');
    setPreviewingMarket(null);
    setEditingSkillName(null);
    setSkillFormOpen(true);
    setSkillName(
      (parsed.name || fallbackName || 'imported-skill')
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '-')
    );
    setSkillDesc(parsed.description || `Imported from ${file.name}`);
    setSkillPrompt(parsed.body);
    setEditorMode('preview');
    e.target.value = '';
  };

  const handlePreviewMarketplaceItem = async (item: MarketplaceSkillItem) => {
    if (!isConnected) return;
    setSkillFormOpen(false);
    setPreviewingMarket({ item, detail: null, loading: true });
    onStatus('');
    try {
      const detail = await fetchMarketplaceSkill(config, item.source, item.skillId);
      setPreviewingMarket((prev) =>
        prev && prev.item.id === item.id ? { item, detail, loading: false } : prev
      );
    } catch (err) {
      setPreviewingMarket(null);
      onStatus(
        err instanceof Error ? err.message : `Failed to load SKILL.md for ${item.name}.`
      );
    }
  };

  const handleInstallMarketplaceItem = async (
    item: MarketplaceSkillItem,
    cachedDetail?: MarketplaceSkillDetail | null
  ) => {
    if (!isConnected) return;
    setInstallingId(item.id);
    onStatus('');
    try {
      const detail =
        cachedDetail || (await fetchMarketplaceSkill(config, item.source, item.skillId));
      await upsertSkill(config, {
        name: detail.name,
        description: detail.description,
        prompt: detail.prompt,
        source: item.source,
      });
      await onRefresh();
      setJustSyncedIds((prev) => {
        const next = new Set(prev);
        next.add(item.id);
        return next;
      });
      onStatus(`Synced +${detail.name} from skills.sh (${item.source}).`);
    } catch (err) {
      onStatus(
        err instanceof Error ? err.message : `Failed to install ${item.name}.`
      );
    } finally {
      setInstallingId(null);
    }
  };

  const handleLoadMarketIntoEditor = (detail: MarketplaceSkillDetail) => {
    setPreviewingMarket(null);
    setEditingSkillName(null);
    setSkillName(detail.name);
    setSkillDesc(detail.description);
    setSkillPrompt(detail.prompt);
    setEditorMode('write');
    setSkillFormOpen(true);
  };

  const previewCleanMarkdown = useMemo(
    () => parseSkillMarkdown(skillPrompt).body,
    [skillPrompt]
  );

  const hasRightPane = Boolean(previewingMarket) || skillFormOpen;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT PANE: Installed Skills + Marketplace Browser */}
      <div
        className={`${
          hasRightPane ? 'lg:col-span-7' : 'lg:col-span-12'
        } space-y-3 transition-all duration-200`}
      >
        {/* Sub-switcher: Installed vs Marketplace + On-demand Create/Import actions */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setLeftTab('installed')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] transition-colors cursor-pointer whitespace-nowrap ${
                leftTab === 'installed'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Installed</span>
              <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                {skills.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('marketplace')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] transition-colors cursor-pointer whitespace-nowrap ${
                leftTab === 'marketplace'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Store className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Marketplace</span>
              <span className="font-mono text-[10px] text-[var(--text-muted)]">skills.sh</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {leftTab === 'marketplace' && (
              <a
                href="https://skills.sh"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors"
              >
                <span>skills.sh</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            <button
              type="button"
              disabled={!isConnected}
              onClick={() => setLocalImportOpen(true)}
              title="Scan local ~/.agents, ~/.claude, ~/.cursor, ~/.codex skills and import without duplicates"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent)]/60 disabled:opacity-40 cursor-pointer"
            >
              <HardDriveDownload className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Import from Device</span>
            </button>
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Import SKILL.md</span>
              <input
                type="file"
                accept=".md,.txt"
                onChange={handleUploadSkillMd}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={openNewSkillForm}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Skill</span>
            </button>
          </div>
        </div>

        {/* INSTALLED TAB */}
        {leftTab === 'installed' && (
          <InstalledSkillsList
            skills={skills}
            filteredInstalled={filteredInstalled}
            installedSearch={installedSearch}
            onInstalledSearchChange={setInstalledSearch}
            statusFilter={installedStatusFilter}
            onStatusFilterChange={setInstalledStatusFilter}
            expandedSkillName={expandedSkillName}
            onToggleExpand={setExpandedSkillName}
            editingSkillName={editingSkillName}
            skillFormOpen={skillFormOpen}
            hasRightPane={hasRightPane}
            onBrowseMarketplace={() => setLeftTab('marketplace')}
            onToggleSkill={async (sk) => {
              await toggleSkill(config, sk.name, !sk.enabled);
              await onRefresh();
            }}
            onEditSkill={loadSkillIntoForm}
            onDeleteSkill={async (sk) => {
              await deleteSkill(config, sk.name);
              if (editingSkillName === sk.name) resetSkillForm();
              if (expandedSkillName === sk.name) setExpandedSkillName(null);
              await onRefresh();
            }}
          />
        )}

        {/* MARKETPLACE TAB (skills.sh) */}
        {leftTab === 'marketplace' && (
          <SkillsMarketplaceBrowser
            isConnected={isConnected}
            hasRightPane={hasRightPane}
            marketView={marketView}
            marketOfficialOnly={marketOfficialOnly}
            marketDisplayMode={marketDisplayMode}
            marketQuery={marketQuery}
            marketInput={marketInput}
            marketResults={marketResults}
            marketTotal={marketTotal}
            marketHasMore={marketHasMore}
            marketLoading={marketLoading}
            marketLoadingMore={marketLoadingMore}
            marketError={marketError}
            installedNames={installedNames}
            installingId={installingId}
            justSyncedIds={justSyncedIds}
            previewingMarket={previewingMarket}
            loadMoreSentinelRef={loadMoreSentinelRef}
            onMarketInputChange={setMarketInput}
            onSearchSubmit={(q) => {
              setMarketQuery(q);
              void runMarketplaceSearch(q, { view: marketView, official: marketOfficialOnly });
            }}
            onClearSearch={() => {
              setMarketInput('');
              setMarketQuery('');
              void runMarketplaceSearch('', {
                view: marketView,
                official: marketOfficialOnly,
              });
            }}
            onSelectView={(view) => {
              setMarketView(view);
              setMarketQuery('');
              setMarketInput('');
              void runMarketplaceSearch('', {
                view,
                official: marketOfficialOnly,
              });
            }}
            onToggleOfficial={() => {
              const nextOfficial = !marketOfficialOnly;
              setMarketOfficialOnly(nextOfficial);
              void runMarketplaceSearch(marketQuery, {
                view: marketView,
                official: nextOfficial,
              });
            }}
            onDisplayModeChange={setMarketDisplayMode}
            onSelectTopic={(nextQ) => {
              setMarketQuery(nextQ);
              setMarketInput(nextQ);
              void runMarketplaceSearch(nextQ, {
                view: marketView,
                official: marketOfficialOnly,
              });
            }}
            onPreviewItem={handlePreviewMarketplaceItem}
            onInstallItem={(item) => void handleInstallMarketplaceItem(item)}
            onLoadMore={() => void loadMoreMarketplace()}
          />
        )}
      </div>

      {/* RIGHT PANE: Animated on-demand Drawer (Preview OR Create/Edit Form) */}
      <SkillRightDrawer
        hasRightPane={hasRightPane}
        isConnected={isConnected}
        busy={busy}
        installingId={installingId}
        previewingMarket={previewingMarket}
        editingSkillName={editingSkillName}
        skillName={skillName}
        skillDesc={skillDesc}
        skillPrompt={skillPrompt}
        editorMode={editorMode}
        previewCleanMarkdown={previewCleanMarkdown}
        onClosePreview={() => setPreviewingMarket(null)}
        onInstallMarketplaceItem={(item, detail) =>
          void handleInstallMarketplaceItem(item, detail)
        }
        onLoadMarketIntoEditor={handleLoadMarketIntoEditor}
        onSaveSkill={handleSaveSkill}
        onUploadSkillMd={handleUploadSkillMd}
        onResetSkillForm={resetSkillForm}
        onSkillNameChange={setSkillName}
        onSkillDescChange={setSkillDesc}
        onSkillPromptChange={setSkillPrompt}
        onEditorModeChange={setEditorMode}
      />

      <LocalSkillsImportModal
        open={localImportOpen}
        config={config}
        onClose={() => setLocalImportOpen(false)}
        onImported={async (msg) => {
          await onRefresh();
          onStatus(msg);
        }}
      />
    </div>
  );
};
