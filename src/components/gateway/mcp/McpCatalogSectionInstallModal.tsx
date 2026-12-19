import React from 'react';
import { ExternalLink, LogIn, Pause, Play, Server, Trash2, X } from 'lucide-react';
import { GatewayMcpServer } from '../../../types/gateway';
import { McpCatalogItem } from '../../../lib/gateway/mcpCatalog';
import { PluginAvatar } from './McpCatalogSectionPluginAvatar';

interface McpCatalogSectionInstallModalProps {
  activeItem: McpCatalogItem;
  setActiveItem: (item: McpCatalogItem | null) => void;
  activeInstalledServer: GatewayMcpServer | null;
  busy: boolean;
  modalError: string;
  fieldValues: Record<string, string>;
  setFieldValues: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  manualToken: string;
  setManualToken: (value: string) => void;
  showManualBearer: boolean;
  setShowManualBearer: React.Dispatch<React.SetStateAction<boolean>>;
  oauthUrl: string | null;
  copiedOauthUrl: boolean;
  setCopiedOauthUrl: (copied: boolean) => void;
  handleDirectInstall: (item: McpCatalogItem) => Promise<void>;
  handleKeyInstall: (e: React.FormEvent) => Promise<void>;
  handleStartOAuth: () => Promise<void>;
  handleManualBearerConnect: (e: React.FormEvent) => Promise<void>;
  handleToggleInstalledInModal: () => Promise<void>;
  handleDisconnectInModal: () => Promise<void>;
}

/** Install / connect modal for one catalog item: local, no-auth, API key and OAuth flows. */
export const McpCatalogSectionInstallModal: React.FC<McpCatalogSectionInstallModalProps> = ({
  activeItem,
  setActiveItem,
  activeInstalledServer,
  busy,
  modalError,
  fieldValues,
  setFieldValues,
  manualToken,
  setManualToken,
  showManualBearer,
  setShowManualBearer,
  oauthUrl,
  copiedOauthUrl,
  setCopiedOauthUrl,
  handleDirectInstall,
  handleKeyInstall,
  handleStartOAuth,
  handleManualBearerConnect,
  handleToggleInstalledInModal,
  handleDisconnectInModal,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[3px] p-4"
      onClick={() => setActiveItem(null)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <PluginAvatar item={activeItem} />
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate">Connect {activeItem.name}</div>
              <div className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                {activeItem.server.transport} · {activeItem.server.url || activeItem.server.command}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveItem(null)}
            className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <p className="text-[var(--text-secondary)] leading-relaxed m-0">
            {activeItem.description}
          </p>

          {/* Auth Kind: Local App (e.g. Figma Desktop) */}
          {activeItem.auth?.kind === 'local' && (
            <div className="space-y-3">
              {activeItem.auth.steps && (
                <ol className="list-decimal list-inside space-y-1.5 text-[var(--text-secondary)] bg-[var(--bg-canvas)] p-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)]">
                  {activeItem.auth.steps.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              )}
              {activeItem.auth.note && (
                <div className="text-[11px] text-[var(--text-muted)]">{activeItem.auth.note}</div>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDirectInstall(activeItem)}
                className="w-full py-2 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Connecting...' : `Connect ${activeItem.name}`}
              </button>
            </div>
          )}

          {/* Auth Kind: None */}
          {!activeItem.auth && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleDirectInstall(activeItem)}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold disabled:opacity-50 cursor-pointer"
            >
              <Server className="w-3.5 h-3.5" />
              <span>{busy ? 'Installing...' : `Install ${activeItem.name}`}</span>
            </button>
          )}

          {/* Auth Kind: API Key / Fields */}
          {activeItem.auth?.kind === 'key' && (
            <form onSubmit={handleKeyInstall} className="space-y-3">
              {(activeItem.auth.fields || []).map((f) => (
                <div key={f.id} className="space-y-1">
                  <label className="block font-medium text-[var(--text-primary)]">
                    {f.label}
                  </label>
                  <input
                    type="password"
                    value={fieldValues[f.id] || ''}
                    onChange={(e) =>
                      setFieldValues((prev) => ({ ...prev, [f.id]: e.target.value }))
                    }
                    placeholder={f.placeholder || 'Paste token or key...'}
                    required
                    className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                  />
                  {f.hint && <div className="text-[11px] text-[var(--text-muted)]">{f.hint}</div>}
                </div>
              ))}
              {activeItem.auth.docsUrl && (
                <a
                  href={activeItem.auth.docsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-[var(--accent)] hover:underline"
                >
                  <span>{activeItem.auth.docsLabel || 'Documentation'}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Saving...' : `Connect ${activeItem.name}`}
              </button>
            </form>
          )}

          {/* Auth Kind: OAuth 2.0 Link */}
          {activeItem.auth?.kind === 'link' && (
            <div className="space-y-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleStartOAuth()}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold disabled:opacity-50 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>
                  {busy
                    ? 'Discovering OAuth endpoints...'
                    : oauthUrl
                    ? 'Re-open Browser Sign-In'
                    : `Sign in to ${activeItem.name}`}
                </span>
              </button>

              {oauthUrl && (
                <div className="p-3 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-2 text-[11px] text-[var(--text-secondary)]">
                  <div>
                    Complete sign-in in the browser tab. This window will close automatically once connected.
                  </div>
                  <div className="text-[var(--text-muted)]">
                    Want to switch accounts? Copy the sign-in link and open it in an <strong>Incognito / Private</strong> window.
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(oauthUrl);
                      setCopiedOauthUrl(true);
                      window.setTimeout(() => setCopiedOauthUrl(false), 1800);
                    }}
                    className="w-full py-1.5 px-2.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)] font-mono text-[11px] transition-colors cursor-pointer"
                  >
                    {copiedOauthUrl ? '✓ Copied OAuth Link (paste in Incognito)' : 'Copy OAuth Link (for Incognito / Switch Account)'}
                  </button>
                </div>
              )}

              <div className="pt-2 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => setShowManualBearer((v) => !v)}
                  className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {showManualBearer ? 'Hide manual token fallback' : 'Or connect with a manual Bearer token'}
                </button>
                {showManualBearer && (
                  <form onSubmit={handleManualBearerConnect} className="mt-2 space-y-2">
                    <input
                      type="password"
                      value={manualToken}
                      onChange={(e) => setManualToken(e.target.value)}
                      placeholder="Bearer token / Personal Access Token"
                      className="w-full px-3 py-1.5 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busy || !manualToken.trim()}
                      className="w-full py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
                    >
                      Save with Bearer Token
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}

          {modalError && (
            <div className="text-red-400 font-mono text-[11px] break-words">{modalError}</div>
          )}

          {activeInstalledServer && (
            <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <div className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                {activeInstalledServer.account_label ||
                  (activeInstalledServer.enabled ? 'Currently enabled' : 'Currently paused')}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleToggleInstalledInModal()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-40"
                >
                  {activeInstalledServer.enabled ? (
                    <>
                      <Pause className="w-3 h-3" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3" />
                      <span>Enable</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDisconnectInModal()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] rounded-[var(--radius-sm)] border border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20 cursor-pointer disabled:opacity-40"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Disconnect</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
