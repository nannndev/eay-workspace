import React, { useState } from 'react';
import { X } from 'lucide-react';
import { useMcpServers } from '../../../hooks/gateway/gatewayQueries';
import { MCP_CATALOG } from '../../../lib/gateway/mcpCatalog';
import { McpPanel } from './McpPanel';

export const McpView: React.FC = () => {
  const [notice, setNotice] = useState('');
  const { data: mcpServers = [] } = useMcpServers();
  const enabledCount = mcpServers.filter((s) => s.enabled).length;

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg-canvas)] p-5 md:p-6">
      <div className="w-full max-w-[1720px] mx-auto space-y-5">
        <div className="pb-4 border-b border-[var(--border-subtle)] flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)] m-0">
              MCP Servers
            </h1>
            <p className="text-xs text-[var(--text-muted)] mt-1 m-0">
              Connect remote OAuth apps, API-key integrations, and local stdio/HTTP MCP servers.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono text-[var(--text-muted)] tabular-nums shrink-0">
            <span className="text-[var(--text-primary)] font-medium">
              {mcpServers.length} installed
            </span>
            <span aria-hidden="true">·</span>
            <span className={enabledCount > 0 ? 'text-emerald-400' : ''}>
              {enabledCount} enabled
            </span>
            <span aria-hidden="true">·</span>
            <span>{MCP_CATALOG.length} in catalog</span>
          </div>
        </div>

        {notice && (
          <div className="px-4 py-2.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)] flex items-center justify-between gap-3">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice('')}
              aria-label="Dismiss notice"
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <McpPanel onNotice={setNotice} defaultTab="catalog" />
      </div>
    </div>
  );
};
