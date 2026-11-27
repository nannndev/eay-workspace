import React from 'react';
import {
  BadgeCheck,
  Check,
  Clock,
  Download,
  ExternalLink,
  Eye,
  Flame,
  GitFork,
  LayoutGrid,
  List,
  Loader2,
  RefreshCw,
  Search,
  Star,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import { MarketplaceSkillDetail, MarketplaceSkillItem } from '../../types/gateway';
import { MarketplaceLeaderboardView } from '../../lib/gateway';
import { MarketplaceCardShimmer } from '../ui/Shimmer';
import {
  formatCompact,
  formatRelativeDate,
  GitHubMark,
  MARKETPLACE_TOPICS,
  WeeklySparkline,
} from './skillsHelpers';

interface SkillsMarketplaceBrowserProps {
  isConnected: boolean;
  hasRightPane: boolean;
  marketView: MarketplaceLeaderboardView;
  marketOfficialOnly: boolean;
  marketDisplayMode: 'leaderboard' | 'cards';
  marketQuery: string;
  marketInput: string;
  marketResults: MarketplaceSkillItem[];
  marketTotal: number;
  marketHasMore: boolean;
  marketLoading: boolean;
  marketLoadingMore: boolean;
  marketError: string;
  installedNames: Set<string>;
  installingId: string | null;
  justSyncedIds?: Set<string>;
  previewingMarket: {
    item: MarketplaceSkillItem;
    detail: MarketplaceSkillDetail | null;
    loading: boolean;
  } | null;
  loadMoreSentinelRef: React.RefObject<HTMLDivElement | null>;
  onMarketInputChange: (val: string) => void;
  onSearchSubmit: (q: string) => void;
  onClearSearch: () => void;
  onSelectView: (view: MarketplaceLeaderboardView) => void;
  onToggleOfficial: () => void;
  onDisplayModeChange: (mode: 'leaderboard' | 'cards') => void;
  onSelectTopic: (query: string) => void;
  onPreviewItem: (item: MarketplaceSkillItem) => void;
  onInstallItem: (item: MarketplaceSkillItem) => void;
  onLoadMore: () => void;
}

export const SkillsMarketplaceBrowser: React.FC<SkillsMarketplaceBrowserProps> = ({
  isConnected,
  hasRightPane,
  marketView,
  marketOfficialOnly,
  marketDisplayMode,
  marketQuery,
  marketInput,
  marketResults,
  marketTotal,
  marketHasMore,
  marketLoading,
  marketLoadingMore,
  marketError,
  installedNames,
  installingId,
  justSyncedIds,
  previewingMarket,
  loadMoreSentinelRef,
  onMarketInputChange,
  onSearchSubmit,
  onClearSearch,
  onSelectView,
  onToggleOfficial,
  onDisplayModeChange,
  onSelectTopic,
  onPreviewItem,
  onInstallItem,
  onLoadMore,
}) => {
  return (
    <div className="space-y-3">
      {/* Search bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSearchSubmit(marketInput.trim());
        }}
        className="flex items-center gap-2"
      >
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={marketInput}
            onChange={(e) => onMarketInputChange(e.target.value)}
            placeholder="Search skills.sh (e.g. react, threejs, tailwind, rust, supabase)..."
            className="w-full pl-9 pr-8 py-2 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
          />
          {(marketInput || marketQuery) && (
            <button
              type="button"
              aria-label="Clear marketplace search"
              onClick={onClearSearch}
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
                onClick={() => onSelectView(tabItem.id)}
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
            onClick={onToggleOfficial}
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
              onClick={() => onDisplayModeChange('leaderboard')}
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
              onClick={() => onDisplayModeChange('cards')}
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

      {/* Topics quick filter */}
      <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
        <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] mr-1 shrink-0">
          Topics
        </span>
        {MARKETPLACE_TOPICS.map((cat) => {
          const active = marketQuery === cat.query;
          return (
            <button
              key={cat.query}
              type="button"
              disabled={!isConnected}
              onClick={() => onSelectTopic(active ? '' : cat.query)}
              className={`px-2 py-1 text-[11px] rounded-[var(--radius-sm)] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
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
                              <button
                                type="button"
                                disabled={!isConnected || !isGitHubRepo || isFetching}
                                onClick={() => onPreviewItem(item)}
                                className="font-semibold font-mono text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors cursor-pointer disabled:cursor-default text-left"
                              >
                                {item.name}
                              </button>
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
                                <span className="inline-flex items-center gap-0.5 text-[10.5px] font-mono text-emerald-400">
                                  <Check className="w-3 h-3" />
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
                                onClick={() => onPreviewItem(item)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
                              >
                                {isFetching ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Eye className="w-3 h-3" />
                                )}
                                <span>Preview</span>
                              </button>
                              {(() => {
                                const isJustSynced = Boolean(justSyncedIds?.has(item.id));
                                if (isInstalled && isJustSynced) {
                                  return (
                                    <span className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-emerald-500/35 bg-emerald-500/10 text-emerald-300">
                                      <Check className="w-3 h-3" />
                                      <span>Up to date</span>
                                    </span>
                                  );
                                }
                                return (
                                  <button
                                    type="button"
                                    disabled={!isConnected || !isGitHubRepo || isInstalling}
                                    onClick={() => onInstallItem(item)}
                                    title={
                                      isInstalled
                                        ? 'Re-fetch latest SKILL.md from GitHub'
                                        : 'Install skill into gateway'
                                    }
                                    className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] disabled:opacity-40 cursor-pointer transition-colors ${
                                      isInstalled
                                        ? 'border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                                        : 'bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90'
                                    }`}
                                  >
                                    {isInstalling ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : isInstalled ? (
                                      <RefreshCw className="w-3 h-3" />
                                    ) : (
                                      <Download className="w-3 h-3" />
                                    )}
                                    <span>{isInstalled ? 'Re-sync' : 'Install'}</span>
                                  </button>
                                );
                              })()}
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
                          <button
                            type="button"
                            disabled={!isConnected || !isGitHubRepo || isFetching}
                            onClick={() => onPreviewItem(item)}
                            className="text-xs font-semibold font-mono text-[var(--text-primary)] hover:text-[var(--accent)] truncate transition-colors cursor-pointer disabled:cursor-default text-left"
                          >
                            +{item.name}
                          </button>
                          {item.isOfficial && (
                            <BadgeCheck
                              className="w-3.5 h-3.5 text-sky-400 shrink-0"
                              aria-label="Official verified skill"
                            />
                          )}
                        </div>
                        {isInstalled && (
                          <span className="inline-flex items-center gap-0.5 text-[10.5px] font-mono text-emerald-400 shrink-0">
                            <Check className="w-3 h-3" />
                            installed
                          </span>
                        )}
                      </div>

                      {stats?.description ? (
                        <p className="text-xs text-[var(--text-secondary)] line-clamp-2 m-0 leading-relaxed">
                          {stats.description}
                        </p>
                      ) : (
                        <p className="text-[11px] text-[var(--text-muted)] line-clamp-1 m-0 font-mono">
                          {item.source}
                        </p>
                      )}

                      {/* Unboxed GitHub & Marketplace Metadata Line */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono text-[var(--text-muted)] pt-0.5 tabular-nums">
                        {isGitHubRepo ? (
                          <a
                            href={stats?.github_url || `https://github.com/${item.source}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                            title={`Open github.com/${item.source}`}
                          >
                            <GitHubMark className="w-3 h-3 shrink-0" />
                            <span className="truncate max-w-[150px]">{item.source}</span>
                          </a>
                        ) : (
                          <span className="truncate max-w-[150px]">{item.source}</span>
                        )}

                        {stats && stats.stars > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              className="inline-flex items-center gap-1 text-amber-300"
                              title={`${stats.stars.toLocaleString()} GitHub stars`}
                            >
                              <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                              <span>{formatCompact(stats.stars)}</span>
                            </span>
                          </>
                        )}

                        {stats && stats.forks > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              className="inline-flex items-center gap-1 text-[var(--text-secondary)]"
                              title={`${stats.forks.toLocaleString()} GitHub forks`}
                            >
                              <GitFork className="w-2.5 h-2.5" />
                              <span>{formatCompact(stats.forks)}</span>
                            </span>
                          </>
                        )}

                        {item.installs ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              className="inline-flex items-center gap-1 text-[var(--text-secondary)]"
                              title={`${item.installs.toLocaleString()} installs on skills.sh`}
                            >
                              <Download className="w-2.5 h-2.5" />
                              <span>{formatCompact(item.installs)}</span>
                            </span>
                          </>
                        ) : null}

                        {updatedAgo && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              className="inline-flex items-center gap-1"
                              title={`Last pushed ${stats?.pushed_at}`}
                            >
                              <Clock className="w-2.5 h-2.5" />
                              <span>{updatedAgo}</span>
                            </span>
                          </>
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
                          onClick={() => onPreviewItem(item)}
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
                        {(() => {
                          const isJustSynced = Boolean(justSyncedIds?.has(item.id));
                          if (isInstalled && isJustSynced) {
                            return (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-emerald-500/35 bg-emerald-500/10 text-emerald-300">
                                <Check className="w-3 h-3" />
                                <span>Up to date</span>
                              </span>
                            );
                          }
                          return (
                            <button
                              type="button"
                              disabled={!isConnected || !isGitHubRepo || isInstalling}
                              onClick={() => onInstallItem(item)}
                              title={
                                isInstalled
                                  ? 'Re-fetch latest SKILL.md from GitHub'
                                  : 'Install skill into gateway'
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] disabled:opacity-40 cursor-pointer transition-colors ${
                                isInstalled
                                  ? 'border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                                  : 'bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90'
                              }`}
                            >
                              {isInstalling ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : isInstalled ? (
                                <RefreshCw className="w-3 h-3" />
                              ) : (
                                <Download className="w-3 h-3" />
                              )}
                              <span>{isInstalled ? 'Re-sync' : 'Install'}</span>
                            </button>
                          );
                        })()}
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
                onClick={onLoadMore}
                className="px-2.5 py-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Load more
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
