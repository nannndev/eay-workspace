import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  GitBranch,
  KeyRound,
  Loader2,
  LogOut,
  RefreshCw,
  Terminal,
} from 'lucide-react';
import { GatewayConfig } from '../../types/gateway';
import {
  connectGitHubToken,
  disconnectGitHub,
  GitHubDeviceStart,
  GitHubStatus,
  importGitHubCli,
  pollGitHubDeviceFlow,
  startGitHubDeviceFlow,
} from '../../lib/gateway';
import { openExternalUrl } from '../../lib/tauri';

interface GitHubConnectPanelProps {
  config: GatewayConfig;
  status: GitHubStatus | null;
  onStatusChange: (next: GitHubStatus) => void;
  compact?: boolean;
}

export const GitHubConnectPanel: React.FC<GitHubConnectPanelProps> = ({
  config,
  status,
  onStatusChange,
  compact = false,
}) => {
  const [mode, setMode] = useState<'device' | 'cli' | 'pat'>('device');
  const [token, setToken] = useState('');
  const [clientId, setClientId] = useState('');
  const [deviceFlow, setDeviceFlow] = useState<GitHubDeviceStart | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checkingNow, setCheckingNow] = useState(false);
  const [error, setError] = useState('');

  const pollTimerRef = useRef<number | null>(null);
  const activeDeviceRef = useRef<{ code: string; interval: number; cid?: string } | null>(null);
  const onStatusChangeRef = useRef(onStatusChange);
  onStatusChangeRef.current = onStatusChange;

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    activeDeviceRef.current = null;
  }, []);

  useEffect(() => stopPolling, [stopPolling]);

  const pollOnce = useCallback(
    async (manual = false) => {
      const current = activeDeviceRef.current;
      if (!current) return;
      if (manual) setCheckingNow(true);
      try {
        const res = await pollGitHubDeviceFlow(config, current.code, current.cid);
        if (res.status === 'connected' && res.github) {
          stopPolling();
          setDeviceFlow(null);
          setBusy(false);
          setCheckingNow(false);
          onStatusChangeRef.current(res.github);
          return;
        }
        const nextInterval =
          res.status === 'slow_down' ? res.interval || current.interval + 5 : current.interval;
        if (activeDeviceRef.current) {
          activeDeviceRef.current.interval = nextInterval;
          if (pollTimerRef.current) window.clearTimeout(pollTimerRef.current);
          pollTimerRef.current = window.setTimeout(() => void pollOnce(false), nextInterval * 1000);
        }
      } catch (err) {
        stopPolling();
        setDeviceFlow(null);
        setBusy(false);
        setError(err instanceof Error ? err.message : 'GitHub authorization failed.');
      } finally {
        if (manual) setCheckingNow(false);
      }
    },
    [config, stopPolling]
  );

  const handleStartDeviceFlow = async () => {
    setBusy(true);
    setError('');
    try {
      const cid = clientId.trim() || undefined;
      const started = await startGitHubDeviceFlow(config, cid);
      const interval = Math.max(5, started.interval || 5);
      activeDeviceRef.current = { code: started.device_code, interval, cid };
      setDeviceFlow(started);
      try {
        await navigator.clipboard.writeText(started.user_code);
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2000);
      } catch {
        // Ignore clipboard errors
      }
      await openExternalUrl(started.verification_uri);
      pollTimerRef.current = window.setTimeout(() => void pollOnce(false), interval * 1000);
    } catch (err) {
      setBusy(false);
      setError(err instanceof Error ? err.message : 'Failed to start GitHub OAuth Device Flow.');
    }
  };

  const handleImportCli = async () => {
    setBusy(true);
    setError('');
    try {
      const next = await importGitHubCli(config);
      onStatusChangeRef.current(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import token from gh CLI.');
    } finally {
      setBusy(false);
    }
  };

  const handleConnectPat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim()) return;
    setBusy(true);
    setError('');
    try {
      const next = await connectGitHubToken(config, token.trim());
      setToken('');
      onStatusChangeRef.current(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to verify GitHub token.');
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await disconnectGitHub(config);
      onStatusChangeRef.current(res.github);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to disconnect GitHub.');
    } finally {
      setBusy(false);
    }
  };

  if (status?.connected) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          {status.avatar_url ? (
            <img
              src={status.avatar_url}
              alt={status.login || 'GitHub'}
              className="w-8 h-8 rounded-full border border-[var(--border-subtle)] shrink-0"
            />
          ) : (
            <div className="w-8 h-8 rounded-full bg-[var(--bg-elevated)] flex items-center justify-center shrink-0">
              <GitBranch className="w-4 h-4 text-[var(--accent)]" />
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                @{status.login}
              </span>
              <span className="shrink-0 px-1.5 py-0.5 text-[10px] font-mono rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                connected
              </span>
            </div>
            {!compact && (
              <p className="mt-0.5 text-[10.5px] font-mono text-[var(--text-muted)] truncate m-0">
                {status.auth_method === 'oauth_device'
                  ? 'GitHub App OAuth'
                  : status.auth_method === 'gh_cli'
                    ? 'Imported from gh CLI'
                    : 'Personal Access Token'}
                {status.scopes.length > 0 ? ` · ${status.scopes.join(', ')}` : ''}
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleDisconnect()}
          className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-rose-500 hover:border-rose-500/40 transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Disconnect
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3.5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)] m-0">Connect GitHub</h3>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)] m-0">
            Token stored locally with AES-256-GCM encryption inside eay-core.
          </p>
        </div>
      </div>

      {/* Crisp 3-column segmented switcher — never overlaps or wraps awkwardly */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
        {(
          [
            { id: 'device', label: 'OAuth', icon: ExternalLink },
            { id: 'cli', label: 'gh CLI', icon: Terminal },
            { id: 'pat', label: 'Token', icon: KeyRound },
          ] as const
        ).map((m) => {
          const Icon = m.icon;
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                if (!deviceFlow) {
                  setMode(m.id);
                  setError('');
                }
              }}
              className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 text-xs font-medium rounded-[var(--radius-sm)] transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-xs border border-[var(--border-subtle)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{m.label}</span>
            </button>
          );
        })}
      </div>

      {mode === 'device' && (
        <div className="space-y-3">
          {status && !status.client_id_configured && !deviceFlow && (
            <div>
              <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                GitHub App Client ID
              </label>
              <input
                type="text"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                placeholder="Iv23li..."
                className="w-full px-3 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              />
            </div>
          )}

          {deviceFlow ? (
            <div className="rounded-[var(--radius-sm)] border border-[var(--accent)]/40 bg-[var(--bg-canvas)] p-3.5 space-y-3">
              <div className="text-xs text-[var(--text-secondary)]">
                Paste this one-time code on GitHub to authorize <strong>EAY Workspace</strong>:
              </div>
              <div className="flex items-center justify-center py-2.5 px-4 rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                <code className="text-lg font-mono font-bold tracking-[0.2em] text-[var(--accent)] select-all">
                  {deviceFlow.user_code}
                </code>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(deviceFlow.user_code);
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 1500);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void openExternalUrl(deviceFlow.verification_uri)}
                  className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 text-xs font-medium rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg,#fff)] hover:opacity-90 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open GitHub</span>
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--border-subtle)]/60">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[var(--text-muted)]">
                  <Loader2 className="w-3 h-3 animate-spin text-[var(--accent)]" />
                  Waiting for authorization…
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={checkingNow}
                    onClick={() => void pollOnce(true)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${checkingNow ? 'animate-spin' : ''}`} />
                    Check now
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stopPolling();
                      setDeviceFlow(null);
                      setBusy(false);
                    }}
                    className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleStartDeviceFlow()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg,#fff)] hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ExternalLink className="w-3.5 h-3.5" />}
              <span>Sign in with GitHub</span>
            </button>
          )}
        </div>
      )}

      {mode === 'cli' && (
        <div className="space-y-2.5">
          <p className="text-xs text-[var(--text-secondary)] m-0">
            Reuse your existing <code className="font-mono">gh auth login</code> session on this machine.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleImportCli()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg,#fff)] hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Terminal className="w-3.5 h-3.5" />}
            <span>Import from GitHub CLI</span>
          </button>
        </div>
      )}

      {mode === 'pat' && (
        <form onSubmit={(e) => void handleConnectPat(e)} className="space-y-2.5">
          <input
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="github_pat_... or ghp_..."
            className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
          />
          <button
            type="submit"
            disabled={busy || !token.trim()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg,#fff)] hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
            <span>Verify &amp; Save Token</span>
          </button>
        </form>
      )}

      {error && <p className="text-xs text-rose-500 m-0">{error}</p>}
    </div>
  );
};
