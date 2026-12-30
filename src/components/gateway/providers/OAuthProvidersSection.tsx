import React from 'react';
import { ArrowDown, ArrowUp, Download, LogIn, RefreshCw, Trash2 } from 'lucide-react';
import { GatewayAccount, GatewayAccountUsage, GatewayConfig } from '../../../types/gateway';
import {
  deleteAccount,
  syncProviderModels,
  testAccount,
  toggleAccount,
} from '../../../lib/gateway';
import { OAUTH_PROVIDER_CATALOG, OAuthProviderCatalogItem } from '../../../lib/gateway/providerCatalog';
import { ProviderIcon } from '../ProviderIcon';
import { emailPrivacyClass } from '../../../lib/ui/privacy';

interface OAuthProvidersSectionProps {
  config: GatewayConfig;
  accounts: GatewayAccount[];
  accountUsage: GatewayAccountUsage[];
  onMoveAccount: (
    providerId: string,
    providerAccounts: GatewayAccount[],
    index: number,
    delta: -1 | 1
  ) => Promise<void>;
  onStartOAuth: (provider: OAuthProviderCatalogItem) => Promise<void>;
  onImportLogin: (providerId: string, label: string) => Promise<void>;
  onRefreshAll: () => Promise<void>;
  onNotice: (msg: string) => void;
}

export const OAuthProvidersSection: React.FC<OAuthProvidersSectionProps> = ({
  config,
  accounts,
  accountUsage,
  onMoveAccount,
  onStartOAuth,
  onImportLogin,
  onRefreshAll,
  onNotice,
}) => {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)] m-0">
            Subscription Providers (OAuth · {OAUTH_PROVIDER_CATALOG.length})
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5 m-0">
            {accounts.length} live account(s) synced from GET /gateway/accounts
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {OAUTH_PROVIDER_CATALOG.map((cat) => {
          const providerAccounts = accounts.filter((a) => a.provider === cat.id);
          return (
            <div
              key={cat.id}
              className="p-4 rounded-[var(--radius-base)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-[var(--radius-sm)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 mt-0.5">
                      <ProviderIcon value={cat.id} size={15} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                        {cat.name}
                      </div>
                      <div className="text-[11px] font-mono text-[var(--text-muted)]">
                        {cat.alias}/* · {cat.flow} login
                        {cat.experimental ? ' · experimental' : ''}
                      </div>
                    </div>
                  </div>
                  {providerAccounts.length > 0 && (
                    <span className="text-[11px] font-mono text-emerald-400 shrink-0 tabular-nums">
                      {providerAccounts.length} linked
                    </span>
                  )}
                </div>
                <div className="text-xs text-[var(--text-muted)]">{cat.quotaLabel}</div>

                {/* Live synced accounts & quota bars for this provider */}
                {providerAccounts.length > 0 && (
                  <div className="pt-2 space-y-2 border-t border-[var(--border-subtle)]">
                    {providerAccounts.map((acc, accIdx) => {
                      const usage = accountUsage.find(
                        (u) => u.account_id === acc.id || u.id === acc.id
                      );
                      return (
                        <div key={acc.id} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className={`font-mono text-[var(--text-primary)] truncate ${emailPrivacyClass(acc.label || acc.email)}`}>
                              {acc.label || acc.email || acc.id}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {providerAccounts.length > 1 && (
                                <>
                                  <button
                                    type="button"
                                    disabled={accIdx === 0}
                                    onClick={() =>
                                      void onMoveAccount(cat.id, providerAccounts, accIdx, -1)
                                    }
                                    title="Higher priority"
                                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30"
                                  >
                                    <ArrowUp className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={accIdx === providerAccounts.length - 1}
                                    onClick={() =>
                                      void onMoveAccount(cat.id, providerAccounts, accIdx, 1)
                                    }
                                    title="Lower priority"
                                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30"
                                  >
                                    <ArrowDown className="w-3 h-3" />
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    const res = await testAccount(config, cat.id, acc.id);
                                    onNotice(
                                      res.valid
                                        ? `${acc.label || cat.name} valid (${res.latency_ms ?? 0}ms)`
                                        : `Account check failed: ${res.error || 'invalid'}`
                                    );
                                  } catch (err) {
                                    onNotice(
                                      err instanceof Error ? err.message : 'Test failed'
                                    );
                                  }
                                }}
                                className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                              >
                                Test
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await toggleAccount(config, cat.id, acc.id, !acc.enabled);
                                  await onRefreshAll();
                                }}
                                className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                              >
                                {acc.enabled ? 'Pause' : 'Resume'}
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteAccount(config, cat.id, acc.id);
                                  await onRefreshAll();
                                }}
                                className="text-[var(--text-muted)] hover:text-red-400"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          {acc.enabled && acc.blocked_reason && (
                            <p className="text-[11px] text-[var(--status-err)] break-words">
                              Blocked by the provider: {acc.blocked_reason}
                            </p>
                          )}

                          {usage?.quotas &&
                            usage.quotas.map((q, qi) => {
                              const pct = q.remaining_percentage ?? 100;
                              const barColor =
                                pct <= 15
                                  ? 'bg-red-500'
                                  : pct <= 35
                                  ? 'bg-amber-500'
                                  : 'bg-[var(--accent)]';
                              return (
                                <div key={qi} className="space-y-0.5">
                                  <div className="flex justify-between text-[10px] font-mono text-[var(--text-muted)] tabular-nums">
                                    <span className="capitalize">{q.name}</span>
                                    <span>
                                      {q.unlimited
                                        ? 'Unlimited'
                                        : q.remaining_percentage !== undefined
                                        ? `${Math.round(q.remaining_percentage)}% left`
                                        : `${q.used ?? 0}/${q.total ?? 0}`}
                                    </span>
                                  </div>
                                  {!q.unlimited && q.remaining_percentage !== undefined && (
                                    <div className="h-1.5 rounded-full bg-[var(--bg-canvas)] overflow-hidden">
                                      <div
                                        className={`h-full transition-all ${barColor}`}
                                        style={{
                                          width: `${Math.max(
                                            0,
                                            Math.min(100, q.remaining_percentage)
                                          )}%`,
                                        }}
                                      />
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void onStartOAuth(cat)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>{providerAccounts.length > 0 ? 'Add Account' : 'Sign In'}</span>
                </button>
                {providerAccounts.length > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await syncProviderModels(config, cat.id);
                        await onRefreshAll();
                        onNotice(`Synced models across all ${cat.name} accounts.`);
                      } catch (err) {
                        onNotice(
                          err instanceof Error ? err.message : `Failed to sync ${cat.name} models.`
                        );
                      }
                    }}
                    title={`Sync live models across all linked ${cat.name} accounts`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Sync</span>
                  </button>
                )}
                {cat.supportsImport && (
                  <button
                    type="button"
                    onClick={() => void onImportLogin(cat.id, cat.name)}
                    title={`Import saved login from ${cat.importHint}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Import</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
