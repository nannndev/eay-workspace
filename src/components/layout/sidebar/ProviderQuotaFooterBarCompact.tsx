import React from 'react';
import { ArrowUpRight, RefreshCw } from 'lucide-react';
import { ProviderIcon } from '../../gateway/ProviderIcon';
import { AnchoredPopover } from '../../ui/AnchoredPopover';
import { ProviderFooterItem, ringColorFor } from '../../../lib/layout/providerQuotaFooterBarQuota';
import { QuotaCircle } from './ProviderQuotaFooterBarCircle';

interface ProviderQuotaFooterBarCompactProps {
  items: ProviderFooterItem[];
  isConnected: boolean;
  tightestItem: ProviderFooterItem | null;
  compactRingColor: string;
  compactSummaryLabel: string;
  popoverOpen: boolean;
  setPopoverOpen: React.Dispatch<React.SetStateAction<boolean>>;
  compactBtnRef: React.RefObject<HTMLButtonElement | null>;
  setSelectedId: React.Dispatch<React.SetStateAction<string | null>>;
  refetchUsage: () => Promise<unknown>;
  isRefreshingUsage: boolean;
  onOpenGatewayProviders?: () => void;
}

/** Compact sidebar-footer quota pill with its anchored provider list popover. */
export const ProviderQuotaFooterBarCompact: React.FC<ProviderQuotaFooterBarCompactProps> = ({
  items,
  isConnected,
  tightestItem,
  compactRingColor,
  compactSummaryLabel,
  popoverOpen,
  setPopoverOpen,
  compactBtnRef,
  setSelectedId,
  refetchUsage,
  isRefreshingUsage,
  onOpenGatewayProviders,
}) => (
  <div className="relative shrink-0">
    <button
      ref={compactBtnRef}
      type="button"
      onClick={() => setPopoverOpen((v) => !v)}
      aria-label={`Provider quotas (${items.length} connected)`}
      aria-expanded={popoverOpen}
      aria-haspopup="dialog"
      title={`Connected providers (${items.length}) — click to inspect live quotas`}
      className={`h-6 inline-flex items-center gap-1.5 px-1.5 rounded-[var(--radius-sm)] border text-[10.5px] font-mono transition-colors cursor-pointer ${
        popoverOpen
          ? 'border-transparent bg-[var(--accent-soft)] text-[var(--text-primary)]'
          : 'border-transparent bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
      }`}
    >
      <QuotaCircle
        pct={tightestItem ? tightestItem.remainingPct : 0}
        color={compactRingColor}
        size={14}
        strokeWidth={2}
        dashed={Boolean(tightestItem?.cooling)}
      />
      <span className="tabular-nums">{compactSummaryLabel}</span>
    </button>

    <AnchoredPopover
      open={popoverOpen}
      anchorRef={compactBtnRef}
      onClose={() => setPopoverOpen(false)}
      placement="top-start"
      width={276}
      maxHeight={360}
      role="dialog"
      ariaLabel="Connected provider quotas"
      className="bg-[var(--bg-surface)]/95 backdrop-blur-md p-0"
    >
      <div className="px-3 py-2 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              isConnected ? 'bg-[var(--status-ok)]' : 'bg-[var(--status-err)]'
            }`}
          />
          <span className="text-[11px] font-semibold text-[var(--text-primary)] truncate">
            Provider Quotas
          </span>
          <span className="text-[10px] font-mono text-[var(--text-muted)] tabular-nums">
            {items.length}
          </span>
        </div>
        <button
          type="button"
          onClick={() => void refetchUsage()}
          disabled={isRefreshingUsage}
          className="p-1 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-40"
          title="Refresh live provider quotas"
          aria-label="Refresh live provider quotas"
        >
          <RefreshCw className={`w-3 h-3 ${isRefreshingUsage ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="p-1.5 max-h-60 overflow-y-auto space-y-0.5">
        {items.length === 0 ? (
          <div className="px-2.5 py-4 text-center text-[11px] text-[var(--text-muted)]">
            No connected providers yet.
          </div>
        ) : (
          items.map((item) => {
            const color = ringColorFor(item);
            const pctLabel =
              item.remainingPct !== null
                ? `${item.remainingPct}%`
                : item.unlimited
                  ? '∞'
                  : item.cooling
                    ? 'Cool'
                    : 'API';
            return (
              <button
                key={item.providerId}
                type="button"
                onClick={() => {
                  setPopoverOpen(false);
                  setSelectedId(item.providerId);
                }}
                className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-[var(--radius-sm)] text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div className="relative flex items-center justify-center shrink-0">
                    <QuotaCircle
                      pct={item.remainingPct}
                      color={color}
                      size={20}
                      strokeWidth={2}
                      dashed={item.cooling}
                    />
                    <span className="absolute inset-0 flex items-center justify-center scale-[0.58]">
                      <ProviderIcon value={item.providerId} size={14} />
                    </span>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-medium text-[var(--text-primary)] truncate">
                      {item.label}
                    </div>
                    {item.todayTokens > 0 && (
                      <div className="text-[10px] font-mono text-[var(--text-muted)] tabular-nums truncate">
                        {item.todayTokens.toLocaleString()} tok today
                      </div>
                    )}
                  </div>
                </div>
                <span
                  className="font-mono text-[10.5px] tabular-nums font-semibold shrink-0"
                  style={{ color }}
                >
                  {pctLabel}
                </span>
              </button>
            );
          })
        )}
      </div>

      {onOpenGatewayProviders && (
        <div className="p-1.5 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/40">
          <button
            type="button"
            onClick={() => {
              setPopoverOpen(false);
              onOpenGatewayProviders();
            }}
            className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            <span>Manage Providers</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />
          </button>
        </div>
      )}
    </AnchoredPopover>
  </div>
);
