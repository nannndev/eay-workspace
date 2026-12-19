import React from 'react';
import { AlertCircle, Check, Copy } from 'lucide-react';
import { GatewayConfig, GatewayHealth } from '../../types/gateway';

interface WorkspaceViewGatewayBannerProps {
  health: GatewayHealth;
  config: GatewayConfig;
  copiedOriginCmd: boolean;
  handleCopyCors: () => void;
  onOpenGatewaySettings: () => void;
}

export const WorkspaceViewGatewayBanner: React.FC<WorkspaceViewGatewayBannerProps> = ({
  health,
  config,
  copiedOriginCmd,
  handleCopyCors,
  onOpenGatewaySettings,
}) => (
  <>
    {/* Shared Gateway disconnected / CORS banner rendered ONCE across all split panes */}
    {health.status !== 'ok' && (
      <div
        data-workspace-gateway-banner="true"
        className="shrink-0 px-3.5 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-2 text-xs"
      >
        <div className="flex items-center gap-2 min-w-0 flex-1 text-[var(--text-secondary)]">
          <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="truncate">
            {health.status === 'cors_blocked'
              ? `Gateway blocked browser origin ${window.location.origin}.`
              : health.status === 'unauthorized'
                ? `Gateway is online at ${config.baseUrl}, but requires an Admin Token (401).`
                : `Gateway unreachable at ${config.baseUrl}. Start eay-gateway locally to stream responses.`}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {health.status !== 'unauthorized' && (
            <button
              type="button"
              onClick={handleCopyCors}
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono text-[11px] text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap cursor-pointer"
            >
              {copiedOriginCmd ? (
                <Check className="w-3 h-3 text-emerald-400" />
              ) : (
                <Copy className="w-3 h-3 text-[var(--text-muted)]" />
              )}
              <span className="hidden sm:inline">
                {copiedOriginCmd ? 'Copied launch cmd' : 'Copy --console-origin cmd'}
              </span>
              <span className="sm:hidden">{copiedOriginCmd ? 'Copied' : 'Copy cmd'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenGatewaySettings}
            className="px-2 py-0.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap cursor-pointer"
          >
            {health.status === 'unauthorized' ? 'Enter Admin Token' : 'Configure'}
          </button>
        </div>
      </div>
    )}
  </>
);
