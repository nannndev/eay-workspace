import React from 'react';
import { ChevronDown, ChevronRight, Cpu } from 'lucide-react';
import { GatewayBuiltinMcpServer } from '../../../types/gateway';

interface McpPanelBuiltinServersProps {
  builtinServers: GatewayBuiltinMcpServer[];
  expandedBuiltins: Record<string, boolean>;
  setExpandedBuiltins: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
}

/** Built-in MCP servers (always available in eay-core) with expandable tool lists. */
export const McpPanelBuiltinServers: React.FC<McpPanelBuiltinServersProps> = ({
  builtinServers,
  expandedBuiltins,
  setExpandedBuiltins,
}) => {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Cpu className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Built-in MCP Servers
          </span>
          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-muted)]">
            {builtinServers.length} active in eay-core
          </span>
        </div>
      </div>
      <div className="space-y-2">
        {builtinServers.map((b) => {
          const isExpanded = Boolean(expandedBuiltins[b.name]);
          const needsAuth = b.status === 'requires_auth';
          return (
            <div
              key={b.name}
              className="p-3.5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        needsAuth ? 'bg-amber-400' : 'bg-emerald-400'
                      }`}
                    />
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      {b.label}
                    </span>
                    <span className="text-[11px] font-mono text-[var(--text-muted)]">
                      {b.name}
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--accent)]/15 text-[var(--accent)]">
                      Built-in
                    </span>
                    {b.intent_gated && (
                      <span
                        title="Loaded automatically only when relevant to save context tokens"
                        className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-muted)]"
                      >
                        On-demand
                      </span>
                    )}
                    {needsAuth && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400">
                        Connect GitHub
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] mt-1 pl-4">
                    {b.description}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setExpandedBuiltins((prev) => ({ ...prev, [b.name]: !prev[b.name] }))
                  }
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0 cursor-pointer"
                >
                  {isExpanded ? (
                    <ChevronDown className="w-3 h-3" />
                  ) : (
                    <ChevronRight className="w-3 h-3" />
                  )}
                  <span>{b.tools.length} tools</span>
                </button>
              </div>
              {isExpanded && b.tools.length > 0 && (
                <div className="pt-2 pl-4 border-t border-[var(--border-subtle)] flex flex-wrap gap-1.5">
                  {b.tools.map((t) => (
                    <span
                      key={t.name}
                      title={t.description || t.name}
                      className="inline-flex items-center px-2 py-0.5 text-[11px] font-mono rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                    >
                      {t.name}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
