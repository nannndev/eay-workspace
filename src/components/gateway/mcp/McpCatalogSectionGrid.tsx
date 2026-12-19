import React from 'react';
import { AlertTriangle, CheckCircle2, KeyRound, LogIn, Plug } from 'lucide-react';
import { GatewayMcpServer } from '../../../types/gateway';
import { McpCatalogItem, McpCategory } from '../../../lib/gateway/mcpCatalog';
import {
  AuthFilter,
  CATALOG_PAGE_SIZE,
  type McpLiveStatus,
} from '../../../lib/gateway/format/mcpCatalogSectionTypes';
import { PluginAvatar } from './McpCatalogSectionPluginAvatar';

interface McpCatalogSectionGridProps {
  filtered: McpCatalogItem[];
  visibleItems: McpCatalogItem[];
  search: string;
  setSearch: (value: string) => void;
  authFilter: AuthFilter;
  setAuthFilter: (value: AuthFilter) => void;
  category: McpCategory;
  setCategory: (value: McpCategory) => void;
  installedByName: Map<string, GatewayMcpServer>;
  liveStatus: McpLiveStatus;
  openInstallModal: (item: McpCatalogItem) => void;
  setVisibleLimit: React.Dispatch<React.SetStateAction<number>>;
}

/** MCP plugin card grid with pagination footer, or the empty state when no item matches. */
export const McpCatalogSectionGrid: React.FC<McpCatalogSectionGridProps> = ({
  filtered,
  visibleItems,
  search,
  setSearch,
  authFilter,
  setAuthFilter,
  category,
  setCategory,
  installedByName,
  liveStatus,
  openInstallModal,
  setVisibleLimit,
}) => {
  return filtered.length === 0 ? (
    <div className="p-8 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-2">
      <div className="text-xs text-[var(--text-muted)]">
        No MCP integrations match
        {search ? ` “${search}”` : ''}
        {authFilter !== 'all' ? ` in ${authFilter}` : ''}.
      </div>
      {(search || authFilter !== 'all' || category !== 'all') && (
        <button
          type="button"
          onClick={() => {
            setSearch('');
            setAuthFilter('all');
            setCategory('all');
          }}
          className="text-xs text-[var(--accent)] hover:underline cursor-pointer"
        >
          Reset filters
        </button>
      )}
    </div>
  ) : (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {visibleItems.map((item) => {
          const installedSrv = installedByName.get(item.server.name.toLowerCase());
          const isInstalled = Boolean(installedSrv);
          const authKind = item.auth?.kind || 'none';
          const probe = liveStatus[item.server.name.toLowerCase()];

          const authLabel =
            authKind === 'link'
              ? 'OAuth 2.0'
              : authKind === 'key'
              ? 'API Key'
              : authKind === 'local'
              ? 'Local App'
              : 'No Auth';

          return (
            <div
              key={item.slug}
              className={`p-4 rounded-[var(--radius-base)] border bg-[var(--bg-surface)] flex flex-col justify-between gap-3 transition-colors ${
                isInstalled
                  ? 'border-emerald-500/35 hover:border-emerald-500/55'
                  : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                    <PluginAvatar item={item} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                        {item.name}
                      </div>
                      {isInstalled && (
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            installedSrv && !installedSrv.enabled
                              ? 'bg-[var(--text-muted)]/50'
                              : probe?.state === 'disconnected'
                              ? 'bg-amber-400'
                              : 'bg-emerald-400'
                          }`}
                          title={
                            installedSrv && !installedSrv.enabled
                              ? 'Paused'
                              : probe?.state === 'connected'
                              ? `Connected (${probe.toolCount ?? 0} tools)`
                              : probe?.state === 'disconnected'
                              ? probe.error || 'Disconnected'
                              : 'Installed'
                          }
                        />
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] truncate">
                      {installedSrv?.account_label ? (
                        <span
                          className="font-mono text-emerald-400/90"
                          title={`Connected as ${installedSrv.account_label}`}
                        >
                          {installedSrv.account_label}
                        </span>
                      ) : (
                        item.tagline || item.category
                      )}
                    </div>
                  </div>
                </div>

                <p className="text-xs text-[var(--text-secondary)] line-clamp-2 m-0 leading-relaxed">
                  {item.description}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[var(--border-subtle)]/60">
                {/* Unboxed status or auth/transport metadata */}
                <div className="text-[11px] font-mono text-[var(--text-muted)] truncate tabular-nums">
                  {isInstalled ? (
                    installedSrv && !installedSrv.enabled ? (
                      <span>Paused</span>
                    ) : probe?.state === 'connected' ? (
                      <span className="inline-flex items-center gap-1 text-emerald-400">
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                        <span>Connected · {probe.toolCount ?? 0} tools</span>
                      </span>
                    ) : probe?.state === 'disconnected' ? (
                      <span
                        title={probe.error || 'Server configured but unreachable'}
                        className="inline-flex items-center gap-1 text-amber-300"
                      >
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>Disconnected</span>
                      </span>
                    ) : (
                      <span className="text-emerald-300/80">
                        {probe?.state === 'checking' ? 'Checking...' : 'Installed'}
                      </span>
                    )
                  ) : (
                    <span>
                      {authLabel} · {item.server.transport}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => openInstallModal(item)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-[var(--radius-sm)] border transition-colors cursor-pointer shrink-0 ${
                    isInstalled
                      ? 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                      : 'border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]'
                  }`}
                >
                  {authKind === 'link' ? (
                    <LogIn className="w-3 h-3" />
                  ) : authKind === 'key' ? (
                    <KeyRound className="w-3 h-3" />
                  ) : (
                    <Plug className="w-3 h-3" />
                  )}
                  <span>
                    {isInstalled ? 'Manage' : authKind === 'link' ? 'Sign In' : 'Connect'}
                  </span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Pagination footer */}
      <div className="flex items-center justify-between pt-1 text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
        <span>
          Showing {visibleItems.length} of {filtered.length} integrations
        </span>
        {!search.trim() && visibleItems.length < filtered.length && (
          <button
            type="button"
            onClick={() => setVisibleLimit((n) => n + CATALOG_PAGE_SIZE)}
            className="px-3 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
          >
            Show {Math.min(CATALOG_PAGE_SIZE, filtered.length - visibleItems.length)} more
          </button>
        )}
      </div>
    </div>
  );
};
