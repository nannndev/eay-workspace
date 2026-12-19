import React from 'react';
import { GatewayMcpServer } from '../../../types/gateway';
import { McpCatalogItem } from '../../../lib/gateway/mcpCatalog';
import type { McpLiveStatus } from '../../../lib/gateway/format/mcpCatalogSectionTypes';

interface McpCatalogSectionConnectedStripProps {
  installedServers: GatewayMcpServer[];
  liveStatus: McpLiveStatus;
  catalogByServerName: Map<string, McpCatalogItem>;
  openInstallModal: (item: McpCatalogItem) => void;
  onOpenInstalledTab?: () => void;
}

/** Quick strip of installed MCP servers with their live probe status. */
export const McpCatalogSectionConnectedStrip: React.FC<McpCatalogSectionConnectedStripProps> = ({
  installedServers,
  liveStatus,
  catalogByServerName,
  openInstallModal,
  onOpenInstalledTab,
}) => {
  return (
    <div className="p-3 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
          Connected Servers
        </span>
        {onOpenInstalledTab && (
          <button
            type="button"
            onClick={onOpenInstalledTab}
            className="text-[11px] font-mono text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors cursor-pointer"
          >
            Manage &amp; run tools →
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {installedServers.map((srv) => {
          const probe = liveStatus[srv.name.toLowerCase()];
          const catalogMatch = catalogByServerName.get(srv.name.toLowerCase());
          const dotClass = !srv.enabled
            ? 'bg-[var(--text-muted)]/50'
            : probe?.state === 'connected'
            ? 'bg-emerald-400'
            : probe?.state === 'disconnected'
            ? 'bg-amber-400'
            : 'bg-emerald-400/60';
          const statusText = !srv.enabled
            ? 'paused'
            : probe?.state === 'connected'
            ? `${probe.toolCount ?? 0} tools`
            : probe?.state === 'disconnected'
            ? 'unreachable'
            : 'ready';
          return (
            <button
              key={srv.name}
              type="button"
              onClick={() => {
                if (catalogMatch) {
                  openInstallModal(catalogMatch);
                } else {
                  onOpenInstalledTab?.();
                }
              }}
              title={srv.account_label ? `${srv.name} (${srv.account_label})` : srv.name}
              className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)] text-xs transition-colors cursor-pointer"
            >
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} />
              <span className="font-medium text-[var(--text-primary)]">
                {catalogMatch?.name || srv.name}
              </span>
              <span className="text-[10.5px] font-mono text-[var(--text-muted)] tabular-nums">
                {statusText}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
