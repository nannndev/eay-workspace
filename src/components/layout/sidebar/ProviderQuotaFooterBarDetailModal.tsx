import React from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowUpRight,
  Clock,
  Cpu,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { ProviderIcon } from '../../gateway/ProviderIcon';
import {
  computeQuotaRemaining,
  formatResetCountdown,
  ProviderFooterItem,
  ringColorFor,
} from '../../../lib/layout/providerQuotaFooterBarQuota';
import { QuotaCircle } from './ProviderQuotaFooterBarCircle';

interface ProviderQuotaFooterBarDetailModalProps {
  selectedItem: ProviderFooterItem | null;
  setSelectedId: React.Dispatch<React.SetStateAction<string | null>>;
  refetchUsage: () => Promise<unknown>;
  isRefreshingUsage: boolean;
  onOpenGatewayProviders?: () => void;
}

/** Provider quota detail modal, portaled to body so sidebar transforms never clip it. */
export const ProviderQuotaFooterBarDetailModal: React.FC<ProviderQuotaFooterBarDetailModalProps> = ({
  selectedItem,
  setSelectedId,
  refetchUsage,
  isRefreshingUsage,
  onOpenGatewayProviders,
}) => (
  <>
    {typeof document !== 'undefined' &&
      createPortal(
        <AnimatePresence>
          {selectedItem && (
            <motion.div
              key="provider-quota-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setSelectedId(null)}
              className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 backdrop-blur-[3px] p-4"
            >
          <motion.div
            key={selectedItem.providerId}
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[14px] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70">
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative flex items-center justify-center shrink-0">
                  <QuotaCircle
                    pct={selectedItem.remainingPct}
                    color={ringColorFor(selectedItem)}
                    size={42}
                    strokeWidth={3.2}
                    dashed={selectedItem.cooling}
                  />
                  <span className="absolute inset-0 flex items-center justify-center">
                    <ProviderIcon value={selectedItem.providerId} size={18} />
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-[14px] font-semibold text-[var(--text-primary)] truncate">
                      {selectedItem.label}
                    </h3>
                    <span
                      className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-semibold"
                      style={{
                        color: ringColorFor(selectedItem),
                        background: 'var(--bg-canvas)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      {selectedItem.remainingPct !== null
                        ? `${selectedItem.remainingPct}% left`
                        : selectedItem.unlimited
                        ? 'Unlimited'
                        : selectedItem.cooling
                        ? 'Cooling'
                        : 'Connected'}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                    {selectedItem.providerId}
                    {selectedItem.providerMeta?.latency_ms
                      ? ` · ${selectedItem.providerMeta.latency_ms}ms`
                      : ''}
                    {selectedItem.todayTokens > 0
                      ? ` · ${selectedItem.todayTokens.toLocaleString()} tok today`
                      : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="p-1.5 rounded-[7px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                aria-label="Close provider details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-4 space-y-4 max-h-[65vh] overflow-y-auto">
              {selectedItem.hasError && selectedItem.errorText && (
                <div className="flex items-start gap-2 p-2.5 rounded-[9px] bg-[rgba(239,68,68,0.1)] border border-[var(--status-err)]/35 text-[11.5px] text-[var(--status-err)]">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span className="break-words">{selectedItem.errorText}</span>
                </div>
              )}

              {/* OAuth Subscription Accounts & Quota Windows */}
              {selectedItem.accounts.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[10.5px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Accounts &amp; Quota Windows ({selectedItem.accounts.length})
                    </span>
                  </div>
                  {selectedItem.accounts.map((acc, idx) => (
                    <div
                      key={acc.account_id || acc.id || idx}
                      className="p-3 rounded-[10px] bg-[var(--bg-elevated)]/65 border border-[var(--border-subtle)] space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[12px] font-medium text-[var(--text-primary)] truncate">
                            {acc.label || acc.email || `Account #${idx + 1}`}
                          </p>
                          {acc.plan && (
                            <span className="text-[10.5px] font-mono text-[var(--text-muted)]">
                              Plan: {acc.plan}
                            </span>
                          )}
                        </div>
                        {typeof acc.today_tokens === 'number' && acc.today_tokens > 0 && (
                          <span className="text-[10.5px] font-mono tabular-nums text-[var(--text-secondary)] shrink-0">
                            {acc.today_tokens.toLocaleString()} tok
                          </span>
                        )}
                      </div>

                      {acc.quotas && acc.quotas.length > 0 ? (
                        <div className="space-y-2">
                          {acc.quotas.map((q) => {
                            const rem = computeQuotaRemaining(q);
                            const barColor = ringColorFor({
                              remainingPct: rem,
                              cooling: false,
                              hasError: false,
                            });
                            const resetStr = formatResetCountdown(q.reset_at);
                            return (
                              <div key={q.name} className="space-y-1">
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="text-[var(--text-secondary)] font-medium">
                                    {q.name}
                                  </span>
                                  <div className="flex items-center gap-2 font-mono tabular-nums text-[10.5px]">
                                    {resetStr && (
                                      <span className="inline-flex items-center gap-0.5 text-[var(--text-muted)]">
                                        <Clock className="w-2.5 h-2.5" />
                                        {resetStr}
                                      </span>
                                    )}
                                    <span className="font-semibold" style={{ color: barColor }}>
                                      {rem !== null
                                        ? `${rem}%`
                                        : q.unlimited
                                        ? '∞'
                                        : '—'}
                                    </span>
                                  </div>
                                </div>
                                <div className="h-1.5 rounded-full bg-[var(--bg-canvas)] overflow-hidden">
                                  <div
                                    className="h-full rounded-full transition-all duration-300"
                                    style={{
                                      width: `${rem !== null ? rem : 100}%`,
                                      background: barColor,
                                    }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {acc.quota_message || 'Connected — live quota window unavailable.'}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* API Key / Provider Metadata */}
              {selectedItem.providerMeta && (
                <div className="p-3 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-2 text-[11.5px]">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
                      <KeyRound className="w-3.5 h-3.5" />
                      API Key
                    </span>
                    <span className="font-mono text-[var(--text-primary)]">
                      {selectedItem.providerMeta.primary_key_hint ||
                        (selectedItem.providerMeta.has_primary_key ? 'Configured' : 'OAuth / Local')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
                      <Cpu className="w-3.5 h-3.5" />
                      Models Available
                    </span>
                    <span className="font-mono tabular-nums text-[var(--text-primary)]">
                      {selectedItem.providerMeta.models?.length ||
                        selectedItem.providerMeta.synced_count ||
                        selectedItem.providerMeta.seed_models?.length ||
                        0}
                    </span>
                  </div>
                  {selectedItem.providerMeta.base_url && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)] shrink-0">
                        <Sparkles className="w-3.5 h-3.5" />
                        Endpoint
                      </span>
                      <span className="font-mono text-[10.5px] text-[var(--text-secondary)] truncate">
                        {selectedItem.providerMeta.base_url}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50">
              <button
                type="button"
                onClick={() => void refetchUsage()}
                disabled={isRefreshingUsage}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] text-[11.5px] font-medium border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-40"
              >
                <RefreshCw className={`w-3 h-3 ${isRefreshingUsage ? 'animate-spin' : ''}`} />
                Refresh Quota
              </button>
              {onOpenGatewayProviders && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(null);
                    onOpenGatewayProviders();
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-[7px] text-[11.5px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
                >
                  Manage Provider
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
        </AnimatePresence>,
        document.body
      )}
  </>
);
