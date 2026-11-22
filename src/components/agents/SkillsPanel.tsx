import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BadgeCheck,
  Check,
  Clock,
  Code2,
  Download,
  ExternalLink,
  Eye,
  FileCode2,
  Flame,
  GitFork,
  LayoutGrid,
  List,
  Loader2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Star,
  Store,
  Trash2,
  TrendingUp,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import {
  GatewayConfig,
  GatewaySkill,
  MarketplaceSkillDetail,
  MarketplaceSkillItem,
} from '../../types/gateway';
import {
  deleteSkill,
  fetchMarketplaceSkill,
  MarketplaceLeaderboardView,
  searchMarketplaceSkills,
  toggleSkill,
  upsertSkill,
} from '../../lib/gatewayClient';
import { MarkdownRenderer } from '../MarkdownRenderer';
import { MarkdownPreviewShimmer, MarketplaceCardShimmer } from '../ui/Shimmer';

interface SkillsPanelProps {
  config: GatewayConfig;
  isConnected: boolean;
  skills: GatewaySkill[];
  onRefresh: () => Promise<void>;
  onStatus: (msg: string) => void;
}

const MARKETPLACE_TOPICS = [
  { label: 'React', query: 'react' },
  { label: 'TypeScript', query: 'typescript' },
  { label: 'Next.js', query: 'nextjs' },
  { label: 'Tailwind', query: 'tailwind' },
  { label: 'AI / Agents', query: 'agent' },
  { label: 'Design / UI', query: 'design' },
  { label: 'Rust', query: 'rust' },
  { label: 'Python', query: 'python' },
  { label: 'Three.js', query: 'threejs' },
  { label: 'Supabase', query: 'supabase' },
  { label: 'Cloudflare', query: 'cloudflare' },
  { label: 'Mobile', query: 'mobile' },
  { label: 'Testing', query: 'testing' },
  { label: 'Security', query: 'security' },
  { label: 'DevOps', query: 'docker' },
];

const WeeklySparkline: React.FC<{ values?: number[] }> = ({ values }) => {
  if (!values || values.length < 2) {
    return <span className="text-[10px] font-mono text-[var(--text-muted)]/50">—</span>;
  }
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = Math.max(1, max - min);
  const w = 68;
  const h = 18;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - 2 - ((v - min) / range) * (h - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const rising = values[values.length - 1] >= values[0];
  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      className="shrink-0 overflow-visible"
      aria-label="8-week install activity"
    >
      <polyline
        fill="none"
        stroke={rising ? 'var(--accent)' : 'var(--text-muted)'}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
    </svg>
  );
};

const GitHubMark: React.FC<{ className?: string }> = ({ className = 'w-3 h-3' }) => (
  <svg viewBox="0 0 16 16" fill="currentColor" className={className} aria-hidden="true">
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
  </svg>
);

