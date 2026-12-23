import React from 'react';
import { AlertCircle, Check, Copy, ShieldAlert } from 'lucide-react';
import { GatewayApproval, GatewayConfig, GatewayHealth } from '../../types/gateway';
import { gatewayNeedsCapabilitiesUpgrade } from '../../lib/gateway/capabilities';
import { approvalRemainingSeconds } from '../../lib/agents/approvalTimer';
import { formatApprovalArguments } from '../../lib/agents/approvalArguments';

export interface WorkspaceBannersAndUtilityBarBannersProps {
  health: GatewayHealth;
  config: GatewayConfig;
  copiedOriginCmd: boolean;
  onCopyCors: () => void;
  onOpenGatewaySettings: () => void;
  showGatewayBanner: boolean;
  isCompact: boolean;
  activeRunApprovals: GatewayApproval[];
  nowMs: number;
  onAnswerApproval: (approvalId: string, approve: boolean) => Promise<void>;
}

export const WorkspaceBannersAndUtilityBarBanners: React.FC<
  WorkspaceBannersAndUtilityBarBannersProps
> = ({
  health,
  config,
  copiedOriginCmd,
  onCopyCors,
  onOpenGatewaySettings,
  showGatewayBanner,
  isCompact,
  activeRunApprovals,
  nowMs,
  onAnswerApproval,
}) => (
  <>
    {/* Disconnected / CORS helper strip (rendered here only when not hoisted to WorkspaceView) */}
    {showGatewayBanner && health.status !== 'ok' && (
      <div className="px-4 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-2 text-xs">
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
              onClick={onCopyCors}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono text-[11px] text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap cursor-pointer"
            >
              {copiedOriginCmd ? (
                <Check className="w-3 h-3 text-emerald-400" />
              ) : (
                <Copy className="w-3 h-3 text-[var(--text-muted)]" />
              )}
              <span>{copiedOriginCmd ? 'Copied launch cmd' : 'Copy --console-origin cmd'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenGatewaySettings}
            className="px-2 py-1 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap cursor-pointer"
          >
            {health.status === 'unauthorized' ? 'Enter Admin Token' : 'Configure'}
          </button>
        </div>
      </div>
    )}

    {showGatewayBanner && gatewayNeedsCapabilitiesUpgrade(health) && (
      <div className="px-4 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0 flex-1 text-[var(--text-secondary)]">
          <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span className="truncate">
            Connected to eay-core{health.version ? ` v${health.version}` : ''}, but it does not
            advertise IDE capabilities. Upgrade to eay-core ≥ 0.17.1 (or rebuild from current
            main) for files, PTY, Cortex, and tasks.
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenGatewaySettings}
          className="px-2 py-1 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap cursor-pointer"
        >
          Gateway Settings
        </button>
      </div>
    )}

    {/* Inline pending tool approval banner if any */}
    {activeRunApprovals.length > 0 && (
      <div
        className={`${
          isCompact ? 'px-3 py-2' : 'px-5 py-3'
        } border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2`}
      >
        {activeRunApprovals.map((app) => (
          <div
            key={app.id}
            className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="font-medium text-[var(--text-primary)] shrink-0">
                {isCompact ? 'Approve:' : 'Approval required:'}
              </span>
              <code className="font-mono text-[var(--text-secondary)] truncate">
                {app.tool}
              </code>
              {!isCompact && app.agent && (
                <span className="text-[var(--text-muted)] truncate">· {app.agent}</span>
              )}
              {(() => {
                const rem = approvalRemainingSeconds(app, nowMs);
                return rem !== null ? (
                  <span
                    className={`px-1.5 py-0.5 rounded font-mono text-[10px] tabular-nums shrink-0 ${
                      rem <= 15
                        ? 'bg-red-500/20 text-red-300 animate-pulse'
                        : 'bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    {rem}s left
                  </span>
                ) : null;
              })()}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void onAnswerApproval(app.id, false)}
                className="px-2.5 py-1 rounded-[var(--radius-sm)] border border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-red-400 transition-colors cursor-pointer"
              >
                Deny
              </button>
              <button
                type="button"
                onClick={() => void onAnswerApproval(app.id, true)}
                className="px-2.5 py-1 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] font-medium hover:opacity-90 transition-opacity cursor-pointer"
              >
                Approve
              </button>
            </div>
            {formatApprovalArguments(app.arguments) && (
              <pre className="w-full p-2 rounded-[var(--radius-sm)] bg-[var(--bg-code)] border border-[var(--border-subtle)] text-[11px] font-mono text-[var(--text-secondary)] whitespace-pre-wrap break-words max-h-14 overflow-auto m-0">
                {formatApprovalArguments(app.arguments)}
              </pre>
            )}
          </div>
        ))}
      </div>
    )}
  </>
);
