import React, { useState } from 'react';
import { Check, Copy, ExternalLink, RefreshCw, X } from 'lucide-react';
import { StartLoginResponse } from '../../../lib/gateway';
import { ApiProviderCatalogItem, OAuthProviderCatalogItem } from '../../../lib/gateway/providerCatalog';

export interface OAuthModalState {
  provider: OAuthProviderCatalogItem;
  session: StartLoginResponse | null;
  loading: boolean;
  callbackUrl: string;
  pollStatus: string;
  error: string;
}

interface ProviderAuthModalsProps {
  isConnected: boolean;
  connectModalProvider: ApiProviderCatalogItem | null;
  connectKey: string;
  connectBaseUrl: string;
  connecting: boolean;
  onConnectKeyChange: (val: string) => void;
  onConnectBaseUrlChange: (val: string) => void;
  onCloseConnectModal: () => void;
  onSubmitConnectApiProvider: (e: React.FormEvent) => void;
  oauthModal: OAuthModalState | null;
  onCloseOAuthModal: () => void;
  onOAuthCallbackUrlChange: (val: string) => void;
  onCompleteOAuthCallback: (e: React.FormEvent) => void;
  onPollDeviceNow?: () => void;
  onSubmitGoogleOAuthClient?: (clientId: string, clientSecret: string) => void;
}