function parseSkillMarkdown(raw: string): {
  name?: string;
  description?: string;
  body: string;
} {
  const trimmed = raw.replace(/^\uFEFF/, '');
  const match = trimmed.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { body: trimmed.trim() };
  }
  const fm = match[1];
  const body = match[2].trim();
  let name: string | undefined;
  let description: string | undefined;
  for (const line of fm.split(/\r?\n/)) {
    const trimmedLine = line.trim();
    if (trimmedLine.startsWith('name:')) {
      name = trimmedLine.slice(5).trim().replace(/^["']|["']$/g, '');
    } else if (trimmedLine.startsWith('description:')) {
      description = trimmedLine.slice(12).trim().replace(/^["']|["']$/g, '');
    }
  }
  return { name, description, body: body || trimmed.trim() };
}

function formatCompact(n?: number): string {
  if (!n || n <= 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function formatRelativeDate(iso?: string | null): string | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return null;
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 3600) return `${Math.max(1, Math.floor(diffSec / 60))}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  const days = Math.floor(diffSec / 86400);
  if (days < 30) return `${days}d ago`;
  if (days < 365) return `${Math.floor(days / 30)}mo ago`;
  return `${Math.floor(days / 365)}y ago`;
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.round(text.length / 4));
}

export const SkillsPanel: React.FC<SkillsPanelProps> = ({
  config,
  isConnected,
  skills,
  onRefresh,
  onStatus,
}) => {
  const [leftTab, setLeftTab] = useState<'installed' | 'marketplace'>('installed');
  const [installedSearch, setInstalledSearch] = useState('');
  const [expandedSkillName, setExpandedSkillName] = useState<string | null>(null);

  // Editor state (collapsed by default — opens on "+ New Skill", "Edit", "Import SKILL.md", or "Customize")
  const [skillFormOpen, setSkillFormOpen] = useState(false);
  const [editingSkillName, setEditingSkillName] = useState<string | null>(null);
  const [skillName, setSkillName] = useState('');
  const [skillDesc, setSkillDesc] = useState('');
  const [skillPrompt, setSkillPrompt] = useState('');
  const [editorMode, setEditorMode] = useState<'write' | 'preview'>('write');
  const [busy, setBusy] = useState(false);

  // Marketplace state (mirrors skills.sh: All Time / Trending (24h) / Hot + Official + Topics + Search)
  const PAGE_SIZE = 20;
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
    if (!q) return skills;
    return skills.filter(
      (sk) =>
        sk.name.toLowerCase().includes(q) ||
        (sk.description || '').toLowerCase().includes(q) ||
        sk.prompt.toLowerCase().includes(q)
    );
  }, [skills, installedSearch]);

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
      await upsertSkill(config, {
        name: skillName.trim(),
        description: skillDesc.trim() || undefined,
        prompt: skillPrompt.trim(),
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
      });
      await onRefresh();
      onStatus(`Installed +${detail.name} from skills.sh (${item.source}).`);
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
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                leftTab === 'installed'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Installed ({skills.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('marketplace')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                leftTab === 'marketplace'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Store className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Marketplace (skills.sh)</span>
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
          <div className="space-y-3">
            {skills.length > 2 && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={installedSearch}
                  onChange={(e) => setInstalledSearch(e.target.value)}
                  placeholder="Filter installed skills..."
                  className="w-full pl-9 pr-8 py-2 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
                />
                {installedSearch && (
                  <button
                    type="button"
                    onClick={() => setInstalledSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {skills.length === 0 ? (
              <div className="p-8 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-3">
                <Sparkles className="w-6 h-6 text-[var(--accent)] mx-auto" />
                <div>
                  <div className="text-sm font-medium text-[var(--text-primary)]">
                    No skill presets installed yet
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-1">
                    Browse community skills from{' '}
                    <code className="font-mono">skills.sh</code>, upload a{' '}
                    <code className="font-mono">SKILL.md</code>, or write custom rules.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLeftTab('marketplace')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
                >
                  <Store className="w-3.5 h-3.5" />
                  <span>Browse skills.sh Marketplace</span>
                </button>
              </div>
            ) : filteredInstalled.length === 0 ? (
              <div className="p-6 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center text-xs text-[var(--text-muted)]">
                No installed skills match &ldquo;{installedSearch}&rdquo;.
              </div>
            ) : (
              <div
                className={`grid grid-cols-1 ${
                  hasRightPane ? '' : 'md:grid-cols-2'
                } gap-3 items-start`}
              >
              {filteredInstalled.map((sk) => {
                const parsed = parseSkillMarkdown(sk.prompt);
                const isExpanded = expandedSkillName === sk.name;
                const isEditing = editingSkillName === sk.name && skillFormOpen;
                const tokens = estimateTokens(sk.prompt);
                return (
                  <div
                    key={sk.name}
                    className={`p-4 rounded-[var(--radius-base)] border bg-[var(--bg-surface)] space-y-2.5 transition-colors ${
                      isExpanded && !hasRightPane ? 'md:col-span-2' : ''
                    } ${
                      isEditing
                        ? 'border-[var(--accent)] shadow-[0_0_20px_-10px_var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold font-mono text-[var(--text-primary)]">
                            +{sk.name}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[10px] font-mono text-[var(--text-muted)] tabular-nums">
                            ~{tokens.toLocaleString()} tok
                          </span>
                        </div>
                        {(sk.description || parsed.description) && (
                          <div className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                            {sk.description || parsed.description}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedSkillName(isExpanded ? null : sk.name)
                          }
                          title={isExpanded ? 'Hide markdown preview' : 'Preview rendered markdown'}
                          className={`inline-flex items-center gap-1 px-2 py-1 text-xs rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                            isExpanded
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <Eye className="w-3 h-3" />
                          <span>{isExpanded ? 'Hide' : 'Preview'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await toggleSkill(config, sk.name, !sk.enabled);
                            await onRefresh();
                          }}
                          className={`px-2.5 py-1 text-xs rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                            sk.enabled
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                              : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                          }`}
                        >
                          {sk.enabled ? 'Enabled' : 'Paused'}
                        </button>
                        <button
                          type="button"
                          onClick={() => loadSkillIntoForm(sk)}
                          aria-label={`Edit skill ${sk.name}`}
                          title="Edit skill"
                          className={`p-1.5 rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                            isEditing
                              ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteSkill(config, sk.name);
                            if (editingSkillName === sk.name) resetSkillForm();
                            if (expandedSkillName === sk.name) setExpandedSkillName(null);
                            await onRefresh();
                          }}
                          aria-label={`Delete skill ${sk.name}`}
                          className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-red-400 hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <AnimatePresence initial={false}>
                      {isExpanded ? (
                        <motion.div
                          key="expanded"
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                          className="overflow-hidden"
                        >
                          <div className="p-3.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] max-h-[420px] overflow-y-auto text-xs">
                            <MarkdownRenderer content={parsed.body} />
                          </div>
                        </motion.div>
                      ) : (
                        <p className="text-[11px] font-mono text-[var(--text-muted)] line-clamp-2 m-0 bg-[var(--bg-canvas)]/50 px-2.5 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)]/50">
                          {parsed.body}
                        </p>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
              </div>
            )}
          </div>
        )}

        {/* MARKETPLACE TAB (skills.sh) */}
        {leftTab === 'marketplace' && (
          <div className="space-y-3">
            {/* Search bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const q = marketInput.trim();
                setMarketQuery(q);
                void runMarketplaceSearch(q, { view: marketView, official: marketOfficialOnly });
              }}
              className="flex items-center gap-2"
            >
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={marketInput}
                  onChange={(e) => setMarketInput(e.target.value)}
                  placeholder="Search skills.sh (e.g. react, threejs, tailwind, rust, supabase)..."
                  className="w-full pl-9 pr-8 py-2 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
                />
                {(marketInput || marketQuery) && (
                  <button
                    type="button"
                    aria-label="Clear marketplace search"
                    onClick={() => {
                      setMarketInput('');
                      setMarketQuery('');
                      void runMarketplaceSearch('', {
                        view: marketView,
                        official: marketOfficialOnly,
                      });
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={!isConnected || marketLoading}
                className="px-3.5 py-2 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                {marketLoading ? 'Loading...' : 'Search'}
              </button>
            </form>

            {/* skills.sh Leaderboard Tabs (All Time / Trending 24h / Hot) + Official + View Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-1 flex-wrap">
                {(
                  [
                    { id: 'all-time', label: 'All Time', icon: Trophy },
                    { id: 'trending', label: 'Trending (24h)', icon: TrendingUp },
                    { id: 'hot', label: 'Hot', icon: Flame },
                  ] as const
                ).map((tabItem) => {
                  const Icon = tabItem.icon;
                  const active = !marketQuery && marketView === tabItem.id;
                  return (
                    <button
                      key={tabItem.id}
                      type="button"
                      disabled={!isConnected}
                      onClick={() => {
                        setMarketView(tabItem.id);
                        setMarketQuery('');
                        setMarketInput('');
                        void runMarketplaceSearch('', {
                          view: tabItem.id,
                          official: marketOfficialOnly,
                        });
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border-b-2 -mb-[5px] transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--accent)] text-[var(--text-primary)]'
                          : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tabItem.label}</span>
                      {active && marketTotal > 0 && (
                        <span className="text-[10px] font-mono text-[var(--text-muted)] tabular-nums">
                          ({marketTotal.toLocaleString()})
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!isConnected}
                  onClick={() => {
                    const nextOfficial = !marketOfficialOnly;
                    setMarketOfficialOnly(nextOfficial);
                    void runMarketplaceSearch(marketQuery, {
                      view: marketView,
                      official: nextOfficial,
                    });
                  }}
                  title="Show verified official skills only (e.g. vercel-labs, anthropics, supabase, cloudflare)"
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                    marketOfficialOnly
                      ? 'border-sky-500/50 bg-sky-500/15 text-sky-300 font-medium'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <BadgeCheck className="w-3.5 h-3.5" />
                  <span>Official</span>
                </button>

                <div className="flex items-center p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => setMarketDisplayMode('leaderboard')}
                    title="Leaderboard table view (like skills.sh)"
                    className={`p-1 rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                      marketDisplayMode === 'leaderboard'
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setMarketDisplayMode('cards')}
                    title="Detailed cards view"
                    className={`p-1 rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                      marketDisplayMode === 'cards'
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Topics quick pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] mr-0.5">
                Topics
              </span>
              {MARKETPLACE_TOPICS.map((cat) => {
                const active = marketQuery === cat.query;
                return (
                  <button
                    key={cat.query}
                    type="button"
                    disabled={!isConnected}
                    onClick={() => {
                      const nextQ = active ? '' : cat.query;
                      setMarketQuery(nextQ);
                      setMarketInput(nextQ);
                      void runMarketplaceSearch(nextQ, {
                        view: marketView,
                        official: marketOfficialOnly,
                      });
                    }}
                    className={`px-2 py-0.5 text-[11px] rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {marketError && (
              <div className="p-3 rounded-[var(--radius-sm)] border border-red-500/30 bg-red-500/10 text-xs text-red-300">
                {marketError}
              </div>
            )}

            {marketLoading ? (
              <MarketplaceCardShimmer count={6} columns={hasRightPane ? 1 : 2} />
            ) : marketResults.length === 0 ? (
              <div className="p-8 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center text-xs text-[var(--text-muted)]">
                No skills found on skills.sh
                {marketQuery ? ` for “${marketQuery}”` : ''}
                {marketOfficialOnly ? ' (Official filter active)' : ''}.
              </div>
            ) : (
              <div className="space-y-3">
                {marketDisplayMode === 'leaderboard' ? (
                  <div className="rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[var(--border-subtle)] text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] bg-[var(--bg-canvas)]/60">
                            <th className="px-3 py-2.5 w-10">#</th>
                            <th className="px-3 py-2.5">Skill</th>
                            {!hasRightPane && (
                              <th className="px-3 py-2.5 text-center w-24">
                                {marketView === 'hot' && !marketQuery ? '24h Delta' : '8W Activity'}
                              </th>
                            )}
                            <th className="px-3 py-2.5 text-right w-24">Installs</th>
                            <th className="px-3 py-2.5 text-right w-40">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {marketResults.map((item, idx) => {
                            const isInstalled =
                              installedNames.has(item.name.toLowerCase()) ||
                              installedNames.has(item.skillId.toLowerCase());
                            const isPreviewing = previewingMarket?.item.id === item.id;
                            const isFetching = Boolean(isPreviewing && previewingMarket?.loading);
                            const isInstalling = installingId === item.id;
                            const isGitHubRepo =
                              item.source.includes('/') && !item.source.includes('.');

                            return (
                              <tr
                                key={item.id}
                                className={`border-b last:border-b-0 border-[var(--border-subtle)] transition-colors ${
                                  isPreviewing
                                    ? 'bg-[var(--accent-soft)]/50'
                                    : 'hover:bg-[var(--bg-hover)]/40'
                                }`}
                              >
                                <td className="px-3 py-2.5 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                                  {idx + 1}
                                </td>
                                <td className="px-3 py-2.5 min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-semibold font-mono text-[var(--text-primary)]">
                                      {item.name}
                                    </span>
                                    <span className="text-[11px] font-mono text-[var(--text-muted)] truncate max-w-[200px]">
                                      {item.source}
                                    </span>
                                    {item.isOfficial && (
                                      <span
                                        title="Official verified skill"
                                        className="inline-flex items-center gap-0.5 text-[10px] font-mono text-sky-400"
                                      >
                                        <BadgeCheck className="w-3.5 h-3.5" />
                                      </span>
                                    )}
                                    {isInstalled && (
                                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-mono text-emerald-300">
                                        <Check className="w-2.5 h-2.5" />
                                        installed
                                      </span>
                                    )}
                                  </div>
                                  {item.repo_stats?.description && (
                                    <div className="text-[11px] text-[var(--text-muted)] truncate max-w-md mt-0.5">
                                      {item.repo_stats.description}
                                    </div>
                                  )}
                                </td>
                                {!hasRightPane && (
                                  <td className="px-3 py-2.5 text-center">
                                    {marketView === 'hot' && !marketQuery && item.change ? (
                                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 font-mono text-[10px] tabular-nums">
                                        +{formatCompact(item.change)}
                                      </span>
                                    ) : (
                                      <div className="inline-flex justify-center">
                                        <WeeklySparkline values={item.weeklyInstalls} />
                                      </div>
                                    )}
                                  </td>
                                )}
                                <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                                  {item.installs ? formatCompact(item.installs) : '—'}
                                </td>
                                <td className="px-3 py-2.5 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={!isConnected || !isGitHubRepo || isFetching}
                                      onClick={() => handlePreviewMarketplaceItem(item)}
                                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
                                    >
                                      {isFetching ? (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      ) : (
                                        <Eye className="w-3 h-3" />
                                      )}
                                      <span>Preview</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={!isConnected || !isGitHubRepo || isInstalling}
                                      onClick={() => handleInstallMarketplaceItem(item)}
                                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 cursor-pointer"
                                    >
                                      {isInstalling ? (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      ) : (
                                        <Download className="w-3 h-3" />
                                      )}
                                      <span>{isInstalled ? 'Update' : 'Install'}</span>
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                <div
                  className={`grid grid-cols-1 ${
                    hasRightPane ? '' : 'md:grid-cols-2'
                  } gap-3`}
                >
                  {marketResults.map((item) => {
                    const isInstalled =
                      installedNames.has(item.name.toLowerCase()) ||
                      installedNames.has(item.skillId.toLowerCase());
                    const isPreviewing = previewingMarket?.item.id === item.id;
                    const isFetching = Boolean(isPreviewing && previewingMarket?.loading);
                    const isInstalling = installingId === item.id;
                    const isGitHubRepo = item.source.includes('/') && !item.source.includes('.');
                    const stats = item.repo_stats;
                    const updatedAgo = formatRelativeDate(stats?.pushed_at);

                    return (
                      <div
                        key={item.id}
                        className={`p-4 rounded-[var(--radius-base)] border bg-[var(--bg-surface)] flex flex-col justify-between gap-3 transition-colors ${
                          isPreviewing
                            ? 'border-[var(--accent)] shadow-[0_0_24px_-12px_var(--accent-soft)]'
                            : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-xs font-semibold font-mono text-[var(--text-primary)] truncate">
                                +{item.name}
                              </span>
                              {item.isOfficial && (
                                <BadgeCheck
                                  className="w-3.5 h-3.5 text-sky-400 shrink-0"
                                  aria-label="Official verified skill"
                                />
                              )}
                            </div>
                            {isInstalled && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-mono text-emerald-300 shrink-0">
                                <Check className="w-2.5 h-2.5" />
                                installed
                              </span>
                            )}
                          </div>

                          {stats?.description ? (
                            <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2 m-0 leading-relaxed">
                              {stats.description}
                            </p>
                          ) : (
                            <p className="text-[11px] text-[var(--text-muted)] line-clamp-1 m-0 font-mono">
                              {item.source}
                            </p>
                          )}

                          {/* Rich GitHub & Marketplace Stats Row */}
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-[var(--text-muted)] pt-0.5">
                            {isGitHubRepo ? (
                              <a
                                href={stats?.github_url || `https://github.com/${item.source}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors"
                                title={`Open github.com/${item.source}`}
                              >
                                <GitHubMark className="w-2.5 h-2.5 shrink-0" />
                                <span className="truncate max-w-[140px]">{item.source}</span>
                              </a>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
                                {item.source}
                              </span>
                            )}

                            {stats && stats.stars > 0 && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/25 text-amber-300 tabular-nums"
                                title={`${stats.stars.toLocaleString()} GitHub stars`}
                              >
                                <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                                <span>{formatCompact(stats.stars)}</span>
                              </span>
                            )}

                            {stats && stats.forks > 0 && (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-secondary)] tabular-nums"
                                title={`${stats.forks.toLocaleString()} GitHub forks`}
                              >
                                <GitFork className="w-2.5 h-2.5" />
                                <span>{formatCompact(stats.forks)}</span>
                              </span>
                            )}

                            {item.installs ? (
                              <span
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-secondary)] tabular-nums"
                                title={`${item.installs.toLocaleString()} installs on skills.sh`}
                              >
                                <Download className="w-2.5 h-2.5" />
                                <span>{formatCompact(item.installs)}</span>
                              </span>
                            ) : null}

                            {updatedAgo && (
                              <span
                                className="inline-flex items-center gap-1 text-[var(--text-muted)] tabular-nums"
                                title={`Last pushed ${stats?.pushed_at}`}
                              >
                                <Clock className="w-2.5 h-2.5" />
                                <span>{updatedAgo}</span>
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[var(--border-subtle)]/70">
                          <a
                            href={`https://skills.sh/${item.id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[10px] font-mono text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors"
                            title="View on skills.sh"
                          >
                            <span>skills.sh</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={!isConnected || !isGitHubRepo || isFetching}
                              onClick={() => handlePreviewMarketplaceItem(item)}
                              title={
                                isGitHubRepo
                                  ? 'Fetch & preview SKILL.md markdown'
                                  : 'Non-GitHub source; open on skills.sh'
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] rounded-[var(--radius-sm)] border transition-colors cursor-pointer disabled:opacity-40 ${
                                isPreviewing
                                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              {isFetching ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Eye className="w-3 h-3" />
                              )}
                              <span>Preview</span>
                            </button>
                            <button
                              type="button"
                              disabled={!isConnected || !isGitHubRepo || isInstalling}
                              onClick={() => handleInstallMarketplaceItem(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 cursor-pointer"
                            >
                              {isInstalling ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Download className="w-3 h-3" />
                              )}
                              <span>{isInstalled ? 'Reinstall' : 'Install'}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                )}

                {/* Infinite scroll loading shimmer + sentinel */}
                {marketLoadingMore && (
                  <MarketplaceCardShimmer
                    count={hasRightPane ? 2 : 4}
                    columns={hasRightPane ? 1 : 2}
                  />
                )}

                <div
                  ref={loadMoreSentinelRef}
                  className="flex items-center justify-between pt-2 text-[11px] font-mono text-[var(--text-muted)]"
                >
                  <span>
                    Showing {marketResults.length} of {marketTotal || marketResults.length} skills
                  </span>
                  {marketHasMore && !marketLoadingMore && (
                    <button
                      type="button"
                      onClick={() => void loadMoreMarketplace()}
                      className="px-2.5 py-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      Load more
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* RIGHT PANE: Animated on-demand Drawer (Preview OR Create/Edit Form) */}
      <AnimatePresence mode="wait">
        {hasRightPane && (
          <motion.div
            key={previewingMarket ? `preview-${previewingMarket.item.id}` : `form-${editingSkillName || 'new'}`}
            initial={{ opacity: 0, x: 18, scale: 0.985 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 14, scale: 0.985 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-5"
          >
            {previewingMarket ? (
              <div className="p-5 rounded-[var(--radius-base)] border border-[var(--accent)]/60 bg-[var(--bg-surface)] shadow-xl space-y-4">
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
                    <div className="flex flex-wrap items-center gap-2 mt-2 text-[10px] font-mono text-[var(--text-muted)]">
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
                          <span className="inline-flex items-center gap-0.5 text-amber-300 tabular-nums">
                            <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                            {formatCompact(previewingMarket.item.repo_stats.stars)}
                          </span>
                        )}
                      {previewingMarket.item.repo_stats &&
                        previewingMarket.item.repo_stats.forks > 0 && (
                          <span className="inline-flex items-center gap-0.5 tabular-nums">
                            <GitFork className="w-2.5 h-2.5" />
                            {formatCompact(previewingMarket.item.repo_stats.forks)}
                          </span>
                        )}
                      {previewingMarket.detail && (
                        <>
                          <span>
                            ~{estimateTokens(previewingMarket.detail.prompt).toLocaleString()} tok
                          </span>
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
                    onClick={() => setPreviewingMarket(null)}
                    className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    aria-label="Close preview"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Rendered Markdown Preview or Smooth Shimmer */}
                <div className="p-3.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] max-h-[460px] overflow-y-auto text-xs">
                  {previewingMarket.loading || !previewingMarket.detail ? (
                    <MarkdownPreviewShimmer />
                  ) : (
                    <MarkdownRenderer content={previewingMarket.detail.prompt} />
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={
                      previewingMarket.loading ||
                      !previewingMarket.detail ||
                      installingId === previewingMarket.item.id
                    }
                    onClick={() =>
                      handleInstallMarketplaceItem(
                        previewingMarket.item,
                        previewingMarket.detail
                      )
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
                      previewingMarket.detail &&
                      handleLoadMarketIntoEditor(previewingMarket.detail)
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
                onSubmit={handleSaveSkill}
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
                        onChange={handleUploadSkillMd}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={resetSkillForm}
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
                      setSkillName(e.target.value.replace(/[^a-zA-Z0-9_-]/g, ''))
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
                    onChange={(e) => setSkillDesc(e.target.value)}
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
                        onClick={() => setEditorMode('write')}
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
                        onClick={() => setEditorMode('preview')}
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
                      onChange={(e) => setSkillPrompt(e.target.value)}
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
        )}
      </AnimatePresence>
    </div>
  );
};
