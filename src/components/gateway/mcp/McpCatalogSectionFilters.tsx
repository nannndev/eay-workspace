import React from 'react';
import { Search, X } from 'lucide-react';
import { GatewayMcpServer } from '../../../types/gateway';
import { MCP_CATALOG, MCP_CATEGORIES, McpCategory } from '../../../lib/gateway/mcpCatalog';
import type { AuthFilter } from '../../../lib/gateway/format/mcpCatalogSectionTypes';

interface McpCatalogSectionFiltersProps {
  search: string;
  setSearch: (value: string) => void;
  authFilter: AuthFilter;
  setAuthFilter: (value: AuthFilter) => void;
  category: McpCategory;
  setCategory: (value: McpCategory) => void;
  categoryCounts: Record<string, number>;
  installedServers: GatewayMcpServer[];
}

/** Search box, auth/status quick filter and category tabs for the MCP catalog. */
export const McpCatalogSectionFilters: React.FC<McpCatalogSectionFiltersProps> = ({
  search,
  setSearch,
  authFilter,
  setAuthFilter,
  category,
  setCategory,
  categoryCounts,
  installedServers,
}) => {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${MCP_CATALOG.length} integrations (linear, figma, stripe, postgres...)`}
            className="w-full pl-9 pr-8 py-2 text-xs rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)] transition-colors"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear MCP search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Auth / Status quick filter */}
        <div className="inline-flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-x-auto max-w-full">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'installed', label: `Installed (${installedServers.length})` },
              { id: 'link', label: 'OAuth' },
              { id: 'key', label: 'API Key' },
              { id: 'local', label: 'Local' },
              { id: 'none', label: 'No Auth' },
            ] as const
          ).map((f) => {
            const active = authFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setAuthFilter(f.id)}
                className={`px-2.5 py-1 text-[11px] rounded-[calc(var(--radius-sm)-2px)] transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Category Underline Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-[var(--border-subtle)] pb-px">
        {MCP_CATEGORIES.map((cat) => {
          const active = category === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-xs border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'border-[var(--accent)] text-[var(--text-primary)] font-medium'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>{cat.label}</span>
              <span className="font-mono text-[10px] opacity-65 tabular-nums">
                {categoryCounts[cat.id] || 0}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
};