export const ProviderAuthModals: React.FC<ProviderAuthModalsProps> = ({
  isConnected,
  connectModalProvider,
  connectKey,
  connectBaseUrl,
  connecting,
  onConnectKeyChange,
  onConnectBaseUrlChange,
  onCloseConnectModal,
  onSubmitConnectApiProvider,
  oauthModal,
  onCloseOAuthModal,
  onOAuthCallbackUrlChange,
  onCompleteOAuthCallback,
  onPollDeviceNow,
  onSubmitGoogleOAuthClient,
}) => {
  const [copiedField, setCopiedField] = useState<'code' | 'url' | null>(null);
  const [googleClientId, setGoogleClientId] = useState('');
  const [googleClientSecret, setGoogleClientSecret] = useState('');
  const copyText = (field: 'code' | 'url', text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    window.setTimeout(() => setCopiedField(null), 1800);
  };
  return (
    <>
      {/* API Provider Connect Modal */}
      {connectModalProvider && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[3px] p-4 animate-modal-backdrop"
          onClick={onCloseConnectModal}
        >
          <form
            onSubmit={onSubmitConnectApiProvider}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] overflow-hidden animate-modal-panel"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
              <div className="text-sm font-semibold">
                Connect {connectModalProvider.name} ({connectModalProvider.alias}/*)
              </div>
              <button
                type="button"
                onClick={onCloseConnectModal}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {!isConnected && (
                <div className="p-3 rounded-[var(--radius-sm)] border border-amber-500/40 bg-amber-500/10 text-xs text-amber-200">
                  Start eay-gateway locally before submitting so the daemon can verify and encrypt this key.
                </div>
              )}

              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">
                  API Key {connectModalProvider.noKeyRequired ? '(optional for local server)' : ''}
                </label>
                <input
                  type="password"
                  value={connectKey}
                  onChange={(e) => onConnectKeyChange(e.target.value)}
                  placeholder={connectModalProvider.noKeyRequired ? 'Optional' : 'sk-...'}
                  className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>

              {(connectModalProvider.needsBaseUrl || connectModalProvider.baseUrlPlaceholder) && (
                <div>
                  <label className="block text-xs text-[var(--text-secondary)] mb-1">
                    Base URL {connectModalProvider.needsBaseUrl ? '(required)' : '(optional)'}
                  </label>
                  <input
                    type="text"
                    value={connectBaseUrl}
                    onChange={(e) => onConnectBaseUrlChange(e.target.value)}
                    placeholder={connectModalProvider.baseUrlPlaceholder || 'https://...'}
                    className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
              <button
                type="button"
                onClick={onCloseConnectModal}
                className="px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  !isConnected ||
                  connecting ||
                  (!connectModalProvider.noKeyRequired && !connectKey.trim())
                }
                className="px-4 py-1.5 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40"
              >
                {connecting ? 'Verifying...' : 'Verify & Connect'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* OAuth Subscription Login Modal */}
      {oauthModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[3px] p-4 animate-modal-backdrop"
          onClick={onCloseOAuthModal}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] overflow-hidden animate-modal-panel"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
              <div className="text-sm font-semibold">Sign in to {oauthModal.provider.name}</div>
              <button
                type="button"
                onClick={onCloseOAuthModal}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {oauthModal.loading ? (
                <div className="py-6 text-center text-[var(--text-muted)] font-mono">
                  Starting OAuth session on eay-gateway...
                </div>
              ) : oauthModal.session?.kind === 'device' ? (
                <div className="space-y-4">
                  <div className="text-[var(--text-secondary)]">
                    Open the verification URL and enter the device code below. This window polls automatically and closes once authorized.
                  </div>
                  {oauthModal.session.user_code && (
                    <div className="relative p-4 rounded-[var(--radius-sm)] bg-[var(--bg-code)] border border-[var(--border-strong)] text-center">
                      <div className="font-mono text-2xl font-semibold tracking-widest text-[var(--text-primary)]">
                        {oauthModal.session.user_code}
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText('code', oauthModal.session?.user_code || '')}
                        className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        {copiedField === 'code' ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedField === 'code' ? 'Code Copied' : 'Copy Code'}</span>
                      </button>
                    </div>
                  )}
                  {oauthModal.session.verification_uri && (
                    <div className="space-y-2">
                      <a
                        href={oauthModal.session.verification_uri}
                        target="_blank"
                        rel="noreferrer"
                        className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)]"
                      >
                        <span>Open Verification Page</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => copyText('url', oauthModal.session?.verification_uri || '')}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-[11px] font-mono rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        {copiedField === 'url' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {copiedField === 'url'
                            ? 'Copied URL (open in Incognito for 2nd account)'
                            : 'Copy Verification Link (for Incognito / 2nd Account)'}
                        </span>
                      </button>
                      <div className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                        Adding a 2nd {oauthModal.provider.name} account? Copy the link and open it in an <strong>Incognito / Private</strong> window (otherwise your browser re-authorizes the same signed-in account).
                      </div>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--border-subtle)]">
                    <span className="font-mono text-[var(--text-muted)]">
                      Status: {oauthModal.pollStatus}
                    </span>
                    {onPollDeviceNow && (
                      <button
                        type="button"
                        onClick={onPollDeviceNow}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Check Now</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : oauthModal.session?.kind === 'redirect' ? (
                <form onSubmit={onCompleteOAuthCallback} className="space-y-4">
                  <div className="text-[var(--text-secondary)]">
                    Open the sign-in link in your browser. Local gateways finish automatically; for remote/Docker gateways, paste the final redirect URL below.
                  </div>
                  {oauthModal.session.auth_url && (
                    <div className="space-y-2">
                      <a
                        href={oauthModal.session.auth_url}
                        target="_blank"
                        rel="noreferrer"
                        className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)]"
                      >
                        <span>Open Browser Sign-In</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => copyText('url', oauthModal.session?.auth_url || '')}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-[11px] font-mono rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        {copiedField === 'url' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {copiedField === 'url'
                            ? 'Copied Sign-In Link (paste in Incognito)'
                            : 'Copy Sign-In Link (for Incognito / Switch Account)'}
                        </span>
                      </button>
                    </div>
                  )}
                  <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
                    <label className="block text-[11px] text-[var(--text-muted)]">
                      Manual callback URL / code (optional fallback)
                    </label>
                    <input
                      type="text"
                      value={oauthModal.callbackUrl}
                      onChange={(e) => onOAuthCallbackUrlChange(e.target.value)}
                      placeholder="http://localhost:.../callback?code=..."
                      className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!oauthModal.callbackUrl.trim()}
                      className="w-full py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] text-[var(--text-primary)] disabled:opacity-40"
                    >
                      Complete Login Manually
                    </button>
                  </div>
                </form>
              ) : null}

              {oauthModal.error && (
                <div className="text-red-400 font-mono">{oauthModal.error}</div>
              )}

              {oauthModal.provider.needsGoogleOAuthClient &&
                !oauthModal.session &&
                !oauthModal.loading &&
                onSubmitGoogleOAuthClient && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!googleClientId.trim()) return;
                      onSubmitGoogleOAuthClient(googleClientId.trim(), googleClientSecret.trim());
                    }}
                    className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5"
                  >
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      Enter a Google Cloud OAuth Client (Desktop app type) to continue. Redirect URI:{' '}
                      <code className="font-mono text-[var(--text-primary)]">http://localhost:54545/callback</code>
                    </div>
                    <input
                      type="text"
                      value={googleClientId}
                      onChange={(e) => setGoogleClientId(e.target.value)}
                      placeholder="Google OAuth Client ID (*.apps.googleusercontent.com)"
                      className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                    />
                    <input
                      type="password"
                      value={googleClientSecret}
                      onChange={(e) => setGoogleClientSecret(e.target.value)}
                      placeholder="Google OAuth Client Secret (optional)"
                      className="w-full px-3 py-2 text-xs font-mono rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!googleClientId.trim()}
                      className="w-full py-2 text-xs font-semibold rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-fg)] disabled:opacity-40 cursor-pointer"
                    >
                      Save &amp; Continue Sign-In
                    </button>
                  </form>
                )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
