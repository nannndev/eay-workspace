import React from 'react';
import { Check, ChevronDown, ChevronUp, Copy, Plug, RefreshCw } from 'lucide-react';
import { GatewayConfig, GatewayHealth } from '../../types/gateway';
import { DesktopAppInfo, restartLocalCore } from '../../lib/tauri';

interface ConnectionPanelDaemonFormProps {
  config: GatewayConfig;
  health: GatewayHealth;
  isConnected: boolean;
  isDesktop: boolean;
  draftConfig: GatewayConfig;
  setDraftConfig: (next: GatewayConfig) => void;
  desktopInfo: DesktopAppInfo | null;
  setDesktopInfo: (info: DesktopAppInfo) => void;
  showAdvancedAuth: boolean;
  setShowAdvancedAuth: React.Dispatch<React.SetStateAction<boolean>>;
  corsCmd: string;
  copiedCors: boolean;
  setCopiedCors: (copied: boolean) => void;
  restartingCore: boolean;
  setRestartingCore: (restarting: boolean) => void;
  onRefreshAll: () => Promise<void>;
  setNotice: (msg: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

/** Connection tab: daemon URL, optional admin token / virtual key, CORS hint and local gateway restart. */
export const ConnectionPanelDaemonForm: React.FC<ConnectionPanelDaemonFormProps> = ({
  config,
  health,
  isConnected,
  isDesktop,
  draftConfig,
  setDraftConfig,
  desktopInfo,
  setDesktopInfo,
  showAdvancedAuth,
  setShowAdvancedAuth,
  corsCmd,
  copiedCors,
  setCopiedCors,
  restartingCore,
  setRestartingCore,
  onRefreshAll,
  setNotice,
  onSubmit: handleSaveAndTest,
}) => {
  return (
    <form
      onSubmit={handleSaveAndTest}
      className="lg:col-span-6 p-5 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4"
    >
      <div className="flex items-center justify-between">
        <div className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
          <Plug className="w-4 h-4 text-[var(--text-secondary)]" />
          <span>Daemon Connection</span>
        </div>
        <span
          className={`text-xs font-mono tabular-nums ${
            health.status === 'unauthorized'
              ? 'text-amber-400'
              : health.status === 'cors_blocked'
                ? 'text-rose-400'
                : 'text-[var(--text-muted)]'
          }`}
        >
          {health.status === 'ok'
            ? `Online · v${health.version || '0.5'} · ${health.latencyMs}ms`
            : health.status === 'unauthorized'
              ? 'Auth Required (401)'
              : health.status === 'cors_blocked'
                ? 'CORS Blocked (403)'
                : 'Offline'}
        </span>
      </div>

      <div>
        <label className="block text-xs text-[var(--text-secondary)] mb-1">
          Gateway Base URL
        </label>
        <input
          type="text"
          value={draftConfig.baseUrl}
          onChange={(e) => setDraftConfig({ ...draftConfig, baseUrl: e.target.value })}
          placeholder="http://127.0.0.1:20129"
          className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
        />
      </div>

      {(health.status === 'offline' || health.status === 'cors_blocked') &&
        (desktopInfo?.core_error || health.error) && (
          <div className="px-3 py-2 rounded-[var(--radius-sm)] bg-rose-500/10 border border-rose-500/25 text-[11px] text-rose-300 font-mono break-all">
            {desktopInfo?.core_error || health.error}
          </div>
        )}

      {isDesktop ? (
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setShowAdvancedAuth((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
          >
            {showAdvancedAuth ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
            <span>Remote / VPS Auth (Admin Token &amp; Virtual Key — optional)</span>
          </button>
        </div>
      ) : null}

      {(showAdvancedAuth || !isDesktop || health.status === 'unauthorized') && (
        <>
          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">
              Admin Token (optional — only for remote/VPS or --admin-token)
            </label>
            <input
              type="password"
              value={draftConfig.adminToken}
              onChange={(e) => setDraftConfig({ ...draftConfig, adminToken: e.target.value })}
              placeholder="EAY_GATEWAY_ADMIN_TOKEN"
              className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            />
            {health.status === 'unauthorized' && (
              <p className="mt-1.5 text-[11px] text-amber-400">
                Gateway is reachable on {config.baseUrl} but has{' '}
                <code className="font-mono">EAY_GATEWAY_ADMIN_TOKEN</code> enabled (for example
                from Docker or an existing <code className="font-mono">eay-gateway</code>{' '}
                process on port 20129). Enter the token above or stop that external process and
                restart the app.
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">
              Virtual Key (optional — scopes sessions &amp; budgets to gw-sk-...)
            </label>
            <input
              type="password"
              value={draftConfig.virtualKey}
              onChange={(e) => setDraftConfig({ ...draftConfig, virtualKey: e.target.value })}
              placeholder="gw-sk-..."
              className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            />
          </div>
        </>
      )}

      {(!isDesktop || health.status === 'cors_blocked') && (
        <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
          <div className="text-xs text-[var(--text-muted)]">
            Start eay-gateway with this origin allowed so your browser can sync live providers &amp; accounts:
          </div>
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] bg-[var(--bg-code)] border border-[var(--border-subtle)] font-mono text-[11px] text-[var(--text-secondary)]">
            <span className="truncate">{corsCmd}</span>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(corsCmd);
                setCopiedCors(true);
                window.setTimeout(() => setCopiedCors(false), 1600);
              }}
              className="shrink-0 text-[var(--text-primary)] hover:opacity-80"
            >
              {copiedCors ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      )}

      <div className="flex items-center justify-end gap-2">
        {isDesktop && (
          <button
            type="button"
            disabled={restartingCore}
            onClick={async () => {
              setRestartingCore(true);
              try {
                const info = await restartLocalCore();
                if (info) setDesktopInfo(info);
                window.setTimeout(() => {
                  void onRefreshAll();
                }, 900);
                setNotice(
                  info?.core_error
                    ? `Local gateway error: ${info.core_error}`
                    : 'Restarting local eay-core gateway…'
                );
              } finally {
                setRestartingCore(false);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${restartingCore ? 'animate-spin' : ''}`} />
            <span>{isConnected ? 'Restart Local Gateway' : 'Start Local Gateway'}</span>
          </button>
        )}
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Save &amp; Probe /health</span>
        </button>
      </div>
    </form>
  );
};
