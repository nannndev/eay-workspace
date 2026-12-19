import React from 'react';
import {
  BadgeCheck,
  Check,
  Clock,
  Download,
  ExternalLink,
  Eye,
  GitFork,
  Loader2,
  RefreshCw,
  Star,
} from 'lucide-react';
import { MarketplaceSkillDetail, MarketplaceSkillItem } from '../../../types/gateway';
import { formatCompact, formatRelativeDate, GitHubMark } from './skillsHelpers';

interface SkillsMarketplaceBrowserCardProps {
  item: MarketplaceSkillItem;
  isConnected: boolean;
  installedNames: Set<string>;
  installingId: string | null;
  justSyncedIds?: Set<string>;
  previewingMarket: {
    item: MarketplaceSkillItem;
    detail: MarketplaceSkillDetail | null;
    loading: boolean;
  } | null;
  onPreviewItem: (item: MarketplaceSkillItem) => void;
  onInstallItem: (item: MarketplaceSkillItem) => void;
}

/** One skill card in the marketplace cards view. */
export const SkillsMarketplaceBrowserCard: React.FC<SkillsMarketplaceBrowserCardProps> = ({
  item,
  isConnected,
  installedNames,
  installingId,
  justSyncedIds,
  previewingMarket,
  onPreviewItem,
  onInstallItem,
}) => {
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
};
